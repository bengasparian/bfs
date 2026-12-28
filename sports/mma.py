"""BFS MMA: UFC fighter ratings, division rankings, upcoming cards with BFS win chances, recent results.

Data: ESPN's public UFC scoreboards (every event since 2010, one request per year; finished years are cached), and ESPN's fighter
pages (birthday, reach, height) and betting lines for the fights coming up.
Rating: an Elo rating for every fighter, built bout by bout in date order (a fighter's first UFC bout starts at 1500):
    expected = 1 / (1 + 10^(-(R_a - R_b) / 400))
    R_a += K * m * (result - expected),  m = finish bonus for a KO/TKO or submission win (judges' decisions m = 1),
    K is larger for a fighter's first few UFC bouts.
Win chance: 1 / (1 + e^-z). Without a betting line z adds up the rating gap, UFC experience, recent stoppage losses, last three results,
time off, a first UFC bout, age (and years past 33), reach and height. With a line z starts from the line's own chance and adds age, the
one thing that made the line better in testing. research/ufc_bt.py fits both and tests them on ten years of fights, each year predicted from
earlier ones only (sports/ufc_model.json); a Strong Pick is a fight where BFS gives somebody MODEL["strong"] or more.
    python -m sports.mma
"""
import os, json, math, re, time, datetime
import numpy as np
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
CACHE = os.environ.get("BFS_CACHE", ".cache/sdv")
FIRST = 2010
URL = S.SITE + "mma/{lg}/scoreboard?dates={y}&limit=1000"
CORE = "https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/"
F_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ufc_model.json"); MODEL = json.load(open(F_)) if os.path.exists(F_) else {}


def parse_year(d):
    bouts, events = [], []
    for e in d.get("events", []) or []:
        ev = {"id": str(e.get("id")), "name": e.get("name"), "date": e.get("date"), "done": bool(((e.get("status") or {}).get("type") or {}).get("completed")),
              "venue": ((e.get("venues") or [{}])[0] or {}).get("fullName"), "city": (((e.get("venues") or [{}])[0] or {}).get("address") or {}).get("city")}
        events.append(ev)
        for k, c in enumerate(e.get("competitions", []) or []):
            cs = c.get("competitors") or []
            if len(cs) != 2: continue
            st = (c.get("status") or {}); ty = st.get("type") or {}
            def F(x):
                a = x.get("athlete") or {}
                rec = next((r.get("summary") for r in (x.get("records") or []) if r.get("type") == "total"), None)
                judged = any((ls.get("linescores") or []) for ls in (x.get("linescores") or []))
                return {"id": str(x.get("id")), "n": a.get("displayName") or a.get("fullName"), "rec": rec, "w": x.get("winner"),
                        "flag": (a.get("flag") or {}).get("href"), "country": (a.get("flag") or {}).get("alt"), "judged": judged}
            a, b = F(cs[0]), F(cs[1])
            done = bool(ty.get("completed"))
            res = None
            if done:
                if a["w"] and not b["w"]: res = 1.0
                elif b["w"] and not a["w"]: res = 0.0
                else: res = 0.5 if any("draw" in str(v).lower() for v in (ty.get("detail"), ty.get("description"))) else None   # no contest: not rated
            method = None
            if res in (0.0, 1.0):
                method = "DEC" if (a["judged"] or b["judged"]) else "FIN"
            bouts.append({"eid": ev["id"], "cid": str(c.get("id")), "ev": ev["name"], "date": c.get("date") or e.get("date"), "k": k, "wc": (c.get("type") or {}).get("abbreviation"),
                          "rounds": ((c.get("format") or {}).get("regulation") or {}).get("periods"), "rnd": st.get("period"), "clock": st.get("displayClock"),
                          "done": done, "res": res, "method": method, "a": a, "b": b})
    return events, bouts


def fetch(lg="ufc"):
    os.makedirs(CACHE, exist_ok=True)
    this = datetime.date.today().year
    E, B = [], []
    for y in range(FIRST, this + 2):
        f = os.path.join(CACHE, f"mma_{lg}_{y}.json")
        d = None
        if y < this and os.path.exists(f):
            d = json.load(open(f))
        elif not S.OFFLINE:
            try:
                d = S.get_json(URL.format(lg=lg, y=y), timeout=90)
                if y < this: json.dump(d, open(f, "w"))
            except Exception as e:
                S.STATS["fail"].append(f"mma {y}: {e}")
                if os.path.exists(f): d = json.load(open(f))
        elif os.path.exists(f):
            d = json.load(open(f))
        if d:
            ev, bo = parse_year(d); E += ev; B += bo
    B.sort(key=lambda x: (x["date"] or "", x["eid"], x["k"]))
    seen = set(); out = []
    for b in B:
        key = (b["eid"], b["a"]["id"], b["b"]["id"])
        if key in seen: continue
        seen.add(key); out.append(b)
    return E, out


def day(d): return datetime.date.fromisoformat(d[:10])


def walk(bouts, bio, K, fin, newk):
    """bouts in date order -> (what was known before each one, ratings, UFC bouts, rating history). A row holds a minus b for every number"""
    R, N, H, L, rows = {}, {}, {}, {}, []
    for b in bouts:
        a, c = b["a"]["id"], b["b"]["id"]; d = day(b["date"]); ra, rc = R.get(a, 1500.0), R.get(c, 1500.0); na, nc = N.get(a, 0), N.get(c, 0)
        def one(f, n):
            h = L.get(f, [])[-3:]; x = bio.get(f) or {}; age = (d - day(x["dob"])).days / 365.25 if x.get("dob") else None
            return {"exp": math.log1p(n), "ko": sum(1 for _, w, stop in h if w == 0 and stop), "w3": sum(w for _, w, _ in h) / len(h) - .5 if h else 0, "off": min((d - h[-1][0]).days, 900) / 365 if h else .6, "new": float(n == 0)}, age, x
        (fa, ga, xa), (fc, gc, xc) = one(a, na), one(c, nc); r = {"elo": (ra - rc) / 100, **{k: fa[k] - fc[k] for k in fa}}
        r["age"] = max(-15., min(15., gc - ga)) if ga and gc else 0.0; r["old"] = max(0, gc - 33) - max(0, ga - 33) if ga and gc else 0.0      # younger is better, and more so past 33
        for k in ("reach", "ht"): r[k] = max(-4., min(4., (xa[k] - xc[k]) / 5)) if xa.get(k) and xc.get(k) else 0.0
        rows.append(r)
        if not b["done"] or b["res"] is None: continue
        e = 1 / (1 + 10 ** (-(ra - rc) / 400)); stop = b["method"] == "FIN"; m = fin if stop else 1.0
        R[a] = ra + K * (1 + newk / (1 + na)) * m * (b["res"] - e); R[c] = rc - K * (1 + newk / (1 + nc)) * m * (b["res"] - e); N[a] = na + 1; N[c] = nc + 1
        for f, w in ((a, b["res"]), (c, 1 - b["res"])): H.setdefault(f, []).append((b["date"][:10], round(R[f], 1))); L.setdefault(f, []).append((d, w, stop))
    return rows, R, N, H


def chance(r, line=None):
    """line: the betting line's own chance for fighter a, the bookmaker's cut taken out"""
    W = MODEL["line"] if line else MODEL["own"]; z = sum(w * r[k] for k, w in W.items() if k != "lm") + (W["lm"] * math.log(line / (1 - line)) if line else 0)
    return 1 / (1 + math.exp(-z))


def devig(a, b):
    """American odds on both fighters -> fighter a's chance"""
    p = lambda o: -o / (100 - o) if o < 0 else 100 / (o + 100); return p(a) / (p(a) + p(b))


def moneylines(x):
    """{fighter id: American odds} from one of ESPN's betting entries"""
    o = {}
    for v in x.values() if isinstance(x, dict) else []:
        if not isinstance(v, dict): continue
        m = v.get("moneyLine"); i = re.search(r"athletes/(\d+)", str((v.get("athlete") or {}).get("$ref") or "")); i = i.group(1) if i else str((v.get("athlete") or {}).get("id") or "")
        if i and isinstance(m, (int, float)) and abs(m) >= 100: o[i] = float(m)
    return o


def lines(up):
    """the first full betting line ESPN lists for each coming fight"""
    out = {}
    for b in up:
        try:
            for x in S.get_json(f"{CORE}events/{b['eid']}/competitions/{b['cid']}/odds", timeout=20).get("items") or []:
                m = moneylines(x); a, c = b["a"]["id"], b["b"]["id"]
                if a in m and c in m: out[b["eid"], a, c] = devig(m[a], m[c]); break
        except Exception: continue                                               # no line yet
    return out


def bios(ids, bio):
    """birthday, reach and height (cm) of the fighters on the coming cards, asked for once"""
    for i in ids:
        if (bio.get(i) or {}).get("dob"): continue
        try:
            d = S.get_json(f"{CORE}athletes/{i}", timeout=20); n = lambda k: round(float(d[k]) * 2.54, 1) if d.get(k) else None
            bio[i] = {k: v for k, v in (("dob", str(d.get("dateOfBirth") or "")[:10] or None), ("reach", n("reach")), ("ht", n("height"))) if v}
        except Exception as e: S.STATS["fail"].append(f"fighter {i}: {e}")


def scores(p, y):
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6); y = np.asarray(y, float)
    return {"logloss": round(float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))), 4), "picked": round(float(np.mean((p > .5) == (y == 1))), 4), "bouts": int(len(y))}


def build():
    t0 = time.time()
    E, B = fetch("ufc")
    if not B: raise RuntimeError("no UFC data")
    now = datetime.datetime.now(datetime.timezone.utc); path = os.path.join(OUT, "mma.json"); was = json.load(open(path)) if os.path.exists(path) else {}
    bio = {i: {k: x[k] for k in ("dob", "reach", "ht") if x.get(k)} for i, x in (was.get("fighters") or {}).items()}; key = lambda b: f"{b['eid']}|{b['a']['id']}|{b['b']['id']}"
    done = [b for b in B if b["done"]]; soon = [b for b in B if not b["done"] and (b["date"] or "") >= (now - datetime.timedelta(days=1)).isoformat()]; near = [b for b in soon if b["date"] < (now + datetime.timedelta(days=45)).isoformat()]
    if not S.OFFLINE: bios(sorted({x["id"] for b in near for x in (b["a"], b["b"])}), bio)
    LN = {} if S.OFFLINE else lines(near); X, R, N, H = walk(done + soon, bio, MODEL["K"], MODEL["fin"], MODEL["newk"])
    # the chance BFS gave before a fight is kept: afterwards only a fight BFS never saw coming is worked out from what was known then
    log = {k: v for k, v in (was.get("log") or {}).items()}; pre = {}
    for b, x in zip(done + soon, X):
        ln = LN.get((b["eid"], b["a"]["id"], b["b"]["id"])); k = key(b)
        if b["done"] and k in log: pre[k] = log[k]
        elif not b["done"] and not ln and (log.get(k) or [0, 0])[1]: pre[k] = log[k]                    # the line was there on an earlier run
        else: pre[k] = [round(min(max(chance(x, ln), .001), .999), 3), int(bool(ln))]
    log = {key(b): pre[key(b)] for b in done + soon if (b["date"] or "")[:4] >= str(now.year)}
    # fighters: latest name, record, division, last bout, streak
    F = {}
    for i, b in enumerate(done):
        for side, oth in (("a", "b"), ("b", "a")):
            f = b[side]; d = F.setdefault(f["id"], {"id": f["id"], "w": 0, "l": 0, "res": []})
            d.update({"n": f["n"], "rec": f["rec"] or d.get("rec"), "flag": f["flag"], "country": f["country"], "wc": b["wc"] or d.get("wc"), "last": b["date"][:10]})
            if b["res"] in (0.0, 1.0):
                won = (b["res"] == 1.0) == (side == "a")
                d["w" if won else "l"] += 1; d["res"].append("W" if won else "L")
    act_cut = (now - datetime.timedelta(days=730)).date().isoformat()
    for fid, d in F.items():
        d["elo"] = round(R.get(fid, 1500.0), 1); d["n_ufc"] = N.get(fid, 0)
        r = d.pop("res"); k = 0
        while k < len(r) and r[-1 - k] == r[-1]: k += 1
        d["strk"] = f"{r[-1]}{k}" if r else ""
        d["hist"] = H.get(fid, [])[-12:]
        d["active"] = d["last"] >= act_cut and d["n_ufc"] >= 2
    div = {}
    for d in F.values():
        if d["active"] and d.get("wc") and "catch" not in d["wc"].lower(): div.setdefault(d["wc"], []).append(d)
    divisions = {wc: [x["id"] for x in sorted(v, key=lambda x: -x["elo"])[:15]] for wc, v in div.items() if len(v) >= 6}
    p4p = [d["id"] for d in sorted((d for d in F.values() if d["active"] and d["n_ufc"] >= 4), key=lambda x: -x["elo"])[:25]]
    keep = set(p4p) | {i for v in divisions.values() for i in v}
    # events: upcoming (with BFS odds) and recent (with the odds BFS gave before each bout)
    evs = {}
    for b in B:
        evs.setdefault(b["eid"], {"id": b["eid"], "name": b["ev"], "date": b["date"], "bouts": []})
        e = evs[b["eid"]]; e["date"] = min(e["date"] or b["date"], b["date"] or e["date"])
        p, ln = pre.get(key(b)) or (None, 0)
        e["bouts"].append({"a": b["a"]["id"], "b": b["b"]["id"], "wc": b["wc"], "p": p, **({"ln": 1} if ln else {}), **({"strong": 1} if p is not None and max(p, 1 - p) >= MODEL["strong"] else {}), "res": b["res"], "m": b["method"],
                           "rnd": b["rnd"] if b["done"] else None, "clock": b["clock"] if b["done"] else None, "rounds": b["rounds"], "done": b["done"]})
        for side in ("a", "b"):
            f = b[side]; keep.add(f["id"])
            if f["id"] not in F: F[f["id"]] = {"id": f["id"], "n": f["n"], "rec": f["rec"], "flag": f["flag"], "country": f["country"], "wc": b["wc"], "elo": 1500.0, "n_ufc": 0, "w": 0, "l": 0, "strk": "", "hist": [], "active": True}
            elif f.get("rec") and not b["done"]: F[f["id"]]["rec"] = f["rec"]
    meta = {e["id"]: e for e in E}
    for e in evs.values():
        m = meta.get(e["id"], {}); e["venue"] = m.get("venue"); e["city"] = m.get("city"); e["done"] = all(x["done"] for x in e["bouts"])
        e["bouts"].reverse()     # ESPN lists the prelims first; the main event goes on top
    up = sorted([e for e in evs.values() if not e["done"] and (e["date"] or "") >= (now - datetime.timedelta(days=1)).isoformat()], key=lambda e: e["date"])[:6]
    recent = sorted([e for e in evs.values() if e["done"]], key=lambda e: e["date"])[-6:][::-1]
    used = {x for e in up + recent for b in e["bouts"] for x in (b["a"], b["b"])} | keep
    yr = str(now.year)
    this = [b for b in done if (b["date"] or "")[:4] == yr and b["res"] in (0.0, 1.0)]
    py = [pre[key(b)][0] for b in this]; yy = [b["res"] for b in this]
    out = {"sport": "mma", "label": "UFC", "at": now.isoformat(timespec="minutes"), "model": {k: MODEL[k] for k in ("K", "fin", "newk", "strong", "test")}, "log": log,
           "year": {"year": now.year, **(scores(py, yy) if this else {})},
           "fighters": {i: F[i] for i in used if i in F}, "divisions": divisions, "p4p": p4p, "upcoming": up, "recent": recent,
           "src": {"bouts": len(done), "fail": S.STATS["fail"][-3:]}}
    for i, x in out["fighters"].items(): x.update(bio.get(i) or {})
    os.makedirs(OUT, exist_ok=True); S.dump(out, path)
    print(f"mma: {len(done)} finished UFC bouts, {len(F)} fighters, {len(divisions)} divisions, {len(up)} upcoming events; "
          f"{len(LN)} betting lines, {sum(1 for x in bio.values() if x.get('dob'))} birthdays [{time.time()-t0:.1f}s]", flush=True)
    return out


if __name__ == "__main__":
    build()
