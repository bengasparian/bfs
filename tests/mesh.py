# Does anybody pass through anybody? Measured on the skin and cloth that is drawn, not on the simple shapes the games push apart with.
#   python tests/mesh.py [seconds] [games ...]      (a server on 8790: python -m http.server 8790)
# About 1,300 points of every man's surface are carried along with his bones. A point of one man is inside another when it lies behind the other's
# surface: behind the plane of the three nearest points of it. His own forearms, hands and shins are held against his own trunk and head the same way.
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
JS = """()=>{const S=__bfs3dCur;if(!S||window.__M)return;const V=S.scene.position.constructor,M4=S.scene.matrixWorld.constructor,R={frames:0,pairs:0,pair:[],self:[],worst:[],W:{},ws:[]};window.__M=R;const v=new V,n=new V,m=new M4,b=new M4,z=new V;
 const PART=x=>/Hand/.test(x)?'hand':/ForeArm/.test(x)?'forearm':/Arm|Shoulder/.test(x)?'arm':/UpLeg/.test(x)?'thigh':/Foot|Toe/.test(x)?'foot':/Leg/.test(x)?'shin':/Head|Eye|Neck/.test(x)?'head':'trunk';
 const cache=new WeakMap();const surf=a=>{let c=cache.get(a);if(c)return c;c=[];let tot=0;const L=[];a.obj.traverse(o=>{if(o.isSkinnedMesh&&/head|skin|shirt|pants|glove|sock|shoe|helmet|cuff|sleeve/i.test(Object.keys(a.parts).find(k=>a.parts[k]===o)||'')){L.push(o);tot+=o.geometry.attributes.position.count}});
  for(const o of L){const g=o.geometry,F=g.index.array,AR=new Float32Array(g.attributes.position.count);for(let f=0;f<F.length;f+=3){const X=i=>[g.attributes.position.getX(F[f+i]),g.attributes.position.getY(F[f+i]),g.attributes.position.getZ(F[f+i])],a0=X(0),b0=X(1),c0=X(2),e=[0,1,2].map(i=>b0[i]-a0[i]),h=[0,1,2].map(i=>c0[i]-a0[i]),r=Math.hypot(e[1]*h[2]-e[2]*h[1],e[2]*h[0]-e[0]*h[2],e[0]*h[1]-e[1]*h[0])/6;for(let i=0;i<3;i++)AR[F[f+i]]+=r}const P=g.attributes.position,N=g.attributes.normal,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,st=Math.max(1,Math.round(tot/1300)),sc=1;for(let i=0;i<P.count;i+=st){const w=[];for(let k=0;k<4;k++){const q=sw.getComponent(i,k);if(q>.02)w.push([si.getComponent(i,k),q])}w.sort((x,y)=>y[1]-x[1]);const nm=o.skeleton.bones[w[0][0]].name.replace(/^mixamorig:?/,'');let ar=0;for(let q=i;q<Math.min(P.count,i+st);q++)ar+=AR[q];c.push({o,ar,p:[P.getX(i),P.getY(i),P.getZ(i)],n:[N.getX(i),N.getY(i),N.getZ(i)],w,part:PART(nm),side:/^Left/.test(nm)?'L':/^Right/.test(nm)?'R':'',x:0,y:0,z:0,nx:0,ny:0,nz:0})}}cache.set(a,c);return c};
 const pose=a=>{const c=surf(a),K=new Map();a.obj.updateMatrixWorld(true);for(const q of c){let B=K.get(q.o);if(!B){B={};K.set(q.o,B)}let x=0,y=0,zz=0,nx=0,ny=0,nz=0;for(const [i,w] of q.w){let e=B[i];if(!e)e=B[i]=new M4().multiplyMatrices(q.o.skeleton.bones[i].matrixWorld,q.o.skeleton.boneInverses[i]).multiply(q.o.bindMatrix).elements;const [p0,p1,p2]=q.p,[n0,n1,n2]=q.n;x+=w*(e[0]*p0+e[4]*p1+e[8]*p2+e[12]);y+=w*(e[1]*p0+e[5]*p1+e[9]*p2+e[13]);zz+=w*(e[2]*p0+e[6]*p1+e[10]*p2+e[14]);nx+=w*(e[0]*n0+e[4]*n1+e[8]*n2);ny+=w*(e[1]*n0+e[5]*n1+e[9]*n2);nz+=w*(e[2]*n0+e[6]*n1+e[10]*n2)}
   const s=q.w.reduce((t,u)=>t+u[1],0),l=Math.hypot(nx,ny,nz)||1;q.x=x/s;q.y=y/s;q.z=zz/s;q.nx=nx/l;q.ny=ny/l;q.nz=nz/l}return c};
 const C=.10,key=(x,y,z)=>((Math.floor(x/C)+512)*1048576+(Math.floor(y/C)+512)*1024+Math.floor(z/C)+512);
 const grid=(c,f)=>{const g=new Map();for(const q of c){if(f&&!f(q))continue;const k=key(q.x,q.y,q.z);let l=g.get(k);if(!l)g.set(k,l=[]);l.push(q)}return g};
 // how far behind the other surface this point is: all three nearest points must agree, so a point just past an edge does not count
 const depth=(q,g)=>{const B=[null,null,null],D=[.0196,.0196,.0196];for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(let k=-1;k<2;k++){const l=g.get(key(q.x+i*C,q.y+j*C,q.z+k*C));if(l)for(const r of l){const d=(r.x-q.x)**2+(r.y-q.y)**2+(r.z-q.z)**2;if(d<D[2]){let e=2;while(e>0&&D[e-1]>d){D[e]=D[e-1];B[e]=B[e-1];e--}D[e]=d;B[e]=r}}}if(!B[2])return [0];let m=9;for(const r of B)m=Math.min(m,(r.x-q.x)*r.nx+(r.y-q.y)*r.ny+(r.z-q.z)*r.nz);return [m>0?Math.min(m,Math.sqrt(D[0])):0,B[0]]};
 // and it must be inside in truth: the solid angle the whole surface fills as seen from there (a full turn inside, none outside), which no opening can fool
 const inside=(q,c)=>{let w=0;for(const r of c){const x=r.x-q.x,y=r.y-q.y,z=r.z-q.z,d=x*x+y*y+z*z;if(d>1e-6)w+=r.ar*(x*r.nx+y*r.ny+z*r.nz)/(d*Math.sqrt(d)+1e-5)}return w/12.566>.5};
 const men=()=>{const o=[];S.scene.traverse(n=>{if(n.__ath||(n.userData&&n.userData.ath))o.push(n.__ath||n.userData.ath)});return [...new Set(o)].filter(a=>{let p=a.obj;while(p){if(!p.visible)return false;p=p.parent}return a.parts})};
 let t0=0;const tick=()=>{requestAnimationFrame(tick);if(!S.alive||S.t-t0<.12)return;t0=S.t;const L=men(),P=new Map();R.frames++;const at=a=>P.get(a)||(P.set(a,pose(a)),P.get(a));let near=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)if(L[i].obj.position.distanceToSquared(L[j].obj.position)<2)near.push([L[i],L[j]]);
  let mx=0,who='';for(const [a,b] of near.slice(0,14)){const A=at(a),Bq=at(b),ga=grid(A),gb=grid(Bq);let d2=0,w='',cnt=0;for(const [X,g,Y] of [[A,gb,Bq],[Bq,ga,A]])for(const q of X){const [d,r]=depth(q,g);if(d>.012&&d>d2&&inside(q,Y)){d2=d;w=q.part+' in '+r.part}}R.pair.push(+(d2*100).toFixed(1));if(d2>.03){R.W[w]=(R.W[w]||0)+1}if(d2>mx){mx=d2;who=w+' '+(a.k||'')+'/'+(b.k||'')+' '+[a.mv&&a.mv.name,b.mv&&b.mv.name,a.down?'down':'',b.down?'down':'',a.rag?'rag':'',b.rag?'rag':''].filter(Boolean).join(',')}}
  if(mx>.03)R.worst.push([+(mx*100).toFixed(1),+S.t.toFixed(1),who]);
  for(const a of L.slice(0,6).concat(near.flat()).filter((x,i,y)=>y.indexOf(x)===i).slice(0,8)){const c=at(a),own=c.filter(q=>q.part==='trunk'||q.part==='head'||q.part==='thigh'||q.part==='arm'),rl=c.filter(q=>/shin|foot|thigh/.test(q.part)&&q.side==='R'),g=grid(c,q=>q.part==='trunk'||q.part==='head');let d2=0,w='';for(const q of c)if(q.part==='hand'||q.part==='forearm'||q.part==='shin'||q.part==='foot'){const [d]=depth(q,g);if(d>.012&&d>d2&&inside(q,own)){d2=d;w=q.part}}
   const gl=grid(c,q=>/shin|foot/.test(q.part)&&q.side==='R');for(const q of c)if(/shin|foot/.test(q.part)&&q.side==='L'){const [d]=depth(q,gl);if(d>.012&&d>d2&&inside(q,rl)){d2=d;w='legs crossed'}}R.self.push(+(d2*100).toFixed(1));if(d2>.03)R.ws.push([+(d2*100).toFixed(1),+S.t.toFixed(1),w+' '+(a.k||'')+' '+(a.mv&&a.mv.name||'')])}};tick()}"""
Q = dict(hoops='&k=classic&lv=2', oneone='&k=one&lv=2', football='&k=classic&lv=2', baseball='', hockey='&k=classic&lv=2', soccer='&k=classic&lv=2', boxing='&k=classic&lv=2')
SEC = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 60; ONLY = [a for a in sys.argv[1:] if not a.isdigit()] or list(Q)
def go(g):
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=d3d11', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 640, 'height': 400}); e = []; pg.on('pageerror', lambda x: e.append(str(x)[:200]))
        n = 'hoops' if g == 'oneone' else g; R = []; left = SEC
        for _ in range(6):
            pg.goto(f'http://127.0.0.1:8790/tests/game.html?g={n}&auto=2&q=0{Q[g]}'); pg.wait_for_function("window.__bfs3dCur&&window.__bfs3dCur.t>1.2", timeout=90000); pg.evaluate(JS); t = 0
            while t < left:
                pg.wait_for_timeout(3000); t += 3
                if not pg.evaluate('!!(window.__bfs3dCur&&window.__bfs3dCur.alive)'): break
            R.append(pg.evaluate('window.__M')); left -= t
            if left < 5: break
        b.close(); return g, R, e
bad = []
with ThreadPoolExecutor(int(os.environ.get('W', 3))) as ex:
    for g, R, e in ex.map(go, ONLY):
        P = sorted(x for r in R for x in r['pair']); S = sorted(x for r in R for x in r['self']); q = lambda a, f: a[int(len(a) * f)] if a else 0; W = {}
        for r in R:
            for k, v in r['W'].items(): W[k] = W.get(k, 0) + v
        over = lambda a, c: 100 * sum(x > c for x in a) / max(1, len(a))
        print(f"{g}: {sum(r['frames'] for r in R)} looks, {len(P)} pairs close together. Into each other, cm: 95 in 100 under {q(P, .95)}, 99 under {q(P, .99)}, most {P[-1] if P else 0}; over 3 cm {over(P, 3):.1f}%, over 6 {over(P, 6):.1f}%. Into himself: 99 under {q(S, .99)}, most {S[-1] if S else 0}, over 3 cm {over(S, 3):.1f}%. Errors {e[:2]}")
        print('   ', sorted(W.items(), key=lambda x: -x[1])[:6], '| worst', sorted((w for r in R for w in r['worst']), reverse=True)[:4], '| own', sorted((w for r in R for w in r['ws']), reverse=True)[:3], flush=True)
        if os.environ.get('DETAIL'): print('    over 6 cm:', *sorted((w for r in R for w in r['worst'] if w[0] > 6), key=lambda w: w[2]), sep='\n      ')
        if over(P, 6) > 1 or over(S, 6) > 1 or e or len(S) < 50 or (g not in ('baseball',) and len(P) < 20): bad.append(g)      # (nobody seen is no pass)
print('BAD: ' + ', '.join(bad) if bad else 'nobody passes through anybody'); sys.exit(bool(bad))
