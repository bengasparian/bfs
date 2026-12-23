# The out-of-focus stadiums behind the lead stories: photographed inside BFS's own 3D games with nobody on the field, then blurred like a long lens would.
#   python research/halls.py <address the site is served at> <out folder>
import base64, io, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageEnhance, ImageFilter
URL, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
# where the picture is taken from, and what it looks at (metres)
V = dict(football=('&k=classic&lv=2', [-14, 3.2, 8], [8, 9, -60]), hoops=('&k=classic&lv=2', [5, 1.7, 9], [-3, 3.2, -8]), baseball=('', [-9, 2.4, 4], [10, 9, -60]), hockey=('&k=classic&lv=2', [6, 1.8, 10], [-6, 4, -18]), soccer=('&k=classic&lv=2', [-9, 2.2, 10], [6, 6, -30]), boxing=('&k=classic&lv=2', [3.4, 2.3, 5.2], [-1.5, 2.0, -6]))
JS = """([p,t])=>{const S=window.__bfs3dCur;S.onFrame=()=>{};S.keep=null;S.focus=null;S.scene.traverse(o=>{if(o.isSkinnedMesh||(o.userData&&o.userData.hair))o.visible=false});const c=S.camera;c.position.set(...p);c.fov=46;c.lookAt(...t);c.updateProjectionMatrix();c.updateMatrixWorld();S.renderer.shadowMap.needsUpdate=true;S.paint(0);S.paint(0);return S.renderer.domElement.toDataURL('image/png')}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'])
    for g in (sys.argv[3].split(',') if len(sys.argv) > 3 else V):
        q, pos, at = V[g]; pg = b.new_page(viewport={'width': 1440, 'height': 760}); pg.goto(f'{URL}/tests/game.html?g={g}&auto=2&q=2&far=1{q}')
        pg.wait_for_function("window.__bfs3dCur&&window.__bfs3dCur.renderer.domElement.style.opacity==='1'", timeout=60000); pg.wait_for_timeout(900)
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate(JS, [pos, at]).split(',')[1]))).convert('RGB'); im.save(os.path.join(OUT, f'raw_{g}.png'))
        s = im.resize((960, 507), Image.LANCZOS)
        # lamps open into discs: the brightest parts are spread first, then the whole picture is softened
        hi = s.point(lambda v: 0 if v < 205 else min(255, int((v - 205) * 5))).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(5)); s = Image.composite(Image.new('RGB', s.size, (255, 250, 240)), s.filter(ImageFilter.GaussianBlur(5.5)), hi.convert('L').point(lambda v: int(v * .7)))
        s = ImageEnhance.Contrast(ImageEnhance.Color(s).enhance(1.15)).enhance(1.12); f = os.path.join(OUT, f'hall_{g}.webp'); s.save(f, quality=62, method=6); print(g, os.path.getsize(f) // 1024, 'KB', flush=True); pg.close()
    b.close()
