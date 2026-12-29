"""Sports news headlines for every league -> data/news_archive.json (the last 30 days, so a developing story keeps its whole
timeline). Runs in the sports workflow.

Headline links only, as news_update.py does for the NFL: each item keeps the headline, the publisher, the link and the time,
tagged with the players and teams it names. No story text is stored (the feed's summary is read only to tag players, then dropped).
The NFL comes from news.json (news_update.py); the other leagues from ESPN's public news API (its reporters' stories, already
tagged by ESPN with the players and teams they're about) and public RSS feeds (CBS Sports, Yahoo Sports, RotoBaller). Gossip and
legal stories (arrests, lawsuits, personal lives) are left out entirely: BFS writes about what happens in sports.
    python -m sports.news_multi
"""
import os, re, json, datetime
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
FEEDS = {
    "nba": [("CBS Sports", "https://www.cbssports.com/rss/headlines/nba/"), ("RotoBaller", "https://www.rotoballer.com/category/nba/feed")],
    "nhl": [("CBS Sports", "https://www.cbssports.com/rss/headlines/nhl/"), ("RotoBaller", "https://www.rotoballer.com/category/nhl/feed")],
    "mlb": [("CBS Sports", "https://www.cbssports.com/rss/headlines/mlb/"), ("RotoBaller", "https://www.rotoballer.com/category/mlb/feed")],
    "ncaam": [("CBS Sports", "https://www.cbssports.com/rss/headlines/college-basketball/")],
    "ncaaf": [("CBS Sports", "https://www.cbssports.com/rss/headlines/college-football/")],
}
for _sp, _y in (("nba", "nba"), ("nhl", "nhl"), ("mlb", "mlb"), ("ncaam", "college-basketball"), ("ncaaf", "college-football")):
    FEEDS[_sp].append(("Yahoo Sports", f"https://sports.yahoo.com/{_y}/rss/"))


def espn(sport):
    """ESPN's own news for a league: headline, link, time, and the athlete and team ids ESPN tagged (the same ids BFS uses)"""
    d = S.get_json(f"{S.SITE}{S.PATH[sport]}/news?limit=60", timeout=30)
    out = []
    for a in d.get("articles") or []:
        u = (((a.get("links") or {}).get("web") or {}).get("href") or "").strip(); h = (a.get("headline") or "").strip()
        if not h or not u.startswith("http") or a.get("type") == "Media": continue
        cats = a.get("categories") or []
        out.append({"h": h, "u": u, "d": (a.get("published") or "").replace("Z", "+00:00"), "s": "ESPN",
                    "_p": sorted({str(c["athleteId"]) for c in cats if c.get("type") == "athlete" and c.get("athleteId")})[:4],
                    "_t": sorted({str(c["teamId"]) for c in cats if c.get("type") == "team" and c.get("teamId")})[:3],
                    "_x": (a.get("description") or "")[:300]})
    return out
KEEP_DAYS = 30
# not sports: left out of the archive altogether
OFF_LIMITS = re.compile(r"\b(arrest\w*|charged|charges|indict\w*|lawsuit|sued|suing|police|jail|assault\w*|domestic|dui|girlfriend|boyfriend|wife|divorce|"
                        r"onlyfans|dating|affair|baby mama|gambling probe|betting scandal|sexual|rape|harass\w*|felony|misdemeanor|custody)\b", re.I)


def names_for(sport):
    """(compiled full-name pattern, player id, name, team) for the players BFS follows in this league"""
    out = []
    try:
        F = json.load(open(os.path.join(OUT, f"{sport}_fantasy.json")))
        for p in F.get("players") or []:
            n = re.sub(r"\s+(jr|sr|ii|iii|iv)\.?$", "", (p.get("n") or "").strip(), flags=re.I)
            if len(n.split()) < 2: continue
            out.append((re.compile(r"(?<![\w])" + re.escape(n).replace(r"\.", r"\.?") + r"(?:\s+(?:Jr|Sr|II|III|IV)\.?)?(?![\w])", re.I), str(p["id"]), p["n"], p.get("tm")))
    except Exception:
        pass
    return out


def teams_for(sport):
    try: D = json.load(open(os.path.join(OUT, f"{sport}.json")))
    except Exception: return []
    out = []
    for t, m in (D.get("teams") or {}).items():
        for nm in {m.get("n"), m.get("s")}:
            if nm and len(nm) > 3: out.append((re.compile(r"(?<![\w])" + re.escape(nm) + r"(?![\w])", re.I), t))
    return out


def build():
    import news_update as NU        # the NFL feed reader (rss parsing, dates, cleaning)
    now = datetime.datetime.now(datetime.timezone.utc); cut = (now - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    path = os.path.join(OUT, "news_archive.json")
    try: A = json.load(open(path))
    except Exception: A = {}
    status = []
    for sport, feeds in FEEDS.items():
        got = []
        for name, url in feeds:
            try: items = NU.rss(name, url, None); got += items; status.append([sport, name, len(items), ""])
            except Exception as e: status.append([sport, name, 0, str(e)[:80]])
        try: items = espn(sport); got += items; status.append([sport, "ESPN", len(items), ""])
        except Exception as e: status.append([sport, "ESPN", 0, str(e)[:80]])
        P = names_for(sport); T = teams_for(sport)
        for it in got:
            ep, et = it.pop("_p", None), it.pop("_t", None)
            it.pop("_x", None)          # the feed's summary: never stored
            it["p"] = sorted({pid for rx, pid, n, tm in P if rx.search(it["h"])} | set(ep or []))[:4]
            it["t"] = sorted({t for rx, t in T if rx.search(it["h"])} | set(et or []))[:3]
            if not it["d"]: it["d"] = now.isoformat(timespec="seconds")
        A[sport] = merge(A.get(sport) or [], got, cut)
    # the NFL archive grows from news.json, which keeps only a week
    try:
        N = json.load(open("news.json"))
        nfl = [{k: v for k, v in it.items() if k in ("h", "u", "d", "s", "p", "c", "so", "sd", "sk", "st")} for it in N.get("items") or []]
        A["nfl"] = merge(A.get("nfl") or [], nfl, cut)
    except Exception as e: status.append(["nfl", "news.json", 0, str(e)[:80]])
    A["_status"] = status; A["at"] = now.isoformat(timespec="minutes")
    S.dump(A, path)
    print("news archive:", {k: len(v) for k, v in A.items() if isinstance(v, list) and k != "_status"}, flush=True)


def merge(old, new, cut):
    seen, out = set(), []
    for it in sorted(new + old, key=lambda x: x.get("d") or "", reverse=True):
        k = it.get("u") or it.get("h")
        if not k or k in seen or (it.get("d") or "") < cut or OFF_LIMITS.search(it.get("h") or ""): continue
        seen.add(k); out.append(it)
    return out[:1500]


if __name__ == "__main__":
    build()
