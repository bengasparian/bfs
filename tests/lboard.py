"""The leaderboard page with a stand-in database: full, empty, denied and unreachable, on a phone and a desktop.
   python3 tests/lboard.py [folder for screenshots]   (needs local.html and a server on port 8790)"""
import json, re, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else None; bad = []


def doc(i, f): return {"document": {"name": f"projects/x/databases/(default)/documents/c/U{i}", "fields": {k: ({"integerValue": str(v)} if isinstance(v, int) else {"stringValue": v}) for k, v in f.items()}}}


def answer(mode):
    def h(route):
        q = json.loads(route.request.post_data or "{}").get("structuredQuery", {}); url = route.request.url
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=cors)
        if mode == "down": return route.abort()
        if mode == "denied": return route.fulfill(status=403, headers=cors, json=[{"error": {"status": "PERMISSION_DENIED", "message": "PERMISSION_DENIED"}}])
        n = 0 if mode == "empty" else min(q.get("limit", 1), 12)
        if "/best/fg" in url: n = 0
        return route.fulfill(status=200, headers=cors, json=[doc(i, {"uname": f"player_{i}", "pts": 900 - 37 * i, "earned": 5200 - 311 * i, "score": 97 - i}) for i in range(n)] or [{"readTime": "2026-01-01T00:00:00Z"}])
    return h


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in (("phone", {"width": 390, "height": 844}), ("desktop", {"width": 1280, "height": 900})):
        for mode in ("full", "empty", "denied", "down"):
            c = b.new_context(viewport=vp); pg = c.new_page(); err = []
            pg.on("pageerror", lambda e: err.append(str(e))); pg.route("**/firestore.googleapis.com/**", answer(mode))
            pg.goto("http://localhost:8790/local.html#s/play/lboard"); pg.wait_for_selector("#hubbody .btog, #hubbody .pnote", timeout=20000)
            t = pg.inner_text("#hubbody"); want = {"full": "player_0", "empty": "top spot is open", "denied": "switched on", "down": "did not load"}[mode]
            if want not in t: bad.append(f"{name} {mode}: '{want}' missing in: {t[:200]}")
            if mode == "full":
                if OUT: pg.screenshot(path=f"{OUT}/lb_{name}_week.png")
                pg.click("[data-lbt=game]"); pg.wait_for_selector(".lbrec tbody tr")
                if pg.locator(".lbrec tbody tr").count() < 9 or "Open" not in pg.inner_text(".lbrec"): bad.append(f"{name}: records table short")
                if OUT: pg.screenshot(path=f"{OUT}/lb_{name}_rec.png")
                pg.select_option("#lbg", "ft"); pg.wait_for_selector(".lbx li:nth-child(10)")
                pg.click("[data-lbt=all]"); pg.wait_for_function("document.querySelector('.lbx b')&&document.querySelector('.lbx b').textContent==='5,200'")
            w = pg.evaluate("document.documentElement.scrollWidth-innerWidth")
            if w > 1: bad.append(f"{name} {mode}: {w}px too wide")
            bad += [f"{name} {mode}: {e}" for e in err]; c.close()
    b.close()
print("\n".join(bad) or "leaderboard: ok"); sys.exit(bool(bad))
