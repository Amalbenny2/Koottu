"""Security and journey tests against the real SQL, through the dev server. Run: dev/db.sh koottu_test && pytest -q tests"""
import io, os, sys, uuid, pathlib, datetime as dt
import pytest
from PIL import Image
os.environ["DATABASE_URL"] = "host=/tmp/koottu-pg port=54329 user=postgres dbname=koottu_test"
os.environ["KOOTTU_MEDIA"] = "/tmp/koottu-media-test"
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "dev"))
import server
from pg import Conn

class U:
    def __init__(self, name, district="Ernakulam", pet=True, private=False):
        self.c = server.app.test_client()
        r = self.c.post("/auth/v1/signup", json={"email": f"{name}-{uuid.uuid4().hex[:6]}@t.test", "password": "password123"})
        self.id = r.json["user"]["id"]; self.email = r.json["user"]["email"]
        self.h = {"Authorization": "Bearer " + r.json["access_token"]}
        self.ok("save_parent", p_name=name, p_district=district, p_adult=True)
        if pet:
            self.uname = f"{name}_{uuid.uuid4().hex[:6]}".lower()
            self.pet = self.ok("save_pet", p_id=None, p_data=dict(username=self.uname, name=name + "pet", species="Dog", birth_date="2023-01-01",
                sex="Female", size="Large", energy="High", purposes=["Playdate"], district=district, private=private))
    def rpc(self, fn, **a): return self.c.post(f"/rest/v1/rpc/{fn}", json=a, headers=self.h)
    def ok(self, fn, **a):
        r = self.rpc(fn, **a); assert r.status_code == 200, (fn, r.json); return r.json
    def no(self, fn, **a):
        r = self.rpc(fn, **a); assert r.status_code >= 400, (fn, "should be refused", r.json); return r.json["message"]
    def upload(self, folder=None):
        b = io.BytesIO(); Image.new("RGB", (20, 20), "green").save(b, "JPEG")
        path = f"{folder or self.id}/{uuid.uuid4()}.jpg"
        return path, self.c.post("/storage/v1/object/media/" + path, data=b.getvalue(), headers=self.h)
    def sees(self, path): return self.c.get("/storage/v1/object/authenticated/media/" + path, headers=self.h).status_code == 200

def match(a, b):
    assert a.ok("express_interest", p_pet=a.pet, p_target=b.pet)["match_id"] is None
    return b.ok("express_interest", p_pet=b.pet, p_target=a.pet)["match_id"]

def sql(q, *p):
    with Conn(os.environ["DATABASE_URL"]) as db: return db.q(q, *p)

def test_tables_are_closed_to_clients():
    for role in ("anon", "authenticated"):
        for (t,) in sql("select tablename from pg_tables where schemaname='public'"):
            for priv in ("select", "insert", "update", "delete"):
                assert sql("select has_table_privilege($1,$2,$3)", role, "public." + t, priv)[0][0] == "f", (role, t, priv)
    assert sql("select count(*) from pg_class c join pg_namespace n on n.oid=relnamespace where nspname='public' and relkind='r' and not relrowsecurity")[0][0] == "0"

def test_internal_functions_and_anonymous_calls_are_refused():
    a, b = U("a"), U("b")
    a.no("k_match", a=a.pet, b=b.pet); a.no("k_notify", to_pet=b.pet)
    anon = server.app.test_client()
    for fn in ("me", "my_media", "mod_queue"): assert anon.post(f"/rest/v1/rpc/{fn}", json={}).status_code >= 400
    assert sql("select count(*) from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon',oid,'execute')")[0][0] == "0"

def test_adults_only_and_cannot_act_as_another_pet():
    c = server.app.test_client()
    r = c.post("/auth/v1/signup", json={"email": f"kid-{uuid.uuid4().hex[:6]}@t.test", "password": "password123"})
    h = {"Authorization": "Bearer " + r.json["access_token"]}
    assert c.post("/rest/v1/rpc/save_parent", json={"p_name": "x", "p_district": "Ernakulam"}, headers=h).status_code == 400
    a, b, v = U("a"), U("b"), U("v")
    a.no("express_interest", p_pet=b.pet, p_target=v.pet); a.no("discover", p_pet=b.pet)
    a.no("create_post", p_pet=b.pet, p_image=a.id + "/x.jpg", p_caption="", p_audience="everyone")
    a.no("save_pet", p_id=b.pet, p_data={"name": "stolen"})

def test_match_needs_both_sides_and_chat_is_private():
    a, b, c = U("a"), U("b"), U("c")
    a.ok("express_interest", p_pet=a.pet, p_target=b.pet, p_note="hello")
    assert b.ok("requests", p_pet=b.pet)["incoming"][0]["note"] == "hello"
    assert a.ok("my_matches", p_pet=a.pet) == []
    m = b.ok("respond_interest", p_pet=b.pet, p_from=a.pet, p_accept=True)["match_id"]
    a.ok("send_message", p_match=m, p_body="hi")
    assert b.ok("chat", p_match=m)["messages"][0]["body"] == "hi"
    c.no("chat", p_match=m); c.no("send_message", p_match=m, p_body="intrude"); c.no("unmatch", p_match=m)
    a.no("express_interest", p_pet=a.pet, p_target=b.pet)

def test_decline_is_silent():
    a, b = U("a"), U("b")
    a.ok("express_interest", p_pet=a.pet, p_target=b.pet)
    b.ok("respond_interest", p_pet=b.pet, p_from=a.pet, p_accept=False)
    assert a.ok("requests", p_pet=a.pet)["sent"][0]["pet"]["id"] == b.pet
    assert not any(n["pet"]["id"] == b.pet for n in a.ok("get_notifications"))

def test_playdate_needs_the_other_parent():
    a, b = U("a"), U("b"); m = match(a, b)
    when = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=2)).isoformat()
    a.no("propose_playdate", p_match=m, p_place="Park", p_at="2000-01-01T00:00:00Z")
    a.ok("propose_playdate", p_match=m, p_place="Subhash Park", p_at=when)
    pid = b.ok("chat", p_match=m)["playdates"][0]["id"]
    a.no("answer_playdate", p_id=pid, p_confirm=True)
    b.ok("answer_playdate", p_id=pid, p_confirm=True)
    assert a.ok("chat", p_match=m)["playdates"][0]["status"] == "confirmed"

def test_block_hides_both_ways_and_closes_chat():
    a, b = U("a"), U("b"); m = match(a, b)
    b.ok("block_parent_of", p_target=a.pet)
    a.no("send_message", p_match=m, p_body="hey"); a.no("chat", p_match=m); b.no("chat", p_match=m)
    assert a.ok("get_pet", p_viewer=a.pet, p_username=b.uname) is None
    assert b.ok("get_pet", p_viewer=b.pet, p_username=a.uname) is None
    a.no("follow_pet", p_pet=a.pet, p_target=b.pet); a.no("express_interest", p_pet=a.pet, p_target=b.pet)

def test_private_profile_posts_and_photos():
    a, b = U("a", private=True), U("b")
    path, r = a.upload(); assert r.status_code == 200
    post = a.ok("create_post", p_pet=a.pet, p_image=path, p_caption="secret", p_audience="everyone")
    assert not b.sees(path); b.no("get_comments", p_post=post); b.no("toggle_like", p_pet=b.pet, p_post=post)
    assert b.ok("follow_pet", p_pet=b.pet, p_target=a.pet) == "pending"
    assert not b.sees(path) and b.ok("feed", p_pet=b.pet) == []
    a.ok("answer_follow", p_pet=a.pet, p_follower=b.pet, p_accept=True)
    assert b.sees(path) and b.ok("feed", p_pet=b.pet)[0]["caption"] == "secret"
    assert server.app.test_client().get("/storage/v1/object/authenticated/media/" + path).status_code == 404

def test_cannot_upload_into_or_post_from_another_folder():
    a, b = U("a"), U("b")
    assert a.upload(folder=b.id)[1].status_code == 403
    path, _ = b.upload()
    a.no("create_post", p_pet=a.pet, p_image=path, p_caption="", p_audience="everyone")
    a.c.delete("/storage/v1/object/media", json={"prefixes": [path]}, headers=a.h)
    assert b.sees(path)

def test_moderation_is_staff_only():
    a, b, mod = U("a"), U("b"), U("mod", pet=False)
    a.ok("report_pet", p_pet=b.pet, p_reason="Animal welfare concern")
    a.no("mod_queue"); a.no("mod_act", p_report=str(uuid.uuid4()), p_action="suspend", p_note="x")
    sql("insert into staff values($1)", mod.id)
    rep = next(r for r in mod.ok("mod_queue") if r["username"] == b.uname)
    mod.no("mod_act", p_report=rep["id"], p_action="suspend", p_note=" ")
    mod.ok("mod_act", p_report=rep["id"], p_action="suspend", p_note="verified")
    b.no("discover", p_pet=b.pet)
    assert a.ok("get_pet", p_viewer=a.pet, p_username=b.uname) is None

def test_interest_rate_limit():
    a = U("a"); others = [U(f"o{i}") for i in range(31)]
    for o in others[:30]: a.ok("express_interest", p_pet=a.pet, p_target=o.pet)
    assert "too often" in a.no("express_interest", p_pet=a.pet, p_target=others[30].pet)

def test_account_deletion_removes_data():
    a, b = U("a"), U("b"); match(a, b)
    a.no("delete_my_account", p_confirm="yes")
    a.ok("delete_my_account", p_confirm="DELETE")
    assert sql("select count(*) from pets where id=$1", a.pet)[0][0] == "0"
    assert b.ok("my_matches", p_pet=b.pet) == []
    assert a.c.post("/auth/v1/token?grant_type=password", json={"email": a.email, "password": "password123"}).status_code == 400

def test_stories_followers_views_and_expiry():
    a, b, c = U("a"), U("b"), U("c")
    path, r = a.upload(); assert r.status_code == 200
    story = a.ok("create_story", p_pet=a.pet, p_image=path, p_caption="morning walk")
    # the story is not in a non-follower's bar (the bar is own pets + pets you follow)
    assert b.ok("stories_feed", p_pet=b.pet) == []
    # the owner sees their own story, with no viewers yet
    mine = a.ok("stories_feed", p_pet=a.pet)
    assert [g["pet"]["id"] for g in mine] == [a.pet] and mine[0]["stories"][0]["id"] == story
    assert a.ok("story_viewers", p_story=story) == []
    b.no("story_viewers", p_story=story); b.no("delete_story", p_story=story)
    # after following, the story appears, viewing is recorded once, and the photo opens
    assert b.ok("follow_pet", p_pet=b.pet, p_target=a.pet) == "accepted"
    feed = b.ok("stories_feed", p_pet=b.pet)
    assert [g["pet"]["id"] for g in feed] == [a.pet] and feed[0]["seen"] is False
    b.ok("mark_story_viewed", p_pet=b.pet, p_story=story); b.ok("mark_story_viewed", p_pet=b.pet, p_story=story)
    assert b.ok("stories_feed", p_pet=b.pet)[0]["seen"] is True
    viewers = a.ok("story_viewers", p_story=story)
    assert [v["pet"]["id"] for v in viewers] == [b.pet]
    assert b.sees(path)
    # a public pet's story can also be opened directly by a non-follower (like a public post)
    c.ok("mark_story_viewed", p_pet=c.pet, p_story=story)
    assert c.sees(path)
    # an expired story disappears for everyone, owner included
    sql("update stories set expires_at = now() - interval '1 minute' where id=$1", story)
    assert a.ok("stories_feed", p_pet=a.pet) == [] and b.ok("stories_feed", p_pet=b.pet) == []
    b.no("mark_story_viewed", p_pet=b.pet, p_story=story)
    assert not b.sees(path)
    # the owner can delete a live story; nobody else can post as their pet
    story2 = a.ok("create_story", p_pet=a.pet, p_image=path, p_caption="again")
    c.no("create_story", p_pet=a.pet, p_image=path, p_caption="fake")
    a.ok("delete_story", p_story=story2)
    assert a.ok("stories_feed", p_pet=a.pet) == []

def test_private_pet_stories_need_follow_approval():
    a, b = U("a", private=True), U("b")
    path, r = a.upload(); assert r.status_code == 200
    story = a.ok("create_story", p_pet=a.pet, p_image=path, p_caption="private moment")
    assert b.ok("stories_feed", p_pet=b.pet) == []
    b.no("mark_story_viewed", p_pet=b.pet, p_story=story)
    assert not b.sees(path)
    assert b.ok("follow_pet", p_pet=b.pet, p_target=a.pet) == "pending"
    assert b.ok("stories_feed", p_pet=b.pet) == []
    a.ok("answer_follow", p_pet=a.pet, p_follower=b.pet, p_accept=True)
    assert [g["pet"]["id"] for g in b.ok("stories_feed", p_pet=b.pet)] == [a.pet]
    b.ok("mark_story_viewed", p_pet=b.pet, p_story=story)
    assert b.sees(path)

def test_global_city_matching_is_case_insensitive():
    a = U("a", district="Kochi")
    b = U("b", district="kochi")
    c = U("c", district="Dubai")
    found = a.ok("discover", p_pet=a.pet, p_filters={"district": "KOCHI"})
    assert [p["id"] for p in found] == [b.pet]
    assert a.ok("discover", p_pet=a.pet, p_filters={"district": "Dubai"})[0]["id"] == c.pet
    assert a.ok("discover", p_pet=a.pet, p_filters={"district": "London"}) == []

def test_ai_companions_are_labelled_bounded_and_welcoming():
    mod = U("mod", pet=False)
    a = U("a")
    a.no("create_companion", p_data={"username": "sneaky_ai", "name": "Sneaky"})
    sql("insert into staff values($1)", mod.id)
    path, r = mod.upload(); assert r.status_code == 200
    comp = mod.ok("create_companion", p_data=dict(username="bruno_ai", name="Bruno", species="Dog", breed="Golden Retriever",
        birth_date="2021-05-01", sex="Male", size="Large", energy="High", district="Kochi",
        bio="Koottu AI companion", photo=path))
    # listed, with the flag every screen uses for the badge
    listed = a.ok("companions_list")
    assert [c["id"] for c in listed] == [comp] and listed[0]["companion"] is True
    # never in Discover, never matchable, from either side
    assert all(p["id"] != comp for p in a.ok("discover", p_pet=a.pet))
    assert "cannot match" in a.no("express_interest", p_pet=a.pet, p_target=comp)
    # daily post appears in a follower's feed, labelled in the payload
    assert mod.ok("companion_daily_post") == 1
    assert mod.ok("companion_daily_post") == 0
    a.ok("follow_pet", p_pet=a.pet, p_target=comp)
    feed = a.ok("feed", p_pet=a.pet)
    assert feed and feed[0]["pet"]["companion"] is True
    # companion chat replies, and always refuses meetings/contact sharing
    hello = a.ok("send_to_companion", p_pet=a.pet, p_companion=comp, p_body="Hello there")
    assert "AI companion" in hello
    meet = a.ok("send_to_companion", p_pet=a.pet, p_companion=comp, p_body="Can we meet? Share your phone number")
    assert "cannot meet" in meet
    chat = a.ok("companion_chat", p_pet=a.pet, p_companion=comp)
    assert [m["body"] for m in chat["messages"]] == ["Hello there", hello, "Can we meet? Share your phone number", meet]
    a.no("send_to_companion", p_pet=a.pet, p_companion=a.pet, p_body="not a companion")
    # a new member is welcomed by a companion
    c = U("c")
    notes = c.ok("get_notifications")
    assert any(n["kind"] == "welcome" and n["pet"]["id"] == comp for n in notes)


def test_relevance_fields_walk_log_and_verified_badge():
    a, b, mod = U("a", district="Kochi"), U("b", district="kochi"), U("mod", pet=False)
    # compatibility fields round-trip through save_pet / k_pet
    a.ok("save_pet", p_id=a.pet, p_data=dict(username=a.uname, name="apet", species="Dog", birth_date="2023-01-01",
        sex="Female", size="Large", energy="High", purposes=["Playdate"], district="Kochi",
        temperament="Friendly", good_with=["Dogs", "Children"], walk_time="Morning", vaccinated=True, walk_buddy=True))
    found = b.ok("discover", p_pet=b.pet, p_filters={"walk_time": "Morning", "vaccinated": True})
    assert [x["id"] for x in found] == [a.pet]
    assert found[0]["temperament"] == "Friendly" and found[0]["vaccinated"] is True
    assert found[0]["parent_verified"] is False
    # users cannot self-verify; only staff can set the badge
    a.no("mod_verify_parent", p_pet=a.pet)
    sql("insert into staff values($1)", mod.id)
    mod.ok("mod_verify_parent", p_pet=a.pet)
    assert b.ok("discover", p_pet=b.pet)[0]["parent_verified"] is True
    # walk log: own pet only, streak + today status
    assert a.ok("today_status", p_pet=a.pet)["today_done"] is False
    st = a.ok("log_walk", p_pet=a.pet, p_minutes=30)
    assert st["today_done"] is True and st["streak"] == 1 and st["week_walks"] == 1
    b.no("log_walk", p_pet=a.pet, p_minutes=30)
    a.no("log_walk", p_pet=a.pet, p_minutes=0)
    # walk_logs table is closed to clients like every other table
    assert sql("select has_table_privilege('authenticated','public.walk_logs','select')")[0][0] == "f"

def test_walk_plan_ticket_and_safety_checkin():
    a, b, c = U("a"), U("b"), U("c"); m = match(a, b)
    when = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=1)).isoformat()
    a.no("propose_plan", p_match=m, p_place="Subhash Park", p_at=when, p_kind="party", p_note="")
    a.ok("propose_plan", p_match=m, p_place="Subhash Park", p_at=when, p_kind="walk", p_note="Short first walk")
    plan = b.ok("chat", p_match=m)["playdates"][0]
    assert plan["kind"] == "walk" and plan["note"] == "Short first walk" and plan["checkin_at"] is None
    # check-in only after the other parent confirms; outsiders cannot touch it
    a.no("checkin_plan", p_id=plan["id"])
    c.no("checkin_plan", p_id=plan["id"])
    b.ok("answer_playdate", p_id=plan["id"], p_confirm=True)
    a.ok("checkin_plan", p_id=plan["id"])
    assert b.ok("chat", p_match=m)["playdates"][0]["checkin_at"] is not None
    # today_status surfaces the next plan
    nxt = a.ok("today_status", p_pet=a.pet)["next_plan"]
    assert nxt["kind"] == "walk" and nxt["status"] == "confirmed"
