"""Hockey: what each skater and goalie does to a game, from every shift and every shot (sportsdataverse, CC BY 4.0).

  1. Shot quality (xG): each shot's chance of going in from its distance, angle, type, whether it was a rebound and how many
     skaters were on the ice. Fitted once on 2017-18 to 2020-21 (research/players_nhl.py) and kept in players_model.json.
  2. On-ice impact: every stretch of 5-on-5 with the same ten skaters is one line of a ridge regression. Each skater gets an
     attack number (expected goals his team creates per 60 minutes) and a defense number (what it allows), with his nine
     teammates and opponents, the score and home ice accounted for.
  3. Production: goals above what the shots were worth (finishing), first and second assists, power-play scoring, penalties.
  4. Goalies: goals saved above what an average goalie allows on the same shots.
"""
import os, json
import numpy as np, pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import lsqr

TYPES = ["wrist", "snap", "slap", "backhand", "tip-in", "deflected", "wrap-around"]


def shots(pbp):
    """every unblocked shot on a goalie, with what we know about it"""
    d = pbp[pbp.season_type.eq("R") & pbp.period.le(4)].copy() if "season_type" in pbp else pbp.copy()
    d = d.sort_values(["game_id", "game_seconds"], kind="mergesort")
    s = d[d.event_type.isin(["SHOT", "GOAL", "MISSED_SHOT"]) & d.x_fixed.notna() & ~d.empty_net.fillna(False).astype(bool)].copy()
    s["dist"] = s.shot_distance.clip(3, 90).astype(float); s = s[s.dist.notna() & s.shot_angle.notna()]; s["ang"] = s.shot_angle.abs().clip(0, 90).astype(float)
    same = (s.game_id == s.game_id.shift()) & (s.event_team_abbr == s.event_team_abbr.shift())
    s["reb"] = (same & ((s.game_seconds - s.game_seconds.shift()) <= 3)).astype(float)
    st = s.strength_state.astype(str)
    s["pp"] = st.isin(["5v4", "5v3", "4v3", "6v4"]).astype(float); s["sh"] = st.isin(["4v5", "3v5", "3v4"]).astype(float); s["open"] = st.isin(["3v3", "4v4"]).astype(float)
    s["ev"] = st.eq("5v5"); s["goal"] = (s.event_type == "GOAL").astype(float); s["type"] = s.secondary_type.astype(str)
    return s


def xg_x(s):
    d = s.dist.to_numpy(); a = s.ang.to_numpy()
    c = [np.ones(len(s)), np.log(d), d / 30, np.maximum(d - 30, 0) / 30, a / 45, (a / 45) ** 2, np.log(d) * a / 45, s.reb.to_numpy(), s.reb.to_numpy() * a / 45, s.pp.to_numpy(), s.sh.to_numpy(), s.open.to_numpy()]
    return np.column_stack(c + [(s.type == t).to_numpy(float) for t in TYPES[1:]])


def xg(s, coef):
    return 1 / (1 + np.exp(-np.clip(xg_x(s) @ np.asarray(coef), -30, 30)))


def _ids(x):
    return [int(float(i)) for i in str(x).split(",") if i.strip() and i.strip().lower() not in ("nan", "none", "<na>")]


def stints(sh, box, s):
    """5-on-5 stretches with the same ten skaters: (home five, away five, seconds, home xG, away xG, home lead)"""
    sk = {(g, int(p)): h for g, p, h in zip(box.game_id.astype(int), box.player_id, box.home_away)}
    S = {}
    for g, t, h, x, go in zip(s.game_id.astype(int), s.game_seconds.astype(int), s.event_team_type == "home", s.xg, s.goal): S.setdefault(g, []).append((t, h, x, go))
    out = []
    ch = sh[sh.event_type.eq("CHANGE")].sort_values(["game_id", "game_seconds"], kind="mergesort")
    for g, x in ch.groupby("game_id", sort=False):
        g = int(g); on = {"home": set(), "away": set()}; shots_ = sorted(S.get(g, [])); k = 0; prev = 0; lead = 0
        T = x.game_seconds.to_numpy(int); ON = x.ids_on.to_numpy(); OFF = x.ids_off.to_numpy(); n = len(T); i = 0
        while i < n:
            t = T[i]
            if t > prev:
                hx = ax = 0.0; l0 = lead
                while k < len(shots_) and shots_[k][0] <= t:          # a shot at the whistle belongs to the skaters who were out there
                    _, h, v, go = shots_[k]; k += 1
                    if h: hx += v; lead += int(go)
                    else: ax += v; lead -= int(go)
                if len(on["home"]) == 5 and len(on["away"]) == 5 and prev < 3600: out.append((tuple(on["home"]), tuple(on["away"]), t - prev, hx, ax, l0))
                prev = t
            while i < n and T[i] == t:
                for p in _ids(OFF[i]):
                    s_ = sk.get((g, p))
                    if s_: on[s_].discard(p)
                for p in _ids(ON[i]):
                    s_ = sk.get((g, p))
                    if s_: on[s_].add(p)
                i += 1
    return out


def impact(st, lam=5000.0):
    """ridge regression of expected goals per 60 on who is on the ice: {player: (attack, defense, minutes)}; defense is
    counted so that positive is good (chances prevented)"""
    P = {}; secs = {}
    for h, a, t, *_ in st:
        for p in h + a: P.setdefault(p, len(P)); secs[p] = secs.get(p, 0) + t
    n = len(P); R = []; C = []; V = []; y = []; w = []; r = 0
    for h, a, t, hx, ax, l in st:
        for off, de, x, home, ld in ((h, a, hx, 1, l), (a, h, ax, 0, -l)):
            for p in off: R.append(r); C.append(P[p]); V.append(1.0)
            for p in de: R.append(r); C.append(n + P[p]); V.append(1.0)
            R += [r, r]; C += [2 * n, 2 * n + 1]; V += [1.0, home - .5]
            if ld: R.append(r); C.append(2 * n + 2 + (max(-3, min(3, ld)) + 3)); V.append(1.0)
            y.append(3600 * x / t); w.append(t); r += 1
    w = np.array(w, float); y = np.array(y); mu = (w * y).sum() / w.sum(); X = csr_matrix((V, (R, C)), shape=(r, 2 * n + 9)); W = csr_matrix((np.sqrt(w), (range(r), range(r))), shape=(r, r))
    pen = np.r_[np.full(2 * n, np.sqrt(lam)), np.full(9, 1.0)]
    A = W @ X @ csr_matrix((1 / pen, (range(len(pen)), range(len(pen)))))          # scaled so that one damping value is the ridge
    b = lsqr(A, np.sqrt(w) * (y - mu), damp=1.0, iter_lim=120)[0] / pen
    o, d = b[:n], b[n:2 * n]; sec = np.array([secs[p] for p in P]); o = o - (o * sec).sum() / sec.sum(); d = d - (d * sec).sum() / sec.sum()
    return {p: (float(o[i]), float(-d[i]), secs[p] / 60) for p, i in P.items()}


def season(pbp, sh, box, gbox, coef, lam=5000.0):
    """one row per skater and per goalie for a season"""
    s = shots(pbp); s["xg"] = xg(s, coef)
    reg = lambda x: x[x.game_id.astype(str).str[4:6] == "02"]
    box, gbox, sh = reg(box).copy(), reg(gbox).copy(), reg(sh)
    ev = s[s.ev]; I = impact(stints(sh, box, ev), lam)
    m = lambda t: pd.to_numeric(t.astype(str).str.split(":").str[0], errors="coerce").fillna(0) + pd.to_numeric(t.astype(str).str.split(":").str[1], errors="coerce").fillna(0) / 60
    box["t"] = m(box.toi); gbox["t"] = m(gbox.toi); box["player_id"] = box.player_id.astype(int)
    k = box.groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"), t=("t", "sum"), g=("goals", "sum"), a=("assists", "sum"),
                                     sog=("shots_on_goal", "sum"), ppg=("power_play_goals", "sum"), pim=("pim", "sum"), hits=("hits", "sum"), blk=("blocked_shots", "sum"), tk=("takeaways", "sum"), gv=("giveaways", "sum"))
    k["ev_t"] = pd.Series({p: v[2] for p, v in I.items()}); k["xo"] = pd.Series({p: v[0] for p, v in I.items()}); k["xd"] = pd.Series({p: v[1] for p, v in I.items()})
    sid = s.event_player_1_id.fillna(0).astype(int); k["ixg"] = s.groupby(sid).xg.sum(); k["gax"] = s.groupby(sid).goal.sum() - s.groupby(sid).xg.sum()
    G = pbp[pbp.event_type.eq("GOAL") & pbp.period.le(4) & (pbp.season_type.eq("R"))]; e5 = G.strength_state.eq("5v5"); ppx = G.strength_state.isin(["5v4", "5v3", "4v3", "6v4"])
    cnt = lambda q, c: q[c].dropna().astype(int).value_counts()
    k["a1"] = cnt(G[e5], "event_player_2_id"); k["a2"] = cnt(G[e5], "event_player_3_id"); k["g5"] = cnt(G[e5], "event_player_1_id")
    k["ppp"] = cnt(G[ppx], "event_player_1_id").add(cnt(G[ppx], "event_player_2_id"), fill_value=0).add(.5 * cnt(G[ppx], "event_player_3_id"), fill_value=0)
    pen = pbp[pbp.event_type.eq("PENALTY") & pbp.season_type.eq("R") & pbp.penalty_minutes.eq(2)]
    k["ptk"] = cnt(pen, "event_player_1_id"); k["pdr"] = cnt(pen, "event_player_2_id")
    k = k.fillna({c: 0 for c in ("ev_t", "xo", "xd", "ixg", "gax", "a1", "a2", "g5", "ppp", "ptk", "pdr")})
    gid = s.event_goalie_id.fillna(0).astype(int); on = s[s.event_type.ne("MISSED_SHOT")]; gon = on.event_goalie_id.fillna(0).astype(int)
    go = gbox.assign(player_id=gbox.player_id.astype(int)).groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), gp=("game_id", "nunique"), t=("t", "sum"), sa=("shots_against", "sum"), ga=("goals_against", "sum"))
    go["xga"] = s.groupby(gid).xg.sum(); go["ga_x"] = s.groupby(gid).goal.sum(); go = go[go.xga.notna()]
    go["gsax"] = go.xga * (go.ga_x.sum() / go.xga.sum()) - go.ga_x      # measured against this season's average goalie
    return k.reset_index(), go.reset_index()
