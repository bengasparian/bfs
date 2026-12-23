# The players' hair: cards and strands fitted to the games' head, from MakeHuman's hairstyles (CC0 1.0), and locs grown here strand by strand.
#   python research/hair_build.py <work folder> <out folder (assets3d)>      then node research/faces_pack.mjs <work> <out>
# Every style is one small mesh (points in metres on the resting body, texture coordinates) and one grey sheet: brightness left, coverage right.
import os,sys,json,numpy as np
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import athlete_proxy as AP
WORK,OUT=sys.argv[1:3];ART=os.environ.get('BFS_ART',os.path.expanduser('~/.bfs-art'));os.makedirs(OUT+'/skin',exist_ok=True)
D=np.load(WORK+'/body.npz');pos,quads,uv=D['pos'],D['quads'],D['uv'];u=uv[quads[:,:,1]];hd=quads[((u[:,:,0]>.638)&(u[:,:,1]>.145)&(u[:,:,1]<.82)).all(1)][:,:,0];n=np.zeros_like(pos);c=np.cross(pos[hd[:,2]]-pos[hd[:,0]],pos[hd[:,3]]-pos[hd[:,1]])
for k in range(4): np.add.at(n,hd[:,k],c)
hv=np.unique(hd);N=n[hv]/np.linalg.norm(n[hv],axis=1,keepdims=True);HP=pos[hv];T=cKDTree(HP);ec=D['eyeC'].mean(0)
def out(p,gap):      # no point of the hair may be under the scalp
    d,i=T.query(p,k=4);w=1/np.maximum(d,1e-5);w/=w.sum(1,keepdims=True);s=((p[:,None]-HP[i])*N[i]*w[:,:,None]).sum((1,2));nn=(N[i]*w[:,:,None]).sum(1);return p+nn*np.maximum(gap-s,0)[:,None],s
def normals(p,F):
    x=np.cross(p[F[:,1]]-p[F[:,0]],p[F[:,2]]-p[F[:,0]]);o=np.zeros_like(p)
    for k in range(3): np.add.at(o,F[:,k],x)
    return o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-12)
def put(name,p,F,U,blob,head,own=None):      # light falls on hair as on a soft round mass: the direction of each card is bent toward that of the head
    q=normals(p,F);r=p-(ec+[0,.030,-.085]);r/=np.linalg.norm(r,axis=1,keepdims=True);q=np.where((q*r).sum(1,keepdims=True)<0,-q,q);q=q*.35+r*.65;q/=np.linalg.norm(q,axis=1,keepdims=True);s=out(p,-9)[1];q=q if own is None else own
    V=np.zeros((len(p),8),'<i2');V[:,:3]=np.round(p*16000);V[:,3]=np.round(np.clip(s,0,.12)*20000);V[:,4:6]=np.round(np.clip(U,0,1)*32767);qo=q/np.abs(q).sum(1,keepdims=True);o=np.where(qo[:,2:3]>=0,qo[:,:2],(1-np.abs(qo[:,1::-1]))*np.where(qo[:,:2]>=0,1,-1));V[:,6:8]=np.round(o*32767)
    c=p[F].mean(1);k=np.round((c-c.min(0))/.02).astype(int);F=F[np.lexsort(k.T)];head.append({'name':name,'n':len(p),'f':int(F.size)});blob.append((V,F.astype('<u4')));print(f'  {name}: {len(p)} points, {len(F)} triangles')
blob=[];head=[]
S_=ART+'/system/hair/';H1=ART+'/hair01/hair/'
STY={'short01':(S_+'short01/short01.mhclo',S_+'short01/short01_diffuse.png'),'hair02':(H1+'culturalibre_hair_02/culturalibre_hair_02.mhclo',H1+'culturalibre_hair_02/male02_diffuse_black.png')}
for nm,(clo,png) in STY.items():
    p,f,ot=AP.fitted(clo,WORK);key,inv=np.unique(f.reshape(-1,2),axis=0,return_inverse=True);F=inv.reshape(-1,3);P=out(p,.0012)[0][key[:,0]];U=ot[key[:,1]]*[1,-1]+[0,1]
    im=np.asarray(Image.open(png).convert('RGBA').resize((512,512),Image.LANCZOS),float)/255;a=im[:,:,3];l=im[:,:,:3]@[.3,.6,.1];on=a>.5;l=np.clip(.5*l/np.median(l[on]),0,1) if on.any() else l;l=np.where(a>.02,l,.4)
    Image.fromarray((np.hstack([l,a])*255).astype('u1')).save(f'{OUT}/skin/hair_{nm}.webp',quality=74,method=6);put(nm,P,F,U,blob,head)
# the scalp itself, for hair drawn in thin layers (buzzed sides, an afro, a crop, cornrows): how far each point is from the hairline goes along
def line(p):
    x=np.abs(p[:,0]);z=p[:,2]-ec[2];y=p[:,1]-ec[1];front=.070-6*np.maximum(x-.045,0)**1.5;t=np.clip((-z-.045)/.030,0,1);back=np.clip((-z-.085)/.045,0,1);return y-(front*(1-t)+(.004*(1-back)-.055*back)*t)
F=np.vstack([hd[:,[0,1,2]],hd[:,[0,2,3]]]);h=line(pos);ear=(np.abs(pos[:,0])>.081)&(pos[:,1]-ec[1]<.028);F=F[(h[F]>-.012).all(1)&~ear[F].any(1)]
for _ in range(1):      # twice as fine, so the outline is round
    mid={};PP=list(pos);nn=list(n);hh=list(h);G=[]
    def m(a,b):
        k=(min(a,b),max(a,b))
        if k not in mid: mid[k]=len(PP);PP.append((PP[a]+PP[b])/2);nn.append(nn[a]/np.linalg.norm(nn[a])+nn[b]/np.linalg.norm(nn[b]));hh.append((hh[a]+hh[b])/2)
        return mid[k]
    for a,b,c_ in F: x,y,z=m(a,b),m(b,c_),m(c_,a);G+=[[a,x,z],[x,b,y],[z,y,c_],[x,y,z]]
F=np.array(G);u_,F=np.unique(F,return_inverse=True);F=F.reshape(-1,3);cp=np.array(PP)[u_];cn=np.array(nn)[u_];cn/=np.linalg.norm(cn,axis=1,keepdims=True)
put('cap',cp,F,np.stack([np.clip(np.array(hh)[u_]*4+.2,0,1),0*u_],1),blob,head,cn)
# locs: ropes that leave the scalp, bend over and hang, thicker at the root, each with its own length and drift
rng=np.random.default_rng(4);hair=lambda p:(p[:,1]-ec[1]>.072-6*np.maximum(np.abs(p[:,0])-.045,0)**1.5)|((p[:,2]-ec[2]<-.085)&(p[:,1]-ec[1]>-.030))
cand=HP[hair(HP)&~((np.abs(HP[:,0])>.074)&(HP[:,1]-ec[1]<.034))];P_=[];F_=[];U_=[];seeds=[]
tri=np.vstack([hd[:,[0,1,2]],hd[:,[0,2,3]]]);smp=[]
for t in tri:
    q=pos[t];ar=np.linalg.norm(np.cross(q[1]-q[0],q[2]-q[0]))/2
    for _ in range(rng.poisson(ar*9e5)): a,b=rng.random(2);a,b=(1-a,1-b) if a+b>1 else (a,b);smp.append(q[0]*(1-a-b)+q[1]*a+q[2]*b)
smp=np.array(smp);smp=smp[hair(smp)&~((np.abs(smp[:,0])>.074)&(smp[:,1]-ec[1]<.034))]
for q in smp:
    if not seeds or np.min(np.linalg.norm(np.array(seeds)-q,axis=1))>.0158: seeds.append(q)
for q in seeds:
    d,i=T.query(q);v=N[i].copy();side=np.array([np.sign(q[0]) if abs(q[0])>.012 else rng.choice([-1,1]),0,0]);fr=np.clip((q[2]-ec[2]+.05)/.05,0,1);aim=v*.62+side*(.20+.75*fr)+np.array([0,.02,-.45*fr]);aim/=np.linalg.norm(aim);L=rng.uniform(.085,.120)*(1-.25*fr);m=6;pt=[q-v*.003];dr=aim;st=L/m
    for k in range(m): dr=dr+np.array([0,-.46,0])+rng.normal(0,.07,3);dr/=np.linalg.norm(dr);pt.append(out((pt[-1]+dr*st)[None],.0052+.0010*(k%2))[0][0])
    pt=np.array(pt);tg=np.gradient(pt,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);a=np.cross(tg[0],[.3,.1,.9]);n0=sum(map(len,P_));sd=5;ring=[]
    for k,(x,t) in enumerate(zip(pt,tg)):
        a=a-t*(a@t);a/=np.linalg.norm(a);b=np.cross(t,a);r=.0050*(1-.10*k/m)*(1+.08*rng.normal()) if k<m else .0032
        for j in range(sd+1): th=2*np.pi*j/sd;ring.append(x+r*(np.cos(th)*a+np.sin(th)*b));U_.append([j/sd*.25+.02,(k/m)*.96+.02])
    P_.append(np.array(ring));F_+=[[n0+k*(sd+1)+j,n0+k*(sd+1)+j+1,n0+(k+1)*(sd+1)+j] for k in range(m) for j in range(sd)]+[[n0+k*(sd+1)+j+1,n0+(k+1)*(sd+1)+j+1,n0+(k+1)*(sd+1)+j] for k in range(m) for j in range(sd)]
y,x=np.mgrid[0:512,0:512]/512.;tw=.5+.5*np.sin((y*46+x*8)*2*np.pi*.5);g=np.random.default_rng(1).random((512,512));l=np.clip(.28+.34*tw+.22*(g-.5),0,1);Image.fromarray((np.hstack([l,np.ones_like(l)])*255).astype('u1')).save(OUT+'/skin/hair_locs.webp',quality=70,method=6);put('locs',np.vstack(P_),np.array(F_),np.array(U_),blob,head);print('  locs:',len(seeds))
# the lashes' picture
a=np.asarray(Image.open(ART+'/system/eyelashes/eyelashes02/eyelashes02.png').convert('RGBA').resize((256,256),Image.LANCZOS))[:,:,3];Image.fromarray(a).save(OUT+'/skin/lash.webp',quality=80)
b=b''
for h,(V,F) in zip(head,blob): h['v']=len(b);b+=V.tobytes();h['i']=len(b);b+=F.tobytes()
open(WORK+'/hair_raw.bin','wb').write(b);json.dump(head,open(WORK+'/hair_raw.json','w'))
