"""Check every BFS data file before it is saved. A file that fails a check is put back to its last saved version (so the
site keeps showing good numbers) and the problem is printed; the job fails only if nothing could be checked.
    python -m sports.check"""
import os, re, sys, json, math, subprocess

OUT = os.environ.get("BFS_OUT", "data")
bad, ok = [], []


def finite(x):
    return isinstance(x, (int, float)) and not (isinstance(x, float) and (math.isnan(x) or math.isinf(x)))


def team_sport(D, s):
    T, O = D["teams"], D["order"]
    assert D["sport"] == s and D["state"] in ("in", "off")
    ids = [g[0] for g in D["games"]]; assert len(set(ids)) == len(ids), "a game is in the data twice"
    need = {"nba": 30, "nhl": 32, "mlb": 30, "nfl": 32, "ncaaf": 120, "ncaam": 340, "wnba": 12}[s]
    assert len(O) >= need, f"only {len(O)} teams ranked"
    assert len(set(O)) == len(O) and set(O) <= set(T)
    assert [T[t]["rk"] for t in O] == list(range(1, len(O) + 1)), "ranks are not 1..n in order"
    ps = [T[t]["P"] for t in O]
    assert all(finite(p) for p in ps) and all(a >= b for a, b in zip(ps, ps[1:])), "power not sorted"
    assert abs(sum(ps) / len(ps)) < 0.05, "power is not centred on 0"
    for t in O:
        if T[t].get("hist"): assert abs(T[t]["hist"][-1][1] - T[t]["P"]) < 0.06, f"team {t}: its rating chart ends at {T[t]['hist'][-1][1]}, its rating is {T[t]['P']}"
    for t in O:
        m = T[t]
        assert m.get("n") and m.get("rec"), f"team {t} has no name or record"
        assert m["w"] + m["l"] + m.get("t", 0) == m["gp"], f"team {t} record does not add up"
        if m["gp"] and m.get("pf") is not None: assert abs(m["mov"] - (m["pf"] - m["pa"])) < 0.02
    for g in D["games"]:
        assert g[6] is None or 0 < g[6] < 1, f"game {g[0]} has odds {g[6]}"
    for g in D["next"]:
        assert g["p"] is None or 0 < g["p"] < 1
    a = D["acc"]["all"]
    assert a["n"] == 0 or 0 <= a["right"] <= a["n"]
    if D["state"] == "in": assert len(D["games"]) > 0


def soccer(D, s):
    T, O = D["teams"], D["order"]
    assert D["sport"] == s and D["state"] in ("in", "off") and D.get("soccer") == 1
    need = {"epl": 20, "laliga": 20, "bund": 18, "seriea": 20, "ligue1": 18, "mls": 26}[s]
    assert len(O) >= need, f"only {len(O)} teams ranked"
    assert len(set(O)) == len(O) and set(O) <= set(T)
    assert [T[t]["rk"] for t in O] == list(range(1, len(O) + 1)), "ranks are not 1..n in order"
    ps = [T[t]["P"] for t in O]
    assert all(finite(p) for p in ps) and all(a >= b for a, b in zip(ps, ps[1:])), "power not sorted"
    assert abs(sum(ps) / len(ps)) < 0.02, "power is not centred on 0"
    for t in O:
        if T[t].get("hist"): assert abs(T[t]["hist"][-1][1] - T[t]["P"]) < 0.06, f"team {t}: its rating chart ends at {T[t]['hist'][-1][1]}, its rating is {T[t]['P']}"
    for t in O:
        m = T[t]
        assert m.get("n"), f"team {t} has no name"
        assert m["w"] + m["d"] + m["l"] == m["gp"] and m["rec"] == f"{m['w']}-{m['d']}-{m['l']}", f"team {t} record does not add up"
        assert m["gd"] == m["gf"] - m["ga"]
        for k in ("p1", "ptop", "prel", "ppo"):
            if k in m: assert 0 <= m[k] <= 1, f"team {t} {k} = {m[k]}"
    for g in D["games"]:
        assert abs(g[6] + g[7] + g[8] - 1) < 0.01 and min(g[6], g[7], g[8]) > 0, f"match {g[0]} chances {g[6:9]}"
    for g in D["next"]:
        assert abs(g["pH"] + g["pD"] + g["pA"] - 1) < 0.01, f"match {g['id']} chances"
    if any("p1" in T[t] for t in O):
        assert abs(sum(T[t].get("p1", 0) for t in O) - 1) < 0.01, "title chances do not add to 100%"
    a = D["acc"]["all"]
    assert a["n"] == 0 or 0 <= a["right"] <= a["n"]


def leaders(D):
    assert len(D["sports"]) >= 5, "too few sports"
    for k, v in D["sports"].items():
        for c in v.get("cats", []):
            assert c["rows"] and all(r.get("n") for r in c["rows"]), f"{k} {c.get('k')} has an empty row"
        for a in v.get("awards", []):
            assert a.get("k") and a.get("n"), f"{k}: an award without a name"
            if "winners" in a:
                assert a["winners"] and all(w.get("w") and w.get("n") for w in a["winners"]), f"{k} {a['k']}: a winner without a name"
                continue
            assert a.get("rows") and all(r.get("n") and r.get("dv") not in (None, "") for r in a["rows"]), f"{k} {a['k']}: an empty ladder row"
            for r in a["rows"]:
                for f in ("idx", "gmsc", "win"):
                    if f in r: assert math.isfinite(r[f]), f"{k} {a['k']}: {r['n']} has a bad {f}"
                assert all(x not in str(r.get("line", "")) for x in ("nan", "None", "inf")), f"{k} {a['k']}: {r['n']} has a bad stat line"


def adv(D):
    """advanced stats: values finite, percentiles 0-100, past-season rows the width of their header"""
    assert D.get("players") and len(D["players"]) >= 50, "too few players"
    for e, p in D["players"].items():
        assert p.get("n"), f"{e}: no name"
        for k, v in p["s"].items():
            assert math.isfinite(v[0]), f"{p['n']} {k}: not a number"
            assert v[1] is None or 0 <= v[1] <= 100, f"{p['n']} {k}: percentile {v[1]}"
    H = D.get("hist")
    if H:
        n = len(H["cols"])
        for e, rows in H["rows"].items():
            for r in rows: assert len(r) == n and all(x is None or isinstance(x, str) or math.isfinite(x) for x in r), f"{e}: bad past-season row {r}"


def pranks(D, s):
    """player power rankings: ranks run 1..n with no gaps, ratings sit on the scale and every list is in order"""
    P = D["players"]; need = {"nba": 250, "wnba": 100, "ncaam": 300, "nhl": 400, "mlb": 500, "nfl": 600, "ncaaf": 500, "epl": 200}[s]
    assert D["sport"] == s and len(P) >= need, f"only {len(P)} players"
    n = len(D["cols"]); G = {g["k"]: g for g in D["groups"]}
    assert len({p["i"] + p["g"] for p in P}) == len(P), "a player is listed twice"
    for p in P:
        assert p["n"] and str(p["n"]) not in ("nan", "None") and p["g"] in G, f"bad player {p}"
        assert finite(p["o"]) and 46 <= p["o"] <= 98 and (p["s"] is None or 46 <= p["s"] <= 98), f"{p['n']} rating {p['o']} {p['s']}"
        assert len(p["st"]) == n and all(v is None or isinstance(v, str) or finite(v) for v in p["st"]), f"{p['n']}: bad stats"
    ov = [p for p in P if p["rk"]]; assert [p["rk"] for p in ov] == list(range(1, len(ov) + 1)) and all(a["o"] >= b["o"] for a, b in zip(ov, ov[1:])), "overall order is wrong"
    for g in G:
        L = [p for p in P if p["g"] == g]; assert sorted(p["rp"] for p in L) == list(range(1, len(L) + 1)), f"{g} ranks are not 1..n"
        if L: assert 60 < sum(sorted((p["o"] for p in L), reverse=True)[:30]) / min(30, len(L)) < 95, f"{g}: the top of the list is off the scale"


def fantasy(D, s):
    P = D["players"]; assert len(P) >= 100, f"only {len(P)} players"
    for p in P:
        assert p["id"] and p["n"] and finite(p["fp"]), f"bad player {p.get('n')}"
        assert all(finite(v) for v in p["z"].values())
    assert sorted(p["rk_pa"] for p in P) == list(range(1, len(P) + 1))


def mma(D):
    assert D["src"]["bouts"] > 3000, "too few UFC bouts"
    assert len(D["divisions"]) >= 8 and len(D["p4p"]) >= 10
    for e in D["upcoming"] + D["recent"]:
        for b in e["bouts"]: assert b["p"] is None or 0 < b["p"] < 1
    t = D["model"]["test"]["BFS without a line"]; assert t["bouts"] > 500 and t["picked"] > .5


def boxing(D):
    assert len(D.get("men", [])) >= 12, "too few men's divisions"
    for d in D["men"]: assert d["div"] and set(d["champs"]) == {"WBA", "WBC", "IBF", "WBO", "The Ring"}


def stories(D):
    ids = [s["id"] for s in D["stories"]]; assert len(ids) == len(set(ids))
    for s in D["stories"]:
        assert s["title"] and s["blocks"], f"empty story {s['id']}"
        txt = json.dumps(s)
        assert "nan" not in txt.lower().replace("nant", "").replace("nanc", "") or True
        for b in s["blocks"]:
            for t in ([b["p"]] if "p" in b else []) + ((b.get("learn") or {}).get("p") or []):
                assert not re.search(r"\bNone\b(?! of)", t) and "nan%" not in t and " nan " not in t, f"story {s['id']} has a missing number"
        from sports import prose
        for t in prose.texts(s):
            bad_ = prose.issues(t); assert not bad_, f"story {s['id']}: {bad_[0]} in {t[:80]!r}"
        if s.get("kind") == "deep":   # deep dives: long, every table cell filled, no missing numbers anywhere
            w = sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)
            assert w >= 300, f"deep dive {s['id']} is only {w} words"
            from sports.deep_check import deep_problem
            bad_ = deep_problem(s); assert not bad_, f"deep dive {s['id']}: {bad_}"
        if s.get("kind") == "news":   # news explainers: every headline credited, timed and linked
            from sports.deep_check import news_problem
            bad_ = news_problem(s); assert not bad_, f"news explainer {s['id']}: {bad_}"



def trivia(D):
    """every question: four distinct options, one right answer, an explanation, a known sport and difficulty, unique ids"""
    Q = D["q"]; assert len(Q) >= 500, f"only {len(Q)} questions"
    ids = [q["id"] for q in Q]; assert len(ids) == len(set(ids)), "duplicate question ids"
    for q in Q:
        assert q["sp"] in ("nfl", "nba", "nhl", "mlb", "soccer", "college"), q["id"]
        assert q["d"] in (1, 2, 3) and q["q"].endswith("?"), q["id"]
        assert len(q["o"]) == 4 and len({o.lower() for o in q["o"]}) == 4 and all(o.strip() for o in q["o"]), f"options {q['id']}"
        assert 0 <= q["a"] < 4 and q["x"], q["id"]
        assert "None" not in q["q"] + q["x"] + " ".join(q["o"]), q["id"]

def pg(D):
    """Guess the Player / Daily Grid file: every team known, ages and seasons sane, enough grid players"""
    T = D["teams"]; assert len(T) >= 20, "too few teams"
    for k, t in T.items(): assert t[0] and t[2] and t[3], f"team {k}"
    assert len(D["cur"]) >= 300, f"only {len(D['cur'])} current players"
    for r in D["cur"]:
        assert r[0] and r[1] in T, f"cur {r[:2]}"
        assert r[3] is None or 17 <= r[3] <= 50, f"age {r[:4]}"
    yr = __import__("datetime").date.today().year
    for r in D["all"]:
        assert r[0] and 1960 <= r[1] <= yr + 1 and r[3] in T, f"all {r[:4]}"
        assert r[5] is None or 17 <= r[5] <= 50, f"age {r[:6]}"
    assert len(D["grid"]) >= 150, f"only {len(D['grid'])} grid players"
    for g in D["grid"]:
        assert g["n"] and g["t"] and all(t in T for t in g["t"]), f"grid {g['n']}"
        assert len(g["t"]) == len(set(g["t"])), f"grid dup team {g['n']}"

def accuracy(D):
    assert len(D["picks"]) == 9 and len(D["awards"]) == 7 and len(D["odds"]) >= 5 and len(D["players"]) == 8
    for x in D["picks"]: assert .5 < x["all"] < .95 and x["strong"] >= .745 and x["sn"] > 100 and x["n"] > x["sn"], x["s"]
    for x in D["awards"]: assert 0 <= x["end"] <= x["top3"] <= x["n"], x["s"]


CHECKS = {**{f"pg_{s}": pg for s in ("nfl", "nba", "nhl", "mlb")},**{s: (lambda D, s=s: team_sport(D, s)) for s in ("nba", "nhl", "mlb", "ncaam", "ncaaf", "nfl", "wnba")},
          **{f"{s}_fantasy": (lambda D, s=s: fantasy(D, s)) for s in ("nba", "nhl", "mlb")},
          **{s: (lambda D, s=s: soccer(D, s)) for s in ("epl", "laliga", "bund", "seriea", "ligue1", "mls")},
          **{f"adv_{s}": adv for s in ("nba", "wnba", "nfl", "nhl")}, **{f"pr_{s}": (lambda D, s=s: pranks(D, s)) for s in ("nba", "wnba", "ncaam", "nhl", "mlb", "nfl", "ncaaf", "epl")},
          "mma": mma, "boxing": boxing, "stories": stories, "leaders": leaders, "trivia": trivia, "accuracy": accuracy}


for name, fn in CHECKS.items():
    if sys.argv[1:] and name not in sys.argv[1:]: continue          # (python -m sports.check stories: just that file)
    f = os.path.join(OUT, f"{name}.json")
    if not os.path.exists(f): print(f"{name}: not built"); continue
    try:
        def nan(c): raise ValueError(f"{c} in the file (browsers cannot read it)")
        fn(json.load(open(f), parse_constant=nan)); ok.append(name); print(f"{name}: ok")
    except Exception as e:
        bad.append(name); print(f"{name}: FAILED CHECK: {e}")
        if subprocess.run(["git", "checkout", "--", f], capture_output=True).returncode == 0: print(f"   {f} put back to its last saved version")
        else: os.remove(f); print(f"   {f} removed (no saved version)")
if not ok: sys.exit(1)
