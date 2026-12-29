"""The database rules, tried against Google's own Firestore emulator (nothing leaves this machine).
Needs Java and the emulator:  npm i firebase-tools  &&  firebase setup:emulators:firestore
    python tests/rules.py [path to cloud-firestore-emulator-*.jar]"""
import base64, glob, json, os, subprocess, sys, time, urllib.request
JAR = ([a for a in sys.argv[1:] if a.endswith('.jar')] or sorted(glob.glob(os.path.expanduser("~/.cache/firebase/emulators/cloud-firestore-emulator-*.jar"))) or [None])[-1]
if not JAR: print('SKIPPED: Google\'s Firestore emulator is not on this computer (see the first lines of this file), so the rules were not tried'); sys.exit(0)
PORT = 8793; ROOT = f"http://127.0.0.1:{PORT}/v1/projects/bfs/databases/(default)/documents"; NAME = "projects/bfs/databases/(default)/documents/"
HERE = os.path.dirname(os.path.abspath(__file__)); RULES = os.path.join(HERE, "..", "firestore.rules")


def tok(u, ok=True):
    b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("="); t = int(time.time())
    return b({"alg": "none"}) + "." + b({"sub": u, "user_id": u, "aud": "bfs", "iss": "https://securetoken.google.com/bfs", "iat": t, "exp": t + 3600, "email_verified": ok}) + "."


def call(url, body=None, who=None, method=None, ok=True):
    r = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json", **({"Authorization": "Bearer " + ("owner" if who == "owner" else tok(who, ok))} if who else {})}, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as f: return f.status, json.loads(f.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:400]


fv = lambda v: {"nullValue": None} if v is None else {"booleanValue": v} if isinstance(v, bool) else {"integerValue": str(v)} if isinstance(v, int) else {"doubleValue": v} if isinstance(v, float) else {"stringValue": v} if isinstance(v, str) else {"arrayValue": {"values": [fv(x) for x in v]}} if isinstance(v, list) else {"mapValue": {"fields": {k: fv(x) for k, x in v.items()}}}
un = lambda v: v["mapValue"].get("fields") and {k: un(x) for k, x in v["mapValue"]["fields"].items()} or {} if "mapValue" in v else [un(x) for x in v["arrayValue"].get("values", [])] if "arrayValue" in v else int(v["integerValue"]) if "integerValue" in v else next(iter(v.values()))
def W(path, o, mask=None, now=(), new=None):
    w = {"update": {"name": NAME + path, "fields": {k: fv(v) for k, v in o.items()}}}
    if mask is not None: w["updateMask"] = {"fieldPaths": mask}
    if now: w["updateTransforms"] = [{"fieldPath": f, "setToServerValue": "REQUEST_TIME"} for f in now]
    if new is not None: w["currentDocument"] = {"exists": not new}
    return w
D = lambda path: {"delete": NAME + path}
def commit(who, *w, ok=True): return call(ROOT + ":commit", {"writes": list(w)}, who, ok=ok)
def get(path, who="owner"): s, j = call(f"{ROOT}/{path}", None, who); return {k: un(v) for k, v in j.get("fields", {}).items()} if s == 200 else None
def query(who, coll, f, op, v): return call(ROOT + ":runQuery", {"structuredQuery": {"from": [{"collectionId": coll}], "where": {"fieldFilter": {"field": {"fieldPath": f}, "op": op, "value": fv(v)}}, "limit": 10}}, who)
BAD = []
def yes(what, r):
    if r[0] != 200: BAD.append(what); print("SHOULD PASS:", what, r)
def no(what, r):
    if r[0] == 200: BAD.append(what); print("SHOULD FAIL:", what)


def main():
    mine = {"users/ua": None, "profiles/ua": {"uname": "ann"}, "scores/ua": {"s": 1}, "wallets/ua": {"pts": 5}, "online/ua": {"r": 1000}, "weeks/2960/pts/ua": {"pts": 5}, "best/tr/s/ua": {"score": 9}, "daily/2026-12-01_ppr/scores/ua": {"s": 1},
            "picks/ua/p/nba_1": {"w": "h"}, "usernames/ann": {"uid": "ua"}, "posts/p1": {"uid": "ua"}, "follows/ua_ub": {"uid": "ua"}, "friends/ua_ub": {"members": ["ua", "ub"]}, "matches/m1": {"pl": ["ua", "ub"]}, "dms/ua_ub/msgs/m": {"uid": "ub"}, "dms/ua_ub": {"members": ["ua", "ub"]}}
    save = lambda who, d="x", **x: commit(who, W("users/ua", {"data": d, **x}, None, ["updated"]))
    yes("saving your own data", save("ua")); yes("reading it", call(f"{ROOT}/users/ua", None, "ua")); no("somebody else reads it", call(f"{ROOT}/users/ua", None, "ub")); no("a stranger reads it", call(f"{ROOT}/users/ua"))
    no("somebody else writes it", save("ub")); no("other fields", save("ua", admin=True)); no("a huge save", save("ua", "x" * 900001)); no("not text", save("ua", 5))
    for p, o in mine.items():
        if o: commit("owner", W(p, o))
    for p, o in mine.items():
        if not o: continue
        no("a new " + p.split("/")[0], commit("ua", W(p + "9", {**o, "uid": "ua"}, None, (), True))); no("changing " + p, commit("ua", W(p, {"x": 1}, ["x"])))
        no("a stranger deletes " + p, commit("uc", D(p))); no("a visitor reads " + p, call(f"{ROOT}/{p}")); no("a stranger reads " + p, call(f"{ROOT}/{p}", None, "uc"))
    for c, f, op in (("posts", "uid", "EQUAL"), ("follows", "uid", "EQUAL"), ("friends", "members", "ARRAY_CONTAINS"), ("matches", "pl", "ARRAY_CONTAINS"), ("dms", "members", "ARRAY_CONTAINS")):
        r = query("ua", c, f, op, "ua"); yes("listing your own " + c, r); ok = any("document" in x for x in r[1]) if r[0] == 200 else False
        if not ok: BAD.append(c); print("NOTHING LISTED:", c)
        no("listing somebody else's " + c, query("uc", c, f, op, "ua"))
    for p in mine: yes("deleting your own " + p, commit("ua", D(p)))
    print("rules OK" if not BAD else f"{len(BAD)} WRONG: {BAD}"); return bool(BAD)


if __name__ == "__main__":
    srv = subprocess.Popen(["java", "-jar", JAR, "--host", "127.0.0.1", "--port", str(PORT), "--rules", RULES], stdout=open("/tmp/bfs_rules.log", "w"), stderr=subprocess.STDOUT)
    try:
        for _ in range(60):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/", timeout=2); break
            except Exception: time.sleep(.5)
        sys.exit(main())
    finally: srv.terminate()
