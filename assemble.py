"""Combine the template, styles, and data into index.html (the published page).

BFS is a free, non-commercial fan site: no ads, no tips, nothing for sale (GitHub Pages does not host commercial sites).

Accounts (optional): paste your Firebase web app config (the whole `const firebaseConfig = {...}` snippet is fine) into
a GitHub repository variable named BFF_FIREBASE, or into a file named accounts.json. Optional variables BFF_TERMS_STATE
(the state whose law governs the Terms of Use, default California) and BFF_CONTACT (how people reach you about their
data, e.g. an email address or a link). Nothing here is secret: Firebase web keys are meant to be public, and the
Firestore rules in firestore.rules are what protect each person's data.
"""
import os, sys, re, json
LOCAL = os.environ.get("BFS_LOCAL") == "1"      # testing: rebuild the page around the data already in index.html (written to local.html)
if not os.path.exists("ff_data.json") and not LOCAL:
    print("No new data this run (for example, the regular season is over); keeping the current page."); sys.exit(0)


def accounts():
    raw = os.environ.get("BFF_FIREBASE", "")
    cfg = {}
    if os.path.exists("accounts.json"):
        try: cfg = json.load(open("accounts.json"))
        except Exception as e: print("accounts.json could not be read:", e)
        raw = raw or json.dumps(cfg.get("firebase", cfg))
    key = re.search(r'apiKey["\']?\s*[:=]\s*["\']([A-Za-z0-9_\-]{20,})["\']', raw)
    pid = re.search(r'projectId["\']?\s*[:=]\s*["\']([a-z0-9\-]{4,})["\']', raw)
    out = {}
    if key and pid: out["firebase"] = {"apiKey": key.group(1), "projectId": pid.group(1)}
    elif raw.strip(): print("BFF_FIREBASE is set but apiKey/projectId were not found in it; accounts stay off")
    law = os.environ.get("BFF_TERMS_STATE") or cfg.get("law"); contact = os.environ.get("BFF_CONTACT") or cfg.get("contact")
    if law: out["law"] = str(law)[:40]
    if contact: out["contact"] = str(contact)[:120]
    # the site owner's account id(s): approve pictures, review reports (firestore.rules checks the same ids)
    adm = [str(x) for x in (cfg.get("admins") or []) if re.fullmatch(r"[A-Za-z0-9]{20,40}", str(x))][:5]
    if adm and "firebase" in out: out["admins"] = adm
    # BFS's AI server (ai/worker.js, a free Cloudflare Worker): Ask BFS's AI for every visitor, no download
    ai = str(os.environ.get("BFF_AI_URL") or cfg.get("ai") or "").strip()
    if re.fullmatch(r"https://[a-z0-9.\-]+\.workers\.dev/?|https://[a-z0-9.\-]+/[A-Za-z0-9_\-/]*", ai): out["ai"] = ai.rstrip("/")
    elif ai: print("accounts.json: ai is not an https address; BFS's AI server stays off")
    return out


t = open("template.html").read()
assert t.count("__HEADFILES__") == 1 and t.count("__DATA__") == 1 and t.count("<!--__ADS__-->") == 1
def data_now():
    """the page's data (ff_data.json plus accounts, articles, photos, kicker ids, and past finals) as JSON"""
    D = json.load(open("ff_data.json"))
    A = accounts()
    if A: D["auth"] = A
    # BFS Originals (articles.py): the latest ones ride along in the page, for copies that cannot load articles.json
    if os.path.exists("articles.json"):
        try:
            AR = json.load(open("articles.json")); D["articles"] = {"at": AR.get("at"), "items": [{k: v for k, v in a.items() if k not in ("digest", "sig", "key")} for a in AR.get("items", [])[:30]]}
        except Exception as e: print("articles.json could not be read:", e)
    # player photos: ESPN's headshots by each player's ESPN id (the page builds the links; nothing is stored here). Pictures in
    # photos/credits.json, if a copy of the site has them, are used first.
    if os.path.exists("photos/credits.json"):
        try:
            PC = json.load(open("photos/credits.json")).get("p") or {}
            D["photos"] = {g: {"f": v["f"], "a": v.get("a") or "", "l": v["lic"], "lu": v.get("lu") or "", "s": v["src"], "m": v.get("m") or "",
                               **({"c": v["cut"]} if v.get("cut") and os.path.exists(os.path.join("photos", v["cut"])) else {})}
                           for g, v in PC.items() if os.path.exists(os.path.join("photos", v["f"]))}
            print("player photos:", len(D["photos"]))
        except Exception as e: print("photos/credits.json could not be read:", e)
    # kickers' Sleeper and ESPN ids, so a linked Sleeper or ESPN league keeps its kickers (players carry theirs in sid and eid)
    try:
        KL = [x for x in ((D.get("kd") or {}).get("list") or []) if str(x.get("id", "")).startswith("K_")]
        if KL:
            X = json.load(open("ext.json")) if os.path.exists("ext.json") else {}
            G2S = X.get("sid") or {}
            D["ksid"] = {G2S[x["id"][2:]]: x["id"] for x in KL if x["id"][2:] in G2S}
            if os.path.exists("player_ids.csv"):
                import csv
                E = {r["gsis_id"]: r.get("espn_id") for r in csv.DictReader(open("player_ids.csv", newline=""))}
                D["keid"] = {E[x["id"][2:]]: x["id"] for x in KL if E.get(x["id"][2:])}
            print("kicker ids for league linking:", len(D.get("ksid") or {}), "Sleeper,", len(D.get("keid") or {}), "ESPN")
    except Exception as e: print("kicker ids skipped:", e)
    # Super Bowl and conference championship results for BFS Coach (from the NFL schedule fetch_data.py downloads)
    if os.path.exists("games.csv"):
        try:
            import csv
            D["post"] = [[int(g["season"]), g["game_type"], *((g["home_team"], g["away_team"], int(g["home_score"]), int(g["away_score"])) if int(g["home_score"]) >= int(g["away_score"]) else (g["away_team"], g["home_team"], int(g["away_score"]), int(g["home_score"]))), g.get("stadium") or "", g.get("gameday") or ""]
                         for g in csv.DictReader(open("games.csv", newline="")) if g.get("game_type") in ("SB", "CON") and g.get("home_score") not in ("", "NA", None) and g.get("away_score") not in ("", "NA", None)]
        except Exception as e: print("postseason results skipped:", e)
    print("accounts:", "on (Firebase project " + A["firebase"]["projectId"] + ")" if A.get("firebase") else "off (set BFF_FIREBASE to turn them on)")
    return json.dumps(D, separators=(",", ":"), allow_nan=False).replace("</", "<\\/")


if LOCAL:
    h = open("index.html").read(); a = h.index('id="ffdata">') + 12; data = h[a:h.index("</script>", a)]
    O = json.loads(data.replace("<\\/", "</")); O.pop("brain", None); O.pop("kb", None); data = json.dumps(O, separators=(",", ":")).replace("</", "<\\/")
else: data = data_now()
css = open("app.css").read()
# big artwork (tab covers, backgrounds) goes out to art/ as separate files: the page itself gets about 600 KB lighter, the
# images load after the page and stay in the browser's cache between visits (BFF_INLINE_ART=1 keeps them inline)
if os.environ.get("BFF_INLINE_ART") != "1":
    import base64, hashlib
    os.makedirs("art", exist_ok=True); keep = set()
    def _ext(m):
        raw = base64.b64decode(m.group(2)); fn = f"art/{hashlib.md5(raw).hexdigest()[:12]}.{'svg' if m.group(1) == 'svg+xml' else m.group(1)}"; keep.add(fn)
        if not os.path.exists(fn): open(fn, "wb").write(raw)
        return f'url("{fn}")'
    css = re.sub(r"""url\(["']?data:image/(webp|png|jpeg|svg\+xml);base64,([A-Za-z0-9+/=]{8000,})["']?\)""", _ext, css)
    for f in os.listdir("art"):
        if f"art/{f}" not in keep: os.remove(f"art/{f}")   # artwork no longer used
css += "\n" + open("web/bfs.css").read() + "\n" + open("web/bfs_ui.css").read()

# the styles and scripts are separate files named after their contents (bfs-main.1a2b3c4d5e.js): a browser downloads and
# compiles each one once and keeps it until it really changes, so a return visit only fetches the page's data. The files of
# the last few builds stay, for anyone whose browser still has the older page.
import hashlib
read = lambda fs: "\n".join(open(f"web/{f}.js").read() for f in fs)
m = re.search(r"<script>\n(// an account sign-in reloads the page once.*?)</script><script src=\"__SOCIAL_JS__\">", t, re.S)
assert m, "the main script was not found in template.html"
# BFS Brain (Ask BFS's own question model and football knowledge base; trained by research/brain/train.py and kb_export.py)
brain = {}
for _k in ("brain", "kb"):
    try: brain[_k] = json.load(open(f"{_k}.json"))
    except Exception as e: print(f"{_k}.json could not be read:", e)
FILES = {"css": ("bfs", css),
         "brain": ("bfs-brain", "window.BFSBRAIN=" + json.dumps(brain, separators=(",", ":")) + ";"),
         "sports": ("bfs-sports", read(("bfs_charts", "bfs_core", "bfs_views", "bfs_fantasy", "bfs_soccer", "bfs_news", "bfs_player", "bfs_ranks", "bfs_sim", "bfs_tools", "bfs_ui"))),
         "main": ("bfs-main", m.group(1)),
         "social": ("bfs-social", read(("bfs_social", "bfs_social2", "bfs_arcade", "bfs_ball", "bfs_play", "bfs_online")))}      # after the main script: it builds on it
NAME = {}
for k, (stem, text) in FILES.items():
    NAME[k] = f"{stem}.{hashlib.md5(text.encode()).hexdigest()[:10]}.{'css' if k == 'css' else 'js'}"
    open(NAME[k], "w").write(text)
builds = json.load(open("builds.json")) if os.path.exists("builds.json") else []
now = sorted(NAME.values())
if not LOCAL:
    builds = [b for b in builds if b != now][-4:] + [now]
    json.dump(builds, open("builds.json", "w"))
    keep = {f for b in builds for f in b}
    for f in os.listdir("."):
        if re.fullmatch(r"bfs(-[a-z]+)?\.[0-9a-f]{10}\.(js|css)", f) and f not in keep: os.remove(f)
t = t[:m.start()] + f'<script src="{NAME["main"]}"></script><script src="{NAME["social"]}">' + t[m.end():]
t = t.replace("__SPORTS_JS__", NAME["sports"])
# (the headlines are asked for at once, so they are there when the scripts are)
head = f'<script>window.BFSBRAINSRC="{NAME["brain"]}"</script>' + '<script>window.BFSPRE={stories_head:fetch("data/stories_head.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null)}</script>' + "".join(f'<link rel="preload" as="script" href="{NAME[k]}">' for k in ("sports", "main", "social")) + f'<link rel="stylesheet" href="{NAME["css"]}">'
out = "local.html" if LOCAL else "index.html"
open(out, "w").write(t.replace("<!--__ADS__-->", "").replace("__HEADFILES__", head).replace("__DATA__", data))
print(out, "written:", os.path.getsize(out) // 1024, "KB, with", ", ".join(f"{f} ({os.path.getsize(f) // 1024} KB)" for f in now))
