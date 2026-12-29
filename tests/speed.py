# How fast the site's pages are, on a made-up slow phone (processor slowed 4 times, a 4G line of 4 megabits with 80 ms) and on this computer:
#   python tests/speed.py [address of the page, or - for local.html] [phone|laptop] [hash,hash...]
# first: when the first words show. story: when the lead (or the page's first block) is there. big: the largest thing painted. jump: how much the
# layout moved by itself (under 0.1 is good). tap: from a tap on another section to its page being there. scroll: frames a second while scrolling
import gzip, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
ROOT, KEPT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), {}


class Pages(http.server.SimpleHTTPRequestHandler):
    """the folder served the way GitHub Pages serves it: text compressed. Without that a page weighs four times what a visitor downloads"""
    protocol_version = 'HTTP/1.1'
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.translate_path(self.path.split('?')[0])
        if not os.path.isfile(p): return self.send_error(404)
        z = p.endswith(('.html', '.js', '.css', '.json', '.svg', '.webmanifest'))
        if p not in KEPT: d = open(p, 'rb').read(); KEPT[p] = gzip.compress(d, 6) if z else d
        self.send_response(200); self.send_header('Content-Type', self.guess_type(p)); self.send_header('Content-Length', str(len(KEPT[p]))); self.send_header('Cache-Control', 'max-age=600')
        if z: self.send_header('Content-Encoding', 'gzip')
        self.end_headers()
        try: self.wfile.write(KEPT[p])
        except (BrokenPipeError, ConnectionResetError): pass      # the page was closed first


if len(sys.argv) > 1 and sys.argv[1] != '-': url = sys.argv[1]
else: SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Pages); threading.Thread(target=SRV.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{SRV.server_port}/local.html'
dev = (sys.argv + ['phone'])[2] if len(sys.argv) > 2 else 'phone'; pages = sys.argv[3].split(',') if len(sys.argv) > 3 else ['', 's/nfl', 's/all/scores', 's/nba/power', 's/play/games']
INIT = """window.__cls=0;window.__lcp=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:'layout-shift',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})"""
SCROLL = """()=>new Promise(ok=>{let n=0,t0=0,l=0,w=0;const f=t=>{if(!t0){t0=l=t}else{n++;w=Math.max(w,t-l);l=t}scrollBy(0,14);t-t0<1600?requestAnimationFrame(f):ok([Math.round(n/(t-t0)*1000),Math.round(w)])};requestAnimationFrame(f)})"""
TAP = """()=>new Promise(ok=>{const a=[...document.querySelectorAll('#subnav a')].find(x=>!x.classList.contains('on')&&x.offsetWidth);if(!a)return ok(null);const t=performance.now(),m=document.querySelector('main .pane:not([hidden])'),was=m.innerText.slice(0,200);a.click();const q=()=>{const n=document.querySelector('main .pane:not([hidden])');if(n.innerText.slice(0,200)!==was)requestAnimationFrame(()=>ok(Math.round(performance.now()-t)));else if(performance.now()-t>4000)ok(4000);else requestAnimationFrame(q)};q()})"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_low_power_gpu'])
    for h in pages:
        c = b.new_context(**(dict(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True) if dev == 'phone' else dict(viewport={'width': 1440, 'height': 900}))); g = c.new_page(); kb = [0, 0]
        g.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort()); g.add_init_script(INIT); s = c.new_cdp_session(g); s.send('Network.enable')
        s.on('Network.loadingFinished', lambda e: kb.__setitem__(0, kb[0] + e['encodedDataLength'] / 1024))
        if dev == 'phone': s.send('Emulation.setCPUThrottlingRate', {'rate': 4}); s.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 80, 'downloadThroughput': 5e5, 'uploadThroughput': 1.5e5})
        g.goto(url + '#' + h, wait_until='commit')
        try: g.wait_for_function("(()=>{const m=document.querySelector('main .pane:not([hidden])');return m&&(m.querySelector('.nlead,.sg,.bxt tbody tr,.plcard,.panel p'))&&m.offsetHeight>300})()", timeout=45000); st = g.evaluate('performance.now()')
        except Exception: st = -1
        g.wait_for_timeout(3500); r = g.evaluate("({first:Math.round((performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||0),big:Math.round(window.__lcp),jump:+window.__cls.toFixed(3)})"); r['story'] = round(st); r['kb'] = round(kb[0]); r['scroll'] = g.evaluate(SCROLL); g.evaluate('scrollTo(0,0)'); r['tap'] = g.evaluate(TAP)
        print(dev, h or 'home', json.dumps(r), flush=True); c.close()
    b.close()
