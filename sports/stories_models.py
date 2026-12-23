"""BFS model stories: statistics that tell a story, each with the model drawn as a chart.

  close   Binomial and Poisson-binomial: a team's record in close games, tested against a coin flip and against BFS's own pregame
          odds for those exact games. How often would luck alone produce that record?
  poisson Poisson: hockey goals per team per game against the Poisson curve with the league's own average. Why 2-1 and 3-2 are
          everywhere, how often a team should be shut out, and which teams are streakier than the model.
  regress Regression to the mean: each team's scoring margin in its first half of games against its second half, with the
          fitted line. How much of an early edge carries over, and who rose or fell the most.

Every number is computed from the league file (data/<sport>.json: final scores and BFS's pregame odds); nothing is estimated
by hand. Each story explains the model in plain words, then what it says, then what it can't say.
"""
import json, math, os, datetime
import numpy as np

CARRY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "params.json"))).get("carry", {})
CLOSE = {"nfl": 8, "ncaaf": 8, "nba": 5, "wnba": 5, "ncaam": 5, "nhl": 1, "mlb": 1}
CLOSE_TXT = {"nfl": "one-score games (decided by 8 points or fewer)", "ncaaf": "one-score games (decided by 8 points or fewer)",
             "nba": "games decided by 5 points or fewer", "wnba": "games decided by 5 points or fewer", "ncaam": "games decided by 5 points or fewer",
             "nhl": "one-goal games (overtime and shootouts included)", "mlb": "one-run games"}
LEAGUE = {"nfl": "NFL", "nba": "NBA", "nhl": "NHL", "mlb": "MLB", "wnba": "WNBA", "ncaam": "college basketball", "ncaaf": "college football"}
UNIT = {"nfl": "points", "ncaaf": "points", "nba": "points", "wnba": "points", "ncaam": "points", "nhl": "goals", "mlb": "runs"}


def pct(x, d=0):
    """a chance as people say it: 42%, 3.6%, 0.27%, or less than 0.1%"""
    v = 100 * x
    if 0 < v < .1: return "less than 0.1%"
    if 0 < v < 1: return f"{v:.2f}%"
    if v < 10 and d == 0: return f"{v:.1f}%"
    return f"{v:.{d}f}%"


def one_in(p): return f"about 1 in {round(1 / p):,}" if p > 0 else "never"


def nm(D, t): return D["teams"].get(t, {}).get("n") or t


def games_of(D, t):
    """(margin from t's side, t's pregame win chance) for each finished game of t"""
    out = []
    for g in D.get("games") or []:
        gid, day, h, a, hs, as_, p, post, neu = (list(g) + [None] * 9)[:9]
        if hs is None or as_ is None or t not in (h, a): continue
        m = (hs - as_) if h == t else (as_ - hs)
        pw = (p if h == t else 1 - p) if p is not None else None
        out.append((m, pw, day))
    return out


def pbinom(ps):
    """Poisson-binomial: the chance of each number of wins when game i is won with chance ps[i] (exact, by dynamic programming)"""
    f = np.zeros(len(ps) + 1); f[0] = 1
    for p in ps: f[1:] = f[1:] * (1 - p) + f[:-1] * p; f[0] *= (1 - p)
    return f


def binom(n, p=.5): return np.array([math.comb(n, k) * p ** k * (1 - p) ** (n - k) for k in range(n + 1)])


# what one late moment looks like in each sport
LATE = {"nfl": "a missed kick", "ncaaf": "a missed kick", "nba": "a shot at the buzzer", "ncaam": "a shot at the buzzer", "wnba": "a shot at the buzzer", "nhl": "an empty-net scramble", "mlb": "one swing"}


def close_story(sport, D, story, NOW):
    """the most extreme record in close games, tested two ways"""
    if sport not in CLOSE: return None
    cut = CLOSE[sport]; best = None
    for t in D["order"]:
        G = [(m, pw) for m, pw, _ in games_of(D, t) if m != 0 and abs(m) <= cut]
        n = len(G)
        if n < (6 if sport in ("nfl", "ncaaf") else 10): continue
        k = sum(1 for m, _ in G if m > 0)
        f = binom(n); tail_hi = f[k:].sum(); tail_lo = f[:k + 1].sum()
        side = "hi" if tail_hi < tail_lo else "lo"; tail = min(tail_hi, tail_lo)
        if best is None or tail < best[0]: best = (tail, t, n, k, G, side)
    if not best or best[0] > .12: return None
    tail, t, n, k, G, side = best
    T = D["teams"][t]; team = nm(D, t); hi = side == "hi"
    fair = binom(n); ps = [pw for _, pw in G if pw is not None]
    have_odds = len(ps) == n
    model = pbinom(ps) if have_odds else None
    exp_fair = n / 2; exp_odds = sum(ps) if have_odds else None
    t_odds = (model[k:].sum() if hi else model[:k + 1].sum()) if have_odds else None
    wk = NOW.isocalendar()[1]
    rec = f"{k}-{n - k}"
    orx = "" if (hi and k == n) or (not hi and k == 0) else (" or better" if hi else " or worse")     # 7-0 can't be beaten
    bars = [{"k": str(j), "p": round(float(fair[j]), 5), "hi": (j >= k if hi else j <= k), "obs": j == k} for j in range(n + 1)]
    ov = [{"k": str(j), "p": round(float(model[j]), 5)} for j in range(n + 1)] if have_odds else None
    blocks = [
        {"p": f"The **{team}** are **{rec}** in {CLOSE_TXT[sport]} this season. Their overall record is {T.get('rec', '')}. "
              f"Close games are where luck lives: a bounce, a call or {LATE.get(sport, "one late mistake")} decides them. So here is the question a statistician "
              f"would ask: **if those games were decided by chance, how often would a team end up {rec}{orx}?**"},
        {"h": "Model 1: every close game is a coin flip"},
        {"p": f"The simplest model says each close game is a 50/50 coin flip, and the flips don't affect each other. The number of wins in "
              f"{n} flips then follows a **binomial distribution**: the chance of exactly j wins is (the number of ways to pick j games out of {n}) × 0.5^{n}. "
              f"On average a team would win {exp_fair:g} of {n}. The chance of going {rec}{orx} is **{pct(tail, 1)}**, {one_in(tail)}."},
        {"chart": {"type": "dist", "title": f"{team}: wins in {n} close games, if each were a coin flip" + (" (bars) or played at BFS's pregame odds (dots)" if have_odds else ""),
                   "x": f"close-game wins out of {n}", "bars": bars, **({"ov": ov, "lab": ["Coin flip (binomial)", "BFS pregame odds (Poisson-binomial)"]} if have_odds else {"lab": ["Coin flip (binomial)"]}),
                   "note": (f"The highlighted bars are {rec}{orx}; the outlined bar is their actual record." if orx else f"The highlighted bar is their actual record, {rec}.")}},
    ]
    if have_odds:
        blocks += [
            {"h": "Model 2: each game at its real odds"},
            {"p": f"A coin flip is too simple: better teams should win more close games, because they were more likely to win those games in the first place. "
                  f"So model 2 gives each of the {n} games its own chance, BFS's pregame win probability for the {team} in that exact game "
                  f"(from {pct(min(ps))} to {pct(max(ps))}). Adding up chances that differ from game to game gives a **Poisson-binomial distribution**, "
                  f"computed exactly here. Under it the {team} would expect **{exp_odds:.1f} wins**, and {rec}{orx} happens **{pct(t_odds, 1)}** of the time."},
        ]
        gap = k - exp_odds
        verdict = ("That is rare even after giving them credit for being " + ("good" if exp_odds > n / 2 else "the underdog in many of them") + ". Some of it is probably real (a closer, a coach's late-game calls), "
                   "but history says records like this are mostly luck and tend to even out." if t_odds < .05 else
                   "Once their real odds are counted, the record looks much less strange: a lot of it is simply how good (or not) they are.")
        blocks.append({"p": f"That leaves them **{abs(gap):.1f} win{'s' if f'{abs(gap):.1f}' != '1.0' else ''} {'ahead of' if gap > 0 else 'behind'}** what model 2 expects. {verdict}"})
    blocks += [
        {"h": "What the models can't say"},
        {"p": "Both models assume one game doesn't change the next, and neither knows who was injured. A small sample cuts both ways: "
              f"{n} games is enough to call a record unusual, not enough to prove it's skill. Watch the next stretch of close games: luck "
              f"has no memory, so {'a lucky' if hi else 'an unlucky'} team's close-game record usually drifts back toward the model."},
        {"learn": {"t": "The binomial distribution, step by step", "fold": True, "p": [
            "Repeat the same yes-or-no trial n times, with the same chance p of yes each time and no trial affecting another. The number of yeses follows a binomial distribution.",
            "The chance of exactly k yeses is C(n, k) × p^k × (1 − p)^(n − k), where C(n, k) counts the ways to choose which k trials were the yeses.",
            "Its average is n × p and most results land within about two standard deviations, √(n × p × (1 − p)), of it.",
            "When the chance changes from trial to trial (like game-by-game odds), the count follows the Poisson-binomial distribution instead, built up one trial at a time."]}},
    ]
    title = f"The {team} are {rec} in close games. How much of that is luck?"
    dek = f"A coin-flip model and a game-by-game odds model: {rec}{orx} happens {pct(tail, 1)} of the time by chance" + (f", {pct(t_odds, 1)} at their real odds." if have_odds else ".")
    s = story(f"{sport}-close-{D['season']}-w{wk}", sport, "close", title, dek, blocks, team=t)
    s["score"] = .55 + min(.4, -math.log10(max(tail, 1e-6)) / 8)
    return s


def poisson_story(sport, D, story, NOW):
    """NHL goals per team-game vs the Poisson curve"""
    if sport != "nhl": return None
    goals = []; per = {}
    for g in D.get("games") or []:
        gid, day, h, a, hs, as_ = (list(g) + [None] * 6)[:6]
        if hs is None or as_ is None: continue
        # a shootout winner is credited one goal in the final score; the model is about goals actually scored, so we use the score as listed
        goals += [hs, as_]; per.setdefault(h, []).append(hs); per.setdefault(a, []).append(as_)
    if len(goals) < 300: return None
    x = np.array(goals); lam = float(x.mean()); var = float(x.var(ddof=1)); N = len(x)
    K = int(min(9, x.max()))
    obs = [float((x == k).mean()) if k < K else float((x >= K).mean()) for k in range(K + 1)]
    po = [math.exp(-lam) * lam ** k / math.factorial(k) for k in range(K)]; po.append(1 - sum(po))
    bars = [{"k": str(k) if k < K else f"{K}+", "p": round(po[k], 4), "obs": False} for k in range(K + 1)]
    ov = [{"k": b["k"], "p": round(obs[k], 4)} for k, b in enumerate(bars)]
    shut_m, shut_o = po[0], obs[0]
    disp = var / lam
    # the team whose scoring is the least Poisson-like (most feast-or-famine, by its own variance-to-mean ratio)
    vr = {t: (np.var(v, ddof=1) / max(np.mean(v), .1), np.mean(v), len(v)) for t, v in per.items() if len(v) >= 15}
    wild = max(vr, key=lambda t: vr[t][0]); steady = min(vr, key=lambda t: vr[t][0])
    top = max(vr, key=lambda t: vr[t][1]); lt = vr[top][1]; z_top = math.exp(-lt)
    wk = NOW.isocalendar()[1]
    blocks = [
        {"p": f"NHL teams have scored **{lam:.2f} goals per game** this season, across {N // 2:,} games ({N:,} team-games). Hockey scoring is a textbook case for one of "
              "statistics' oldest models, the **Poisson distribution**: it describes how many times a rare event happens in a fixed stretch of time when every moment "
              "has the same small chance. A goal is exactly that: dozens of shots, each with a small chance to go in."},
        {"chart": {"type": "dist", "title": f"Goals per team per game, {D.get('slabel', '')}: the Poisson model (bars) vs what happened (dots)",
                   "x": "goals in a game", "bars": bars, "ov": ov, "lab": [f"Poisson model, average {lam:.2f}", "Actual share of games"], "pctl": True,
                   "note": "If the dots sit on the bars, hockey scoring is as random as the model says."}},
        {"h": "What the model gets right"},
        {"p": f"The model needs only one number, the average, and from it predicts how often a team scores 0, 1, 2 and so on: the chance of exactly k goals is "
              f"e^(−{lam:.2f}) × {lam:.2f}^k ÷ k!. It says a team should be shut out **{pct(shut_m, 1)}** of the time; it actually happened **{pct(shut_o, 1)}**. "
              f"The most common score for a team is {int(np.argmax(po[:-1]))} goals, which is why 3-2 and 2-1 finals feel like every other night."},
        {"p": f"A check statisticians use: in a true Poisson process the variance equals the mean. Here the mean is {lam:.2f} and the variance is {var:.2f}, "
              f"a ratio of **{disp:.2f}**. " + ("That's close to 1: goals really do behave like independent random events." if abs(disp - 1) < .15 else
              "Above 1 means more blowouts and shutouts than pure chance: scoring comes in bursts (power plays, empty nets, a goalie having a bad night)." if disp > 1 else
              "Below 1 means scores are more bunched than chance: games get tightened up when they're close.")},
        {"h": "The teams that break the model"},
        {"p": f"The **{nm(D, wild)}** are the most feast-or-famine offense (variance {vr[wild][0]:.2f} times their {vr[wild][1]:.2f}-goal average); the **{nm(D, steady)}** "
              f"are the steadiest ({vr[steady][0]:.2f}). And even the league's best offense, the **{nm(D, top)}** at {lt:.2f} a game, should be shut out "
              f"{pct(z_top, 1)} of the time by the model: that's {one_in(z_top)} games, from randomness alone."},
        {"learn": {"t": "The Poisson distribution, step by step", "fold": True, "p": [
            "Count how often something happens in a fixed window (goals in 60 minutes, calls in an hour), when it can happen at any moment with the same small chance and one event doesn't change the next.",
            "If the average count is λ, the chance of exactly k events is e^(−λ) × λ^k ÷ k!, where k! = k × (k − 1) × … × 1 and e ≈ 2.718.",
            "The mean and the variance are both λ, so comparing them tells you whether real data is as random as the model.",
            "Two Poisson processes (two teams' goals) give the chance of every final score, which is how hockey and soccer win probabilities are often built."]}},
    ]
    s = story(f"{sport}-poisson-{D['season']}-w{wk}", sport, "poisson", f"Why hockey scores look the way they do: the Poisson model, tested on {N // 2:,} NHL games",
              f"One number, {lam:.2f} goals a game, predicts how often teams score 0, 1, 2 or 5, and its shutout odds are {pct(shut_m, 1)} vs {pct(shut_o, 1)} actual.",
              blocks, teams=[wild, steady, top])
    s["score"] = .5
    return s


def regress_story(sport, D, story, NOW):
    """first half of each team's games vs the second half: how much of the early margin carries over"""
    mins = {"nfl": 12, "ncaaf": 10, "nba": 24, "wnba": 24, "ncaam": 18, "nhl": 26, "mlb": 60}
    if sport not in mins: return None
    pts = []
    for t in D["order"]:
        G = sorted(games_of(D, t), key=lambda x: x[2])
        if len(G) < mins[sport]: continue
        h = len(G) // 2; a = np.mean([m for m, _, _ in G[:h]]); b = np.mean([m for m, _, _ in G[h:]])
        pts.append((t, float(a), float(b), len(G)))
    if len(pts) < 10: return None
    x = np.array([p[1] for p in pts]); y = np.array([p[2] for p in pts])
    b1, b0 = np.polyfit(x, y, 1); r = float(np.corrcoef(x, y)[0, 1])
    resid = y - (b0 + b1 * x); se = float(np.sqrt((resid ** 2).sum() / (len(x) - 2)))
    ch = {p[0]: p[2] - p[1] for p in pts}
    up = sorted(ch, key=lambda t: -ch[t])[:2]; down = sorted(ch, key=lambda t: ch[t])[:2]
    u = UNIT[sport]; wk = NOW.isocalendar()[1]
    big = max(pts, key=lambda p: p[1])
    P = [{"x": round(p[1], 2), "y": round(p[2], 2), "label": D["teams"][p[0]].get("ab") or nm(D, p[0]), "hi": p[0] in up + down, "id": p[0]} for p in pts]
    ex = (10 if big[1] >= 10 else 5) if u == "points" else 1 if big[1] >= 1 else .5; the_l = ("" if sport in ("ncaam", "ncaaf") else "the ") + LEAGUE[sport]
    # how sure is that slope, and is it normal? (past seasons at the same half length: research/bt_carry.py)
    bse = se / math.sqrt(((x - x.mean()) ** 2).sum()); lo, hi = b1 - 2 * bse, b1 + 2 * bse; half = float(np.mean([p[3] // 2 for p in pts])); hist_ = []; odd = 0
    if CARRY.get(sport):
        k = min(CARRY[sport], key=lambda z: abs(int(z) - half)); c = CARRY[sport][k]; odd = 1 if b1 > c["hi"] else -1 if b1 < c["lo"] else 0
        hist_ = [{"h": "Is that normal?"},
                 {"p": f"BFS ran the same test on {c['seasons']} past seasons, comparing each team's first {k} games with its next {k}. On average **{pct(c['avg'])}** of an early edge carried over, and in most seasons it was between {pct(c['lo'])} and {pct(c['hi'])}. "
                       + (f"So this year's {pct(b1)} is unusually high: the teams that started well have mostly stayed good, and the early standings have been a better guide than they usually are." if odd > 0 else
                          f"So this year's {pct(b1)} is unusually low: there has been more shuffling than in a typical season, and an early lead has told you less than it usually does." if odd < 0 else
                          f"This year's {pct(b1)} is inside that range, so it's an ordinary season by this measure.")},
                 {"p": f"One caution: with only {len(pts)} teams, the slope itself is uncertain. The data fit anything from about {max(0, lo):.2f} to {hi:.2f}." + (f" The past average of {c['avg']:.2f} is {'inside' if lo <= c['avg'] <= hi else 'outside'} that range, so " + ("some of the difference may just be chance." if lo <= c["avg"] <= hi else "chance alone is an unlikely explanation.") if odd else "")}]
    blocks = [
        {"p": f"Split every {LEAGUE[sport]} team's season in half: roughly the first {round(half)} games and the {round(half)} since. Then ask the oldest question in sports statistics: "
              f"**when a team starts out much better than its opponents, how much of that lasts?** {"" if sport in ("ncaam", "ncaaf") else "The "}{nm(D, big[0])} had the best first half, {big[1]:+.1f} {u} a game. "
              f"The answer is a **regression line**, fitted to all {len(pts)} teams."},
        {"chart": {"type": "scatter", "title": f"Scoring margin per game: first half of the season vs second half ({D.get('slabel', '')})",
                   "x": f"first half: {u} per game", "y": f"second half: {u} per game", "pts": P, "fit": [round(float(b0), 3), round(float(b1), 3)], "r": round(r, 3),
                   "band": round(se, 3), "diag": False, "ref": True,
                   "note": "Solid line: the fitted regression. Dashed: 'no change' (y = x). Shaded: where about two-thirds of teams land around the line."}},
        {"h": "What the line says"},
        {"p": f"The fitted line is: second-half margin = {b0:+.2f} + **{b1:.2f}** × first-half margin. That slope is the key number. A slope of 1 would mean early "
              f"form carries over completely; 0 would mean the first half tells you nothing. At {b1:.2f}, a team that was {ex:+g} {u if ex != 1 else u[:-1]} a game early is expected to be "
              f"about {b0 + ex * b1:+.{1 if ex > 1 else 2}f} later: it keeps {'nearly all' if b1 >= .95 else pct(b1)} of its edge{'' if b1 >= .95 else ' and gives back the rest'}. The part teams give back is called **regression to the mean**: "
              f"the luck in a team's early results (close games, hot shooting, soft schedules) doesn't repeat, while the skill does."},
        *hist_,
        {"p": f"The correlation is r = {r:.2f}, so the first half explains about **{pct(r * r)}** of the differences in second-half margins (that's r², "
              f"the share of the variation the line accounts for). Around the line, the typical miss is ±{se:.1f} {u} a game."},
        {"h": "Who beat the line, and who fell off"},
        {"p": "Biggest risers: " + "; ".join(f"**{nm(D, t)}** ({ch[t]:+.1f} {u} a game from the first half to the second)" for t in up) + ". "
              "Biggest drops: " + "; ".join(f"**{nm(D, t)}** ({ch[t]:+.1f})" for t in down) + ". Big moves like these usually have a cause worth looking up: "
              "an injury, a trade, a schedule that got harder or easier."},
        {"learn": {"t": "Regression to the mean, step by step", "fold": True, "p": [
            "Any measured result = true ability + luck. The luck part is random and doesn't repeat; the ability part does.",
            "So the teams at the extremes early are, on average, the ones that were both good (or bad) and lucky (or unlucky). In the next stretch only the ability repeats, and they drift toward the middle.",
            "A least-squares regression line finds the intercept and slope that make the squared misses as small as possible. Its slope (here " + f"{b1:.2f}" + ") is how much of the first measurement carries into the second.",
            "r measures how tightly the dots follow the line, from −1 to 1; r² is the share of the spread the line explains."]}},
    ]
    s = story(f"{sport}-regress-{D['season']}-w{wk}", sport, "regress",
              (f"In {the_l}, the good starts have lasted this year" if odd > 0 else f"In {the_l}, good starts have faded faster than usual" if odd < 0 else f"How much of a hot start lasts? In {the_l}, about {pct(b1)}"),
              f"Every team's first half against its second, set next to past seasons. Teams have kept {'nearly all' if b1 >= .95 else pct(b1)} of their early edge.", blocks, teams=up + down)
    s["score"] = .5
    return s
