"""The college formulas now in use against the ones they replaced, on 2022 onward (see bt_college.py for how the settings were
chosen, on seasons through 2021). Prints the head-to-head and the weights that go in sports/params.json.
  BFS_HIST=<past seasons> python research/bt_college_final.py ncaaf|ncaam"""
import json, math, sys
FINAL = {"ncaaf": "new, no Elo, no rest", "ncaam": "new"}
src = open(__file__.replace("_final", "")).read().split("GRID = {")[0]; exec(src)
from_file = json.load(open(os.path.join(HERE, f"results_college_{sport}.json"))); B_ = from_file["settings"]
PROD = {"ncaaf": dict(cap=70.0, win_w=2.0, half=400.0, carry=0.6, lam=1.0), "ncaam": dict(cap=50.0, win_w=0.0, half=250.0, carry=0.6, lam=1.0)}[sport]
yes = np.ones(len(g), bool); Xo, Zo = gaps(PROD, yes); X, Z = gaps(B_, ~minor); nz = (g.margin != 0).to_numpy()
old = pred(np.c_[Xo, Zo, sit, home], TEST, yes)
V = {"new": np.c_[X, Z, sit, home, home / (n + 3)], "new, no Elo": np.c_[X, sit, home, home / (n + 3)], "new, no Elo, no rest": np.c_[X, home, home / (n + 3)], "new, no early home term": np.c_[X, Z, sit, home]}
if B_["win_w"] == 0:
    Xw, _ = gaps(dict(B_, win_w=2.0), ~minor); V["new, with a 2-point win bonus"] = np.c_[Xw, Z, sit, home, home / (n + 3)]
for name, F in V.items():
    q = pred(F, TEST, care); m = care & ~np.isnan(old) & ~np.isnan(q); d = ll(q)[m] - ll(old)[m]
    tr = care & ~np.isnan(F).any(1) & nz & g.season.between(max(S) - 7, max(S)).to_numpy(); sd = F[tr].std(0) + 1e-9
    co = LR(C=1e4, fit_intercept=False, max_iter=800).fit(F[tr] / sd, y[tr]).coef_[0] / sd
    print(f"{name:32s} n={m.sum()} log loss {ll(old)[m].mean():.5f} -> {ll(q)[m].mean():.5f} ({d.mean():+.5f} +- {d.std() / math.sqrt(m.sum()):.5f}), picks {((old[m] > .5) == (y[m] > .5)).mean():.4f} -> {((q[m] > .5) == (y[m] > .5)).mean():.4f}, "
          f"by season {[round(float(d[(g.season[m] == s).to_numpy()].mean()), 4) for s in TEST]} weights {co.round(5).tolist()}", flush=True)
    if name.startswith("new, no Elo"):
        G1 = np.c_[X, home]; print("   scale", LR(C=1e4, fit_intercept=False).fit(G1[tr], y[tr]).coef_[0].round(4).tolist())
# the table on the Power Rankings page: every method on the same games (test seasons, a covered team involved), each one's odds
# from a logistic fit on earlier seasons only
if "--table" in sys.argv:
    k = g[~minor].reset_index(drop=True); ok_t = set(g.home[g.fbs_h.fillna(False).astype(bool)]) if sport == "ncaaf" else {h for (s_, h), c_ in C.items() if c_ >= 12}
    def one(rate):
        x_, ck = BP.walk(k, S, rate); full = np.full(len(g), np.nan); full[~minor] = x_; return full, [c_ for c_ in ck if c_[0] in TEST]
    xn, ckn = one(BP.m_bfs(k, B_)); xs_, cks = one(BP.m_srs(k)); xr, ckr = one(BP.m_record(k)); mm = care & nz
    xe = np.full(len(g), np.nan); xe[~minor] = BP.elo_run(k, E["K"], E["home"], E["revert"], E["mov"]); cke = [(s_, d_, BP.elo_ratings_at(k, E["K"], E["home"], E["revert"], E["mov"], s_, d_)) for s_, d_, _ in ckn]
    fin = V[FINAL[sport]]; P4 = {"SRS": (np.c_[xs_, home], cks), "Record": (np.c_[xr, home], ckr), "Elo": (np.c_[xe, home], cke), "BFS Power (final)": (fin, ckn)}
    Q = {n_: pred(F, TEST, care) for n_, (F, _) in P4.items()}; mm = mm & np.all([~np.isnan(q) for q in Q.values()], 0); T_ = {}
    for n_, (F, ck) in P4.items():
        q = Q[n_][mm]; T_[n_] = {"logloss": round(float(-(y[mm] * np.log(q) + (1 - y[mm]) * np.log(1 - q)).mean()), 4), "brier": round(float(((q - y[mm]) ** 2).mean()), 4), "picked": round(float(((q > .5) == (y[mm] > .5)).mean()), 4),
                                  "games": int(mm.sum()), "rank_acc": round(BP.rank_acc(k, ck, ok_t), 4)}
    if sport == "ncaaf":
        rh, ra = g.rank_h.fillna(99).to_numpy(), g.rank_a.fillna(99).to_numpy(); a_ = mm & ((rh < 99) | (ra < 99)) & (rh != ra)
        T_["AP poll"] = {"picked": round(float(((rh < ra) == (y > .5))[a_].mean()), 4), "games": int(a_.sum()), "bfs_same": round(float(((Q["BFS Power (final)"] > .5) == (y > .5))[a_].mean()), 4)}
    json.dump(T_, open(os.path.join(HERE, f"results_college_table_{sport}.json"), "w"), indent=1); print(json.dumps(T_))
