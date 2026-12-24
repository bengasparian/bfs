# Puts the recorded moves back on the ground. A recording's hip height was set for another body, so ours ran, cut and shot 5 to 25 cm above
# the floor. Every move is played on the real model in a browser and the height of his lower sole is measured on each frame; the part of
# it his feet never close within .3 s either side is taken off the hips. A stride or a jump keeps all of its own air (a jump off
# the floor is shorter than that window, and the hurdle, which is not, gets one number for the whole move). Dives, rolls and falls, where
# the feet are supposed to be up, and boxing, which plants its own feet, are left alone. Running it twice changes nothing.
#   python -m http.server 8790   (in the repo)      python research/moves_ground.py [--check]
import base64,json,os,sys
import numpy as np
from playwright.sync_api import sync_playwright
HERE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets3d');FILES=['moves','moves_baseball','moves_basketball','moves_football','moves_soccer']
SKIP={'divef','leap','fallb','upf','upb','roll'};FLAT={'hurdle'};CHECK='--check' in sys.argv
JS='''async files=>{while(!window.A||A.length<1)await new Promise(r=>setTimeout(r,100));S.onFrame=()=>{};const p=A[0],out={};p.obj.position.set(0,0,0);p.obj.rotation.set(0,0,0);p.look=null;p.lean=()=>{};
 for(const f of files){const j=await fetch('/assets3d/'+f+'.json',{cache:'no-store'}).then(r=>r.json());for(const n in j.moves){const m=j.moves[n],L=[];for(let i=0;i<m.n;i++){p.mv=null;p._from=null;p.pose={};for(const s in p.feet){p.feet[s].on=false;p.feet[s].st=-1;p.feet[s].e.set(0,0,0)}/* (each frame by itself: no foothold kept from another one) */p.move(n,{at:(i-m.key)/m.fps,rate:0,hold:true,cut:true});for(let k=0;k<3;k++)p.update(.08);L.push(p.sole())}out[f+'/'+n]=L}}return out}'''
def off(c,fps,loop,flat):
    n=len(c);c=np.maximum(c,0)
    if flat: return np.full(n,c.min())
    w=int(round(.30*fps));ix=np.arange(n)[:,None]+np.arange(-w,w+1);ix=ix%max(n-1,1) if loop else ix.clip(0,n-1);return c[ix].min(1)[ix].mean(1)      # the lowest near each frame, then smoothed: never more than the clearance itself
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-angle=d3d11','--ignore-gpu-blocklist']);g=b.new_page(viewport={'width':200,'height':200})
    C={}
    for s,fs in (('basketball',['moves','moves_basketball']),('football',['moves_football']),('soccer',['moves_soccer']),('baseball',['moves_baseball'])):
        g.goto('http://127.0.0.1:8790/tests/look.html?q=0&s='+s);C.update(g.evaluate(JS,fs))
    b.close()
worst=0
for f in FILES:
    path=os.path.join(HERE,f+'.json');raw=open(path,encoding='utf-8').read();J=json.loads(raw);nb=len(J['bones']);ch=0
    for n,m in J['moves'].items():
        if n in SKIP: continue
        c=np.array(C[f+'/'+n]);o=off(c,m['fps'],m.get('loop'),n in FLAT);worst=max(worst,o.max())
        a=np.frombuffer(base64.b64decode(m['d']),'<i2').copy();k=m['n']*nb*(3 if m.get('q3') else 4);assert len(a)==k+m['n']*3,(n,len(a),k)
        a[k+1::3]=np.round(a[k+1::3]-o*4096).astype('<i2');m['d']=base64.b64encode(a.tobytes()).decode();ch+=1;print('%-18s %-11s feet %5.1f cm up at the middle frame, %4.1f after'%(f,n,np.median(c)*100,np.median(c-o)*100))
    if not CHECK: open(path,'w',encoding='utf-8',newline='').write(json.dumps(J,separators=(',',':'),ensure_ascii=False));print(f,ch,'moves,',len(raw),'to',os.path.getsize(path),'bytes')
print('the most taken off anywhere: %.1f cm'%(worst*100))
if CHECK: sys.exit(bool(worst>.025))
