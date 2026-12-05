"""LOCAL DEVELOPMENT ONLY. Imitates the parts of Supabase's HTTP API that Koottu uses and serves dist/.
In production, Supabase does this job. Do not expose this server to the internet."""
import io, json, os, re, secrets, sys, time, uuid, hashlib, hmac, pathlib
import jwt
from flask import Flask, request, jsonify, send_from_directory, Response
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from pg import Conn, DBError

ROOT = pathlib.Path(__file__).resolve().parent.parent
DSN = os.environ.get("DATABASE_URL", "host=/tmp/koottu-pg port=54329 user=postgres dbname=koottu")
MEDIA = pathlib.Path(os.environ.get("KOOTTU_MEDIA", "/tmp/koottu-media"))
SECRET = secrets.token_hex(32)
REFRESH = {}
app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024

def err(msg, status=400, code=""): return jsonify(message=msg, msg=msg, code=code), status

def uid():
    h = request.headers.get("Authorization", "")
    try: return jwt.decode(h.removeprefix("Bearer "), SECRET, algorithms=["HS256"], audience="authenticated")["sub"]
    except Exception: return None

def session(user_id, email):
    token = jwt.encode({"sub": user_id, "email": email, "aud": "authenticated", "exp": int(time.time()) + 3600}, SECRET, algorithm="HS256")
    rt = secrets.token_urlsafe(32); REFRESH[rt] = (user_id, email)
    return jsonify(access_token=token, refresh_token=rt, expires_in=3600, user={"id": user_id, "email": email})

def pw_hash(pw, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + ":" + hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1).hex()

@app.post("/auth/v1/signup")
def signup():
    b = request.get_json(force=True); email = str(b.get("email", "")).strip().lower(); pw = str(b.get("password", ""))
    if not re.match(r"^\S+@\S+\.\S+$", email): return err("Enter a valid email address")
    if len(pw) < 8: return err("Password should be at least 8 characters")
    with Conn(DSN) as db:
        try: row = db.q("insert into auth.users(email,password_hash) values($1,$2) returning id", email, pw_hash(pw))
        except DBError as e: return err("User already registered" if e.code == "23505" else e.message, 400, e.code)
    return session(row[0][0], email)

@app.post("/auth/v1/token")
def token():
    b = request.get_json(force=True)
    if request.args.get("grant_type") == "refresh_token":
        s = REFRESH.pop(b.get("refresh_token"), None)
        return session(*s) if s else err("Session expired", 401)
    with Conn(DSN) as db: row = db.q("select id,password_hash,email from auth.users where email=$1", str(b.get("email", "")).strip().lower())
    if row and row[0][1] and hmac.compare_digest(pw_hash(str(b.get("password", "")), bytes.fromhex(row[0][1].split(":")[0])), row[0][1]):
        return session(row[0][0], row[0][2])
    return err("Invalid login credentials")

@app.post("/auth/v1/recover")
def recover():
    print("DEV: password recovery requested; the local server sends no email.", flush=True); return jsonify({})

@app.post("/auth/v1/logout")
def logout():
    u = uid()
    for k in [k for k, v in REFRESH.items() if v[0] == u]: REFRESH.pop(k)
    return ("", 204)

@app.put("/auth/v1/user")
def update_user():
    u = uid()
    if not u: return err("Please log in", 401)
    pw = str(request.get_json(force=True).get("password", ""))
    if len(pw) < 8: return err("Password should be at least 8 characters")
    with Conn(DSN) as db: db.q("update auth.users set password_hash=$1 where id=$2", pw_hash(pw), u)
    return jsonify(id=u)

def as_user(db, u):
    db.q("begin"); db.q("select set_config('request.jwt.claim.sub',$1,true)", u or "")
    db.q("set local role " + ("authenticated" if u else "anon"))

@app.post("/rest/v1/rpc/<name>")
def rpc(name):
    args = request.get_json(silent=True) or {}
    if not re.fullmatch(r"[a-z_]+", name) or not all(re.fullmatch(r"p_[a-z_]+", k) for k in args): return err("Not found", 404)
    with Conn(DSN) as db:
        meta = db.q("select prorettype='void'::regtype from pg_proc where proname=$1 and pronamespace='public'::regnamespace", name)
        if not meta: return err("Not found", 404)
        vals = [None if v is None else json.dumps(v) if isinstance(v, (dict, list, bool)) else v for v in args.values()]
        call = f"public.{name}(" + ",".join(f"{k} => ${i+1}" for i, k in enumerate(args)) + ")"
        try:
            as_user(db, uid())
            row = db.q(f"select {call}" if meta[0][0] == "t" else f"select to_jsonb({call})", *vals)
            db.q("commit")
        except DBError as e:
            return err(e.message, {"28000": 401, "42501": 403}.get(e.code, 400), e.code)
    out = None if meta[0][0] == "t" or row[0][0] is None else row[0][0]
    return Response(out or "null", mimetype="application/json")

def safe_name(p): return bool(re.fullmatch(r"[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg", p))

@app.post("/storage/v1/object/media/<path:path>")
def upload(path):
    u = uid()
    if not u or not safe_name(path): return err("Not allowed", 403)
    data = request.get_data()
    if len(data) > 5 * 1024 * 1024: return err("Photo is too large", 413)
    try:
        img = Image.open(io.BytesIO(data)); assert img.format == "JPEG"; img.verify()
    except Exception: return err("Only JPEG photos are accepted")
    with Conn(DSN) as db:
        try:
            as_user(db, u); db.q("insert into storage.objects(bucket_id,name,owner) values('media',$1,$2)", path, u); db.q("commit")
        except DBError: return err("Not allowed", 403)
    f = MEDIA / path; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(data)
    return jsonify(Key="media/" + path)

@app.get("/storage/v1/object/authenticated/media/<path:path>")
def download(path):
    u = uid()
    if not u or not safe_name(path): return err("Not found", 404)
    with Conn(DSN) as db:
        as_user(db, u); ok = db.q("select 1 from storage.objects where bucket_id='media' and name=$1", path); db.q("commit")
    return send_from_directory(MEDIA, path) if ok else err("Not found", 404)

@app.delete("/storage/v1/object/media")
def remove():
    u = uid()
    if not u: return err("Please log in", 401)
    for p in (request.get_json(force=True).get("prefixes") or [])[:1000]:
        if not safe_name(p): continue
        with Conn(DSN) as db:
            as_user(db, u); gone = db.q("delete from storage.objects where bucket_id='media' and name=$1 returning 1", p); db.q("commit")
        if gone: (MEDIA / p).unlink(missing_ok=True)
    return jsonify([])

@app.get("/config.js")
def config():
    return Response('window.KOOTTU_CONFIG={url:location.origin,anonKey:"local-dev",google:false,local:true};', mimetype="text/javascript")

@app.get("/")
@app.get("/<path:p>")
def static_files(p="index.html"): return send_from_directory(ROOT / "dist", p)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 8787)), threaded=True)
