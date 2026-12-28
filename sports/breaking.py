"""The news desk between the hourly jobs (.github/workflows/breaking.yml, about every ten minutes): read the headlines, and when enough outlets
report the same thing write the story and save it. Nothing is saved when there is nothing new to read. (Finals and single reports don't wait even
for this: web/bfs_live.js writes those in the visitor's browser within a minute.)
    python -m sports.breaking        prints "save" on its last line when there is something to publish
"""
import json, subprocess, sys


def arts():
    try: return {a["id"]: json.dumps([a.get("title"), a.get("body")]) for a in json.load(open("articles.json"))["items"]}
    except Exception: return {}


def run(*a):
    r = subprocess.run([sys.executable, *a], capture_output=True, text=True, timeout=240)
    print(r.stdout[-1500:], r.stderr[-1500:], flush=True)


if __name__ == "__main__":
    was = arts()
    run("news_update.py"); run("-m", "sports.news_multi"); run("articles.py")      # headlines first: both writers read them
    now = arts(); nfl = [i for i, t in now.items() if was.get(i) != t]
    from . import stories
    new = stories.breaking()
    print(f"NFL articles new or updated: {len(nfl)}; stories: {'yes' if new else 'none'}")
    print("save" if nfl or new else "nothing new")
