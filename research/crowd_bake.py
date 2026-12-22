# Draws the people in the stands, once: eight fans, sitting quietly and on their feet cheering, posed and lit with the games' own
# engine and saved as one picture (assets3d/crowd.webp). Top half: the fans. Bottom half: where their shirts are, so each game can
# give its crowd the teams' colours. The games then stand thousands of these up in the seats (web3d/venue.js).
#   python -m http.server 8790 (from the project)   then   python research/crowd_bake.py <fan.glb> <fanf.glb>
import sys,base64,io
from PIL import Image
from playwright.sync_api import sync_playwright
PAGE='''<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.min.js"}}</script><script type="module">
import {THREE,athlete,setPose,TONES} from '/web3d/core.js';import * as M from '/web3d/cloth.js';import {RoomEnvironment} from '/vendor/three/examples/jsm/environments/RoomEnvironment.js';
const W=128,H=160,K=3,R=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});R.setSize(W*K,H*K);R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=.9;R.setClearColor(0,0);
const S=new THREE.Scene();S.environment=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;const L=new THREE.DirectionalLight('#fff',2);L.position.set(1.5,5,3);S.add(L);
const cam=new THREE.PerspectiveCamera(5.7,W/H,1,60);cam.position.set(0,2.6,15);cam.lookAt(0,1.5,0);
const calm=[{hR:[-.10,1.02,.30],hL:[.10,1.02,.30]},{hR:[-.14,1.18,.26],hL:[.16,1.12,.24],eR:[-1,-.6,.1],eL:[1,-.6,.1]},{hR:[-.08,1.25,.34],hL:[.10,1.05,.26],gR:.5},{hR:[-.2,1.0,.28],hL:[.2,1.0,.28]}];
const cheer=[{hR:[-.32,2.0,.12],hL:[.34,1.98,.1],gR:.9,gL:.9},{hR:[-.05,1.42,.34],hL:[.05,1.42,.34],upR:[-1,0,0],upL:[1,0,0]},{hR:[-.28,2.05,.1],hL:[.22,1.15,.2],gR:1},{hR:[-.42,1.9,.05],hL:[.44,1.92,.05]}];
const pants=['#27364f','#1d2330','#5d5140','#2f3f5e','#22262d','#6b6252','#2b3a55','#30343c'],fem=[0,1,0,0,1,0,1,0];
const out=document.createElement('canvas');out.width=W*8;out.height=H*4;const x=out.getContext('2d');x.imageSmoothingQuality='high';
for(let i=0;i<8;i++)for(let p=0;p<2;p++){const w=TONES[(i*3+1)%TONES.length],hc=['#17100b','#3a2616','#0f0b09','#5a3a1e','#241611','#8a8580','#6b4423','#120d0a'][i];
 const a=await athlete({build:fem[i]?'fanf':'fan',face:w.f.map(v=>v*.8),mats:{skin:M.skinMat(w.t,{hair:hc,beard:fem[i]?0:[.1,0,.9,.2,0,.6,0,.3][i],scalp:.9,seed:i*3}),eye:M.eyeMat(w.e),shirt:M.clothMat(0,0,'#d9d9d9','#d9d9d9','#d9d9d9'),pants:M.clothMat(1,0,pants[i],pants[i],pants[i]),shoe:M.shoeMat('#222','#222','#ddd'),hair:fem[i]?M.plainMat(hc,.7):M.hairMat(hc)}});
 S.add(a.obj);a.play('idle');a.rate=80;setPose(a,(p?cheer:calm)[i%4],1,true);a.obj.rotation.y=[.1,-.25,.2,-.05,.3,-.15,.05,-.3][i];for(let k=0;k<25;k++)a.update(.05);
 R.render(S,cam);x.drawImage(R.domElement,i*W,p*H,W,H);const old=[];
 a.obj.traverse(n=>{if(n.isMesh&&n.visible){old.push([n,n.material]);n.material=new THREE.MeshBasicMaterial({color:n===a.parts.shirt?'#fff':'#000',toneMapped:false})}});R.render(S,cam);x.drawImage(R.domElement,i*W,(p+2)*H,W,H);S.remove(a.obj)}
window.OUT=out.toDataURL('image/png')</script>'''
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);pg=b.new_page();pg.on('pageerror',lambda e:print('ERR',e))
    pg.route('**/bake.html',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    for n,f in (('fan',sys.argv[1]),('fanf',sys.argv[2])): pg.route(f'**/pro_{n}.glb',(lambda f:lambda r:r.fulfill(path=f))(f))
    pg.goto('http://127.0.0.1:8790/bake.html');pg.wait_for_function('window.OUT',timeout=110000);im=Image.open(io.BytesIO(base64.b64decode(pg.evaluate('OUT').split(',')[1])));im.save('assets3d/crowd.webp',quality=80,method=6);im.save('/tmp/bfs_tests/crowd.png');print(im.size)
