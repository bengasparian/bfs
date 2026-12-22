"""Close-up pictures of the players: python tests/look.py out.png "s=basketball,football&v=front&m=run" ... (server on port 8790)"""
import sys, io
from playwright.sync_api import sync_playwright
from PIL import Image
I = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    for q in sys.argv[2:]:
        big = "w=1" in q; pg = b.new_page(viewport={"width": 960, "height": 620}); er = []; pg.on("pageerror", lambda e: er.append(str(e))); pg.on("console", lambda m: er.append(m.text[:400]) if m.type == "error" else None)
        pg.goto("http://127.0.0.1:8790/tests/look.html?" + q)
        try: pg.wait_for_function("window.S&&S.t>.9", timeout=40000)
        except Exception: print("slow", er[:3])
        I.append(Image.open(io.BytesIO(pg.screenshot())).convert("RGB")); print(q, er[:2]); pg.close()
c = 2 if len(I) > 1 else 1; W = Image.new("RGB", (960 * c, 624 * ((len(I) + c - 1) // c)))
for i, m in enumerate(I): W.paste(m, ((i % c) * 960, (i // c) * 624))
W.save(sys.argv[1])
