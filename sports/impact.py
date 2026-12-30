"""Football: what a player does for his teammates that his own numbers never show.

A receiver who pulls two defenders toward him makes the run game better without touching the ball. A tackle who takes on two blockers frees the man next to him.
A runner who might also catch the ball keeps a linebacker from rushing. None of that has a stat. But it leaves a trace: the plays go better while he is on the field.

  1. Every pass and run of the last two seasons, with the 22 players who were on the field (nflverse's participation files, made by Next Gen Stats and FTN), and this
     season's games with each player's share of the snaps (the play-by-play lineups for a season come out after it ends).
  2. What the players' own numbers explain is taken out first: BFS's player ratings, added up by position for everyone on the field.
  3. The rest is shared out among the players on the field, all at once (ridge regression), so nobody gets credit for the man next to him, and somebody with few plays
     stays near zero. What is left with a player is his hidden impact: expected points a play, on pass plays and on run plays.

research/impact_nfl.py tests it on the season after: a team's running game was easier to call in 7 of 7 seasons, its passing game in 5 of 7. Works for the passing and the running game apart, so a receiver
can be worth something to the run game, and a quarterback's legs to his backs."""
import numpy as np, pandas as pd, scipy.sparse as sp
from scipy.sparse.linalg import cg, LinearOperator

NV = "https://github.com/nflverse/nflverse-data/releases/download/"
PC = ["game_id", "play_id", "season", "week", "posteam", "defteam", "home_team", "pass", "rush", "qb_kneel", "qb_spike", "epa", "two_point_attempt", "down"]
POS = ["QB", "RB", "WR", "TE", "OL", "EDGE", "IDL", "LB", "CB", "S"]; OFF = set(POS[:5]); PN = [p for p in POS if p != "OL"]; LINE = {"C", "G", "T", "OT", "OG", "OL", "LS"}
OLD = {"OAK": "LV", "SD": "LAC", "STL": "LA"}
LAM, DEC, UNK, HOME = 3000., .6, -1.2, .012      # how hard small samples are held to zero; what a season counts next to the one after it; an unknown player (about a backup); home field, points a play
MIX = {"p": .6, "r": .4}; PLAYS = 63             # a team's plays a game and how they split


def positions(P):
    """gsis id -> position group, offensive linemen included"""
    g = P.grp.copy(); g[P.position.isin(LINE)] = "OL"; return g.where(g.isin(POS)).dropna().to_dict()


def plays(y, grab, now=False):
    """every pass and run of a season: expected points added (one play counts 4.5 at most)"""
    d = grab(f"{NV}pbp/play_by_play_{y}.parquet", f"nflv_pbp_{y}.parquet", now)
    if d is None: return None
    d = d[[c for c in PC if c in d]]; d = d[((d["pass"] == 1) | (d.rush == 1)) & d.epa.notna() & (d.qb_kneel != 1) & (d.qb_spike != 1) & (d.two_point_attempt != 1) & d.down.notna()].copy(); d["epa"] = d.epa.clip(-4.5, 4.5)
    d["y"] = d.epa - d.groupby("pass").epa.transform("mean") - HOME * np.where(d.posteam == d.home_team, 1, -1); return d


def lineups(y, grab):
    """a past season's plays with everybody on the field; None before its file is out"""
    d = plays(y, grab); p = grab(f"{NV}pbp_participation/pbp_participation_{y}.parquet", f"nflv_part_{y}.parquet", False)
    if d is None or p is None: return None
    d = d.merge(p[["nflverse_game_id", "play_id", "offense_players", "defense_players"]].rename(columns={"nflverse_game_id": "game_id"}), on=["game_id", "play_id"], how="left")
    return d[d.offense_players.fillna("").str.len().gt(80) & d.defense_players.fillna("").str.len().gt(80)]


def fit(Y, rt, pos, pf, grab, past=2, week=99, now=False, lam=LAM):
    """hidden impact after season Y (or after `week` of it): the `past` seasons before it from the plays' lineups, Y itself from snap shares, or from its own
    lineups once they are out and the season is over. rt = {gsis: rating in spreads}. Returns the players and what a rating is worth on the field, by position"""
    L = [x for x in (lineups(y, grab) for y in range(Y - past, Y)) if x is not None and len(x)]
    d = pd.concat(L, ignore_index=True) if L else None
    g = plays(Y, grab, now); s = grab(f"{NV}snap_counts/snap_counts_{Y}.parquet", f"nflv_snaps_{Y}.parquet", now)
    I = {}; B = []; ok = lambda p, o: pos.get(p) is not None and (pos[p] in OFF) == bool(o)
    if d is not None:
        for o, k in ((1, "offense_players"), (0, "defense_players")):
            v = pd.Series(np.concatenate(d[k].str.split(";").values)).value_counts()
            for p in v.index[v >= 30]:
                if ok(p, o): I[o, p] = len(I)
    if g is not None and s is not None and len(g):
        g = g[g.week <= week]; r = g.groupby(["game_id", "posteam", "defteam", "pass"]).y.agg(["mean", "size"]).reset_index(); s = s.assign(pid=s.pfr_player_id.map(pf)); s = s[s.pid.notna()]; cnt = {}
        S = {o: {k: list(zip(q.pid, q[c])) for k, q in s[s[c] > 0].groupby(["game_id", "team"])} for o, c in ((1, "offense_pct"), (0, "defense_pct"))}
        for o, t in ((1, r.posteam), (0, r.defteam)):
            for i, tm, n in zip(r.game_id, t, r["size"]):
                for p, x in S[o].get((i, tm), []): cnt[o, p] = cnt.get((o, p), 0) + x * n
        for (o, p), n in cnt.items():
            if n >= 30 and ok(p, o) and (o, p) not in I: I[o, p] = len(I)
    else: r = None
    if not I: return None
    if d is not None:
        R, C = [], []
        for o, k in ((1, "offense_players"), (0, "defense_players")):
            a = d[k].str.split(";"); l = a.str.len().values; c = np.array([I.get((o, x), -1) for x in np.concatenate(a.values)]); i = np.repeat(np.arange(len(d)), l); R.append(i[c >= 0]); C.append(c[c >= 0])
        R, C = np.concatenate(R), np.concatenate(C); B.append((sp.csr_matrix((np.ones(len(R)), (R, C)), shape=(len(d), len(I))), d.y.values, DEC ** (Y - d.season.values), d["pass"].values == 1))
    if r is not None and len(r):
        R, C, V = [], [], []
        for o, t in ((1, r.posteam), (0, r.defteam)):
            for i, (gid, tm) in enumerate(zip(r.game_id, t)):
                for p, x in S[o].get((gid, tm), []):
                    j = I.get((o, p))
                    if j is not None: R.append(i); C.append(j); V.append(x)
        B.append((sp.csr_matrix((V, (R, C)), shape=(len(r), len(I))), r["mean"].values, r["size"].values.astype(float), r["pass"].values == 1))
    X = sp.vstack([b[0] for b in B]).tocsr(); y, w, ps = (np.concatenate([b[i] for b in B]) for i in (1, 2, 3)); out = {}; co = {}
    val = np.array([rt.get(p, 0. if pos[p] == "OL" else UNK) for _, p in I]); pi = np.array([POS.index(pos[p]) for _, p in I]); sg = np.array([1 if o else -1 for o, _ in I])
    for f, m in (("p", ps), ("r", ~ps)):
        Xm, W, ym = X[m], w[m], y[m]
        Z = np.column_stack([Xm @ (val * (pi == POS.index(q))) for q in PN] + [np.ones(m.sum())]); a = np.linalg.solve(Z.T @ (Z * W[:, None]) + 50 * np.eye(Z.shape[1]), Z.T @ (W * ym)); res = ym - Z @ a
        b, _ = cg(LinearOperator((Xm.shape[1],) * 2, matvec=lambda v: Xm.T @ (W * (Xm @ v)) + lam * v, dtype=float), Xm.T @ (W * res), rtol=1e-4, maxiter=200)
        out["i" + f] = b * sg; out["n" + f] = Xm.T @ W; co[f] = {q: float(x) for q, x in zip(PN, a)}
    q = pd.DataFrame(out, index=[p for _, p in I]); q["pos"] = [pos[p] for p in q.index]; return q[~q.index.duplicated()], co


def on_off(y, pos, grab, least=120):
    """last season, play by play: what a team gained a pass and a run (expected points against the league) with each player on the field and without him.
    {player: [passes with, without, runs with, without, plays with, plays without]}; only players with enough of both, all for one team"""
    d = lineups(y, grab)
    if d is None: return {}
    out = {}; d = d.reset_index(drop=True); ps = (d["pass"] == 1).values; Y = d.y.values
    for o, k, tm in ((1, "offense_players", "posteam"), (0, "defense_players", "defteam")):
        g = d[k].str.split(";"); i = np.repeat(np.arange(len(d)), g.str.len().values); p = np.concatenate(g.values); T = d[tm].values; q = pd.DataFrame({"p": p, "i": i}); q["t"] = T[i]; q = q[[pos.get(x) is not None and (pos[x] in OFF) == bool(o) for x in p]]
        tot = pd.DataFrame({"t": T, "ps": ps, "y": Y}).groupby(["t", "ps"]).y.agg(["sum", "size"]); q["ps"] = ps[q.i]; q["y"] = Y[q.i]; a = q.groupby(["p", "t", "ps"]).y.agg(["sum", "size"]); one = q.groupby("p").t.nunique()
        for (x, t), z in a.groupby(level=[0, 1]):
            if one[x] != 1 or len(z) < 2: continue
            r = []; n = [0, 0]
            for f in (True, False):
                s, c = z.loc[(x, t, f)]; S0, C0 = tot.loc[(t, f)]; m = C0 - c
                if min(c, m) < 40: break
                r += [round(float(s / c) * 100, 1), round(float((S0 - s) / m) * 100, 1)]; n[0] += int(c); n[1] += int(m)
            if len(r) == 4 and min(n) >= least: out[x] = r + n
    return out


def total(q): return MIX["p"] * q.ip + MIX["r"] * q.ir


# ---------------------------------------------------------------- the lineup of a team (sports/strength.py)
SDEC = .8      # a game's snap share counts 20% less with every game since


def unit(who, ex, pos, z, imp, co, slots):
    """a team's lineup in points a game: who = the players available; ex = {player: his usual share of the snaps}. Every position gets its usual number of players
    (`slots`), spread over the men available by their usual shares; what nobody covers counts as a replacement"""
    v = i = 0.; G = {}
    for p in who:
        q = pos.get(p)
        if q in slots: G.setdefault(q, []).append(p)
    for q, n in slots.items():
        P = G.get(q, []); e = np.array([ex.get(p, 0.) for p in P]); t = e.sum(); e = e * (min(1., n / t) if t > 0 else 0.); gap = n - e.sum()
        if q != "OL":
            k = sum(MIX[f] * co[f][q] for f in "pr") * PLAYS * (1 if q in OFF else -1); v += k * (sum(x * z.get(p, UNK) for p, x in zip(P, e)) + UNK * gap)
        i += PLAYS * sum(x * imp.get(p, 0.) for p, x in zip(P, e))
    return v, i
