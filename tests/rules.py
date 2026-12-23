"""The database rules for friends and online play, tried against Google's own Firestore emulator (nothing leaves this machine).
Needs Java and the emulator:  npm i firebase-tools  &&  firebase setup:emulators:firestore
    python tests/rules.py [path to cloud-firestore-emulator-*.jar]"""
import base64, glob, json, os, subprocess, sys, time, urllib.request
JAR = ([a for a in sys.argv[1:] if a.endswith('.jar')] or sorted(glob.glob(os.path.expanduser("~/.cache/firebase/emulators/cloud-firestore-emulator-*.jar"))) or [None])[-1]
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
elo = lambda a, b, s: round(a + 32 * (s - 1 / (1 + 10 ** ((b - a) / 400))))


def main():
    side = lambda n, r=1000, m="": {"n": n, "r": r, "s": 0, "d": False, "m": m, "k": "", "e": 0}
    def new(who, n, code, r=1000, **x):
        o = {"game": "ft", "seed": 7, "live": True, "open": "", "to": "", "host": who, "guest": "", "pl": [who], "h": side(n, r), "g": {}, "f": False, "w": "", **x}; return commit(who, W("matches/" + code, o, None, ["h.p", "at", "st"], True))
    def join(who, n, code, host, r=1000, **x): return commit(who, W("matches/" + code, {"guest": who, "open": "", "pl": [host, who], "g": side(n, r), **x}, ["guest", "open", "pl", "g"], ["g.p", "st"]))
    def play(who, code, k, **x): return commit(who, W("matches/" + code, {k: x}, [f"{k}.{f}" for f in x], [k + ".p"]))
    def settle(who, code, w, a, b, ra, rb, wrong=None):
        A, B_ = get("online/" + a), get("online/" + b); s = {"h": 1.0, "g": 0.0, "t": .5}[w]
        up = lambda o, s, r: {"r": r, "w": o["w"] + (s == 1), "l": o["l"] + (s == 0), "t": o["t"] + (s == .5), "m": code}
        L = [W("matches/" + code, {"f": True, "w": w}, ["f", "w"]), W("online/" + a, up(A, s, ra if ra else elo(A["r"], B_["r"], s)), ["r", "w", "l", "t", "m"], ["at"]), W("online/" + b, up(B_, 1 - s, rb if rb else elo(B_["r"], A["r"], 1 - s)), ["r", "w", "l", "t", "m"], ["at"])]
        return commit(who, *[x for i, x in enumerate(L) if i != wrong])
    P = lambda u, n: W("profiles/" + u, {"username": n, "uname": n.lower(), "av": "", "pic": "", "picOk": False})
    commit("owner", *[P(u, n) for u, n in (("ua", "Ann"), ("ub", "Bob"), ("uc", "Cy"), ("ud", "Di"))])
    rec = lambda u, n, **x: commit(u, W("online/" + u, {"n": n, "r": 1000, "w": 0, "l": 0, "t": 0, "m": "", **x}, None, ["at"], True))
    # ---- the rating record
    no("a rating that starts high", rec("ua", "Ann", r=2000)); no("a record under another name", rec("ua", "Bob")); no("somebody else's record", commit("ub", W("online/ua", {"n": "Ann", "r": 1000, "w": 0, "l": 0, "t": 0, "m": ""}, None, ["at"], True)))
    for u, n in (("ua", "Ann"), ("ub", "Bob"), ("uc", "Cy")): yes("a new record", rec(u, n))
    no("giving yourself rating", commit("ua", W("online/ua", {"r": 1500}, ["r"], ["at"])))
    # ---- friends
    F = lambda who, a, b, ok=True, **x: commit(who, W(f"friends/{a}_{b}", {"members": [a, b], "from": who, "ok": False, "no": False, **x}, None, ["at"], True), ok=ok)
    no("a request already accepted", F("ua", "ua", "ub", **{"ok": True}) if False else commit("ua", W("friends/ua_ub", {"members": ["ua", "ub"], "from": "ua", "ok": True, "no": False}, None, ["at"], True)))
    no("a request in someone's name", commit("uc", W("friends/ua_ub", {"members": ["ua", "ub"], "from": "ua", "ok": False, "no": False}, None, ["at"], True))); no("unverified email", F("ua", "ua", "ub", ok=False)); no("a friend who does not exist", F("ua", "ua", "zz"))
    yes("a request", F("ua", "ua", "ub")); no("accepting your own request", commit("ua", W("friends/ua_ub", {"ok": True, "no": False}, ["ok", "no"])))
    no("a challenge before you are friends", new("ua", "Ann", "AAAAA2", to="ub", pl=["ua", "ub"]))
    no("a stranger reading it", call(ROOT + "/friends/ua_ub", None, "uc")); yes("your list", query("ub", "friends", "members", "ARRAY_CONTAINS", "ub")); no("someone else's list", query("uc", "friends", "members", "ARRAY_CONTAINS", "ub"))
    yes("saying yes", commit("ub", W("friends/ua_ub", {"ok": True, "no": False}, ["ok", "no"])))
    yes("another request", F("uc", "ua", "uc")); yes("turning it down", commit("ua", W("friends/ua_uc", {"ok": False, "no": True}, ["ok", "no"]))); no("clearing a no to ask again", commit("uc", D("friends/ua_uc"))); yes("the one who was asked clears it", commit("ua", D("friends/ua_uc")))
    # ---- making and joining games
    no("a bad code", new("ua", "Ann", "abc")); no("a game that does not exist", new("ua", "Ann", "AAAAA3", game="zz")); no("a head start", new("ua", "Ann", "AAAAA3", h={**side("Ann"), "s": 50})); no("a false rating", new("ua", "Ann", "AAAAA3", 1400))
    no("no record yet", new("ud", "Di", "AAAAA3")); no("hosting for someone else", commit("uc", W("matches/AAAAA3", {"game": "ft", "seed": 1, "live": True, "open": "", "to": "", "host": "ua", "guest": "", "pl": ["ua"], "h": side("Ann"), "g": {}, "f": False, "w": ""}, None, ["h.p", "at", "st"], True)))
    yes("a challenge to a friend", new("ua", "Ann", "CHAAA2", to="ub", pl=["ua", "ub"], live=False)); no("a third person taking it", join("uc", "Cy", "CHAAA2", "ua")); yes("the friend takes it", join("ub", "Bob", "CHAAA2", "ua"))
    yes("an open game", new("ua", "Ann", "QMAAA2", open="ft")); yes("finding it", query("ub", "matches", "open", "EQUAL", "ft")); no("signed out", query(None, "matches", "open", "EQUAL", "ft")); no("joining your own", join("ua", "Ann", "QMAAA2", "ua")); yes("joining", join("ub", "Bob", "QMAAA2", "ua")); no("a third player", join("uc", "Cy", "QMAAA2", "ua"))
    yes("my games", query("ub", "matches", "pl", "ARRAY_CONTAINS", "ub"))
    # ---- playing
    yes("a score", play("ua", "QMAAA2", "h", s=30)); no("the other player's score", play("ua", "QMAAA2", "g", s=0, d=True)); no("a spectator", play("uc", "QMAAA2", "g", s=0)); no("too many points", play("ua", "QMAAA2", "h", s=900)); no("changing the seed", commit("ua", W("matches/QMAAA2", {"seed": 9}, ["seed"])))
    no("a result before the end", settle("ua", "QMAAA2", "h", "ua", "ub", 0, 0)); yes("done", play("ua", "QMAAA2", "h", s=60, d=True)); no("changing it afterwards", play("ua", "QMAAA2", "h", s=99, d=True)); no("taking it back", play("ua", "QMAAA2", "h", d=False)); yes("a reaction after", play("ua", "QMAAA2", "h", e=13))
    no("claiming a win while the other still plays", settle("ua", "QMAAA2", "h", "ua", "ub", 0, 0)); yes("they finish", play("ub", "QMAAA2", "g", s=80, d=True))
    no("the loser says they won", settle("ua", "QMAAA2", "h", "ua", "ub", 0, 0)); no("too much rating", settle("ub", "QMAAA2", "g", "ua", "ub", 0, 1100)); no("only your own rating", settle("ub", "QMAAA2", "g", "ua", "ub", 0, 0, wrong=1)); no("ratings without a result", settle("ub", "QMAAA2", "g", "ua", "ub", 0, 0, wrong=0)); no("a spectator settles it", settle("uc", "QMAAA2", "g", "ua", "ub", 0, 0))
    no("deleting a game you lost", commit("ua", D("matches/QMAAA2"))); yes("the result", settle("ub", "QMAAA2", "g", "ua", "ub", 0, 0)); no("the result twice", settle("ub", "QMAAA2", "g", "ua", "ub", 0, 0))
    a, b = get("online/ua"), get("online/ub"); assert (a["r"], a["l"], b["r"], b["w"]) == (984, 1, 1016, 1), (a, b)
    # ---- somebody leaves
    yes("a live game", new("ua", "Ann", "LVAAA2", 984)); yes("joined", join("ub", "Bob", "LVAAA2", "ua", 1016)); yes("I finish", play("ua", "LVAAA2", "h", s=10, d=True)); no("too soon to say they left", settle("ua", "LVAAA2", "h", "ua", "ub", 0, 0))
    old = lambda code, f, sec: commit("owner", {"update": {"name": NAME + "matches/" + code, "fields": {f.split(".")[0]: {"mapValue": {"fields": {f.split(".")[1]: {"timestampValue": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - sec))}}}} if "." in f else {"timestampValue": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - sec))}}}, "updateMask": {"fieldPaths": [f]}})
    yes("(two minutes pass)", old("LVAAA2", "g.p", 120)); no("the one who left claims it", settle("ub", "LVAAA2", "g", "ua", "ub", 0, 0)); yes("a win when they left", settle("ua", "LVAAA2", "h", "ua", "ub", 0, 0))
    r = lambda u: get("online/" + u)["r"]
    yes("give up", play("ub", "CHAAA2", "g", s=-1, d=True)); no("a challenge is open for 48 hours", settle("ua", "CHAAA2", "h", "ua", "ub", 0, 0)); yes("host plays", play("ua", "CHAAA2", "h", s=0, d=True)); yes("zero beats giving up", settle("ua", "CHAAA2", "h", "ua", "ub", 0, 0))
    yes("a tie game", new("ua", "Ann", "TYEAA2", r("ua"))); yes("joined", join("uc", "Cy", "TYEAA2", "ua")); yes("a", play("ua", "TYEAA2", "h", s=20, d=True)); yes("b", play("uc", "TYEAA2", "g", s=20, d=True)); yes("a tie", settle("uc", "TYEAA2", "t", "ua", "uc", 0, 0)); assert get("online/uc")["t"] == 1
    yes("a slow challenge", new("ua", "Ann", "SLAAA2", r("ua"), to="ub", pl=["ua", "ub"], live=False)); yes("joined", join("ub", "Bob", "SLAAA2", "ua", r("ub"))); yes("done", play("ua", "SLAAA2", "h", s=5, d=True)); yes("(minutes pass)", old("SLAAA2", "g.p", 900)); no("quiet is fine in a slow game", settle("ua", "SLAAA2", "h", "ua", "ub", 0, 0)); yes("(two days pass)", old("SLAAA2", "st", 200000)); yes("time is up", settle("ua", "SLAAA2", "h", "ua", "ub", 0, 0))
    # ---- clearing up
    yes("an open game", new("uc", "Cy", "SWAAA2", r("uc"), open="ft")); no("sweeping a fresh one", commit("ub", D("matches/SWAAA2"))); yes("(time passes)", old("SWAAA2", "h.p", 700)); yes("sweeping a dead one", commit("ub", D("matches/SWAAA2")))
    yes("deleting a finished game", commit("ua", D("matches/TYEAA2"))); yes("a game", new("ua", "Ann", "WPAAA2", r("ua"))); yes("joined", join("uc", "Cy", "WPAAA2", "ua", r("uc"))); no("dodging a game", commit("uc", D("matches/WPAAA2"))); yes("deleting the account", commit("uc", D("online/uc"), D("matches/WPAAA2")))
    # ---- every game with an online side, and the ones that are gone
    for i, g in enumerate(("pk", "so", "dr", "bb", "tr")):
        c = "GM" + "ABCDE"[i] + "AA2"; yes(f"an open {g} game", new("ua", "Ann", c, r("ua"), game=g, open=g)); yes("joined", join("ub", "Bob", c, "ua", r("ub"))); yes("a pitch and an answer", commit("ua", W("matches/" + c, {"h": {"m": "3|FB,0.120,0.700", "k": "2|h,98.2,24,-12.5,0.812,0.010"}}, ["h.m", "h.k"], ["h.p"])))
    for g in ("hr", "fg"): no(f"{g} is gone", new("ua", "Ann", "GZAAA2", r("ua"), game=g, open=g))
    # ---- a boxing match, the looks members own, and best scores: no points anywhere
    yes("an open boxing match", new("ua", "Ann", "BXAAA2", r("ua"), game="bx")); yes("joined", join("ub", "Bob", "BXAAA2", "ua", r("ub"))); yes("a boxing score", play("ua", "BXAAA2", "h", s=60, m="0101"))
    w0 = {"pts": 0, "earned": 0, "wk": 1, "wkPts": 0, "last": {}, "items": [], "eq": {}, "uname": "Ann", "game": "", "buy": ""}
    no("a new wallet", commit("ua", W("wallets/ua", w0, None, ["updated"], True))); commit("owner", W("wallets/ua", w0))
    no("giving yourself points", commit("ua", W("wallets/ua", {"pts": 50}, ["pts"], ["updated"]))); no("giving yourself a frame", commit("ua", W("wallets/ua", {"items": ["fr_goat_60000"]}, ["items"], ["updated"]))); no("a weekly score", commit("ua", W("weeks/2960/pts/ua", {"pts": 5, "uname": "Ann"})))
    no("wearing what you do not own", commit("ua", W("wallets/ua", {"eq": {"fr": "fr_goat_60000"}}, ["eq"], ["updated"])))
    commit("owner", W("wallets/ua", {"items": ["fr_tape_500"]}, ["items"])); yes("wearing what you do own", commit("ua", W("wallets/ua", {"eq": {"fr": "fr_tape_500"}}, ["eq"], ["updated"]))); yes("taking it off", commit("ua", W("wallets/ua", {"eq": {}}, ["eq"], ["updated"])))
    best = lambda who, g, sc, n: commit(who, W(f"best/{g}/s/ua", {"score": sc, "uname": n}, None, ["at"]))
    yes("a best score", best("ua", "tr", 60, "Ann")); no("another straight away", best("ua", "tr", 70, "Ann")); yes("(a minute passes)", commit("owner", {"update": {"name": NAME + "best/tr/s/ua", "fields": {"at": {"timestampValue": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - 60))}}}, "updateMask": {"fieldPaths": ["at"]}}))
    no("a lower one", best("ua", "tr", 50, "Ann")); no("more than there is", best("ua", "tr", 101, "Ann")); no("somebody else's", best("ub", "tr", 80, "Ann")); no("under another name", best("ua", "tr", 80, "Bob")); yes("a better one", best("ua", "tr", 80, "Ann")); no("a sports game", best("ua", "bx", 80, "Ann")); no("no such game", best("ua", "zz", 8, "Ann")); yes("deleting it", commit("ua", D("best/tr/s/ua")))
    print("rules OK" if not BAD else f"{len(BAD)} WRONG: {BAD}"); return bool(BAD)


if __name__ == "__main__":
    srv = subprocess.Popen(["java", "-jar", JAR, "--host", "127.0.0.1", "--port", str(PORT), "--rules", RULES], stdout=open("/tmp/bfs_rules.log", "w"), stderr=subprocess.STDOUT)
    try:
        for _ in range(60):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/", timeout=2); break
            except Exception: time.sleep(.5)
        sys.exit(main())
    finally: srv.terminate()
