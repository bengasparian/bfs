"""One file with how every BFS formula did when it was tested on past seasons -> data/accuracy.json (the "How accurate" page). Nothing is typed in:
it reads the same parameter files the formulas run on and the saved results of the tests in research/.
    python -m sports.accuracy"""
import json, os
from . import sources as S
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get("BFS_OUT", "data")
SOC = "soccer"


def load(*p): return json.load(open(os.path.join(HERE, *p)))


def build():
    P, A, U, PL, SIM = load("params.json"), load("awards_model.json"), load("ufc_model.json"), load("players_model.json"), load("..", "research", "results_sim.json")
    picks = []
    for s in ("nfl", "nba", "nhl", "mlb", "wnba", "ncaaf", "ncaam"):
        L = P[s]["lines"]; g = L["strong"]; y = sorted(set(L["by_season"]) | set(L["by_season_no"])); full = len(L["by_season"]) >= len(L["by_season_no"]); a = L["test"]["bfs"] if full else L["all"]
        # the seasons with a betting line where BFS has them, the rest without one
        picks.append({"s": s, "all": a["picked"], "n": a["games"], "strong": g["right"], "sn": g["games"], "at": g["at"], "from": y[0], "to": y[-1], "line": int(full),
                      "own": L["all"]["picked"], "by": [[k, L["by_season"].get(k, L["by_season_no"].get(k)), *((L["strong"]["by_season"].get(k) or L["strong_no"]["by_season"].get(k) or [None, 0]))] for k in y]})
    x = P[SOC]["lines"]
    picks.append({"s": SOC, "all": x["all"][0] / x["all"][1], "n": x["all"][1], "strong": x["right"] / x["n"], "sn": x["n"], "at": x["at"], "from": min(x["by_season"]), "to": max(x["by_season"]), "line": 1, "own": P[SOC]["strong"]["all"][0] / P[SOC]["strong"]["all"][1],
                  "by": [[k, v[0] / v[1], v[2] / v[3] if v[3] else None, v[3]] for k, v in sorted(x["by_season"].items())]})
    t = U["test"]; w = t["BFS with the line"]
    picks.append({"s": "mma", "all": w["picked"], "n": w["bouts"], "strong": t["strong"][0] / t["strong"][1], "sn": t["strong"][1], "at": U["strong"], "from": str(t["years"][0]), "to": str(t["years"][1]), "line": 1,
                  "own": t["BFS without a line"]["picked"], "by": [[str(b[0]), b[2], b[4] / b[5] if b[5] else None, b[5]] for b in t["by"]]})
    awards = []
    for s in ("nfl", "nba", "nhl", "mlb", "wnba", "ncaaf", "ncaam"):
        T = {k: v["test"] for k, v in A[s].items()}; tot = lambda fr, k: sum(v[fr][k] for v in T.values())
        awards.append({"s": s, "n": tot("1.0", "n"), "end": tot("1.0", "no1"), "top3": tot("1.0", "top3"), "tq": tot("0.75", "no1"), "tq3": tot("0.75", "top3"),
                       "each": [[k, v["1.0"]["no1"], v["1.0"]["top3"], v["1.0"]["n"], v["0.75"]["no1"]] for k, v in T.items()]})
    odds = [{"s": s, "from": v["seasons"][0], "to": v["seasons"][-1], "k": len(v["seasons"]), "n": v["teams"], "at": [[float(f), v["at"][f]["right"], v["at"][f]["wins_mae"], v["at"][f]["pace_mae"]] for f in ("0.25", "0.5", "0.75")]} for s, v in SIM.items()]
    players = [{"s": s, "kind": v["kind"], "pos": [[k, x["r"], x["last"], x["n"], *x["seasons"]] for k, x in v["pos"].items() if x["r"] is not None]} for s, v in PL["tests"].items()]
    # what a player does that his own numbers don't show: the same tests with and without it
    R_ = lambda f: load("..", "research", f"results_{f}.json"); games = []
    for s in ("nba", "wnba", "ncaam"):
        a, b = R_(f"roster_{s}_fixed"), R_(f"roster_{s}"); k = "game" if "game" in b else "roster"; d = [b[k]["by_season"][y] - a[k]["by_season"][y] for y in b[k]["by_season"]]
        games.append({"s": s, "n": b[k]["games"], "picked": [a[k]["picked"], b[k]["picked"]], "ll": [round(a[k]["logloss"], 4), round(b[k]["logloss"], 4)], "up": [sum(x > 0 for x in d), len(d)]})
    for s in ("nhl", "nfl"):
        o = R_(f"lineup_{s}"); games.append({"s": s, "n": o["game"]["games"], "picked": [o["before"]["picked"], o["game"]["picked"]], "ll": [round(o["before"]["logloss"], 4), round(o["game"]["logloss"], 4)], "up": o["game"]["seasons"]})
    impact = {"games": games, "awards": R_("awards_impact"), "players": [[k, x["stats"], x["r"], x["years"]] for k, x in PL["tests"]["nfl"]["pos"].items() if x.get("stats")]}
    S.dump({"impact": impact, "picks": picks, "awards": awards, "cal": A["cal_test"]["1.0"], "odds": odds, "players": players}, os.path.join(OUT, "accuracy.json"))
    print("accuracy:", ", ".join(f"{x['s']} {100 * x['all']:.1f}/{100 * x['strong']:.1f}" for x in picks), flush=True)


if __name__ == "__main__": build()
