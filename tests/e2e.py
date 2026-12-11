"""Browser test with two real accounts (and a moderator) against the LOCAL stand-in server.
Run: dev/db.sh koottu_e2e && python3 tests/e2e.py
It does not test a real Supabase project."""
import os, subprocess, sys, tempfile, time, urllib.request, pathlib, re
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "dev"))
from pg import Conn
PORT = 8791; BASE = f"http://127.0.0.1:{PORT}/"
DSN = "host=/tmp/koottu-pg port=54329 user=postgres dbname=koottu_e2e"
SHOTS = pathlib.Path(os.environ.get("SHOTS", tempfile.mkdtemp())); SHOTS.mkdir(exist_ok=True)
PHOTO = str(ROOT / "public" / "hero.jpg")
passed = []; errors = []

def step(name): passed.append(name); print("ok -", name, flush=True)

def page_for(browser, who, width=390, height=844):
    ctx = browser.new_context(viewport={"width": width, "height": height})
    ctx.route(re.compile(r"https://fonts\.(googleapis|gstatic)\.com/.*"), lambda r: r.abort())
    p = ctx.new_page(); p.set_default_timeout(8000)
    p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
    return p

def shot(p, name): p.screenshot(path=str(SHOTS / f"{name}.png"))
def no_overflow(p, where):
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"sideways scroll on {where}"
def btn(p, name, exact=True): return p.get_by_role("button", name=name, exact=exact)
def close_sheet(p): btn(p, "Close").click()

def sign_up(p, email, parent, pet, username):
    p.goto(BASE); p.get_by_role("link", name="Get started").click()
    p.get_by_label("Email").fill(email); p.get_by_label("Password").fill("correct-horse-1")
    btn(p, "Create account").click(); expect(p.get_by_role("alert")).to_contain_text("adults")
    p.get_by_label("I am 18 or older").check(); btn(p, "Create account").click()
    p.get_by_label("Your name").fill(parent); p.get_by_label("I confirm I am 18 or older").check(); btn(p, "Continue").click()
    p.get_by_label("Pet name").fill(pet); p.get_by_label("Username").fill(username)
    p.get_by_label("Birth date").fill("2023-03-10")
    p.locator("input[type=file]").set_input_files(PHOTO)
    btn(p, "Add pet").click()
    expect(p.get_by_text("Your feed is quiet")).to_be_visible()

def run(browser):
    a = page_for(browser, "A"); b = page_for(browser, "B")
    a.goto(BASE); expect(a.get_by_role("heading", name="Find a safe walk buddy for your pet.")).to_be_visible(); no_overflow(a, "landing"); shot(a, "01-landing")
    sign_up(a, "anu@example.test", "Anu", "Milo", "milo_test"); step("account A: sign up, 18+ check, parent and pet setup with photo")
    sign_up(b, "biju@example.test", "Biju", "Luna", "luna_test"); step("account B: sign up and setup")

    expect(a.get_by_role("heading", name=re.compile("Find a safe walk buddy near"))).to_be_visible()
    btn(a, "Log today's walk").click(); expect(a.get_by_text("Walk logged today")).to_be_visible()
    shot(a, "00-today"); no_overflow(a, "today hero"); step("A: Today walk hero and daily walk log")
    b.goto(BASE + "#/create"); b.locator("input[type=file]").set_input_files(PHOTO)
    b.get_by_label("Caption").fill("Luna at the park"); btn(b, "Everyone").click(); btn(b, "Share as Luna").click()
    expect(b.get_by_text("Luna at the park")).to_be_visible(); step("B shares a photo post")

    a.goto(BASE + "#/discover"); expect(a.get_by_role("heading", name="Luna, 3")).to_be_visible()
    expect(a.locator(".petcard img")).to_be_visible(); no_overflow(a, "discover"); shot(a, "02-discover")
    expect(a.get_by_text(re.compile("Why Luna fits Milo"))).to_be_visible(); step("A: honest compatibility reasons on discover")
    btn(a, "Pass").click(); expect(a.get_by_text("No pets to show")).to_be_visible()
    btn(a, "Undo last pass").click(); expect(a.get_by_role("heading", name="Luna, 3")).to_be_visible(); step("A: discover, pass and undo")
    btn(a, "Filters").click(); a.get_by_label("Species").select_option("Cat"); btn(a, "Show pets").click()
    expect(a.get_by_text("No pets to show")).to_be_visible(); btn(a, "Clear filters").click()
    expect(a.get_by_role("heading", name="Luna, 3")).to_be_visible(); step("A: filters apply and clear")
    btn(a, "Add note").click(); a.get_by_label("Your note").fill("Milo would love a walk"); btn(a, "Send interest").click()
    expect(a.get_by_text("Interest sent to Luna")).to_be_visible(); step("A sends interest with a note")

    b.goto(BASE + "#/matches"); b.get_by_role("button", name="Requests (1)").click()
    expect(b.get_by_text("Milo would love a walk")).to_be_visible(); shot(b, "03-request")
    btn(b, "Accept").click(); expect(b.get_by_role("heading", name="It's a match")).to_be_visible(); shot(b, "04-match")
    btn(b, "Say hello").click(); b.get_by_label("Message").fill("Hello from Luna's parent"); btn(b, "Send").click()
    expect(b.locator(".bub.me")).to_have_text("Hello from Luna's parent"); step("B accepts, match created, sends first message")

    a.goto(BASE + "#/matches"); a.get_by_role("link", name=re.compile("Luna & Milo")).click()
    expect(a.locator(".bub")).to_have_text("Hello from Luna's parent")
    a.get_by_label("Message").fill("Hi! Saturday?"); btn(a, "Send").click()
    expect(b.locator(".bub").nth(1)).to_have_text("Hi! Saturday?", timeout=10000); step("messages arrive both ways (polling)")
    btn(a, "Add emoji").click(); btn(a, "🐾").click(); btn(a, "🐶").click(); expect(a.get_by_label("Message")).to_have_value("🐾🐶"); shot(a, "10-emoji")
    btn(a, "Send").click(); expect(b.locator(".bub.big")).to_have_text("🐾🐶", timeout=10000)
    a.get_by_label("Message").fill("ab"); a.get_by_label("Message").press("ArrowLeft"); btn(a, "Add emoji").click(); btn(a, "Hearts").click(); btn(a, "💚").click()
    expect(a.get_by_label("Message")).to_have_value("a💚b"); a.get_by_label("Message").fill(""); step("emoji picker inserts at the cursor; emoji messages arrive large")
    a.get_by_role("button", name="Plan a walk or playdate").click(); a.get_by_label("Public place").fill("Subhash Park, Kochi")
    a.get_by_label("Date and time").fill("2027-02-01T17:00"); a.get_by_label("My pet's vaccinations are up to date").check(); btn(a, "Send plan").click()
    expect(a.get_by_text("Waiting for them to confirm")).to_be_visible()
    btn(b, "Confirm").click(); expect(b.get_by_text("Walk confirmed")).to_be_visible()
    expect(a.get_by_text("Walk confirmed")).to_be_visible(timeout=10000)
    btn(a, "Check in").click(); expect(a.get_by_text("Checked in").first).to_be_visible(timeout=10000)
    no_overflow(a, "chat"); shot(a, "05-chat"); step("walk ticket proposed, confirmed and checked in")

    a.goto(BASE + "#/pet/luna_test"); btn(a, "Follow").click(); expect(btn(a, "Following")).to_be_visible(); shot(a, "06-profile")
    a.goto(BASE + "#/home"); expect(a.get_by_text("Luna at the park")).to_be_visible()
    a.locator(".tap").dblclick(); expect(a.get_by_text("1 like", exact=True)).to_be_visible()
    a.wait_for_timeout(500); a.locator(".tap").dblclick(); expect(btn(a, "Like")).to_have_attribute("aria-pressed", "true"); expect(a.get_by_text("1 like", exact=True)).to_be_visible()
    btn(a, "Like").click(); expect(a.get_by_text("0 likes", exact=True)).to_be_visible(); btn(a, "Like").click(); step("double-tap likes once and never unlikes")
    btn(a, "Comment").click()
    for i, t in enumerate(["So sweet", "Lovely photo"]):
        a.get_by_label("Add a comment").fill(t); btn(a, "Post").click(); expect(a.get_by_role("dialog").get_by_text(t)).to_be_visible()
    btn(a, "Add 🔥").click(); expect(a.get_by_label("Add a comment")).to_have_value("🔥")
    close_sheet(a); expect(a.get_by_text("View 2 comments")).to_be_visible(); shot(a, "07-feed"); step("follow, feed, like, two comments")

    b.goto(BASE + "#/notifications"); expect(b.get_by_text("commented on your post").first).to_be_visible(); step("notifications shown")

    a.goto(BASE + "#/settings"); a.get_by_label("Name").fill("Anu K"); btn(a, "Save details").click(); expect(a.get_by_text("Saved", exact=True)).to_be_visible()
    a.goto(BASE + "#/addpet"); a.get_by_label("Pet name").fill("Coco"); a.get_by_label("Username").fill("coco_test"); a.get_by_label("Birth date").fill("2024-01-01"); btn(a, "Add pet").click()
    expect(a.get_by_role("heading", name="Coco", exact=True)).to_be_visible(); btn(a, "Milo").click(); expect(a.get_by_role("heading", name="Milo", exact=True)).to_be_visible()
    a.get_by_role("link", name="Edit profile").click(); a.get_by_label("Short biography").fill("Likes long walks"); btn(a, "Save changes").click()
    expect(a.get_by_text("Likes long walks")).to_be_visible(); step("settings, second pet, switch pet, edit profile")

    a.reload(); expect(a.get_by_text("Likes long walks")).to_be_visible(); step("session and data survive a reload")

    a.goto(BASE + "#/home"); btn(a, "Post options").click(); btn(a, "Report").click(); btn(a, "Fake or stolen photos").click()
    expect(a.get_by_text("Report sent to a moderator")).to_be_visible(); step("A reports a post")
    m = page_for(browser, "mod"); sign_up(m, "mod@example.test", "Mod", "Pepper", "pepper_test")
    m.goto(BASE + "#/moderation"); expect(m.get_by_text("Moderation queue is clear")).to_have_count(0); expect(m.get_by_text("Your feed is quiet")).to_be_visible()
    with Conn(DSN) as db: db.q("insert into public.staff select id from auth.users where email=$1", "mod@example.test")
    m.reload(); m.goto(BASE + "#/moderation"); expect(m.get_by_text("Fake or stolen photos")).to_be_visible(); shot(m, "08-moderation")
    m.get_by_label("Reason for your decision").fill("Checked in test"); btn(m, "Hide post").click(); expect(m.get_by_text("Queue is clear")).to_be_visible()
    a.reload(); expect(a.get_by_text("Your feed is quiet")).to_be_visible(); step("only staff see moderation; hidden post leaves the feed")

    a.goto(BASE + "#/pet/luna_test"); btn(a, "Report or block").click(); btn(a, "Block").click(); btn(a, "Block").click()
    expect(a.get_by_text("Blocked", exact=True)).to_be_visible()
    b.goto(BASE + "#/pet/milo_test"); expect(b.get_by_text("Profile not available")).to_be_visible()
    a.goto(BASE + "#/settings"); btn(a, "Unblock").click(); expect(a.get_by_text("Nobody is blocked.")).to_be_visible(); step("block hides both ways; unblock works")

    d = page_for(browser, "desk", 1280, 800); d.goto(BASE + "#/pet/luna_test"); expect(d.get_by_role("heading", name="Welcome back")).to_be_visible()
    d.get_by_label("Email").fill("mod@example.test"); d.get_by_label("Password").fill("wrong-password"); btn(d, "Log in").click(); expect(d.get_by_role("alert")).to_contain_text("Invalid")
    d.get_by_label("Password").fill("correct-horse-1"); btn(d, "Log in").click(); expect(d.get_by_role("heading", name="Luna", exact=True)).to_be_visible()
    no_overflow(d, "desktop profile"); shot(d, "09-desktop"); step("shared link opens after log in; wrong password rejected; desktop layout")

    b.goto(BASE + "#/settings"); btn(b, "Delete my account").click(); expect(btn(b, "Delete account")).to_be_disabled()
    b.get_by_label("Type DELETE to confirm").fill("DELETE"); btn(b, "Delete account").click()
    expect(b.get_by_role("heading", name="Find a safe walk buddy for your pet.")).to_be_visible()
    with Conn(DSN) as db: assert db.q("select count(*) from auth.users where email='biju@example.test'")[0][0] == "0"
    step("account deletion")

    a.goto(BASE + "#/settings"); btn(a, "Log out").click(); expect(a.get_by_role("heading", name="Find a safe walk buddy for your pet.")).to_be_visible(); step("log out")
    a.goto(BASE); a.evaluate("navigator.serviceWorker.ready.then(()=>1)"); a.reload()
    cached = a.evaluate("caches.keys().then(async k=>(await Promise.all(k.map(async n=>(await (await caches.open(n)).keys()).map(r=>r.url)))).flat())")
    assert cached and not [u for u in cached if re.search(r"/(auth|rest|storage)/|config\.js", u)], cached
    a.context.set_offline(True); a.reload(); expect(a.locator("body")).to_contain_text(re.compile("walk buddy|offline", re.I)); step("service worker caches only app files; opens offline")

def more_flows(browser):
    """Decline, withdraw, unmatch, private follow approval and suspension."""
    c = page_for(browser, "C"); d = page_for(browser, "D")
    sign_up(c, "cini@example.test", "Cini", "Bruno", "bruno_test")
    sign_up(d, "dev@example.test", "Dev", "Kiwi", "kiwi_test")
    c.goto(BASE + "#/pet/kiwi_test"); btn(c, "Interested").click(); btn(c, "Send interest").click(); expect(btn(c, "Interest sent")).to_be_disabled()
    c.goto(BASE + "#/matches"); btn(c, "Sent").click(); btn(c, "Withdraw").click(); expect(c.get_by_text("Nothing sent")).to_be_visible()
    d.goto(BASE + "#/matches"); btn(d, "Requests").click(); expect(d.get_by_text("No requests waiting")).to_be_visible(); step("withdraw interest")

    d.goto(BASE + "#/pet/bruno_test"); btn(d, "Interested").click(); btn(d, "Send interest").click(); expect(btn(d, "Interest sent")).to_be_disabled()
    c.goto(BASE + "#/matches"); c.reload(); btn(c, "Requests (1)").click(); btn(c, "Decline").click(); expect(c.get_by_text("No requests waiting")).to_be_visible()
    d.goto(BASE + "#/matches"); expect(d.get_by_text("No matches yet")).to_be_visible(); step("decline: no match is created")

    d.goto(BASE + "#/editpet/" + pet_id("kiwi_test")); d.get_by_label("Private profile").check(); btn(d, "Save changes").click(); expect(d.get_by_role("link", name="Edit profile")).to_be_visible()
    d.goto(BASE + "#/create"); d.locator("input[type=file]").set_input_files(PHOTO); d.get_by_label("Caption").fill("Kiwi private moment"); btn(d, "Share as Kiwi").click(); expect(d.get_by_text("Kiwi private moment")).to_be_visible()
    c.goto(BASE + "#/pet/kiwi_test"); expect(c.get_by_text("Follow to see posts")).to_be_visible(); btn(c, "Follow").click(); expect(btn(c, "Requested")).to_be_visible()
    d.goto(BASE + "#/notifications"); expect(d.get_by_text("wants to follow Kiwi")).to_be_visible(); btn(d, "Approve").click(); expect(d.get_by_text("wants to follow Kiwi")).to_have_count(0)
    c.goto(BASE + "#/home"); expect(c.get_by_text("Kiwi private moment")).to_be_visible(); step("private profile: posts appear only after follow approval")

    # D already said yes once and was declined; C now sends interest to a third pet to build a match
    e = page_for(browser, "E"); sign_up(e, "esa@example.test", "Esa", "Tiger", "tiger_test")
    c.goto(BASE + "#/pet/tiger_test"); btn(c, "Interested").click(); btn(c, "Send interest").click(); expect(btn(c, "Interest sent")).to_be_disabled()
    e.goto(BASE + "#/matches"); e.reload(); btn(e, "Requests (1)").click(); btn(e, "Accept").click(); btn(e, "Say hello").click()
    e.get_by_label("Message").fill("Hi from Tiger"); btn(e, "Send").click(); expect(e.locator(".bub")).to_have_count(1)
    c.goto(BASE + "#/matches"); c.get_by_role("link", name=re.compile("Tiger & Bruno")).click(); expect(c.locator(".bub")).to_have_text("Hi from Tiger")
    btn(c, "Chat safety options").click(); btn(c, "Unmatch and delete chat").click(); expect(c.get_by_text("No matches yet")).to_be_visible()
    expect(e.get_by_text("This chat is closed")).to_be_visible(timeout=10000); step("unmatch deletes the chat for both")

    c.goto(BASE + "#/pet/tiger_test"); btn(c, "Report or block").click(); btn(c, "Report").click(); btn(c, "Abusive messages").click(); expect(c.get_by_text("Report sent")).to_be_visible()
    m = page_for(browser, "mod2"); m.goto(BASE + "#/login"); m.get_by_label("Email").fill("mod@example.test"); m.get_by_label("Password").fill("correct-horse-1"); btn(m, "Log in").click()
    expect(btn(m, "Post options").or_(m.get_by_text("Your feed is quiet")).first).to_be_visible()
    m.goto(BASE + "#/moderation"); btn(m, "Suspend account").click(); expect(m.get_by_text("Add a reason")).to_be_visible(); m.get_by_label("Reason for your decision").fill("Abuse, checked in test"); btn(m, "Suspend account").click(); expect(m.get_by_text("Queue is clear")).to_be_visible()
    e.goto(BASE + "#/home"); e.reload(); expect(e.get_by_text("Account restricted")).to_be_visible()
    c.goto(BASE + "#/pet/tiger_test"); expect(c.get_by_text("Profile not available")).to_be_visible(); step("suspension locks the account and hides the pet")

    for name in ["home", "discover", "create", "matches", "profile", "settings", "notifications", "addpet"]:
        s = page_for(browser, "narrow", 320, 640) if name == "home" else s
        if name == "home":
            s.goto(BASE + "#/login"); s.get_by_label("Email").fill("cini@example.test"); s.get_by_label("Password").fill("correct-horse-1"); btn(s, "Log in").click(); expect(s.locator(".tabs")).to_be_visible()
        s.goto(BASE + "#/" + name); s.wait_for_load_state("networkidle"); no_overflow(s, name + " at 320px"); shot(s, "narrow-" + name)
    step("no sideways scrolling on main screens at 320px")


def stories_flow(browser):
    """Stories: create, watch, 24h viewer list (stage 1 of the roadmap)."""
    f = page_for(browser, "F"); g = page_for(browser, "G")
    sign_up(f, "femi@example.test", "Femi", "Rex", "rex_test")
    sign_up(g, "gita@example.test", "Gita", "Mimi", "mimi_test")
    g.goto(BASE + "#/pet/rex_test"); btn(g, "Follow").click(); expect(btn(g, "Following")).to_be_visible()
    f.goto(BASE + "#/story"); f.locator("input[type=file]").set_input_files(PHOTO)
    f.get_by_label("Story caption").fill("Rex story time"); btn(f, "Share story as Rex").click()
    expect(btn(f, "Watch your story")).to_be_visible(); step("F shares a story; it appears in the stories bar")
    btn(f, "Watch your story").click(); expect(f.get_by_role("dialog").get_by_text("Rex story time")).to_be_visible()
    btn(f, "Seen by 0").click(); expect(f.get_by_text("Nobody has seen this story yet.")).to_be_visible(); close_sheet(f)
    btn(f, "Close story").click(); step("F opens their own story; no viewers yet")
    g.goto(BASE + "#/home"); btn(g, "Watch Rex's story").click()
    expect(g.get_by_role("dialog").get_by_text("Rex story time")).to_be_visible(); shot(g, "11-story")
    btn(g, "Close story").click(); step("G (a follower) watches Rex's story")
    f.goto(BASE + "#/home"); btn(f, "Watch your story").click(); btn(f, "Seen by 1").click()
    expect(f.get_by_role("dialog").get_by_text("Mimi", exact=True)).to_be_visible(); close_sheet(f)
    btn(f, "Close story").click(); step("F sees Mimi in the story viewers list")


def companions_flow(browser):
    """AI companions: staff creates one, it posts, welcomes, and chats - always labelled."""
    m = page_for(browser, "mod3"); m.goto(BASE + "#/login")
    m.get_by_label("Email").fill("mod@example.test"); m.get_by_label("Password").fill("correct-horse-1"); btn(m, "Log in").click()
    expect(m.locator(".tabs")).to_be_visible()
    m.goto(BASE + "#/moderation"); expect(m.get_by_role("heading", name="AI companions")).to_be_visible()
    m.get_by_label("Companion name").fill("Bruno"); m.get_by_label("Companion username").fill("bruno_ai")
    m.get_by_label("Companion bio").fill("Koottu AI companion, here to help")
    m.locator("input[type=file]").set_input_files(PHOTO); btn(m, "Create companion").click()
    expect(m.get_by_text("Bruno · AI")).to_be_visible(); step("staff creates an AI companion")
    btn(m, "Post today's companion activity").click(); expect(m.get_by_text("Posted for 1 companion")).to_be_visible(); step("companion posts its daily activity")
    h = page_for(browser, "H"); sign_up(h, "hari@example.test", "Hari", "Poppy", "poppy_test")
    expect(h.get_by_role("heading", name="AI companions")).to_be_visible()
    h.goto(BASE + "#/notifications"); expect(h.get_by_text("welcomed you to Koottu")).to_be_visible(); step("companion welcomes the new member")
    h.goto(BASE + "#/home"); h.get_by_role("link", name=re.compile("Bruno")).click()
    expect(h.get_by_text("run by software, not a real pet")).to_be_visible(); step("companion profile carries the AI banner")
    btn(h, "Follow").click(); expect(btn(h, "Following")).to_be_visible()
    h.goto(BASE + "#/home"); expect(h.get_by_text("AI companion", exact=True).first).to_be_visible(); shot(h, "12-companion-feed"); step("companion's daily post is in the feed, badged AI")
    h.goto(BASE + "#/pet/bruno_ai"); h.get_by_role("link", name="Chat", exact=True).click()
    expect(h.get_by_text("cannot match, meet or share contacts")).to_be_visible()
    h.get_by_label("Message").fill("Hello"); btn(h, "Send").click()
    expect(h.get_by_text("one of Koottu's AI companions")).to_be_visible()
    h.get_by_label("Message").fill("Can we meet?"); btn(h, "Send").click()
    expect(h.get_by_text("I cannot meet, visit or share contact details")).to_be_visible(); shot(h, "13-companion-chat"); step("companion chat replies and refuses meetings")

def pet_id(username):
    with Conn(DSN) as db: return db.q("select id from public.pets where username=$1", username)[0][0]

with tempfile.TemporaryDirectory() as media:
    srv = subprocess.Popen([sys.executable, str(ROOT / "dev" / "server.py")], env={**os.environ, "DATABASE_URL": DSN, "KOOTTU_MEDIA": media, "PORT": str(PORT), "PYTHONDONTWRITEBYTECODE": "1"},
                           stdout=subprocess.DEVNULL, stderr=open(SHOTS / "server.log", "w"))
    try:
        for _ in range(50):
            try: urllib.request.urlopen(BASE); break
            except Exception: time.sleep(0.2)
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            try: run(browser); more_flows(browser); stories_flow(browser); companions_flow(browser)
            except Exception:
                for i, c in enumerate(browser.contexts):
                    for p in c.pages: p.screenshot(path=str(SHOTS / f"fail-{i}.png"))
                print("page errors:", errors); raise
        assert not errors, errors
        print(f"\n{len(passed)} flows passed, no page errors. Screenshots: {SHOTS}")
    finally: srv.terminate()
