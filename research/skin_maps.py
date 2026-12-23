# Makes the pictures the players' skin is drawn with (assets3d/skin/*.webp), from MakeHuman's photographed skins (CC0 1.0) and a Blender bake.
#   python research/skin_maps.py <work folder with body.npz> <out folder> [blender.exe]
# Colour: each photograph is divided by its own average skin colour, so any man can have any tone and keep the lips, ears, freckles and the shadow of
# cropped hair of a real one. Surface: a height for every point of the skin (the photographs' own lines, pores, creases at the knuckles, veins and
# tendons, lip lines) is turned into surface directions, and Blender works out where light is shut out and where it shines through.
# Every number is kept in brightness, four pictures to a sheet, because .webp blurs colour; web3d/faces.js puts them back together.
import os,sys,subprocess,json,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur,distance_transform_edt
from scipy.spatial import cKDTree
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
WORK,OUT=sys.argv[1:3];BL=sys.argv[3] if len(sys.argv)>3 else r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
ART=os.environ.get('BFS_ART',os.path.expanduser('~/.bfs-art'));os.makedirs(OUT,exist_ok=True)
D=np.load(WORK+'/body.npz',allow_pickle=False);pos,quads,uv,W,names,eyeC,HV=[D[k] for k in('pos','quads','uv','W','names','eyeC','headuv')];JI={n:i for i,n in enumerate(names)}
HW,HH,BS=768,1536,1536
rng=np.random.default_rng(5)
def photo(p): return np.asarray(Image.open(p).convert('RGB'),float)/255
lin=lambda x:np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def raster(sel,UV,w,h,vals):      # carries numbers known at the points of the body to every dot of a picture (bilinear over each four-cornered face)
    out=np.zeros((h,w,vals.shape[1]));on=np.zeros((h,w),bool)
    for q in quads[sel]:
        for t in((0,1,2),(0,2,3)):
            a=UV[q[list(t),1]]*[w,h];lo=np.floor(a.min(0)-1.5).astype(int);hi=np.ceil(a.max(0)+1.5).astype(int);gx,gy=np.meshgrid(np.arange(max(lo[0],0),min(hi[0],w-1)+1),np.arange(max(lo[1],0),min(hi[1],h-1)+1));P=np.stack([gx.ravel()+.5,gy.ravel()+.5],1)
            m=np.array([a[1]-a[0],a[2]-a[0]]).T;dt=np.linalg.det(m)
            if abs(dt)<1e-9 or not len(P): continue
            c=(P-a[0])@np.linalg.inv(m).T;b=np.stack([1-c.sum(1),c[:,0],c[:,1]],1);s=np.sqrt(abs(dt));e=b.min(1)>-1.2/s;x=P[e].astype(int);nw=~on[x[:,1],x[:,0]]|(b[e].min(1)>=-1e-6);x=x[nw];out[x[:,1],x[:,0]]=b[e][nw]@vals[q[list(t),0]];on[x[:,1],x[:,0]]=True
    return out,on
def spread(a,on):      # beyond the edge of the skin the picture carries on, so nothing bleeds in at the seams
    i=distance_transform_edt(~on,return_indices=True)[1];return a[i[0],i[1]]
quv=uv[quads[:,:,1]];inh=((quv[:,:,0]>.638)&(quv[:,:,1]>.145)&(quv[:,:,1]<.82)).all(1);strip=(HV[quads[:,:,1]][:,:,1]>1472/1536).all(1)&(quv[:,:,0]>0).all(1)
strip&=((quv[:,:,0]>.757)&(quv[:,:,0]<.925)&(quv[:,:,1]<.137)).all(1)|((quv[:,:,0]<.152)&(quv[:,:,1]>.546)&(quv[:,:,1]<.634)).all(1);hsel=inh|strip;bsel=~hsel
buv=np.stack([uv[:,0],1-uv[:,1]],1);nrm=np.zeros_like(pos);qv=quads[:,:,0];n=np.cross(pos[qv[:,2]]-pos[qv[:,0]],pos[qv[:,3]]-pos[qv[:,1]])
for k in range(4): np.add.at(nrm,qv[:,k],n)
nrm/=np.linalg.norm(nrm,axis=1,keepdims=True)+1e-12;V=np.hstack([pos,nrm,W[:,[JI['Head']]]])
HP,hon=raster(hsel,HV,HW,HH,V);BP,bon=raster(bsel,buv,BS,BS,np.hstack([pos,nrm,W]));print('points placed',hon.mean().round(2),bon.mean().round(2),flush=True)
# ------------------------------------------------------------------ colour
S_=ART+'/system/skins/';K=ART+'/skins02/skins/'
FACES={'dk1':S_+'young_african_male/young_darkskinned_male_diffuse.png','dk2':S_+'middleage_african_male/middleage_darkskinned_male_diffuse.png','lt1':S_+'young_caucasian_male2/young_lightskinned_male_diffuse2.png','lt2':S_+'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png','fr':K+'toigo_light_skin_male_freckles/young_lightskinned_male_diffuse_Freckles.png','as':S_+'young_asian_male/young_lightskinned_male_diffuse3.png'}
def code(r): return np.clip(np.sqrt(np.clip(r,0,2.25)/2.25),0,1)
def save(a,name,q=84):
    im=Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'));im.save(f'{OUT}/{name}.webp',quality=q,method=6);print(' ',name,im.size,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB',flush=True)
light=[]
for k,p in FACES.items():
    a=lin(photo(p));cheek=a[1060:1110,1610:1680].reshape(-1,3);torso=a[700:900,500:900].reshape(-1,3);ref=np.median(torso,0);h=np.ones((HH,HW,3))*ref;h[:1472]=a[320:1792,1280:2048]
    face=np.median(a[930:1180,1640:1720].reshape(-1,3),0);r=h/ref;wd=1-.55*np.clip((1.60-HP[:,:,1])/.05,0,1)[:,:,None];r=r*(1-wd)+r*(ref/face)**.6*wd      # the face takes the tone chosen for the man; it eases into the photograph's own neck
    r[1472:]=[.62,.26,.24];r[1472:,108:]=[.75,.42,.38];r=spread(r,hon);save(code(r),'head_'+k)
    if k in('dk1','lt1'):
        b=np.asarray(Image.fromarray((code(a/ref)*255).astype('u1')).resize((BS,BS),Image.LANCZOS),float)/255
        # what a uniform always covers is plain skin here: the picture is for arms, legs, neck and a boxer's chest, nothing else
        y_=BP[:,:,1];hide=blur(((y_>.70)&(y_<1.03)&(np.abs(BP[:,:,0])<.30)|((y_>1.24)&(y_<1.37)&(np.hypot(np.abs(BP[:,:,0])-.098,y_-1.306)<.026)&(BP[:,:,2]>0))).astype(float),6)[:,:,None]*bon[:,:,None];hide=np.clip(hide*1.6,0,1);tone_=np.median(b[bon&(y_>1.05)&(y_<1.24)],0);b=b*(1-hide)+(tone_+(rng.random((BS,BS,1))-.5)*.03)*hide
        w=blur(bon.astype(float),14);soft=np.stack([blur(b[:,:,c]*bon,14)/np.maximum(w,1e-3) for c in range(3)],2);b[~bon]=np.where((w>.02)[...,None],soft,tone_)[~bon];save(b,'body_'+k[:2],80)
    if k in('lt1','lt2','as'): light.append((a@[.3,.6,.1]))
# ------------------------------------------------------------------ height, in metres
L=np.mean([np.log(np.maximum(x,.01)) for x in light],0)
def fine(l,a,b): return blur(l,a)-blur(l,b)
def noise(P,f,seed):
    r=np.random.default_rng(seed).random((32,32,32));q=P*f+100;i=np.floor(q).astype(int);g=q-i;g=g*g*(3-2*g);o=0
    for x in(0,1):
        for y in(0,1):
            for z in(0,1): o=o+r[(i[...,0]+x)%32,(i[...,1]+y)%32,(i[...,2]+z)%32]*np.where(x,g[...,0],1-g[...,0])*np.where(y,g[...,1],1-g[...,1])*np.where(z,g[...,2],1-g[...,2])
    return o
def cells(P,on,step,seed):      # distance to the nearest pore and to the border between two of them, in units of their spacing
    q=P[on][:,:3];r=np.random.default_rng(seed);u,_=np.unique(np.floor(q/step).astype(int),axis=0,return_index=True);pts=(u+r.random((len(u),3)))*step;d=cKDTree(pts).query(q,k=2,workers=4)[0]/step;o=np.ones((*on.shape,2));o[on]=np.stack([d[:,0],d[:,1]-d[:,0]],1);return o
s01=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
p=HP[:,:,:3];ec=eyeC.mean(0);X=np.abs(p[:,:,0]);dy=p[:,:,1]-ec[1];dz=p[:,:,2]-ec[2];l=np.zeros((HH,HW));l[:1472]=L[320:1792,1280:2048]
SK=Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets3d','skin.webp')).convert('RGB').resize((768,1472),Image.LANCZOS);SK=np.vstack([np.asarray(SK,float)/255,np.zeros((64,768,3))]);lips=SK[:,:,0];scalp=np.clip((SK[:,:,2]-.52)/.48,0,1);beard=np.where(SK[:,:,2]<.51,np.clip(SK[:,:,2]/.48,0,1),0)
c=cells(HP,hon,.00105,2);nose=np.exp(-(X/.030)**2-((dy+.035)/.030)**2);cheeks=np.exp(-((X-.040)/.026)**2-((dy+.035)/.032)**2);fore=np.exp(-((dy-.045)/.030)**2)*(dz>-.05);pr=.35+.9*nose+.8*cheeks+.4*fore
hh=np.clip(fine(l,.6,5),-.25,.25)*.00055*(1-.8*scalp)+np.clip(fine(l,3,16),-.3,.3)*.0012*(1-scalp)-np.exp(-(c[:,:,0]/.33)**2)*.00007*pr*(1-lips)*(1-.6*scalp)+np.clip(c[:,:,1]*2,0,1)*.000022
hh+=lips*(-.00008*np.exp(-((np.sin(p[:,:,0]*1500+noise(p,260,3)*5)-1)/.55)**2))                                            # the fine upright lines of the lips
hh+=-.00016*np.exp(-((np.sin((dy+.12*X**2*8)*520+noise(p,70,4)*2.2)-1)/.35)**2)*np.exp(-((dy-.046)/.022)**2)*s01((.045-X)/.02)*(dz>-.02)      # faint lines across the forehead
hh+=-.00028*np.exp(-((np.sin(np.arctan2(dy+.004,X-.050)*17+noise(p,150,6))-1)/.4)**2)*np.exp(-((X-.052)/.007)**2-((dy)/.012)**2)               # crow's feet
hh+=(noise(p,1700,8)-.5)*.00006*beard
P=BP[:,:,:3];wt=BP[:,:,6:];c2=cells(BP,bon,.0016,9);hb=np.asarray(Image.fromarray(L.astype('f4')).resize((BS,BS),Image.LANCZOS));hand=sum(wt[:,:,JI[n]] for n in names if 'Hand' in n);fore_=wt[:,:,JI['LeftForeArm']]+wt[:,:,JI['RightForeArm']];ny=BP[:,:,4]
hB=np.clip(fine(hb,.6,5),-.25,.25)*.00045+np.clip(fine(hb,3,14),-.3,.3)*.0008-np.exp(-(c2[:,:,0]/.30)**2)*.00006+np.clip(c2[:,:,1]*2.2,0,1)*.00005*(1+hand)
ridge=lambda x,w:np.exp(-(x/w)**2);ax=np.abs(P[:,:,0]);z=P[:,:,2]+.022
vein=ridge(z-.016-.012*np.sin(ax*31+1)-.010*(noise(P,34,11)-.5),.0021)+ridge(z+.014+.010*np.sin(ax*26)-.012*(noise(P,30,12)-.5),.0019)*.8+ridge(z-.002-(ax-.60)*.22-.010*(noise(P,40,13)-.5),.0017)*.7
hB+=vein*.00085*fore_*s01((ax-.46)/.06)*s01(ny*1.4+.35)
for s,X_ in(('Left',1),('Right',-1)):
    up=s01(ny*2);J=lambda n:np.array(HJ[s+n]);HJ=json.load(open(WORK+'/joints.json')) if os.path.exists(WORK+'/joints.json') else None
    if not HJ: break
    w=J('Hand')
    for f in('Index','Middle','Ring','Pinky'):      # tendons fan out from the wrist to each knuckle; the skin bunches over every joint
        a=J('Hand'+f+'1');u=(a-w)[[0,2]];ln=np.linalg.norm(u);u/=ln;q=P[:,:,[0,2]]-w[[0,2]];t=q@u;d=q@np.array([-u[1],u[0]]);hB+=.00075*ridge(d,.0024)*s01(t/ln*2.5)*s01((ln*1.02-t)/.012)*up*wt[:,:,JI[s+'Hand']]
        for k in(1,2,3):
            a=J(f'Hand{f}{k}');b=J(f'Hand{f}{k+1}') if s+f'Hand{f}{k+1}' in HJ else a+(a-J(f'Hand{f}{k-1}'));u=(b-a)/np.linalg.norm(b-a);t=(P-a)@u;own=wt[:,:,JI[s+f'Hand{f}{k}']]+(wt[:,:,JI[s+f'Hand{f}{k-1}']] if k>1 else 0);hB+=own*np.exp(-(t/.0052)**2)*(-.00034*np.exp(-((np.sin(t*3300+noise(P,420,20+k)*2.4)-1)/.6)**2)+(.0004 if k==1 else .0001)*up)
    pm=s01(-ny*2)*wt[:,:,JI[s+'Hand']];hB-=pm*.0005*(ridge(P[:,:,0]*X_-(w[0]*X_+.052)-.02*np.sin((P[:,:,2]-w[2])*38),.0012)+ridge(P[:,:,0]*X_-(w[0]*X_+.070)+.012*np.cos((P[:,:,2]-w[2])*40),.0011))
np.savez(WORK+'/height.npz',head=spread(hh,hon).astype('f4'),body=spread(hB,bon).astype('f4'),hsel=hsel,bsel=bsel)
r=subprocess.run([BL,'--background','--factory-startup','--python-exit-code','1','--python',os.path.join(os.path.dirname(os.path.abspath(__file__)),'skin_bake.py'),'--',WORK],capture_output=True,text=True)
if r.returncode: sys.exit(r.stdout[-1500:]+r.stderr[-1500:])
Z=np.load(WORK+'/baked.npz');ao,th=Z['ao'],Z['thin'];print('baked',flush=True)
def facing(h,P,on):      # which way each dot of the surface looks: how steeply the height climbs per metre of skin, across the picture and up it
    h=spread(h,on);P=spread(P,on);g=lambda a,x:np.gradient(a,axis=x);du=np.linalg.norm(g(P,1),axis=2);dv=np.linalg.norm(g(P,0),axis=2);m=np.median(du[on]);x=-g(h,1)/np.clip(du,m*.3,m*4);y=g(h,0)/np.clip(dv,m*.3,m*4);k=1/np.sqrt(1+x*x+y*y);e=distance_transform_edt(on)>2;return np.clip(np.stack([x*k*e*1.4+.5,y*k*e*1.4+.5],2),0,1)      # nearly three times as steep as life: the games' cameras stand far back
hn=facing(hh,HP[:,:,:3],hon);bn=facing(hB,BP[:,:,:3],bon);print('steepness',(hn[hon]-.5).std().round(3),(bn[bon]-.5).std().round(3))
cav=np.clip(1+(hh-blur(hh,4))*2600,.55,1.12);sheet=lambda *T:np.vstack([np.hstack(T[:2]),np.hstack(T[2:4])]) if len(T)==4 else np.hstack(T)
save(sheet(spread(hn[:,:,0],hon),spread(hn[:,:,1],hon),spread(np.clip(ao*cav,0,1),hon),spread(th,hon)),'head_detail',72);save(sheet(spread(bn[:,:,0],bon),spread(bn[:,:,1],bon)),'body_detail',70)
# ------------------------------------------------------------------ where things grow: lips, scalp, beard, and three shapes of eyebrow
q=HP[hon][:,:3];tree=cKDTree(q);yx=np.argwhere(hon);brows=[]
import athlete_proxy as AP
for nm in('eyebrow008','eyebrow004','eyebrow009'):
    pt,f,ot=AP.fitted(f'{ART}/system/eyebrows/{nm}/{nm}.mhclo',WORK);im=np.asarray(Image.open(f'{ART}/system/eyebrows/{nm}/{nm}.png').convert('RGBA'),float)/255;h_,w_=im.shape[:2];M=np.zeros((HH,HW));N=260
    for t in f:
        a=rng.random((N*N//6,2));fl=a.sum(1)>1;a[fl]=1-a[fl];b=np.stack([1-a.sum(1),a[:,0],a[:,1]],1);P3=b@pt[t[:,0]];U=b@ot[t[:,1]];al=im[np.clip(((1-U[:,1]%1)*h_).astype(int),0,h_-1),np.clip((U[:,0]%1*w_).astype(int),0,w_-1),3];d,i=tree.query(P3,workers=4);ok=d<.006;np.maximum.at(M,(yx[i[ok],0],yx[i[ok],1]),al[ok])
    brows.append(np.clip(blur(M,.6)*1.25,0,1))
half=lambda a:np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('u1')).resize((HW//2,HH//2),Image.LANCZOS),float)/255
save(np.vstack([np.hstack([half(x) for x in(lips,scalp,beard)]),np.hstack([half(x) for x in brows])]),'head_masks',80)
