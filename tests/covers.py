"""The pictures on the game cards: a real frame of each 3D game being played by the built-in player, without its buttons.
python tests/covers.py [game ...]         saves the frame below for each game (server on port 8790)
python tests/covers.py --sheet game       six frames of one game side by side in /tmp/bfs_tests/sheet_<game>.png, to pick a better one;
                                          each is also saved as cover_<game>_<0 to 5>.webp there: copy the one you like to img/games/<game>.webp"""
import sys, io
from playwright.sync_api import sync_playwright
from PIL import Image
S = "window.__bfs3dCur"
# game: (address, when: a test on the stage, then seconds of game time after it)
G = {"baseball": ("baseball&user=0&inn=9&hour=day", f"{S}.state().phase=='pitch'", .5), "hoops": ("hoops&k=one&lv=2", f"{S}.t>1", 7.2), "soccer": ("soccer&k=classic&lv=3&hour=dusk", f"{S}.t>1", 10.6), "flappy": ("flappy", f"{S}.t>1", 4.4),
     "football": ("football&k=classic&lv=2&hour=day", f"{S}.state().phase=='live'&&{S}.state().P.t>.5", .5), "hockey": ("hockey&k=classic&lv=3", f"{S}.t>3&&{S}.state().G.P.some(p=>!p.t&&p.wind>0)&&{S}.state().G.puck.z<-14&&{S}.state().G.puck.z>-24", .12), "boxing": ("boxing&lv=3", f"{S}.state().phase=='fight'", 1.6)}
sheet = "--sheet" in sys.argv; W = [a for a in sys.argv[1:] if a in G] or list(G); at = [float(a[3:]) for a in sys.argv if a.startswith("at=")]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=d3d11", "--ignore-gpu-blocklist"] if sys.platform == "win32" else ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for g in W:
        adr, ready, wait = G[g]; wait = at[0] if at else wait
        pg = b.new_page(viewport={"width": 960, "height": 540}); pg.goto(f"http://127.0.0.1:8790/tests/game.html?g={adr}&q=2&auto=1")
        pg.wait_for_function(f"{S}&&{S}.state&&({ready})", timeout=300000); t = float(ready.split(">")[1]) if ready.startswith(S + ".t>") and "&&" not in ready else pg.evaluate(S + ".t")     # from the start of the game, not from when a slow machine noticed
        pg.add_style_tag(content=".a3ui,.a3ui *,body>:not(#g):not(:has(canvas)){visibility:hidden!important}"); I = []
        for k in range(6 if sheet else 1):
            pg.wait_for_function(f"!{S}||{S}.t>{t + wait + k * .55}", timeout=300000); I.append(Image.open(io.BytesIO(pg.screenshot(timeout=60000))).convert("RGB"))
        if sheet:
            M = Image.new("RGB", (1440, 540))
            for k, m in enumerate(I): M.paste(m.resize((480, 270), Image.LANCZOS), (k % 3 * 480, k // 3 * 270)); m.resize((640, 360), Image.LANCZOS).save(f"/tmp/bfs_tests/cover_{g}_{k}.webp", quality=80, method=6)
            M.save(f"/tmp/bfs_tests/sheet_{g}.png")
        else: (I[0].crop((200, 130, 808, 472)) if g == "flappy" else I[0]).resize((640, 360), Image.LANCZOS).save(f"img/games/{g}.webp", quality=80, method=6)
        print(g, "ok", flush=True); pg.close()
