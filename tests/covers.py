"""The pictures on the game cards: a real frame of each 3D game, without its buttons. python tests/covers.py [games] (server on port 8790)"""
import sys, io
from playwright.sync_api import sync_playwright
from PIL import Image
G = {"baseball": 7, "hoops": 5, "penalty": 5, "derby": 6, "football": 9, "fieldgoal": 5, "shootout": 6}
W = [a for a in sys.argv[1:]] or list(G)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    for g in W:
        pg = b.new_page(viewport={"width": 960, "height": 540}); pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={g}&user=0&q=2&inn=9")
        pg.wait_for_function("window.__bfs3dCur", timeout=60000); pg.wait_for_timeout(G[g] * 1000)
        pg.add_style_tag(content=".a3ui,.a3ui *{visibility:hidden!important}"); pg.wait_for_timeout(300)
        im = Image.open(io.BytesIO(pg.screenshot(timeout=60000))).convert("RGB"); im.resize((640, 360), Image.LANCZOS).save(f"img/games/{g}.webp", quality=78, method=6); print(g, "ok", flush=True); pg.close()
