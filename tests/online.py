"""Two members play each other online: two real browsers, the page's own code, and Google's Firestore emulator with our rules in place of
the live database (nothing leaves this machine).   python tests/online.py [hr,ft,pk,...] [phone]"""
import json, subprocess, sys, time, urllib.request, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rules as R
from playwright.sync_api import sync_playwright
for a in sys.argv:
    if a.startswith('port='): R.PORT = int(a[5:]); R.ROOT = R.ROOT.replace('8793', a[5:])
URL = "http://127.0.0.1:8790/local.html"; OUT = "/tmp/bfs_tests"; os.makedirs(OUT, exist_ok=True)
GAMES = (sys.argv[1] if len(sys.argv) > 1 else "tr,ft,pk,hr").split(","); PHONE = "phone" in sys.argv
RUN = subprocess.Popen(["java", "-jar", R.JAR, "--host", "127.0.0.1", "--port", str(R.PORT), "--rules", R.RULES], stdout=open("/tmp/bfs_online.log", "w"), stderr=subprocess.STDOUT)
ERR = []; N = [0, 0]


def page(b, u, name):
    c = b.new_context(viewport={"width": 390, "height": 780} if PHONE else {"width": 1100, "height": 720} if "big" in sys.argv else {"width": 420, "height": 300}, has_touch=PHONE, is_mobile=PHONE); p = c.new_page(); t = R.tok(u)
    c.add_init_script("localStorage.setItem('ff_auth',%s);window.__bfs3dAuto=1;window.__bfs3dFast=1;" % json.dumps(json.dumps({"uid": u, "email": "x@example.com", "rt": "r", "idt": t, "exp": int(time.time() * 1000) + 3.4e6, "verified": True})))
    def db(r):
        q = r.request; url = q.url.replace("https://firestore.googleapis.com", f"http://127.0.0.1:{R.PORT}"); h = {k: v for k, v in q.headers.items() if k in ("authorization", "content-type")}; N[0 if ":commit" in url else 1] += 1
        try:
            with urllib.request.urlopen(urllib.request.Request(url, q.post_data_buffer, h, method=q.method), timeout=20) as f: r.fulfill(status=f.status, body=f.read(), content_type="application/json", headers={"access-control-allow-origin": "*"})
        except urllib.error.HTTPError as e:
            b_ = e.read(); r.fulfill(status=e.code, body=b_, content_type="application/json", headers={"access-control-allow-origin": "*"})
    p.route("**/firestore.googleapis.com/**", db); p.route("**/identitytoolkit.googleapis.com/**", lambda r: r.fulfill(json={"users": [{"localId": u, "email": "x@example.com", "emailVerified": True}]})); p.route("**/securetoken.googleapis.com/**", lambda r: r.fulfill(json={"id_token": t, "refresh_token": "r", "expires_in": "3600", "user_id": u}))
    p.on("pageerror", lambda e: ERR.append(f"{name}: {e}")); p.on("console", lambda m: ERR.append(f"{name}: {m.text}") if m.text.startswith("online") or "BFS arcade" in m.text else None); p.name = name; return p


def main():
    for _ in range(60):
        try: urllib.request.urlopen(f"http://127.0.0.1:{R.PORT}/", timeout=2); break
        except Exception: time.sleep(.4)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-features=WebRtcHideLocalIpsWithMdns"]); A, C = page(b, "ua", "Ann"), page(b, "ub", "Bob")
        for p in (A, C): p.goto(URL + "#s/play/online")
        pid = A.evaluate("FBC.projectId"); R.ROOT = R.ROOT.replace("projects/bfs/", f"projects/{pid}/"); R.NAME = R.NAME.replace("projects/bfs/", f"projects/{pid}/")
        for u, n in (("ua", "Ann"), ("ub", "Bob")): assert R.commit("owner", R.W("profiles/" + u, {"username": n, "uname": n.lower(), "av": "spraycan" if u == "ua" else "flame", "pic": "", "picOk": False}), R.W("usernames/" + n.lower(), {"uid": u}), R.W("users/" + u, {"data": json.dumps({"terms": {"v": A.evaluate("TERMS_V"), "at": "2026-01-01"}, "name": n, "data": {}})}))[0] == 200
        for p in (A, C): p.reload()
        for p in (A, C):
            try: p.wait_for_selector(".onme", timeout=15000)
            except Exception: p.screenshot(path=f"{OUT}/on_fail.png"); print(p.evaluate("JSON.stringify({u:ACC.user,t:ACC.needTerms,m:PROF.me,v:ACC.view,e:ACC.err,o:BFSONLINE.O,h:document.getElementById('hubbody').innerText.slice(0,200)})"), ERR); raise SystemExit(1)
        # friends: ask by name, say yes
        A.fill("#onan", "Bob"); A.click(".onaf .btn"); A.wait_for_timeout(1200); C.evaluate("BFSONLINE.O.t=0;BFS.refresh()"); C.wait_for_selector("[data-ony]", timeout=9000); C.screenshot(path=f"{OUT}/on_request.png"); C.click("[data-ony]"); C.wait_for_selector("[data-onch]", timeout=9000); print("friends ok")
        for g in GAMES:
            t = time.time(); A.evaluate("BFSONLINE.O.t=0"); 
            if g == "hr": A.evaluate("([g])=>BFSONLINE.challenge(g,'ub','Bob')", [g])            # a slow challenge: Ann sets hers up first
            else: A.evaluate("g=>BFSONLINE.quick(g)", g)
            if g == "hr":
                A.wait_for_selector(".onzone", timeout=15000); A.click("[data-x=mix]"); A.screenshot(path=f"{OUT}/on_{g}_set.png"); A.click("[data-x=go]"); A.wait_for_selector("#onok", timeout=9000); A.click("#onok")
                C.evaluate("BFSONLINE.O.t=0;BFS.refresh()"); C.wait_for_selector("[data-one]", timeout=9000); C.screenshot(path=f"{OUT}/on_challenge.png"); C.click("[data-one]"); C.wait_for_selector(".onzone", timeout=15000); C.click("[data-x=mix]"); C.click("[data-x=go]")
                C.wait_for_selector(".a3wrap", timeout=20000); A.evaluate("BFSONLINE.O.t=0;BFS.refresh()"); A.wait_for_selector("[data-one]", timeout=9000); A.click("[data-one]")
            else:
                A.wait_for_selector("#onwt", timeout=9000); A.screenshot(path=f"{OUT}/on_{g}_wait.png"); C.evaluate("g=>BFSONLINE.quick(g)", g)
                C.wait_for_selector(".onvs", timeout=9000); C.wait_for_timeout(700); C.screenshot(path=f"{OUT}/on_{g}_vs.png")
            if g == "dr":
                for p in (A, C): p.wait_for_selector(".oncall", timeout=20000)
                C.screenshot(path=f"{OUT}/on_dr_set.png"); [p.click("[data-x=go]") for p in (A, C)]
            if g == "bx":       # both say yes to a direct line (or, with the word no, one of them does not)
                for p in (A, C): p.wait_for_selector("#onyes", timeout=20000)
                C.screenshot(path=f"{OUT}/on_bx_ask.png"); A.click("#onyes"); C.click("#onno" if "no" in sys.argv else "#onyes")
            shot = 0; end = time.time() + 260; hold = {}
            while time.time() < end and not all(p.query_selector(".onres") or p.query_selector("#onok") for p in (A, C)):
                for p in (A, C):
                    if g == "tr" and p.query_selector(".tro button:not([disabled])"): p.evaluate("document.querySelectorAll('.tro button:not([disabled])')[Math.floor(Math.random()*2)]?.click()")
                time.sleep(.5)
                if 'trace' in sys.argv and int(time.time()) % 6 == 0: print(round(time.time() - t), [p.evaluate("(()=>{const s=window.__bfs3dCur&&window.__bfs3dCur.state&&window.__bfs3dCur.state();return s?[s.phase,s.turn,s.mine&&s.mine.length,s.theirs&&s.theirs.length,s.res,window.__bfs3dCur.t.toFixed(1)].join(' '):document.querySelector('.oncard')?.innerText.slice(0,40)})()") for p in (A, C)], flush=True); time.sleep(.6)
                if not shot and time.time() - t > (26 if g != "tr" else 12): shot = 1; A.evaluate("document.querySelector('.onemo')?.click();document.querySelector('.onem [data-i=\"1\"]')?.click()"); A.screenshot(path=f"{OUT}/on_{g}_play.png"); C.wait_for_timeout(3400); C.screenshot(path=f"{OUT}/on_{g}_play2.png")
            time.sleep(1.5); res = [(p.query_selector(".onres") or p.query_selector(".oncard")).inner_text().split("\n")[0] if p.query_selector(".oncard") else "?" for p in (A, C)]; C.screenshot(path=f"{OUT}/on_{g}_end.png")
            M = [x["document"]["fields"] for x in R.query("ua", "matches", "pl", "ARRAY_CONTAINS", "ua")[1] if "document" in x]; m = sorted(M, key=lambda f: f["at"]["timestampValue"])[-1]; d = {k: R.un(v) for k, v in m.items() if k != "seed"}
            print(f"{g}: {res} · {d['h']['s']}-{d['g']['s']} settled {d['f']} {d['w']} · {time.time() - t:.0f}s · m {d['h']['m'][:50]} / {d['g']['m'][:50]} · {d['h']['k'][:60]}"); 
            if not d["f"] and "slow" not in sys.argv: ERR.append(f"{g}: not settled")
            for p in (A, C): p.evaluate("document.querySelector('.pgon .bfsx')?.click()")
            time.sleep(1)
        a, c = R.get("online/ua"), R.get("online/ub"); print("ratings", a["r"], a["w"], a["l"], a["t"], "|", c["r"], c["w"], c["l"], c["t"], f"| {N[0]} writes, {N[1]} reads"); assert abs(a["r"] + c["r"] - 2000) <= 2 * len(GAMES)
        for p in (A, C): p.evaluate("BFSONLINE.O.t=0;BFS.refresh()"); p.wait_for_timeout(1500)
        A.screenshot(path=f"{OUT}/on_page.png", full_page=True); A.evaluate("memberWipe('ua')"); left = R.get("online/ua"), R.get("friends/ua_ub"); print("account deleted:", left); assert left == (None, None)
        b.close()
    print("ERRORS", ERR[:8]) if ERR else print("online OK"); return bool(ERR)


if __name__ == "__main__":
    try: sys.exit(main())
    finally: RUN.terminate()
