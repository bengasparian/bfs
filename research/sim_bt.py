"""Do the playoff odds hold up? The site's own simulator (web/bfs_sim.js, run here with node) on past seasons.
For every season with today's playoff format, at 25%, 50% and 75% of the schedule: BFS Power as it stood that day (results only, no
rosters), the games left, 4,000 simulated seasons, and then who really made the playoffs.
  python research/sim_bt.py nba nhl nfl mlb wnba       writes research/results_sim.json
Compared with two simple forecasts: every team keeps its record so far and the playoffs go to the teams in a spot that day (0 or 100%),
and the share of teams that make it (the same chance for all)."""
import json, os, subprocess, sys, tempfile
import numpy as np, pandas as pd
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from sports import build as B, games as G, model as Mo, sources as S
from sports.teams import NHL_ABBR

SEASONS = {"nba": range(2021, 2027), "nhl": [2015, 2016, 2017, 2018, 2019, 2022, 2023, 2024, 2025, 2026], "nfl": range(2020, 2026), "mlb": range(2022, 2027), "wnba": [2016, 2017, 2018, 2019, 2022, 2023, 2024, 2025, 2026]}
FR = (.25, .5, .75)


def games(sp):
    if sp == "nfl": return G.from_nflverse(2026)
    if sp == "nhl" and not S.OFFLINE: [S.sdv("nhl_schedules", f"nhl_schedule_{y}", False) for y in range(G.FIRST, 2028)]
    return G.from_sdv(sp, max(SEASONS[sp]))


def overtime(sp):                                  # NHL: which games went past 60 minutes (the loser gets a point)
    out = set()
    for y in SEASONS[sp]:                          # the last period of each game, from the open play-by-play
        d = S.sdv("nhl_pbp_lite", f"play_by_play_lite_{y}", False); q = d.groupby("game_id").period.max(); out |= {f"nhl{int(i)}" for i in q[q > 3].index}
    return out


def snaps(sp):
    g = games(sp); g = g[g.done & g.margin.notna()].sort_values("t").reset_index(drop=True); M = Mo.Model(sp, roster=False); P0 = Mo.PARAMS[sp]["elo"]
    X, R_, EH, last = Mo.elo(g, **{k: P0[k] for k in ("K", "home", "revert", "mov")}); conf = {t: m.get("conf") for t, m in json.load(open(os.path.join(ROOT, f"data/{sp}.json")))["teams"].items()}
    ot = overtime(sp) if sp == "nhl" else set(); out = []; teams_all = sorted(set(g.home) | set(g.away))
    for y in SEASONS[sp]:
        s = g[g.season == y]; reg = s[~s.post.astype(bool)]; post = s[s.post.astype(bool)]
        if "xs" in reg: reg = reg[~reg["xs"].fillna(False).astype(bool)]
        if sp == "nba":                            # the play-in is not the playoffs: teams that played a series (4+ games)
            c = pd.concat([post.home, post.away]).value_counts(); real = set(c[c >= 4].index)
        else: real = set(post.home) | set(post.away)
        ids = sorted(set(reg.home) | set(reg.away)); ga = B.aux_games(sp, g, y) if M.aux else None; champ = post.iloc[-1]; champ = champ.home if champ.margin > 0 else champ.away
        if sp == "nhl": conf.update({t: "Pacific Division" if y < 2022 else "Central Division" for t in ids if t not in conf})      # Arizona, before the move to Utah
        if any(sp != "nfl" and t not in conf for t in ids): print(sp, y, "skipped: a team without a division", [t for t in ids if t not in conf]); continue
        for f in FR:
            cut = float(reg.t.iloc[int(len(reg) * f)]); cut = np.floor(cut) + .4; d = reg[reg.t < cut]; r = reg[reg.t >= cut]
            Rd, hf = M.ratings(g, teams_all, cut, y); Ed = Mo.elo_at(EH, cut, float(reg.t.iloc[0]), P0["revert"]); Ad, ha = M.aux_ratings(ga, teams_all, cut, y) if M.aux else ({}, 0.0)
            P = M.power(Rd, Ed, ids, Ad); mu = np.mean(list(P.values())); T = {}
            for t in ids:
                h = d[d.home == t]; a = d[d.away == t]; w = (h.margin > 0).sum() + (a.margin < 0).sum(); tt = (h.margin == 0).sum() + (a.margin == 0).sum()
                lo = pd.concat([h[h.margin < 0], a[a.margin > 0]]); o = lo.id.isin(ot).sum()
                T[t] = {"P": float(P[t] - mu), "w": int(w), "t": int(tt), "l": int(len(lo) - o), "otl": int(o), "conf": conf.get(t)}
            fw = {t: float((reg[reg.home == t].margin > 0).sum() + (reg[reg.away == t].margin < 0).sum()) for t in ids}
            out.append({"y": y, "f": f, "D": {"teams": T, "model": {"s": M.s, "hfa": M.home_edge(hf, ha, len(d) * 2 / len(ids))}, "games": [[i, t, h, a, float(x), float(z), None, 0, 0] for i, t, h, a, x, z in zip(d.id, d.t, d.home, d.away, d.hs, d.as_)],
                        "rest": [[t, h, a, int(bool(u))] for t, h, a, u in zip(r.t, r.home, r.away, r.neutral)]}, "real": sorted(real), "champ": champ, "w": fw})
        print(sp, y, len(real), "made it; champion", champ, flush=True)
    return out


JS = """import fs from 'fs';await import(process.argv[2]);const S=JSON.parse(fs.readFileSync(process.argv[3])),sp=process.argv[4],sds=process.argv[5].split(',').map(Number);
const out=S.map(x=>sds.map(sd=>{const a=BFSSIM.sim(sp,x.D,{n:4000,sd}),b=a.teams,z=BFSSIM.sim(sp,{...x.D,rest:[]},{n:1500,sd:0}).teams;return Object.fromEntries(Object.keys(b).map(t=>[t,[b[t].make,b[t].title,b[t].w,b[t].lo,b[t].hi,z[t].make]]))}));
fs.writeFileSync(process.argv[6],JSON.stringify(out));"""


def score(sp, SN, sds):
    d = tempfile.mkdtemp(); json.dump(SN, open(f"{d}/s.json", "w")); open(f"{d}/r.mjs", "w").write(JS)
    subprocess.run(["node", f"{d}/r.mjs", os.path.join(ROOT, "web/bfs_sim.js"), f"{d}/s.json", sp, ",".join(map(str, sds)), f"{d}/o.json"], check=True); O = json.load(open(f"{d}/o.json")); rows = []
    for x, o in zip(SN, O):
        for sd, r in zip(sds, o):
            for t, v in r.items(): rows.append((x["y"], x["f"], sd, t, *v, t in x["real"], t == x["champ"], x["w"][t], x["D"]["teams"][t]["w"], x["D"]["teams"][t]["w"] + x["D"]["teams"][t]["l"] + x["D"]["teams"][t]["otl"], sum(t in q[1:3] for q in x["D"]["rest"])))
    return pd.DataFrame(rows, columns="y f sd t make title w lo hi now real champ fw w0 g0 left".split())


def ll(p, y): p = np.clip(p, .002, .998); return float(-np.mean(np.where(y, np.log(p), np.log(1 - p))))


if __name__ == "__main__":
    F = os.path.join(ROOT, "research/results_sim.json"); RES = json.load(open(F)) if os.path.exists(F) else {}
    for sp in sys.argv[1:] or list(SEASONS):
        SN = snaps(sp); sd0 = {"nba": 2.1, "wnba": 3.5, "nhl": .28, "mlb": .26, "nfl": 3.5}[sp]; Z = score(sp, SN, [0, sd0 * .6, sd0, sd0 * 1.4]); res = {}
        for sd, q in Z.groupby("sd"): print(sp, "sd", round(sd, 2), "playoffs log loss", {f: round(ll(k.make, k.real), 4) for f, k in q.groupby("f")}, "80% range holds", "" if sp == "nhl" else {f: round(float(((k.fw >= k.lo) & (k.fw <= k.hi)).mean()), 3) for f, k in q.groupby("f")})
        q = Z[Z.sd == sd0]
        for f, k in q.groupby("f"):
            base = k.real.groupby(k.y).transform("mean"); res[str(f)] = {"ll": round(ll(k.make, k.real), 4), "brier": round(float(((k.make - k.real) ** 2).mean()), 4), "right": round(float(((k.make > .5) == k.real).mean()), 4),
                "now_brier": round(float(((k.now - k.real) ** 2).mean()), 4), "now_right": round(float(((k.now > .5) == k.real).mean()), 4), "same_ll": round(ll(base, k.real), 4),
                "wins_mae": round(float((k.w - k.fw).abs().mean()), 2), "pace_mae": round(float((k.w0 + k.w0 / k.g0.clip(lower=1) * k.left - k.fw).abs().mean()), 2), "champ_ll": round(float(-np.log(np.clip(k[k.champ].title, 1e-3, 1)).mean()), 3), "champ_flat": round(float(np.log(k.groupby("y").real.sum().mean())), 3)}
        cut = pd.cut(q.make, [-1, .1, .3, .5, .7, .9, 1.01]); cal = [[round(float(k.make.mean()), 3), round(float(k.real.mean()), 3), int(len(k))] for _, k in q.groupby(cut, observed=True)]
        RES[sp] = {"seasons": sorted(int(y) for y in q.y.unique()), "teams": int(len(q)), "at": res, "cal": cal}; print(sp, json.dumps(RES[sp])); json.dump(RES, open(F, "w"), indent=1)
