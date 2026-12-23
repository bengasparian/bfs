# Draws the people in the stands, once: sixteen fans, sitting and on their feet cheering, each doing something else, posed and lit with the
# games' own engine and saved as one picture (assets3d/crowd.webp). Thirteen are the players' own bodies and heads in a plain shirt, some
# with a cap; the three women are kept from the sheet before this one (the picture given to this script). Top half: the fans. Bottom half:
# where their shirts are, so each game can give its crowd the teams' colours. The games then stand thousands of them up in the seats
# (web3d/venue.js).
#   python -m http.server 8790 (from the project)   then   python research/crowd_bake.py <the sheet of eight fans before it>
import sys,base64,io
from PIL import Image
from playwright.sync_api import sync_playwright
W,H=128,160
PAGE='''<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.min.js"}}</script><script type="module">
import {THREE,player,setPose} from '/web3d/core.js';import {RoomEnvironment} from '/vendor/three/examples/jsm/environments/RoomEnvironment.js';
const W=128,H=160,K=4,R=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});R.setSize(W*K,H*K);R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;R.setClearColor(0,0);
const S=new THREE.Scene();S.environment=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;const L=new THREE.DirectionalLight('#fff',2);L.position.set(1.5,5,3);S.add(L);
const cam=new THREE.PerspectiveCamera(5.7,W/H,1,60);cam.position.set(0,2.6,15);cam.lookAt(0,1.5,0);
const E={eR:[-1,-.6,.1],eL:[1,-.6,.1]},Y={eR:[-1,.1,-.1],eL:[1,.1,-.1]};
// sitting: hands in the lap, elbows on the knees, arms folded, chin in the hand, at the phone, with a drink, pointing something out, hands
// clasped, turned to the one beside him, clapping, hands on the thighs, an arm over the next seat, a hand at the mouth
const calm=[{hR:[-.08,1.03,.30],hL:[.08,1.02,.32]},{Spine:[0,1,.40],Head:[0,1,.02],hR:[-.10,1.02,.52],hL:[.10,1.02,.52],...E},{hR:[.15,1.20,.25],hL:[-.15,1.15,.28],eR:[-1,-.8,.3],eL:[1,-.8,.3]},{Spine:[.06,1,.24],Head:[-.05,1,.14],hR:[-.03,1.43,.27],hL:[.02,1.12,.32],eR:[-.5,-1,.3],eL:[1,-.6,.2],gR:1},{Spine:[0,1,.18],Head:[0,1,.55],hR:[-.05,1.20,.36],hL:[.05,1.18,.36],eR:[-1,-.9,.1],eL:[1,-.9,.1],gR:.7,gL:.7},{hR:[-.10,1.34,.30],hL:[.18,1.01,.26],eR:[-1,-.8,.1],eL:[1,-.6,.1],gR:.8},
 {Spine:[0,1,.12],hR:[-.26,1.50,.60],hL:[.12,1.03,.30],eR:[-.8,-1,0],eL:[1,-.6,.1],gR:.6},{Spine:[0,1,.30],Head:[0,1,.10],hR:[-.04,1.16,.44],hL:[.04,1.14,.44],...E},{Spine:[.20,1,.10],Head:[.22,1,.06],hR:[-.06,1.06,.32],hL:[.20,1.02,.28],...E},{hR:[-.04,1.27,.38],hL:[.04,1.25,.38],eR:[-1,-.7,0],eL:[1,-.7,0]},{Spine:[0,1,.14],hR:[-.21,1.00,.32],hL:[.21,1.00,.32],eR:[-1,-.2,-.2],eL:[1,-.2,-.2]},{Spine:[-.05,1,-.04],hR:[-.56,1.36,-.02],hL:[.10,1.03,.30],eR:[-.4,-1,-.3],eL:[1,-.6,.1]},{hR:[-.03,1.52,.24],hL:[.04,1.10,.28],eR:[-.7,-1,.2],eL:[1,-.6,.2],gR:.8}];
const cheer=[{hR:[-.32,2.0,.12],hL:[.34,1.98,.1],gR:.9,gL:.9},{hR:[-.05,1.42,.38],hL:[.05,1.40,.38],...E},{hR:[-.28,2.05,.1],hL:[.22,1.05,.2],gR:1},{hR:[-.42,1.9,.05],hL:[.44,1.92,.05]},{hR:[-.06,2.02,.14],hL:[.06,2.02,.14],eR:[-1,.3,0],eL:[1,.3,0]},{hR:[-.20,1.98,.2],hL:[.2,1.45,.38],gR:1,gL:1},{Spine:[0,1,.08],hR:[-.10,1.78,.0],hL:[.12,1.76,.0],...Y},{hR:[-.46,1.72,.18],hL:[.46,1.74,.18]},{hR:[-.10,1.52,.26],hL:[.10,1.52,.26],...E,gR:1,gL:1},{hR:[-.36,1.98,.0],hL:[.18,1.30,.34],gR:.3,gL:1},{hR:[-.24,2.04,.1],hL:[.30,2.0,.08],gR:1,gL:1},{hR:[-.05,1.55,.34],hL:[.05,1.53,.34],...E},{hR:[-.30,1.55,.40],hL:[.40,1.92,.05],gR:1}];
const YAW=[.1,-.12,.2,-.05,.12,-.25,.05,.0,.42,-.15,.18,-.30,-.38],CAP=[1,5,9,11],N=13,out=document.createElement('canvas');out.width=W*N;out.height=H*4;const x=out.getContext('2d');x.imageSmoothingQuality='high';
for(let i=0;i<N;i++){const cap=CAP.includes(i),a=await player(cap?'pitcher':'soccer','#d9d9d9','#d9d9d9','','',undefined,{tone:(i*3+1)%7,seed:i*37+11,weight:[.3,.9,.5,.2,.35,1.1,.6,.4,.8,.3,1.0,.5,.7][i],muscle:.3,tall:1.02});
 for(const n of ['mitt','ball','bat','strap','teeth'])if(a.parts[n])a.parts[n].visible=false;for(const n of ['pants','belt'])if(a.parts[n])a.parts[n].material=new THREE.MeshStandardMaterial({color:['#27364f','#1d2330','#5d5140','#2f3f5e','#22262d','#4b4438'][n==='belt'?1:i%6],roughness:.9});S.add(a.obj);a.look=null;a.play('idle');a.rate=80;a.obj.rotation.y=YAW[i];
 for(let p=0;p<2;p++){setPose(a,(p?cheer:calm)[i],1,true);for(let k=0;k<25;k++)a.update(.05);a.afterContact&&a.afterContact();R.render(S,cam);await new Promise(r=>setTimeout(r,i||p?350:2500));R.render(S,cam);x.drawImage(R.domElement,i*W,p*H,W,H);const old=[];
  a.obj.traverse(n=>{if(n.isMesh&&n.visible){old.push([n,n.material]);n.material=new THREE.MeshBasicMaterial({color:n===a.parts.shirt||n===a.parts.cap?'#fff':'#000',toneMapped:false})}});R.render(S,cam);x.drawImage(R.domElement,i*W,(p+2)*H,W,H);for(const [n,m] of old)n.material=m}
 S.remove(a.obj)}
window.OUT=out.toDataURL('image/png')</script>'''
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist']);pg=b.new_page();pg.on('pageerror',lambda e:print('ERR',e))
    pg.route('**/bake.html',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    pg.goto('http://127.0.0.1:8790/bake.html');pg.wait_for_function('window.OUT',timeout=110000);new=Image.open(io.BytesIO(base64.b64decode(pg.evaluate('OUT').split(',')[1]))).convert('RGBA');b.close()
old=Image.open(sys.argv[1]).convert('RGBA');im=Image.new('RGBA',(W*16,H*4));k=n=0
for c in range(16):
    if c in (3,8,13):src=old.crop(([1,4,6][k]*W,0,[1,4,6][k]*W+W,H*4));k+=1
    else:src=new.crop((n*W,0,n*W+W,H*4));n+=1
    im.paste(src,(c*W,0))
im.save('assets3d/crowd.webp',quality=82,method=6);print(im.size)
