# Builds the BFS athletes: a real human body in its sport's uniform, on the games' own skeleton.
#   python research/athlete_build.py <makehuman checkout> <skeleton.glb> <sport> <out.glb>  then  node research/body_compress.mjs
# The body, faces, rig weights and eyes are MakeHuman's (makehumancommunity.org), released under CC0 1.0. The skeleton and the idle,
# run and walk clips are those already in assets3d/. Everything worn is made here from the body's own surface: cloth hangs from the
# chest, hips and thighs the way fabric does, each piece is cut cleanly at its hem, and skin hidden under cloth is removed.
# Parts are named (skin, head, eye, lash, teeth, hair, shirt, pants, sock, shoe, glove); web3d/core.js gives each its material.
# BFS_ART: the folder with MakeHuman's asset packs (system, face), all CC0. The 14 faces and the expressions (research/faces.py) are written once,
# to assets3d/faces.bin next to <out.glb>, and shared by every sport: the head keeps the same points in all of them (its second texture coordinate
# says which point is which).
import sys,os,re,json,struct,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import faces as FC
ART=os.environ.get('BFS_ART',os.path.expanduser('~/.bfs-art'))
from scipy.sparse import coo_matrix,diags
from scipy.spatial import cKDTree
MH,SKEL,SPORT,OUT=sys.argv[1:5];MD=MH+'/makehuman/data/'
rng=np.random.default_rng(7)
# ------------------------------------------------------------------ the human
def obj(p):
    V=[];T=[];G={};g=None
    for l in open(p):
        a=l.split()
        if not a: continue
        if a[0]=='v': V.append([float(x) for x in a[1:4]])
        elif a[0]=='vt': T.append([float(x) for x in a[1:3]])
        elif a[0]=='g': g=a[1];G.setdefault(g,[])
        elif a[0]=='f': G[g].append([tuple(int(x)-1 for x in q.split('/')[:2]) for q in a[1:]])
    return np.array(V),np.array(T),G
def target(p):
    d=np.zeros((len(V0),3))
    for l in open(MD+'targets/macrodetails/'+p+'.target'):
        a=l.split()
        if len(a)==4 and a[0][0]!='#': d[int(a[0])]=[float(x) for x in a[1:]]
    return d
V0,VT,G=obj(MD+'3dobjs/base.obj')
# fan and fanf: a man and a woman in street clothes, drawn once into the crowd's picture (research/crowd_bake.py), never shipped
# each sport's build: how muscular (0 average, 1 most), how heavy (-1 light, 0 average, 1 heavy), and the girth of limbs and trunk
B={'base':(.45,0,1,1),'basketball':(.80,-.30,.98,.93),'soccer':(.35,-.25,.97,.95),'football':(.84,-.02,1.0,1.0),'hockey':(.7,.15,1.03,1.02),'baseball':(.65,.1,1.02,1.01),'goalie':(.6,.1,1.02,1.02),'boxing':(.86,-.12,1.02,1.0),'fan':(.15,.35,1,1),'fanf':(.1,0,1,1)}[SPORT];FEM=SPORT=='fanf';SEX='female' if FEM else 'male';FAN=SPORT in('fan','fanf');GOALIE=SPORT=='goalie';SPORT='hockey' if GOALIE else SPORT
mus,wt,limb,trunk=B
def mix(pat):
    out=0
    for m,mw in (('maxmuscle',mus),('averagemuscle',1-mus)):
        for w,ww in (('averageweight',1-abs(wt)),('maxweight' if wt>0 else 'minweight',abs(wt))): out=out+mw*ww*target(pat%(m,w))
    return out
base=V0+mix('universal-'+SEX+'-young-%s-%s')      # (no 'ideal proportions': they gave every man a model's wide shoulders. How wide and how long each man is comes from measured people, web3d/frame.js)
ETH=['african','asian','caucasian'];eth=[target(e+'-'+SEX+'-young') for e in ETH];mean=sum(eth)/3;base=base+mean
body=sorted({i for f in G['body'] for i,_ in f});lo=base[body][:,1].min();S=1.80/(base[body][:,1].max()-lo)
to_m=lambda v:(v-[0,lo,0])*S
src=to_m(base);morph=[(e-mean)*S for e in eth]
def tgt(p):
    d=np.zeros((len(V0),3))
    for l in open(FC.find(p,MD+'targets',ART+'/face/targets')):
        a=l.split()
        if len(a)>=4 and a[0][0]!='#': d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
NH=len(FC.HEADS)
# trained bodies: MakeHuman's own muscle shapes on top of the build above. For each sport: chest and back, stomach, shoulders, upper arm,
# forearm, thigh, calf, seat (0 none, 1 all of it)
TR={'basketball':(.40,.55,.55,.35,.45,.35,.55,.15),'soccer':(.25,.55,.25,.10,.15,.55,.65,.25),'football':(.45,.35,.40,.22,.35,.30,.45,.25),'hockey':(.35,.35,.40,.30,.40,.65,.45,.45),'baseball':(.35,.25,.45,.35,.50,.45,.45,.30),
 'goalie':(.25,.25,.30,.20,.30,.60,.40,.35),'boxing':(.50,.80,.60,.45,.50,.35,.50,.15),'base':(.25,.35,.30,.20,.30,.35,.45,.15)}.get(SPORT)
if TR:
    ch,st_,sh_,ua,fa,th_,ca,se=TR;ex=[('torso/torso-muscle-pectoral-incr',ch),('torso/torso-muscle-dorsi-incr',ch*.8),('stomach/stomach-tone-incr',st_),('buttocks/buttocks-volume-incr',se)]
    for s in 'lr': ex+=[(f'armslegs/{s}-upperarm-shoulder-muscle-incr',sh_),(f'armslegs/{s}-upperarm-muscle-incr',ua),(f'armslegs/{s}-lowerarm-muscle-incr',fa),(f'armslegs/{s}-upperleg-muscle-incr',th_),(f'armslegs/{s}-lowerleg-muscle-incr',ca)]
    src=src+sum(w*tgt(n) for n,w in ex)*S
if not FAN: morph=[(sum(w*tgt(n) for n,w in FC.recipe(h))-mean)*S for h in FC.HEADS]+[sum(w*tgt(n) for n,w in m.items())*S for m in FC.MOODS.values()];ETH=list(FC.HEADS)+list(FC.MOODS)
J={g[6:]:src[sorted({i for f in G[g] for i,_ in f})].mean(0) for g in G if g.startswith('joint-')}
# ------------------------------------------------------------------ the skeleton: same bones and turns, joints moved to fit him
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
raw=open(SKEL,'rb').read();jl=struct.unpack('<I',raw[12:16])[0];js=json.loads(raw[20:20+jl]);bin0=raw[28+jl:]
def acc(i):
    a=js['accessors'][i];v=js['bufferViews'][a['bufferView']];n=NC[a['type']];x=np.frombuffer(bin0,CT[a['componentType']],a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n);return np.maximum(x/np.iinfo(x.dtype).max,-1).astype('f4') if a.get('normalized') else x
sk=js['skins'][0];names=[js['nodes'][k]['name'].split(':')[-1] for k in sk['joints']];JI={n:i for i,n in enumerate(names)}
BW=np.array([np.linalg.inv(m.reshape(4,4).T.astype(float)) for m in acc(sk['inverseBindMatrices'])]);P={n:BW[i][:3,3].copy() for i,n in enumerate(names)}
node_of={k:i for i,k in enumerate(sk['joints'])};parent={}
for k in sk['joints']:
    for c in js['nodes'][k].get('children',[]):
        if c in node_of: parent[node_of[c]]=node_of[k]
old={n:p.copy() for n,p in P.items()}
# how each sport's men are made, before their height: half the width of the shoulders, the arms' length, how much higher the hips and knees sit (long legs)
FRAME={'basketball':(.216,1.07,.022,.012),'football':(.206,1.02,.012,.006)}.get(SPORT,(.200,1,0,0));SW,AL,HU,KU=FRAME
P['Neck']=np.array([0,1.520,-.022]);P['Head']=np.array([0,1.612,.012]);P['HeadTop_End']=np.array([0,1.80,.02])
for s,X in (('Left',1),('Right',-1)):
    d=np.array([X*SW,1.437,-.022])-P[s+'Arm']
    for n in names:
        if re.match(s+'(Arm|ForeArm|Hand)',n): P[n]=P[n]+d
    if AL!=1:      # longer upper arm and forearm, the hand as it was
        e=(P[s+'ForeArm']-P[s+'Arm'])*(AL-1);g=(P[s+'Hand']-P[s+'ForeArm'])*(AL-1)
        for n in names:
            if re.match(s+'(ForeArm|Hand)',n): P[n]=P[n]+e+(g if 'Hand' in n else 0)
    P[s+'UpLeg']=np.array([X*.104,.968+HU,-.004]);P[s+'Leg']=np.array([X*.104,.529+KU,.002]);P[s+'Foot']=np.array([X*.104,.086,-.020]);P[s+'ToeBase']=np.array([X*.108,.028,.092]);P[s+'Toe_End']=np.array([X*.110,.028,.185])
# ------------------------------------------------------------------ fit: carry each part of him from MakeHuman's stance to the skeleton's
def frame(d,ref):
    d=d/np.linalg.norm(d);r=ref-d*(ref@d);r/=np.linalg.norm(r);return np.stack([d,r,np.cross(d,r)],1)
X_={}
def seg(name,sa,sb,ta,tb,sref,tref,girth=1.):
    a=np.linalg.norm(sb-sa);b=np.linalg.norm(tb-ta);X_[name]=(sa,ta,frame(tb-ta,tref)@np.diag([b/a,girth,girth])@frame(sb-sa,sref).T)
Zp=np.array([0,0,1.]);hm=(J['l-upper-leg']+J['r-upper-leg'])/2;thm=(P['LeftUpLeg']+P['RightUpLeg'])/2
seg('T',hm,J['neck'],thm,P['Neck'],Zp,Zp,trunk);seg('N',J['neck'],J['head'],P['Neck'],P['Head'],Zp,Zp,trunk*(1.1 if SPORT=='football' else 1));X_['H']=(J['head'],P['Head'],np.eye(3)*1.0)
for s,X in (('l',1),('r',-1)):
    L={'l':'Left','r':'Right'}[s];j=lambda n:J[s+'-'+n]
    e1,e2,e3=j('shoulder'),j('elbow'),j('hand');X_['S'+s]=(e1,P[L+'Arm'],X_['T'][2])
    # the palm turns to face down in the rest pose; the forearm carries that turn a third and then two thirds of the way
    pa=j('finger-2-1')-j('finger-5-1');tpa=P[L+'HandIndex1']-P[L+'HandPinky1'];fa=np.cross(e2-e1,e3-e2)
    seg('U'+s,e1,e2,P[L+'Arm'],P[L+'ForeArm'],Zp,Zp,limb)
    seg('Fh'+s,e2,e3,P[L+'ForeArm'],P[L+'Hand'],pa,tpa,limb);seg('Fu'+s,e2,e3,P[L+'ForeArm'],P[L+'Hand'],Zp,Zp,limb)
    A,Bm=X_['Fu'+s][2],X_['Fh'+s][2]
    for nm,w in (('F1'+s,.35),('F2'+s,.75)):
        M=A*(1-w)+Bm*w;u,_,vt=np.linalg.svd(M);sc=np.linalg.svd(Bm)[1].mean();X_[nm]=(e2,P[L+'ForeArm'],u@vt*sc)
        # keep the length exact
        dv=X_[nm][2]@(e3-e2);X_[nm]=(e2,P[L+'ForeArm'],X_[nm][2]*(np.linalg.norm(P[L+'Hand']-P[L+'ForeArm'])/np.linalg.norm(dv)))
    kn=(j('finger-2-1')+j('finger-3-1')+j('finger-4-1')+j('finger-5-1'))/4;tk=sum(P[L+'Hand'+f+'1'] for f in('Index','Middle','Ring','Pinky'))/4
    seg('W'+s,e3,kn,P[L+'Hand'],tk,pa,tpa)
    for q,f in enumerate(('Thumb','Index','Middle','Ring','Pinky'),1):
        for k in (1,2,3): seg(f'{q}{k}{s}',j(f'finger-{q}-{k}'),j(f'finger-{q}-{k+1}'),P[f'{L}Hand{f}{k}'],P[f'{L}Hand{f}{k+1}'],pa,tpa if q>1 else (tpa+np.array([0,.6*np.linalg.norm(tpa),0])))
    seg('UL'+s,j('upper-leg'),j('knee'),P[L+'UpLeg'],P[L+'Leg'],Zp,Zp,limb);seg('LL'+s,j('knee'),j('ankle'),P[L+'Leg'],P[L+'Foot'],Zp,Zp,limb)
    ft=np.array([j('foot-1')[0]-j('ankle')[0],0,j('foot-1')[2]-j('ankle')[2]]);X_['FT'+s]=(j('ankle'),P[L+'Foot'],frame(Zp,np.array([0,1.,0]))@frame(ft,np.array([0,1.,0])).T)
Wj=json.load(open(MD+'rigs/default_weights.mhw'))['weights']
def route(b):      # MakeHuman bone -> (how it moves in the fit, which game bone it follows)
    n,_,sd=b.partition('.');s=sd.lower();L={'l':'Left','r':'Right','':''}[s]
    if n=='root' or n.startswith('pelvis'): return 'T','Hips'
    if n in('spine05','spine04'): return 'T','Spine'
    if n=='spine03': return 'T','Spine1'
    if n in('spine02','spine01','breast'): return 'T','Spine2'
    if n in('clavicle',): return 'T',L+'Shoulder'
    if n=='shoulder01': return 'S'+s,L+'Shoulder'
    if n.startswith('upperarm'): return 'U'+s,L+'Arm'
    if n=='lowerarm01': return 'F1'+s,L+'ForeArm'
    if n=='lowerarm02': return 'F2'+s,L+'ForeArm'
    if n=='wrist' or n.startswith('metacarpal'): return 'W'+s,L+'Hand'
    m=re.match(r'finger(\d)-(\d)',n)
    if m: return m[1]+m[2]+s,L+'Hand'+('Thumb','Index','Middle','Ring','Pinky')[int(m[1])-1]+m[2]
    if n.startswith('upperleg'): return 'UL'+s,L+'UpLeg'
    if n.startswith('lowerleg'): return 'LL'+s,L+'Leg'
    if n=='foot': return 'FT'+s,L+'Foot'
    if n.startswith('toe'): return 'FT'+s,L+'ToeBase'
    if n.startswith('neck'): return ('N','Neck') if n!='neck03' else ('N','Neck')
    return 'H','Head'
nv=len(src);W=np.zeros((nv,len(names)));pos=np.zeros((nv,3));tot=np.zeros(nv);mo=[np.zeros((nv,3)) for _ in ETH]
for b,L_ in Wj.items():
    t,bone=route(b);a,o,M=X_[t];ix=np.array([int(x[0]) for x in L_]);w=np.array([x[1] for x in L_])
    if not len(ix): continue
    np.add.at(W[:,JI[bone]],ix,w);np.add.at(pos,ix,w[:,None]*((src[ix]-a)@M.T+o));np.add.at(tot,ix,w)
    for k in range(len(morph)): np.add.at(mo[k],ix,w[:,None]*(morph[k][ix]@M.T))
ok=tot>1e-6;pos[ok]/=tot[ok,None];W[ok]/=tot[ok,None]
hd_=(W[:,JI['Head']]>.9)&(pos[:,1]>1.56);moc=[]
for k in range(len(morph)):
    mo[k][ok]/=tot[ok,None]
    if k>=NH and not FAN: moc.append(np.zeros(3));continue      # an expression is what it is
    moc.append(mo[k][hd_].mean(0));mo[k]-=moc[k];s_=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
    mo[k]*=s_((1.755-pos[:,1:2])/.06)*s_((pos[:,2:3]+.085)/.05)*s_((pos[:,1:2]-1.50)/.06)*np.clip(W[:,[JI['Head']]]*1.5,0,1)      # the face varies, the skull does not: hair, caps and helmets have to fit everybody
eyes=[sorted({i for f in G['helper-%s-eye'%s] for i,_ in f}) for s in 'lr']
a,o,M=X_['H']
for ix in eyes: pos[ix]=(src[ix]-a)@M.T+o;W[ix]=0;W[ix,JI['Head']]=1;[mo[k].__setitem__(ix,morph[k][ix]@M.T-moc[k]) for k in range(len(morph))]
eyeC=[(pos[ix].max(0)+pos[ix].min(0))/2 for ix in eyes]
# ------------------------------------------------------------------ meshes
def tri(faces): return np.array([[f[0],f[k],f[k+1]] for f in faces for k in range(1,len(f)-1)])   # (n,3,2): vertex, uv
def normals(p,F):
    n=np.cross(p[F[:,1]]-p[F[:,0]],p[F[:,2]]-p[F[:,0]]);N=np.zeros_like(p)
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def lap(n,F):
    I=np.concatenate([F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]]);K=np.concatenate([F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]]);A=coo_matrix((np.ones(len(I)),(I,K)),shape=(n,n)).tocsr();A.data[:]=1
    return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
BT=tri(G['body']);BF=BT[:,:,0]
# below the crotch each thigh stays on its own side, with a gap, so the legs never web together
CR=.875
for s,X in (('Left',1),('Right',-1)):
    leg=W[:,[JI[s+'UpLeg'],JI[s+'Leg']]].sum(1)>.5;m=leg&(pos[:,1]<CR);pos[m,0]=X*np.maximum(X*pos[m,0],.004)
NB=normals(pos,BF)
class Mesh:
    def __init__(s,p,F,W,uv=None): s.p,s.F,s.W,s.uv=p,F,W,uv
    def used(s):
        u,inv=np.unique(s.F,return_inverse=True);s.p=s.p[u];s.W=s.W[u];s.F=inv.reshape(-1,3)
        if s.uv is not None: s.uv=s.uv[u]
        return s
    def cut(s,f,ax=None):      # keep the part where f >= 0, cutting triangles exactly along f = 0 (a clean hem); ax: which way f grows
        f=np.array(f,float);near=np.abs(f)<.0025
        if ax is not None: s.p=s.p.copy();s.p[near]-=np.outer(f[near],ax)
        f[near]=0
        p,W_=list(s.p),list(s.W);f=list(f);uv=list(s.uv) if s.uv is not None else None;mid={};out=[]
        def m(a,b):
            k=(min(a,b),max(a,b))
            if k not in mid:
                t=f[a]/(f[a]-f[b]);p.append(p[a]*(1-t)+p[b]*t);W_.append(W_[a]*(1-t)+W_[b]*t);f.append(0.)
                if uv is not None: uv.append(uv[a]*(1-t)+uv[b]*t)
                mid[k]=len(p)-1
            return mid[k]
        for tr in s.F:
            q=[]
            for k in range(3):
                a,b=tr[k],tr[(k+1)%3]
                if f[a]>=0: q.append(a)
                if (f[a]>=0)!=(f[b]>=0) and f[a]!=0 and f[b]!=0: q.append(m(a,b))
            for k in range(1,len(q)-1): out.append([q[0],q[k],q[k+1]])
        return Mesh(np.array(p),np.array(out),np.array(W_),np.array(uv) if uv is not None else None).used()
    def split(s):      # one level of midpoint subdivision
        p,W_=list(s.p),list(s.W);mid={};out=[]
        def m(a,b):
            k=(min(a,b),max(a,b))
            if k not in mid: p.append((p[a]+p[b])/2);W_.append((W_[a]+W_[b])/2);mid[k]=len(p)-1
            return mid[k]
        for a,b,c in s.F: x,y,z=m(a,b),m(b,c),m(c,a);out+=[[a,x,z],[x,b,y],[z,y,c],[x,y,z]]
        return Mesh(np.array(p),np.array(out),np.array(W_))
    def smooth(s,k,amt=.5,hold=None):
        L=lap(len(s.p),s.F);q=s.p
        for _ in range(k):
            n=q+amt*(L@q-q);q=n if hold is None else np.where(hold[:,None],q,n)
        s.p=q;return s
    def rim(s,d=.010,w=.006,even=12):      # fold every open edge inward: cloth has thickness at its hem
        e={}
        for a,b,c in s.F:
            for q in((a,b),(b,c),(c,a)): e[q]=1
        E=[q for q in e if (q[1],q[0]) not in e];N=normals(s.p,s.F);v=sorted({x for q in E for x in q});ix={x:len(s.p)+k for k,x in enumerate(v)}
        if not v: return s
        nb={}
        for a,b in E: nb.setdefault(a,[]).append(b);nb.setdefault(b,[]).append(a)
        two=[x for x in v if len(nb[x])==2];q0=np.array([nb[x] for x in two])
        for _ in range(even):      # the cut runs as one smooth line, not from triangle to triangle
            if len(two): s.p[two]=s.p[two]*.5+s.p[q0].mean(1)*.5
        s.edge=s.p[v].copy();q=s.p[v]-N[v]*d;lo_=(q[:,1]<CR)&(s.p[v][:,0]*q[:,0]<0);q[lo_,0]=np.sign(s.p[v][lo_,0])*.0012;s.p=np.vstack([s.p,q]);s.W=np.vstack([s.W,s.W[v]]);s.F=np.vstack([s.F,[t for a,b in E for t in([b,a,ix[a]],[b,ix[a],ix[b]])]]);return s
B0=Mesh(pos,BF,W).used() if False else None
ax=np.abs(pos[:,0]);y=pos[:,1]
arm=W[:,[JI[n] for n in names if re.search('Arm|Hand',n)]].sum(1);legw=W[:,[JI[n] for n in names if re.search('UpLeg|Leg$|Foot|Toe',n)]].sum(1);headw=W[:,JI['Head']]
def region(keep): f=BF[keep[BF].all(1)];return Mesh(pos.copy(),f,W.copy()).used()
def noise3(p,seed,scale):      # smooth value noise
    r=np.random.default_rng(seed).random((24,24,24));q=p*scale+100;i=np.floor(q).astype(int);f=q-i;f=f*f*(3-2*f);o=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1): o=o+r[(i[:,0]+dx)%24,(i[:,1]+dy)%24,(i[:,2]+dz)%24]*np.where(dx,f[:,0],1-f[:,0])*np.where(dy,f[:,1],1-f[:,1])*np.where(dz,f[:,2],1-f[:,2])
    return o*2-1
def hull(M,amt,gap=0.,over=None):     # cloth pulled over a body bridges its hollows: each level is carried out to the outline a taut string would make
    q=M.p.copy();th=np.linspace(0,2*np.pi,72,endpoint=False);D=np.stack([np.cos(th),np.sin(th)],1)
    S_=M.p if over is None else over;ys=np.arange(S_[:,1].min(),S_[:,1].max()+.012,.012);H=[]
    for yy in ys:
        m=np.abs(S_[:,1]-yy)<.014;H.append((S_[m][:,[0,2]]@D.T).max(0) if m.sum()>5 else np.zeros(72))
    H=np.array(H)
    for _ in range(3): H[1:-1]=(H[:-2]+2*H[1:-1]+H[2:])/4
    xz=M.p[:,[0,2]];rr=np.linalg.norm(xz,axis=1);u=xz/np.maximum(rr,1e-6)[:,None];yi=np.clip(np.searchsorted(ys,M.p[:,1]),0,len(ys)-1)
    c=u@D.T;reach=np.where(c>.15,H[yi]/np.maximum(c,.15),9.).min(1);k=amt(M.p);
    add=u*(np.maximum(reach+gap-rr,0)*k)[:,None]
    # near the middle line (between the thighs) it bridges straight forward or back, never sideways through a leg
    x,z=xz.T;sg=np.where(z>=0,1.,-1.);dn=D[:,1]*sg[:,None];zz=np.where(dn>.15,(H[yi]-x[:,None]*D[:,0])/np.maximum(dn,.15),9.).min(1);fb=np.abs(normals(M.p,M.F)[:,2])>.35
    t=np.clip((.085-np.abs(x))/.03,0,1);addz=np.stack([0*x,sg*np.maximum(zz+gap-np.abs(z),0)*k*fb],1);M.p[:,[0,2]]+=add*(1-t)[:,None]+addz*t[:,None];return M
def drape(M,axis,top,hang,gap):     # fabric hangs: below `top`, no point is nearer the axis than the widest body above it (times hang)
    c=axis(M.p[:,1]);d=M.p[:,[0,2]]-c;r=np.linalg.norm(d,axis=1);th=np.arctan2(d[:,1],d[:,0]);nt,ny=36,60;y0,y1=M.p[:,1].min(),top;R=np.zeros((ny,nt))
    ti=((th+np.pi)/(2*np.pi)*nt).astype(int)%nt;yi=np.clip(((M.p[:,1]-y0)/(y1-y0)*ny).astype(int),0,ny-1);m=M.p[:,1]<=top+.02;np.maximum.at(R,(yi[m],ti[m]),r[m])
    for k in range(ny-2,-1,-1): R[k]=np.maximum(R[k],R[k+1]*(1-(1-hang)*1.0/ny*4))
    for _ in range(4): R=(np.roll(R,1,1)+2*R+np.roll(R,-1,1))/4
    R2=R[yi,ti];k=np.clip((top-M.p[:,1])/.10,0,1);want=np.maximum(r,r*(1-k)+R2*k)+gap;M.p[:,[0,2]]=c+d/np.maximum(r,1e-6)[:,None]*want[:,None];return M
parts={};PADS=[];cover=np.zeros(nv,bool)
def folds(M,amp,seed):
    N=normals(M.p,M.F);n=noise3(M.p*[1,.45,1],seed,17)*.6+noise3(M.p*[1.2,.6,1.2],seed+1,34)*.4;ridge=1-np.abs(n)*2;M.p+=N*(amp(M.p)*ridge)[:,None];return M
def belt(y0,y1):      # a belt round the top of the trousers
    M=parts['pants'];q=Mesh(M.p.copy(),M.F,M.W.copy());q.p+=normals(q.p,q.F)*(.0025 if SPORT=='basketball' else .0042);q=q.cut(q.p[:,1]-y0,[0,1,0]);q=q.cut(y1-q.p[:,1],[0,-1,0]);parts['belt']=q.rim(.004)
def shirt(hem,sleeve,loose,neck,vdepth,sl=.012,tank=False,hang=.97,tuck=False,pads=False,amp=.0035):
    M=region((headw<.5)&(y>hem-.10)&(legw<.97)&(ax<sleeve+.10)&~((arm>.5)&(y<1.2)))
    N=normals(M.p,M.F)
    if pads:      # shoulder pads: a firm shell over each shoulder that slopes from the collar to a rounded edge just past the arm, and flat plates on the chest and back
        FB=SPORT=='football';a=np.abs(M.p[:,0]);sg=np.sign(M.p[:,0]);x0,x1=.070,(.272 if FB else .258);u=np.clip((a-x0)/(x1-x0),0,1)
        top_=(1.528 if FB else 1.518)-(.050 if FB else .056)*u**1.5;dep=(.128 if FB else .116)-(.022 if FB else .022)*u;cy=1.405;q=M.p-[0,cy,-.026];an=np.arctan2(q[:,1],q[:,2])      # round the shoulder: 0 in front, 90 degrees on top, 180 behind
        want=np.stack([M.p[:,0],cy+(top_-cy)*np.sign(np.sin(an))*np.abs(np.sin(an))**.80,-.026+dep*np.sign(np.cos(an))*np.abs(np.cos(an))**.80],1)
        r0=np.hypot(q[:,1],q[:,2]);r1=np.hypot(want[:,1]-cy,want[:,2]+.026);k=np.clip((a-.055)/.045,0,1)*np.clip((x1+.012-a)/.022,0,1)*np.clip((q[:,1]+.055)/.06,0,1)
        M.p+=(want-M.p)*(k*(r1>r0-.004))[:,None]
        # the plates: one flat surface from the collarbones to under the ribs, where the number goes
        for zs in (1,-1):
            m=(M.p[:,2]*zs>.0)&(a<.19)&(M.p[:,1]>1.14)&(M.p[:,1]<1.45);f=np.clip((.185-a)/.05,0,1)*np.clip((M.p[:,1]-1.14)/.09,0,1)*np.clip((1.46-M.p[:,1])/.05,0,1);pl=(.118 if zs>0 else .128)+(.010 if FB else .004)-1.1*np.maximum(a-.06,0)**1.6-.10*np.maximum(1.30-M.p[:,1],0)
            M.p[m,2]+=(zs*np.maximum(pl,M.p[:,2]*zs)-M.p[:,2])[m]*f[m]
        M.smooth(5)
        # the pads are carried by the chest and the collarbone; the arm moves under them and only lifts them a little
        a=np.abs(M.p[:,0]);k=np.clip((M.p[:,1]-1.375)/.05,0,1)*np.clip((a-.10)/.05,0,1)*np.clip(((.300 if FB else .325)-a)/.075,0,1)*.72;T_=np.zeros_like(M.W);T_[:,JI['Spine2']]=.55
        T_[M.p[:,0]>=0,JI['LeftShoulder']]=.45;T_[M.p[:,0]<0,JI['RightShoulder']]=.45;M.W=M.W*(1-k)[:,None]+T_*k[:,None];L_w=lap(len(M.p),M.F)
        for _ in range(6): M.W=.5*M.W+.5*(L_w@M.W)
        PADS.append((M.p.copy(),M.F.copy(),M.W.copy()))
        a=np.abs(M.p[:,0]);cz=np.array([1.420,-.026]);q=M.p[:,1:]-cz;r=np.hypot(*q.T);e=np.clip((x1+.085-a)/.10,0,1);e=e*e*(3-2*e);an=np.arctan2(q[:,0],q[:,1]);u1=np.stack([(1.478 if FB else 1.462)-cz[0]+0*a,(.106 if FB else .094)+0*a],1);rp=1/np.sqrt((np.sin(an)/u1[:,0])**2+(np.cos(an)/u1[:,1])**2)
        k=np.clip((a-(x1-.03))/.02,0,1)*np.clip((q[:,0]+.045)/.05,0,1);g=np.maximum(r,r+(rp-r)*e);M.p[:,1:]=cz+q*(1+(g/np.maximum(r,1e-6)-1)*k)[:,None];M.smooth(6)      #      # what the jersey lies on when it is draped
    out=np.clip((np.abs(M.p[:,0])-.17)/.05,0,1)*np.clip((M.p[:,1]-1.25)/.05,0,1)
    N=normals(M.p,M.F);M.p+=N*(loose*(1-out)+sl*out)[:,None]
    inn=np.abs(M.p[:,0])<.21
    keep=M.p.copy();drape(M,lambda yy:np.stack([0*yy,.0*yy],1),1.30,hang,0);tor=(np.clip((.215-np.abs(keep[:,0]))/.03,0,1)*np.clip((1.33-keep[:,1])/.05,0,1))[:,None];M.p=keep*(1-tor)+M.p*tor
    torso=lambda p:np.clip((.20-np.abs(p[:,0]))/.03,0,1)*np.clip((1.43-p[:,1])/.06,0,1);hull(M,lambda p:.92*torso(p));M.smooth(3);M.smooth(26,.6,hold=~((np.abs(np.abs(M.p[:,0])-.10)<.045)&(np.abs(M.p[:,1]-1.305)<.045)&(M.p[:,2]>0)));M=M.split()
    if tuck:      # tucked in: under the belt the cloth lies against him, just above it it blouses over
        k=np.clip((1.098-M.p[:,1])/.028,0,1);b=np.exp(-((M.p[:,1]-1.105)/.03)**2);d=M.p[:,[0,2]];rr=np.linalg.norm(d,axis=1);t=cKDTree(pos[(y>.9)&(y<1.2)&(arm<.3)]);q=pos[(y>.9)&(y<1.2)&(arm<.3)][t.query(M.p)[1]];rb=np.linalg.norm(q[:,[0,2]],axis=1)+.004
        M.p[:,[0,2]]=d*((rr*(1-k)+rb*k)/rr*(1+.035*b))[:,None]
    folds(M,lambda p:amp*(.5+1.1*np.clip((1.30-p[:,1])/.25,0,1)+.8*np.clip((np.abs(p[:,0])-.20)/.05,0,1)),3);M.smooth(1,.4)
    if not tuck and 'pants' in parts: hull(M,lambda p:np.clip((1.10-p[:,1])/.03,0,1),.007,parts['pants'].p)
    M=M.cut(M.p[:,1]-hem,[0,1,0])
    if not tank:
        for X in (1,-1): M=M.cut(sleeve-X*M.p[:,0],[-X,0,0])
    if tank:      # the armholes of a basketball jersey
        k=np.clip((M.p[:,1]-1.36)/.06,0,1);M.p+=normals(M.p,M.F)*(.0045*k)[:,None];M.smooth(6,.5)
        a=np.abs(M.p[:,0]);h=np.clip((1.47-M.p[:,1])/.20,0,1);edge=.128+.078*h*h*np.where(M.p[:,1]>1.24,1,2.5);M=M.cut(edge-a)
    z=M.p[:,2];front=np.clip((z+.02)/.05,0,1);x=np.abs(M.p[:,0]);line=5*np.clip(x-.105,0,1)+neck-vdepth*front*np.clip(1-x/(.092 if pads else .075),0,1)**(1.0 if pads else 1.2 if vdepth>.05 else .8)+.25*np.clip(x-.055,0,1);M=M.cut(line-M.p[:,1],[0,-1,0])
    parts['shirt']=M.rim(.008,even=60 if pads else 30)
    c=(headw<.5)&(y>hem+.03)&(y<neck-vdepth-.02)&(ax<(.13 if tank else sleeve-.03))&(legw<.97)&~((arm>.5)&(y<1.2))
    if not tank: c|=(y>1.30)&(y<1.56)&(ax>(.165 if pads else .09))&(ax<sleeve-(.055 if pads else .065))&(headw<.05)
    if pads: c&=~((y>(1.415 if SPORT=='football' else 1.395))&(ax<.165))      # over pads the collar stands wide: his own neck and shoulders show inside it
    cover[c]=1
def legs(name,hem,topy,loose,hang,amp,gap=0,tight=0,pad=None,merge=True,own=True):
    global cover
    M=region((y<topy+.10)&(y>hem-.10)&(arm<.3)&(ax<.32));N=normals(M.p,M.F)
    k=np.clip((topy-M.p[:,1])/.10,0,1);M.p+=N*(loose*(.35+.65*k))[:,None]
    if hang:
        q=M.p.copy();s=np.sign(M.p[:,0]);s[s==0]=1;f=lambda yy:np.stack([s*.104,-.004+0*yy],1);
        L=[drape(Mesh(M.p[m].copy(),None,None),(lambda X:lambda yy:np.stack([X*.104+0*yy,-.004+0*yy],1))(X),.86,hang,gap) for X,m in ((1,s>0),(-1,s<0))]
        r=M.p.copy();r[s>0]=L[0].p;r[s<0]=L[1].p;t=np.clip((.90-M.p[:,1])/.08,0,1)[:,None];M.p=q*(1-t)+r*t
    if hang:
        hull(M,lambda p:np.clip((p[:,1]-(CR-.09))/.05,0,1)*np.clip((.99-p[:,1])/.05,0,1))
    dr={'basketball':.088,'soccer':.078,'boxing':.090,'hockey':.075,'baseball':.055,'football':.060}.get(SPORT,.045)      # the seam between the legs sits lower than the body
    M.p[:,1]-=dr*np.clip((.064-np.abs(M.p[:,0]))/.045,0,1)*np.clip((.100-np.abs(M.p[:,2]))/.045,0,1)*np.clip((.955-M.p[:,1])/.05,0,1)*np.clip((M.p[:,1]-.81)/.03,0,1)
    M.smooth(34,.55,hold=~((np.abs(M.p[:,0])<.115)&(M.p[:,1]>.775)&(M.p[:,1]<.995)))
    s=np.where(W_side(M),1,-1);a=s*M.p[:,0];k=np.clip((.905-M.p[:,1])/.03,0,1)*np.clip((M.p[:,1]-.70)/.07,0,1)*np.clip((.062-a)/.03,0,1)*np.clip((.075-np.abs(M.p[:,2]+.005))/.04,0,1);M.p[:,0]-=s*np.maximum(a-.0045,0)*k      # the cloth meets between the thighs: no round window under the crotch
    M.smooth(5,.5)
    if tight: M.p+=normals(M.p,M.F)*(tight*np.clip((hem+.05-M.p[:,1])/.04,0,1))[:,None]
    if pad: pad(M)
    M.smooth(40,.5,hold=~((np.abs(M.p[:,0])<.05)&(M.p[:,2]>0)&(M.p[:,1]>.99)))      # the navel is not to be seen in the waistband
    low=M.p[:,1]<CR-.01;s=np.where(W_side(M),1,-1);M.p[low,0]=s[low]*np.maximum(s[low]*M.p[low,0],.0035)
    M.smooth(3);M=M.split();folds(M,lambda p:amp(p)*(1-.8*np.exp(-(p[:,0]/.10)**4-((p[:,1]-.88)/.10)**4)),11);seat(M);low=M.p[:,1]<CR-.03;s=np.where(W_side(M),1,-1);M.p[low,0]=s[low]*np.maximum(s[low]*M.p[low,0],.003)
    if 'shirt' in parts: hull(M,lambda p:np.clip((p[:,1]-.985)/.025,0,1),.0045,parts['shirt'].p[parts['shirt'].p[:,1]<topy+.004])
    M=M.cut(M.p[:,1]-hem,[0,1,0]);M=M.cut(topy-M.p[:,1],[0,-1,0]);parts[name]=M.rim(.007)
    cover|=(y<topy-.03)&(y>hem+.035)&(arm<.3)&(ax<.32)
def seat(M,n=70):      # the seat and the crotch follow both thighs and the hips a little each, so a deep or split stance stretches the cloth and never folds it through itself
    k=np.clip((.125-np.abs(M.p[:,0]))/.06,0,1)*np.clip((M.p[:,1]-.75)/.05,0,1)*np.clip((1.02-M.p[:,1])/.05,0,1);L=lap(len(M.p),M.F);w=M.W.copy()
    for _ in range(n): w+=k[:,None]*(L@w-w)*.6
    M.W=w/w.sum(1,keepdims=True)
    k=np.clip((.075-np.abs(M.p[:,0]))/.035,0,1)*np.clip((M.p[:,1]-.80)/.05,0,1)*np.clip((1.01-M.p[:,1])/.04,0,1);q=M.p.copy()      # and it bridges the hollow behind instead of sinking into it
    for _ in range(n*2): q+=k[:,None]*(L@q-q)*.6
    M.p=q
def W_side(M):
    l=M.W[:,[JI['LeftUpLeg'],JI['LeftLeg'],JI['LeftFoot']]].sum(1);r=M.W[:,[JI['RightUpLeg'],JI['RightLeg'],JI['RightFoot']]].sum(1);return np.where(np.abs(l-r)<1e-6,M.p[:,0]>0,l>r)
shoe_top={'boxing':.215,'hockey':.205}.get(SPORT,.098)
def sock(top,off,shin=0,knee=None):
    M=region((y<top+.08)&(y>.03)&(legw>.5));N=normals(M.p,M.F);f=np.clip(N[:,2],0,1);b=np.exp(-((M.p[:,1]-(top-.16))/.13)**2);M.p+=N*(off+shin*f*b+(0 if SPORT=='football' else .0045)*np.clip((M.p[:,1]-top+.040)/.03,0,1))[:,None];M.smooth(2 if shin>.02 else 0)
    M=M.cut(top-M.p[:,1],[0,-1,0]);M=M.cut(M.p[:,1]-(shoe_top-.022),[0,1,0]);parts['sock']=M.rim(.004);cover[(y<top-.012)&(legw>.5)]=1
if SPORT=='basketball': shirt(1.020,9,.010,1.500,.075,tank=True,tuck=True,hang=.93,amp=.0035);legs('pants',.655,1.066,.013,.985,lambda p:.0030+.0045*np.clip((.85-p[:,1])/.20,0,1),gap=.012);belt(1.024,1.066);sock(.262,.0050)      # tucked in, a wide band at the waist, straight loose legs
elif SPORT=='soccer': legs('pants',.665,1.050,.013,.985,lambda p:.004+.006*np.clip((.85-p[:,1])/.2,0,1),gap=.010);shirt(.930,.395,.011,1.505,.030,sl=.019,hang=.965,amp=.0040);sock(.475,.004,.010)
elif SPORT=='baseball': shirt(1.020,.405,.012,1.500,.045,sl=.0065,tuck=True,hang=.92,amp=.0040);legs('pants',.082,1.060,.010,.945,lambda p:.0022+.0030*np.clip((.45-p[:,1])/.3,0,1),gap=.003);belt(1.026,1.062);sock(.20,.004)
elif SPORT=='football':
    def pads(M):
        a=np.abs(M.p[:,0])-.104;N=normals(M.p,M.F);f=np.clip(N[:,2],0,1);M.p+=N*(f*(.012*np.exp(-(a/.050)**6-((M.p[:,1]-.755)/.082)**8)+.013*np.exp(-(a/.044)**6-((M.p[:,1]-.572)/.046)**6)))[:,None]      # thigh and knee pads: flat plates with an edge
    shirt(1.020,.338,.004,1.522,.060,sl=.007,tuck=True,pads=True,hang=.90,amp=.003);legs('pants',.505,1.060,.0065,0,lambda p:.0012+0*p[:,1],tight=.009,pad=pads);belt(1.026,1.062);sock(.525,.0036);cover[(y>.40)&(y<.57)&(legw>.5)]=1
elif SPORT=='hockey':
    legs('pants',.545,1.040,.034,.99,lambda p:.004+.002*np.clip((.8-p[:,1])/.2,0,1),gap=.008);shirt(.900,.745,.018,1.510,.030,sl=.022,pads=True,hang=.98,amp=.0055);sock(.60,.012,.026)
elif SPORT=='boxing':      # bare chest; loose satin trunks to the knee with a wide band, high laced boots, a rim of sock
    legs('pants',.590,1.116,.020,.995,lambda p:.005+.009*np.clip((.88-p[:,1])/.25,0,1),gap=.004);belt(1.030,1.117);sock(.262,.0065)
elif FAN: legs('pants',.070,1.02,.010,.93,lambda p:.004+0*p[:,1],gap=.002);shirt(.93,.375,.006,1.50,.030,sl=.012,hang=.95,amp=.004);sock(.12,.003)
else: legs('pants',.60,1.050,.010,.97,lambda p:.004+0*p[:,1],gap=.006);shirt(.930,.375,.007,1.505,.030,sl=.014,hang=.95,amp=.004);sock(.30,.004)
# ------------------------------------------------------------------ shoes: a last, an upper with a tongue and collar, a sole cut flat on the ground
from skimage.measure import marching_cubes
def rcone(Q,a,b,ra,rb,sc=(1,1,1)):
    a,b,sc=map(np.array,(a,b,sc));c=(a+b)/2;q=(Q-c)/sc+c;ba=b-a;l2=ba@ba;rr=ra-rb;a2=l2-rr*rr;il=1/l2;pa=q-a;yy=pa@ba;z=yy-l2;xv=pa*l2-np.outer(yy,ba);x2=(xv*xv).sum(1);y2=yy*yy*l2;z2=z*z*l2;k=np.sign(rr)*rr*rr*x2
    return np.where(np.sign(z)*a2*z2>k,np.sqrt(x2+z2)*il-rb,np.where(np.sign(yy)*a2*y2<k,np.sqrt(x2+y2)*il-ra,(np.sqrt(np.maximum(x2*a2*il,0))+yy*rr)*il-ra))*min(sc)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def shoes():
    H=.0042;lo_=np.array([-.075,-.012,-.125]);xs,ys,zs=np.arange(lo_[0],.076,H),np.arange(lo_[1],.26,H),np.arange(lo_[2],.215,H);Q=np.stack(np.meshgrid(xs,ys,zs,indexing='ij'),-1).reshape(-1,3);boot=SPORT=='hockey';hi=SPORT=='basketball'
    top=shoe_top
    D=rcone(Q,(0,.044,-.066),(0,.048,-.02),.037,.037,(.92,1.15,1));D=smin(D,rcone(Q,(0,.082,-.030),(.003,.052,.062),.043,.037,(.93,1,1)),.03);D=smin(D,rcone(Q,(.003,.040,.075),(.010,.032,.142),.043,.034,(1.12,.88,1)),.03)
    D=smin(D,rcone(Q,(0,.075,-.030),(0,top+.03,-.026),.046,.047 if not boot else .058,(.95,1,1.06)),.022)
    if boot: D-=.006
    D=np.maximum(D,Q[:,1]-(top+.022*np.clip((-Q[:,2]-.03)/.05,0,1)+.03*np.clip((Q[:,2]-.0)/.03,0,1)*np.clip((.05-Q[:,2])/.03,0,1)))      # the collar, higher at the heel and the tongue
    sole=np.maximum(np.maximum(np.hypot((Q[:,0]-.004*np.clip(Q[:,2]/.1,-1,1))/ (.047+.006*np.clip(Q[:,2]/.12,-.6,1)),np.where(Q[:,2]>0,Q[:,2]/.186,Q[:,2]/.112))*.05-.05,Q[:,1]-.024),-Q[:,1])
    D=np.maximum(D,.006-Q[:,1]);D=np.minimum(D,sole)
    v,f,_,_=marching_cubes(D.reshape(len(xs),len(ys),len(zs)),0,spacing=(H,)*3);v+=lo_;M=Mesh(v,f,np.zeros((len(v),1)));M.smooth(7,.5,hold=v[:,1]<.004);v=M.p;P_=[];F_=[];W_=[]
    for s,X in (('Left',1),('Right',-1)):
        q=v*[X,1,1]+[P[s+'Foot'][0],0,P[s+'Foot'][2]+.005];w=np.zeros((len(q),len(names)));t=np.clip((q[:,2]-P[s+'ToeBase'][2]+.02)/.04,0,1);t=t*t*(3-2*t);u=np.clip((q[:,1]-.10)/.07,0,1)*.6;w[:,JI[s+'ToeBase']]=t*(1-u);w[:,JI[s+'Foot']]=(1-t)*(1-u);w[:,JI[s+'Leg']]=u
        F_.append((f if X>0 else f[:,::-1])+sum(map(len,P_)));P_.append(q);W_.append(w)
    parts['shoe']=Mesh(np.vstack(P_),np.vstack(F_),np.vstack(W_));cover[(y<top-.035)&(legw>.5)]=1;cover[(y<.075)&(legw>.5)]=1
def trainers():      # a real trainer's shape: MakeHuman's shoes06 (CC0; its picture is not used, it shows a maker's mark), fitted to his foot by its own fitting list, rounded once more
    d=ART+'/shoes/';V_=[];T_=[];F_=[]
    for l in open(d+'shoes06.obj'):
        a=l.split()
        if not a: continue
        if a[0]=='v': V_.append(1)
        elif a[0]=='vt': T_.append([float(x) for x in a[1:3]])
        elif a[0]=='f': F_.append([tuple(int(x)-1 for x in q.split('/')[:2]) for q in a[1:]])
    Ls=open(d+'shoes06.mhclo').read().splitlines();i0=[i for i,l in enumerate(Ls) if l.startswith('verts')][0]+1;while_=[l.split() for l in Ls[i0:]];rows=[a for a in while_ if len(a)==9 or (len(a)==1 and a[0].isdigit())][:len(V_)]
    sc=[]
    for k,(n,ax_) in enumerate((('x_scale',0),('y_scale',1),('z_scale',2))): a=[l.split() for l in Ls if l.startswith(n)][0];sc.append(abs(src[int(a[1])][ax_]-src[int(a[2])][ax_])/float(a[3]))
    assert len(rows)==0 or True
    ver=[l.split() for l in Ls if len(l.split()) in(1,9) and l.split()[0].isdigit()]
    ver=[a for a in ver if a[0].isdigit()][-len(V_)-0:] if len(ver)>=len(V_) else ver
    assert len(ver)==len(V_),(len(ver),len(V_))
    q=np.array([src[int(a[0])] if len(a)==1 else sum(float(a[3+k])*src[int(a[k])] for k in range(3))+np.array([float(a[6+k])*sc[k] for k in range(3)]) for a in ver])
    keep=[f for f in F_ if not all(T_[t][0]>.75 and T_[t][1]<.17 for _,t in f)];FF=np.array([[f[0][0],f[k][0],f[k+1][0]] for f in keep for k in range(1,len(f)-1)])
    P_=[];Q_=[];W_=[]
    for s,sd,X in (('l','Left',1),('r','Right',-1)):
        a,o,M=X_['FT'+s];f=FF[(X*q[FF][:,:,0]>0).all(1)];u,inv=np.unique(f,return_inverse=True);p=(q[u]-a)@M.T+o;f=inv.reshape(-1,3)
        m=Mesh(p,f,np.zeros((len(p),1)));m=m.split();lo_=m.p[:,1].min();m.smooth(2,.35,hold=m.p[:,1]<lo_+.012);p=m.p;p[:,1]-=p[:,1].min();c=P[sd+'Foot'][0]
        w=np.zeros((len(p),len(names)));t=np.clip((p[:,2]-P[sd+'ToeBase'][2]+.02)/.04,0,1);t=t*t*(3-2*t);u_=np.clip((p[:,1]-.10)/.07,0,1)*.6;w[:,JI[sd+'ToeBase']]=t*(1-u_);w[:,JI[sd+'Foot']]=(1-t)*(1-u_);w[:,JI[sd+'Leg']]=u_
        Q_.append(m.F+sum(map(len,P_)));P_.append(p);W_.append(w);print('  trainer',sd,'length',np.ptp(p[:,2]).round(3),'width',np.ptp(p[:,0]).round(3),'height',p[:,1].max().round(3),'z',p[:,2].min().round(3),p[:,2].max().round(3))
    parts['shoe']=Mesh(np.vstack(P_),np.vstack(Q_),np.vstack(W_));cover[(y<shoe_top-.02)&(legw>.5)]=1
if SPORT in('hockey','boxing') or FAN: shoes()
else: trainers()
if SPORT=='hockey':      # hockey gloves: thick padded fingers and a flared cuff
    M=region((ax>.64)&(arm>.5));N=normals(M.p,M.F);c=np.clip((.80-np.abs(M.p[:,0]))/.10,0,1);M.p+=N*(.010+.016*c+.008*np.clip(N[:,1],0,1))[:,None];M.smooth(4);w=np.abs(M.p[:,0]);N=normals(M.p,M.F);M.p+=N*(np.clip(N[:,1]*1.5,0,1)*np.clip((w-.690)/.02,0,1)*(.0085*np.abs(np.sin(np.pi*(w-.690)/.046))**.6)+.010*np.clip((.720-w)/.05,0,1))[:,None];M=M.split();M=M.cut(np.abs(M.p[:,0])-.650);parts['glove']=M.rim(.01);cover[(ax>.70)&(arm>.5)]=1
if SPORT=='boxing': cover[(ax>.715)&(arm>.5)]=1      # his fists are inside the gloves
# ------------------------------------------------------------------ gear, sculpted to fit him: helmets, masks, caps, mitts, pads, skates
def solid(f,lo,hi,h=.004,sm=2):      # the surface where f(points) = 0
    ax_=[np.arange(a,b+h,h) for a,b in zip(lo,hi)];Q=np.stack(np.meshgrid(*ax_,indexing='ij'),-1).reshape(-1,3);v,F,_,_=marching_cubes(f(Q).reshape(*map(len,ax_)),0,spacing=(h,)*3);v+=np.array(lo);M=Mesh(v,F,np.zeros((len(v),1)))
    return M.smooth(sm,.45) if sm else M
def rigid(M,bone): M.W=np.zeros((len(M.p),len(names)));M.W[:,JI[bone]]=1;return M
def tube(path,rad,n=7,close=False):
    P_=np.array(path,float);T=np.gradient(P_,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True);v=[];a=np.array([0,1.,0]) if abs(T[0][1])<.9 else np.array([1.,0,0])
    for q,t in zip(P_,T):
        a=a-t*(a@t);a/=np.linalg.norm(a);b=np.cross(t,a)
        for k in range(n): th=2*np.pi*k/n;v.append(q+rad*(np.cos(th)*a+np.sin(th)*b))
    m=len(P_);F=[[i*n+k,i*n+(k+1)%n,(i+1)*n+k] for i in range(m-1) for k in range(n)]+[[i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k] for i in range(m-1) for k in range(n)]
    return Mesh(np.array(v),np.array(F),np.zeros((len(v),1)))
def join(L):
    o=0;P_=[];F_=[];W_=[]
    for M in L: P_.append(M.p);F_.append(M.F+o);W_.append(M.W);o+=len(M.p)
    return Mesh(np.vstack(P_),np.vstack(F_),np.vstack(W_))
ell=lambda q,r_: (lambda k,g:k*(k-1)/np.maximum(g,1e-9))(np.linalg.norm(q/r_,axis=1),np.linalg.norm(q/np.square(r_),axis=1))
def rbox(q,h_,rr): d=np.abs(q)-(np.array(h_)-rr);return np.linalg.norm(np.maximum(d,0),axis=1)+np.minimum(d.max(1),0)-rr
def shell(q,r_,t): d=ell(q,np.array(r_));return np.maximum(d,-(d+t))
def smax(a,b,k): return -smin(-a,-b,k)
def arc(rx,rz,y0,a0,a1,c,n=22,dy=0,z0=0): return [[c[0]+rx*np.sin(t),y0+dy*(1-np.cos(t)),c[2]+z0+rz*np.cos(t)] for t in np.linspace(a0,a1,n)]
if SPORT=='football':
    # the helmet, to makers' sizes (23 cm wide, 29 long): a round crown on straight sides that come down over the ears to the jaw, an opening from
    # the brow to the chin, a plate at the brow. The mask leaves the eyes clear
    c=np.array([0,1.698,.008])
    def f(P_):
        q=P_-c;s=q.copy();s[:,1]=np.where(q[:,1]<0,q[:,1]*.42,q[:,1]);s[:,0]*=1+.10*np.clip(-q[:,1]-.05,0,1)/.08*.5;R_=np.array([.1165,.128,.147]);d0=ell(s,R_)
        rib=.0026*np.exp(-(q[:,0]/.040)**8-((q[:,1]-.022)/.012)**6)*(q[:,2]>0);d0=d0-rib
        d=np.maximum(d0,-(d0+rib+.015));d=smax(d,-(q[:,1]+.122-.030*np.clip((-q[:,2]-.01)/.09,0,1)),.007)
        d=smax(d,-rbox(q-[0,-.092,.160],(.0830,.0965,.104),.034),.006);d=smax(d,-rbox(q-[0,-.150,.155],(.070,.060,.085),.03),.006)
        for X in (1,-1): d=np.maximum(d,.0125-np.hypot(q[:,1]+.047,q[:,2]+.002)-1*(q[:,0]*X<.07))
        return d
    parts['helmet']=rigid(solid(f,c-[.135,.140,.165],c+[.135,.145,.165],.0036),'Head')
    B_=[tube(arc(rx,rz,y_,-a_,a_,c,dy=dy),.0045) for y_,a_,rx,rz,dy in ((1.6985,1.10,.110,.163,.002),(1.630,1.33,.112,.171,.008),(1.598,1.33,.110,.170,.008),(1.567,1.24,.104,.163,.004))]
    for X in (.020,-.020): B_.append(tube([[X,yy,c[2]+.170*np.sqrt(1-(X/.112)**2)-.05*max(0,1.598-yy)] for yy in np.linspace(1.630,1.567,8)],.0045))
    for X in (1,-1): B_.append(tube([[X*(.076+.004*np.sin(np.pi*t_)),1.6985-.1315*t_,c[2]+.118+.010*np.sin(np.pi*t_)-.004*t_] for t_ in np.linspace(0,1,12)],.0045))
    parts['mask']=rigid(join(B_),'Head')
    chin=solid(lambda P_:np.maximum(np.maximum(ell(P_-[0,1.548,.098],np.array([.032,.026,.036])),-ell(P_-[0,1.554,.088],np.array([.028,.026,.036]))),.092-P_[:,2]),(-.04,1.51,.08),(.04,1.585,.14),.003)
    parts['strap']=rigid(join([chin]+[tube([[X*(.028+.080*t_),1.552+.050*t_+k*.012,.112-.070*t_**1.3] for t_ in np.linspace(0,1,8)],.0035,5) for X in (1,-1) for k in (0,1)]),'Head')
elif SPORT=='baseball':
    c=np.array([0,1.702,.006])
    def f(P_):      # the batter's helmet: a flap over the ear that faces the pitcher
        q=P_-c;s=q-[0,-.004,.004];s[:,1]=np.where(s[:,1]<0,s[:,1]*.55,s[:,1]);d=shell(s,(.1045,.1105,.1315),.012);edge=-.016-.055*np.clip((-q[:,2]+.03)/.10,0,1);flap=np.clip((q[:,0]-.05)/.02,0,1)*np.exp(-(np.abs(q[:,2]+.004)/.050)**6);d=smax(d,(edge-.058*flap)-q[:,1],.006)
        d=np.maximum(d,.0115-np.hypot(q[:,1]+.044,q[:,2]+.012)-1*(q[:,0]<.06))
        for X in (-1,1): d=np.maximum(d,.0055-np.hypot(q[:,0]-X*.034,np.maximum(np.abs(q[:,2]+.03)-.018,0))-1*(q[:,1]<.07))
        x,yy,z=q.T;bz=z-.045;brim=np.maximum(np.maximum((np.sqrt((x/.084)**2+(np.maximum(bz,0)/.142)**2)-1)*.09,np.abs(yy+.010+2.2*x*x+.10*np.maximum(bz-.07,0))-.0032),.112*np.sqrt(np.maximum(0,1-(x/.099)**2))-z)
        return smin(d,brim,.006)
    parts['helmet']=rigid(solid(f,c-[.12,.105,.15],c+[.12,.125,.21]),'Head')
    def f(P_):      # the pitcher's cap
        q=P_-c;d=shell(q-[0,-.006,.009],(.0845,.0985,.1115),.005);d=smax(d,-.012-.018*np.clip(-q[:,2]/.12,0,1)-q[:,1],.003);x,yy,z=q.T;bz=z-.045
        brim=np.maximum(np.maximum((np.sqrt((x/.077)**2+(np.maximum(bz,0)/.138)**2)-1)*.09,np.abs(yy+.010+4.*x*x+.14*np.maximum(bz-.07,0))-.0026),.100*np.sqrt(np.maximum(0,1-(x/.085)**2))-z);return np.minimum(smin(d,brim,.004),np.linalg.norm(q-[0,.0915,.009],axis=1)-.0065)
    parts['cap']=rigid(solid(f,c-[.105,.045,.14],c+[.105,.125,.205],.0035),'Head')
    H_=P['LeftHand']
    def f(P_):      # the pitcher's mitt: padded fingers, thumb, heel and a woven web
        q=P_-H_;d=ell(q-[.075,-.012,.006],np.array([.080,.030,.066]))
        for z0,z1,L_ in ((-.050,-.088,.215),(-.024,-.046,.238),(.004,-.004,.240),(.030,.038,.222)): d=smin(d,rcone(q,(.055,-.008,z0),(L_,-.030,z1),.023,.0175),.012)
        d=smin(d,rcone(q,(.025,-.020,.045),(.165,-.045,.118),.026,.018),.014);web=np.maximum(np.maximum(np.abs(q[:,1]+.030+.1*(q[:,0]-.12))-.0045,rbox(q-[.165,-.030,.078],(.065,.05,.042),.02)),-1);d=smin(d,web,.008)
        return smax(d,-(ell(q-[.105,-.062,.010],np.array([.085,.040,.062]))),.012)
    parts['mitt']=rigid(solid(f,H_+[-.03,-.10,-.125],H_+[.27,.045,.155],.0045),'LeftHand')
elif SPORT=='soccer':      # the goalkeeper's long sleeves and gloves (only he wears them)
    M=region((ax>.30)&(ax<.80)&(arm>.5));M.p+=normals(M.p,M.F)*.0045;folds(M,lambda p:.0015+0*p[:,0],31)
    for X in (1,-1): pass
    M=M.cut(np.abs(M.p[:,0])-.33);M=M.cut(.752-np.abs(M.p[:,0]));parts['sleeve']=M.rim(.004)
    M=region((ax>.69)&(arm>.5));N=normals(M.p,M.F);w=np.abs(M.p[:,0]);M.p+=N*(.0085+.004*np.clip((w-.85)/.04,0,1)+.004*np.clip((.775-w)/.03,0,1))[:,None];M.smooth(3);M=M.cut(np.abs(M.p[:,0])-.722);parts['glove']=M.rim(.006)
elif SPORT=='boxing':      # gloves: a fat curved mitt over the closed fist, the thumb laid along it, a long cuff over the wrist
    G_=[];C_=[]
    for s_,X in (('Left',1),('Right',-1)):
        H_=P[s_+'Hand']
        def f(P_):
            q=(P_-H_)*[X,1,1]/1.09;d=ell(q-[.098,.004,-.004],np.array([.086,.060,.064]));d=smin(d,ell(q-[.128,-.026,-.004],np.array([.058,.052,.060])),.035);d=smin(d,rcone(q,(.030,.0,0),(.075,0,0),.043,.052),.03)
            t=rcone(q,(.045,-.012,.048),(.128,-.034,.062),.026,.025);return smin(d,t,.007)
        G_.append(rigid(solid(f,H_+[X*.09-.14,-.125,-.11],H_+[X*.09+.14,.10,.13],.0045),s_+'Hand'))
        def c(P_):
            q=(P_-H_)*[X,1,1];r=np.hypot(q[:,1],q[:,2]*.96);R_=.041+.007*np.clip((-q[:,0]-.02)/.08,0,1);return smax(smax(r-R_,-(q[:,0]+.118),.006),q[:,0]-.036,.006)
        m_=solid(c,H_+[-X*.040-.10,-.07,-.07],H_+[-X*.040+.10,.07,.07],.0045);k=np.clip((-(m_.p[:,0]-H_[0])*X-.015)/.05,0,1);m_.W=np.zeros((len(m_.p),len(names)));m_.W[:,JI[s_+'Hand']]=1-k;m_.W[:,JI[s_+'ForeArm']]=k;C_.append(m_)
    parts['glove']=join(G_);parts['cuff']=join(C_)
elif SPORT=='hockey':
    L_=[]
    for s_,X in (('Left',1),('Right',-1)):
        o=np.array([P[s_+'Foot'][0],0,P[s_+'Foot'][2]])
        q_=solid(lambda P_:np.minimum(np.minimum(rbox(P_-[0,-.034,.040],(.0022,.014,.150),.002),np.maximum(rbox(P_-[0,-.012,.040],(.011,.014,.125),.006),-rbox(P_-[0,-.020,.040],(.03,.016,.045),.008))),9),(-.02,-.054,-.125),(.02,.008,.205),.003,1);q_.p=q_.p*[X,1,1]+o;q_.F=q_.F if X>0 else q_.F[:,::-1];L_.append(rigid(q_,s_+'Foot'))
    parts['blade']=join(L_)
    if not GOALIE:
        c=np.array([0,1.704,.004])
        def f(P_):
            q=P_-c;s=q.copy();s[:,1]=np.where(q[:,1]<0,q[:,1]*.50,q[:,1]);d=shell(s,(.1055,.1075,.1335),.011);e=.004-.052*np.clip((-q[:,2]+.060)/.045,0,1)-.022*np.clip((-q[:,2]-.02)/.06,0,1);d=smax(d,e-q[:,1],.006);d=np.maximum(d,.021-np.hypot(q[:,1]+.040,(q[:,2]+.004)*.9)-1*(np.abs(q[:,0])<.07))
            for X in (-1,1):
                for z0 in (-.045,.0,.045): d=np.maximum(d,.0048-np.hypot(np.maximum(np.abs(q[:,2]-z0)-.013,0),q[:,0]-X*.040)-1*(q[:,1]<.06))
            ridge=.004*np.exp(-((np.abs(q[:,0])-.018)/.006)**4)*np.clip((q[:,1]-.05)/.03,0,1);return d-ridge*(d>-.004)
        parts['helmet']=rigid(solid(f,c-[.12,.075,.15],c+[.12,.125,.15],.0033,3),'Head')
        st=lambda X:tube([[X*(.0965-.093*t_**2.2),1.672-.125*t_**.9,.028+.052*t_] for t_ in np.linspace(0,1,14)],.0042,6);parts['strap']=rigid(join([st(1),st(-1)]),'Head')
        th=np.linspace(-1.28,1.28,30);yy=np.linspace(1.712,1.628,7);g=np.array([[(.121-.0*(1.712-v))*np.sin(t),v+.050*(t/1.28)**2*np.clip((1.712-v)/.084,0,1),.008+(.146+.05*(1.712-v))*np.cos(t)] for v in yy for t in th]);n_=len(th);F_=[q for i in range(len(yy)-1) for j in range(n_-1) for q in ([i*n_+j,(i+1)*n_+j,i*n_+j+1],[i*n_+j+1,(i+1)*n_+j,(i+1)*n_+j+1])]
        parts['visor']=rigid(Mesh(g,np.array(F_),np.zeros((len(g),1))),'Head')
    else:
        c=np.array([0,1.672,.010])
        def f(P_):
            q=P_-c;d=shell(q*[1,1,1],(.118,.130,.150),.012);d=smin(d,shell(q-[0,-.075,.055],(.082,.072,.100),.012),.02);d=np.maximum(d,-np.maximum(ell(q,np.array([.106,.118,.138])),-1));d=smax(d,-(q[:,1]+.128-.6*np.clip(-q[:,2],0,1)),.008);return smax(d,-rbox(q-[0,-.020,.165],(.072,.050,.09),.026),.006)
        parts['helmet']=rigid(solid(f,c-[.13,.16,.16],c+[.13,.14,.175]),'Head')
        zf=lambda x,v:c[2]+.166*np.sqrt(max(0,1-(x/.140)**2))-.35*max(0,abs(v-1.652)-.02)
        parts['mask']=rigid(join([tube([[x,v,zf(x,v)] for x in np.linspace(-.078,.078,14)],.0032,6) for v in (1.690,1.668,1.632,1.608)]+[tube([[x,v,zf(x,v)] for v in np.linspace(1.705,1.592,10)],.0032,6) for x in (-.062,-.036,-.012,.012,.036,.062)]),'Head')
        L_=[]
        for s_,X in (('Left',1),('Right',-1)):      # leg pads: a flat face with raised outer roll, broken at the knee and the boot
            o=np.array([X*.112,0,.0])
            def f(P_):
                q=P_*[X,1,1];yy=q[:,1];zc=.112+.030*np.clip((.16-yy)/.14,0,1)-.025*np.clip((yy-.60)/.2,0,1);w_=.128-.012*np.clip((.2-yy)/.2,0,1)
                d=np.linalg.norm(np.maximum(np.stack([np.abs(q[:,0])-w_+.04,np.abs(yy-.405)-.405+.04,np.abs(q[:,2]-zc)-.052+.03],1),0),axis=1)-.035
                roll=np.maximum(np.hypot(q[:,0]-w_+.012,q[:,2]-zc-.040)-.020,np.abs(yy-.42)-.37);roll2=np.maximum(np.hypot(q[:,0]+w_-.012,q[:,2]-zc-.040)-.014,np.abs(yy-.42)-.37);d=smin(smin(d,roll,.012),roll2,.012)
                for y0 in (.20,.52,.60): d=smax(d,-(np.hypot(yy-y0,(q[:,2]-zc-.060)*.8)-.011),.008)
                return d
            m_=solid(f,(-.17,-.01,.02),(.17,.83,.24),.0065);m_.p+=o;L_.append(rigid(m_,s_+'Leg'))
        parts['pad']=join(L_)
        H_=P['RightHand']
        parts['blocker']=rigid(solid(lambda P_:smax(rbox(P_-(H_+[.010,.058,0]),(.190,.026,.108),.016),-(np.abs(np.abs(P_[:,2]-H_[2])-.070)*.8+np.abs(P_[:,1]-H_[1]-.086)-.004),.004),H_+[-.20,.02,-.13],H_+[.22,.10,.13],.005),'RightHand')
        H_=P['LeftHand']
        def f(P_):      # the catching glove
            q=P_-H_;d=ell(q-[.085,-.010,.012],np.array([.105,.040,.095]));d=smin(d,rcone(q,(.05,-.01,-.05),(.235,-.045,-.055),.034,.026),.02);d=smin(d,rcone(q,(.05,-.01,.0),(.262,-.050,.010),.034,.026),.02);d=smin(d,rcone(q,(.02,-.02,.055),(.170,-.060,.150),.034,.026),.02)
            d=smin(d,np.maximum(np.abs(q[:,1]+.042)-.006,rbox(q-[.19,-.04,.080],(.080,.05,.060),.03)),.01);d=smin(d,rbox(q-[-.075,.010,0],(.085,.040,.085),.03),.02);return smax(d,-ell(q-[.13,-.080,.030],np.array([.10,.052,.085])),.012)
        parts['mitt']=rigid(solid(f,H_+[-.18,-.13,-.12],H_+[.31,.065,.20],.006),'LeftHand')
if SPORT in('soccer','football','baseball'):      # studs: they go into the turf when he stands and show when the foot lifts
    S_=[parts['shoe']]
    for s_,X in (('Left',1),('Right',-1)):
        o=P[s_+'Foot'];q0=parts['shoe'].p[parts['shoe'].p[:,0]*X>0];z0,z1=q0[:,2].min(),q0[:,2].max();cx=q0[:,0].mean()
        for u,v in ((.12,.018),(.12,-.018),(.27,.019),(.27,-.019),(.60,.030),(.60,-.028),(.75,.032),(.75,-.028),(.89,.018),(.89,-.016)):
            S_.append(rigid(tube([[cx+v*X,.006,z0+u*(z1-z0)],[cx+v*X,-.004,z0+u*(z1-z0)],[cx+v*X,-.0125,z0+u*(z1-z0)],[cx+v*X,-.0126,z0+u*(z1-z0)]],np.array([.0062]),6),s_+('ToeBase' if u>.7 else 'Foot')))
            m_=S_[-1];c_=np.array([cx+v*X,0,z0+u*(z1-z0)]);k=np.where(m_.p[:,1]<-.01255,.02,np.where(m_.p[:,1]<-.01,.62,1.))[:,None];m_.p=np.where([[1,0,1]],c_+(m_.p-c_)*k,m_.p)
    parts['shoe']=join(S_)
# ------------------------------------------------------------------ hair: a few thin shells over the scalp (short, faded hair)
if FEM:
    parts['hair']=rigid(solid(lambda P_:smax(smin(ell(P_-[0,1.700,.000],np.array([.094,.108,.122])),rcone(P_,(0,1.66,-.055),(0,1.44,-.075),.080,.060,(1.15,1,.8)),.04),-ell(P_-[0,1.635,.125],np.array([.066,.092,.10])),.015)+.004*np.sin(P_[:,0]*160)*np.sin(P_[:,1]*22+1),(-.13,1.34,-.17),(.13,1.83,.15),.006),'Head')
if FAN and not FEM:      # the players' own hair is in research/hair_build.py
    ec=(eyeC[0]+eyeC[1])/2;dz=pos[:,2]-ec[2];dy=pos[:,1]-ec[1]
    hl=np.where(dz>-.06,.066+.02*np.clip(ax/.06-.4,0,1)*-1.2,np.where(dz>-.105,.012+(dz+.06)*0,-.035+0*dz));hair=(headw>.6)&(dy>-.09)
    M0=region(hair);d=M0.p-[0,ec[1],ec[2]]
    def hairline(p):      # above 0 inside the hair: a rounded line over the forehead, down in front of the ears, across the nape
        x=np.abs(p[:,0]);z=p[:,2]-ec[2];yy=p[:,1]-ec[1];front=.070-6*np.maximum(x-.045,0)**1.5;t=np.clip((-z-.045)/.030,0,1);side=.004;back=np.clip((-z-.085)/.045,0,1);return yy-(front*(1-t)+(side*(1-back)-.055*back)*t)
    N0=normals(M0.p,M0.F);keep=[]
    ear=(np.abs(M0.p[:,0])>.081)&(d[:,1]<.028)
    LAY=7
    base_=Mesh(M0.p,M0.F[(~ear)[M0.F].all(1)],M0.W).used();near=cKDTree(pos).query(base_.p)[1];N1=normals(base_.p,base_.F);h=hairline(base_.p);PP=[];FF=[];WW=[];UV=[]
    for k in range(LAY):
        fade=np.clip(h/.055,0,1);PP.append(base_.p+N1*((.0010+.0085*k/(LAY-1))*(.25+.75*fade))[:,None]);FF.append(base_.F+k*len(base_.p));WW.append(base_.W);UV.append(np.stack([np.full(len(h),k/(LAY-1)),np.clip(h*8+.5,0,1)],1))
    H_=Mesh(np.vstack(PP),np.vstack(FF),np.vstack(WW),np.vstack(UV));ff=H_.uv[:,1];H_.F=H_.F[(ff[H_.F]>.42).any(1)];keep_=np.unique(H_.F);H_.used();parts['hair']=H_;H_.mo=[np.tile(m[near],(LAY,1))[keep_] for m in mo]
# ------------------------------------------------------------------ skin: what cloth doesn't hide, with texture coordinates, face shapes, eyes
UVT=VT[BT[:,:,1]];hu,hv=UVT[:,:,0],UVT[:,:,1];inh=((hu>.638)&(hv>.145)&(hv<.82)).all(1);inm=((hu>.757)&(hu<.925)&(hv<.137)).all(1);sockR=((hu<.078)&(hv>.546)&(hv<.634)).all(1);sockL=((hu>.085)&(hu<.152)&(hv>.546)&(hv<.634)).all(1);HEADF=inh|inm|sockR|sockL
def cutout(sel,uv=None):
    f=BT[sel&~cover[BF].all(1)];key,inv=np.unique(f.reshape(-1,2),axis=0,return_inverse=True);M=Mesh(pos[key[:,0]],inv.reshape(-1,3),W[key[:,0]],VT[key[:,1]] if uv is None else uv[key[:,1]]);M.N=NB[key[:,0]];M.mo=[m[key[:,0]] for m in mo];M.key=key;return M
if FAN: parts['skin']=cutout(np.ones(len(BT),bool))
else:
    # the head's picture: 768 by 1472 of the skin photograph, and under it a strip of 64 for the inside of the mouth and the eye sockets
    HV=np.stack([(VT[:,0]*2048-1280)/768,((1-VT[:,1])*2048-320)/1536],1)
    for u0,v0,w_,h_,x_ in ((.757,.011,.169,.127,2),(.011,.546,.068,.089,110),(.085,.546,.068,.089,170)):
        m=(VT[:,0]>=u0-1e-6)&(VT[:,0]<=u0+w_)&(VT[:,1]>=v0)&(VT[:,1]<=v0+h_);HV[m]=np.stack([(x_+2+(VT[m,0]-u0)/w_*(96 if x_<9 else 50))/768,(1476+(1-(VT[m,1]-v0)/h_)*56)/1536],1)
    ARM_=HEADF&(np.abs(pos[BF][:,:,0]).min(1)>.3)      # a strip of the forearm lies in the head's corner of the map: it is skin of the body
    parts['skin']=cutout(~HEADF|ARM_);cover[:]=False;HD_=cutout(HEADF,HV);HD_.F=HD_.F[np.abs(HD_.p[HD_.F][:,:,0]).min(1)<=.3];parts['head']=HD_      # all of it, whatever he wears: the faces count on every point being there
ep=[];ef=[];ew=[];eu=[];em=[[] for _ in mo]
for ix,g,c in zip(eyes,('helper-l-eye','helper-r-eye'),eyeC):
    f=tri(G[g])[:,:,0];l={v:k for k,v in enumerate(ix)};r=(pos[ix].max(0)-pos[ix].min(0))[1]/2;n0=sum(map(len,ep));ef.append(np.vectorize(l.get)(f)+n0);ep.append(pos[ix]);ew.append(W[ix]);q=(pos[ix]-c)/r;eu.append(np.stack([q[:,0]*.5+.5,q[:,1]*.5+.5+(q[:,2]<0)*0],1));[em[k].append(mo[k][ix]) for k in range(len(mo))]
E=Mesh(np.vstack(ep),np.vstack(ef),np.vstack(ew),np.vstack(eu));E.mo=[np.vstack(m) for m in em];parts['eye']=E
if not FAN:
    import athlete_proxy as AP;H_a,H_o,H_M=X_['H'];OD=os.path.dirname(os.path.abspath(OUT));BN_=OD+f'/_{SPORT}{GOALIE:d}';os.makedirs(BN_,exist_ok=True);np.savez(BN_+'/base.npz',base=base,lo=lo,S=S,a=H_a,o=H_o,M=H_M)
    pp,pf,pw=PADS[0] if PADS else (np.zeros((0,3)),np.zeros((0,3),int),np.zeros((0,len(names))));np.savez(BN_+'/drape.npz',pos=pos,F=BF,W=W,names=names,joints=np.array([P[n] for n in names]),parent=np.array([parent.get(i,-1) for i in range(len(names))]),pp=pp,pf=pf,pw=pw)      # the bare body and the pads, for research/cloth_blender.py
    LP=ART+'/system/eyelashes/eyelashes02/eyelashes02.mhclo';p,f,ot=AP.fitted(LP,BN_);ix,w=AP.read_clo(LP)[:2];key,inv=np.unique(f.reshape(-1,2),axis=0,return_inverse=True);hw=np.zeros((len(key),len(names)));hw[:,JI['Head']]=1
    L_=Mesh(p[key[:,0]],inv.reshape(-1,3),hw,ot[key[:,1]]*[1,-1]+[0,1]);L_.mo=[(m[ix]*w[:,:,None]).sum(1)[key[:,0]] for m in mo];parts['lash']=L_
    f=np.vstack([np.concatenate([tri(G[g])[:,:,0],np.full((len(tri(G[g])),1),k)],1) for k,g in enumerate(('helper-upper-teeth','helper-lower-teeth','helper-tongue'))]);key,inv=np.unique(np.concatenate([f[:,[0,3]],f[:,[1,3]],f[:,[2,3]]]),axis=0,return_inverse=True);n_=len(f);F_=np.stack([inv.ravel()[:n_],inv.ravel()[n_:2*n_],inv.ravel()[2*n_:]],1);hw=np.zeros((len(key),len(names)));hw[:,JI['Head']]=1;R_=lambda x:x@X_['H'][2].T
    T_=Mesh((src[key[:,0]]-X_['H'][0])@X_['H'][2].T+X_['H'][1],F_,hw,np.stack([(key[:,1]+.5)/3,0*key[:,1]],1));T_.mo=[(R_(morph[k][key[:,0]])-moc[k]) for k in range(len(mo))];parts['teeth']=T_
# ------------------------------------------------------------------ contact shading: how much open sky each point sees, from 96 directions
def openness():
    allp=[];allf=[]
    for M in parts.values(): allf.append(M.F+sum(map(len,allp)));allp.append(M.p)
    Pn=np.vstack(allp);Fn=np.vstack(allf);Nn=np.vstack([M.N if hasattr(M,'N') else normals(M.p,M.F) for M in parts.values()]);C=Pn[Fn];S_=np.vstack([C.mean(1),(C[:,0]+C[:,1])/2,(C[:,1]+C[:,2])/2,(C[:,2]+C[:,0])/2,Pn])
    k=np.arange(96)+.5;ph=np.arccos(1-2*k/96);th=np.pi*(1+5**.5)*k;D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1);h=.007;tot_=np.zeros(len(Pn));wt_=np.zeros(len(Pn))
    for d in D:
        a=np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0]);a/=np.linalg.norm(a);b=np.cross(d,a);g=lambda q:(np.floor((q@a+1.6)/h).astype(int),np.floor((q@b+2.2)/h).astype(int));Z=np.full((640,640),-9.);i,j=g(S_);np.maximum.at(Z,(np.clip(i,0,639),np.clip(j,0,639)),S_@d)
        c=Nn@d;m=c>.05;q=Pn[m]+Nn[m]*.004;i,j=g(q);tot_[m]+=c[m]*(Z[np.clip(i,0,639),np.clip(j,0,639)]<q@d+.009);wt_[m]+=c[m]
    A=np.clip(tot_/np.maximum(wt_,1e-6),0,1);n=0
    for M in parts.values():
        a=A[n:n+len(M.p)];n+=len(M.p);L=lap(len(a),M.F)
        for _ in range(2): a=.5*a+.5*(L@a)
        M.ao=a
openness()
# ------------------------------------------------------------------ write it
nb=bytearray();ac=[];bv=[]
def put(a,ct,ty,mm=False,norm=False,tgt=None):
    a=np.ascontiguousarray(a);nb.extend(b'\0'*((-len(nb))%4));bv.append({'buffer':0,'byteOffset':len(nb),'byteLength':a.nbytes,**({'target':tgt} if tgt else {})});nb.extend(a.tobytes());d={'bufferView':len(bv)-1,'componentType':ct,'count':len(a),'type':ty}
    if mm: d['min']=np.atleast_1d(a.min(0)).tolist();d['max']=np.atleast_1d(a.max(0)).tolist()
    if norm: d['normalized']=True
    ac.append(d);return len(ac)-1
nodes=js['nodes'];BN=BW.copy()
for n,i in JI.items(): BN[i][:3,3]=P[n]
for i,k in enumerate(sk['joints']):
    nd=nodes[k];M=BN[i] if i not in parent else np.linalg.inv(BN[parent[i]])@BN[i]
    if i in parent: nd['translation']=(M[:3,3]).tolist()
sc0=np.linalg.norm(BW[0][:3,0])
meshes=[];mats=[];newn=[]
for nm,M in parts.items():
    N=M.N if hasattr(M,'N') else normals(M.p,M.F);w=M.W.copy();w[w<.01]=0;top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9);t8=np.floor(tw*255).astype(int);t8[:,0]+=255-t8.sum(1)
    at={'POSITION':put(M.p.astype('f4'),5126,'VEC3',True,tgt=34962),'NORMAL':put(N.astype('f4'),5126,'VEC3',tgt=34962),'JOINTS_0':put(top.astype('u1'),5121,'VEC4',tgt=34962),'WEIGHTS_0':put(t8.astype('u1'),5121,'VEC4',norm=True,tgt=34962)}
    cg=np.full((len(M.p),4),255,'u1');cg[:,0]=np.clip(M.ao,0,1)*255
    if nm in('head','eye','lash','teeth') and not FAN: at['TEXCOORD_1']=put(np.stack([np.arange(len(M.p))%256,np.arange(len(M.p))//256],1).astype('f4')/256,5126,'VEC2',tgt=34962)
    if hasattr(M,'edge'): cg[:,1]=np.clip(cKDTree(M.edge).query(M.p)[0]/.06,0,1)*255
    at['COLOR_0']=put(cg,5121,'VEC4',norm=True,tgt=34962)
    if M.uv is not None: at['TEXCOORD_0']=put((M.uv*[1,-1]+[0,1] if nm=='skin' else M.uv).astype('f4'),5126,'VEC2',tgt=34962)
    pr={'attributes':at,'indices':put(M.F.astype('u4').ravel(),5125,'SCALAR',tgt=34963),'material':len(mats)};mats.append({'name':nm,'pbrMetallicRoughness':{'roughnessFactor':.8,'metallicFactor':0}})
    me={'name':nm,'primitives':[pr]}
    if FAN and hasattr(M,'mo'): pr['targets']=[{'POSITION':put(m.astype('f4'),5126,'VEC3',True)} for m in M.mo];me['weights']=[0]*len(M.mo);me['extras']={'targetNames':ETH}
    meshes.append(me);print(f'  {nm}: {len(M.p)} points, {len(M.F)} triangles, y {M.p[:,1].min():.3f}..{M.p[:,1].max():.3f}')
old_mesh=[i for i,n in enumerate(nodes) if 'mesh' in n];par=next(i for i,n in enumerate(nodes) if old_mesh[0] in n.get('children',[]))
for i in old_mesh: nodes[i].pop('mesh');nodes[i].pop('skin',None);nodes[par]['children'].remove(i)
for k,m in enumerate(meshes): nodes.append({'name':m['name'],'mesh':k,'skin':0});nodes[par]['children'].append(len(nodes)-1)
sk['inverseBindMatrices']=put(np.array([np.linalg.inv(m).T.ravel() for m in BN]).astype('f4'),5126,'MAT4')
# everybody (but the goalie, whose pads need his wide stance) stands, walks and runs the way real people did in front of CMU's cameras: 16_09 (its still start: feet under him, weight
# even, hands by his thighs), 16_21 and 16_46. Each replaces the clip of the same name; `at` is the speed the games think that clip has
CLIP={}
if not GOALIE and not FAN:
    from scipy.spatial.transform import Rotation as Ro
    _a=sys.argv;sys.argv=[_a[0],ART+'/cmu/data','.'];import moves_sports as MS;import base64;sys.argv=_a
    pn={i:parent.get(i) for i in JI.values()};nm_={i:n for n,i in JI.items()};rest_=lambda i:Ro.from_matrix(BW[i][:3,:3]/np.linalg.norm(BW[i][:3,0]))
    h0=js['nodes'][sk['joints'][JI['Hips']]];Lm=np.eye(4);Lm[:3,:3]=Ro.from_quat(h0.get('rotation',[0,0,0,1])).as_matrix()*np.array(h0.get('scale',[1,1,1]));Lm[:3,3]=h0['translation'];Wp=BW[JI['Hips']]@np.linalg.inv(Lm)      # what the hips hang from
    def bake(name,file,a,b,loop,turn,at=None,still=False):
        mv,inf=MS.clip(file,a,b,turn=turn,loop=loop);nb_=len(MS.MAP);n_=mv['n'];d_=np.frombuffer(base64.b64decode(mv['d']),'<i2');N_=n_*nb_
        q_=d_[:N_*3].reshape(n_,nb_,3)/32767;q_=np.concatenate([q_,np.sqrt(np.maximum(0,1-(q_**2).sum(2,keepdims=True)))],2);hh=d_[N_*3:].reshape(n_,3)/4096;D_={n:Ro.from_quat(q_[:,i]) for i,(n,_) in enumerate(MS.MAP)}
        if still:
            for s in('Left','Right'):      # nearly straight legs with soft knees, the soles flat and turned out a little
                for b_,k_ in((s+'UpLeg',.55),(s+'Leg',.55)):
                    v=D_[b_].apply([0,-1.,0]);w=v*(1-k_)+np.array([(.045 if s=='Left' else -.045),-1.,.01])*k_;w/=np.linalg.norm(w,axis=1,keepdims=True)
                    ax_=np.cross(v,w);sn=np.linalg.norm(ax_,axis=1);D_[b_]=Ro.from_rotvec(ax_/np.maximum(sn,1e-9)[:,None]*np.arcsin(np.clip(sn,0,1))[:,None])*D_[b_]
                for b_ in(s+'Foot',s+'ToeBase'):
                    if b_ in D_: D_[b_]=Ro.from_euler('y',np.full((n_,1),12 if s=='Left' else -12),degrees=True)
        low=np.full(n_,9.)      # the lowest point of either sole, under hips at height 0
        so=0 if still else .017      # (the shoe gives as he rolls over it)
        for s in('Left','Right'):
            p=D_['Hips'].apply(P[s+'UpLeg']-P['Hips'])+D_[s+'UpLeg'].apply(P[s+'Leg']-P[s+'UpLeg'])+D_[s+'Leg'].apply(P[s+'Foot']-P[s+'Leg']);F_=D_[s+'Foot'];T_=D_.get(s+'ToeBase',F_);A_=P[s+'Foot'];B_t=P[s+'ToeBase']
            tb=p+F_.apply(B_t-A_);pts=[p+F_.apply([0,-A_[1],-.085]),p+F_.apply([0,-A_[1],.03]),tb+T_.apply([0,-B_t[1],.0]),tb+T_.apply([0,-B_t[1]+.006,.085])]
            for q in pts: low=np.minimum(low,q[:,1]+so)
        y_=hh[:,1]-(hh[:,1]+low).min() if not still else -low;y_=np.maximum(y_,-low)      # one foot is on the floor at the lowest moment, none ever under it
        from scipy.ndimage import gaussian_filter1d
        y_=np.maximum(gaussian_filter1d(y_,1.2,mode='wrap'),-low);C_={}
        G_={n:D_[n]*rest_(JI[n]) for n,_ in MS.MAP}
        def world_(n):      # a bone the recording says nothing about keeps its rest turn on its parent
            if n in G_: return G_[n]
            i=JI[n];return rest_(i) if pn[i] is None else world_(nm_[pn[i]])*rest_(pn[i]).inv()*rest_(i)
        for n,_ in MS.MAP:
            p=pn[JI[n]]
            x=(world_(nm_[p]).inv()*G_[n] if p is not None else Ro.from_matrix(Wp[:3,:3]/np.cbrt(np.linalg.det(Wp[:3,:3]))).inv()*G_[n]).as_quat()
            for k in range(1,len(x)):
                if x[k]@x[k-1]<0: x[k]*=-1
            C_[n]=x
        v=float(np.hypot(*mv['v']));C_['_t']=np.arange(n_)/40*(1.6 if still else v/at)
        C_['_h']=(np.stack([hh[:,0] if not still else 0*y_,y_,(hh[:,2] if not still else 0*y_-.02),1+0*y_],1)@np.linalg.inv(Wp).T)[:,:3];CLIP[name]=C_;print('  clip',name,file,inf['sec'],'s',round(v,2),'m/s, hips',y_.min().round(3),'to',y_.max().round(3))
    bake('idle','16_09',1,70,(40,54,10),'h',still=True);bake('walk','16_21',1,90,(38,54,30),'v',1.45);bake('run','16_46',1,46,(24,30,16),'v',6.2)
an=[]
for a in js['animations']:
    ch=[];sm=[]
    for c in a['channels']:
        k=c['target'];nm=nodes[k['node']]['name'].split(':')[-1]
        C_=CLIP.get(a['name']);own=C_ and (nm if k['path']=='rotation' else '_h' if k['path']=='translation' and nm=='Hips' else '')
        if own and own in C_:
            st_=2 if a['name']=='idle' else 1;sm.append({'input':put(C_['_t'][::st_].astype('f4'),5126,'SCALAR',True),'output':put(C_[own][::st_].astype('f4'),5126,'VEC3' if own=='_h' else 'VEC4'),'interpolation':'LINEAR'});ch.append({'sampler':len(sm)-1,'target':dict(k)});continue
        if k['path']=='rotation' or (k['path']=='translation' and nm=='Hips'): s=a['samplers'][c['sampler']];sm.append({'input':put(acc(s['input']).ravel().astype('f4'),5126,'SCALAR',True),'output':put(acc(s['output']).astype('f4'),5126,'VEC4' if k['path']=='rotation' else 'VEC3'),'interpolation':'LINEAR'});ch.append({'sampler':len(sm)-1,'target':dict(k)})
    an.append({'name':a['name'],'channels':ch,'samplers':sm})
O={'asset':{'version':'2.0','generator':'BFS athlete builder. Body: MakeHuman, CC0 1.0'},'scene':0,'scenes':js['scenes'],'nodes':nodes,'meshes':meshes,'materials':mats,'skins':[sk],'animations':an,'accessors':ac,'bufferViews':bv,'buffers':[{'byteLength':len(nb)}]}
nb.extend(b'\0'*((-len(nb))%4));O['buffers'][0]['byteLength']=len(nb);s=json.dumps(O,separators=(',',':')).encode();s+=b' '*((-len(s))%4)
open(OUT,'wb').write(struct.pack('<III',0x46546C67,2,28+len(s)+len(nb))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(nb),b'BIN\0')+bytes(nb));print('goalie' if GOALIE else SPORT,'triangles',sum(len(M.F) for M in parts.values()),'bytes',28+len(s)+len(nb))

# ------------------------------------------------------------------ the faces, once for every sport: for each part (head, eye, lash, teeth) and each
# face or expression, how far every point moves, in twentieths of a millimetre
if SPORT=='base' and not FAN:
    hd={'names':list(FC.HEADS),'moods':list(FC.MOODS),'parts':[]};B_=b''
    for nm in ('head','eye','lash','teeth'):
        M=parts[nm];d=np.stack([np.round(np.clip(m*20000,-32767,32767)) for m in M.mo]).astype('<i2');pad=np.zeros((*d.shape[:2],1),'<i2');hd['parts'].append({'name':nm,'n':len(M.p),'at':len(B_)});B_+=np.concatenate([d,pad],2).tobytes()
    open(os.path.join(os.path.dirname(OUT),'faces_raw.bin'),'wb').write(B_);json.dump(hd,open(os.path.join(os.path.dirname(OUT),'faces_raw.json'),'w'))
    sb=lambda q:np.array([[f[k] for k in range(4)] for f in q if len(f)==4]);np.savez(os.path.join(os.path.dirname(OUT),'body.npz'),pos=pos,quads=sb(G['body']),uv=VT,W=W,names=names,eyeC=np.array(eyeC),headuv=HV);np.savez(OD+'/base.npz',base=base,lo=lo,S=S,a=H_a,o=H_o,M=H_M);json.dump({n:p.tolist() for n,p in P.items()},open(OD+'/joints.json','w'))
# ------------------------------------------------------------------ the skin map (once, with the base build): red = lips, green = brows, blue = where a beard and hair grow
if SPORT=='base' and len(sys.argv)>5:
    from PIL import Image,ImageFilter
    def mag(n):
        d=np.zeros(len(V0))
        for l in open(MD+'targets/'+n+'.target'):
            a=l.split()
            if len(a)==4 and a[0][0]!='#': d[int(a[0])]=np.linalg.norm([float(x) for x in a[1:]])
        return d/d.max()
    lip=np.maximum(mag('mouth/mouth-upperlip-volume-incr'),mag('mouth/mouth-lowerlip-volume-incr'));N_=2048
    I=np.zeros((N_,N_,4));A5=np.concatenate([pos,lip[:,None],np.ones((nv,1))],1)
    ht=BT[(W[:,JI['Head']][BF]>.02).all(1)]
    for t in ht:
        a=VT[t[:,1]]*[N_,-N_]+[0,N_];lo_=np.floor(a.min(0)).astype(int)-2;hi_=np.ceil(a.max(0)).astype(int)+2;gx,gy=np.meshgrid(np.arange(lo_[0],hi_[0]+1),np.arange(lo_[1],hi_[1]+1));q=np.stack([gx.ravel()+.5,gy.ravel()+.5],1)
        m=np.array([a[1]-a[0],a[2]-a[0]]).T;dt=np.linalg.det(m)
        if abs(dt)<1e-9: continue
        w=(q-a[0])@np.linalg.inv(m).T;b=np.stack([1-w.sum(1),w[:,0],w[:,1]],1);e=b.min(1)>-.12*1;q=q[e].astype(int)%N_;v=b[e]@A5[t[:,0]];old_=I[q[:,1],q[:,0]]
        if 'PT' not in globals(): PT=np.zeros((N_,N_,5))
        PT[q[:,1],q[:,0]]=v
    on=PT[...,4]>.5;Q=PT[...,:3];ec=(eyeC[0]+eyeC[1])/2;X=np.abs(Q[...,0]);dy=Q[...,1]-ec[1];dz=Q[...,2]-ec[2];lipm=np.clip((PT[...,3]-.13)/.17,0,1)
    mth=pos[lip>.8].mean(0);ex=abs(eyeC[0][0]);u=(X-ex)/.027                                  # along the brow: -1 at the nose, 1 at the temple
    line=.0215+.0045*np.clip(u+.9,0,1.3)-.0085*np.clip(u-.25,0,2)**1.6;th=.0052*np.clip(1.3-np.clip(u,-.7,1.2),.35,1.6)*.85
    n2=np.random.default_rng(1).random((N_,N_));hairs=np.clip(np.asarray(Image.fromarray((n2*255).astype('u1')).filter(ImageFilter.GaussianBlur(.7)),float)/255*2.4-.55,0,1.2)
    brow=np.clip(1.25-np.abs(dy-line)/th,0,1)*np.clip((u+1.0)/.15,0,1)*np.clip((1.12-u)/.35,0,1)*(dz>-.03)*hairs
    jaw=ec[1]-.047;beard=np.clip((ec[1]-.040-.020*np.clip((X-.03)/.03,0,1)*-1.0-.030*np.clip(1-X/.045,0,1)*0-Q[...,1])/.010,0,1);must=np.exp(-((Q[...,1]-(mth[1]+.0155))/.0065)**2)*np.clip((.034-X)/.008,0,1)
    front=(dz>-.075);cheek=np.clip((mth[1]+.004+.85*np.clip(X-.030,0,1)-Q[...,1])/.010,0,1);chinl=np.clip((Q[...,1]-(ec[1]-.135))/.012,0,1)
    beardm=np.clip(np.maximum(cheek*chinl*np.clip((dz+.085)/.02,0,1),must),0,1)*(1-lipm)
    ax_=X;z=dz;fr=.070-6*np.maximum(ax_-.045,0)**1.5;t=np.clip((-z-.045)/.030,0,1);bk=np.clip((-z-.085)/.045,0,1);hl_=fr*(1-t)+(.004*(1-bk)-.055*bk)*t;scalp=np.clip((dy-hl_)/.012+.3,0,1)*((ax_<.081)|(dy>.028))
    er=(pos[eyes[0]].max(0)-pos[eyes[0]].min(0))[1]/2;ed=np.linalg.norm(np.stack([X,Q[...,1],Q[...,2]],2)-eyeC[0],axis=2);lash=np.clip((er+.0026-ed)/.0010,0,1)*np.clip((dy+.002)/.003,.35,1)*(dz>-.0)      # the dark line of the lashes
    brow=np.maximum(brow,.85*lash);out=np.stack([lipm,np.clip(brow,0,1),np.where(scalp>0,.5+.5*scalp,.48*beardm)],2)*on[...,None];im=Image.fromarray((out*255).astype('u1')).filter(ImageFilter.GaussianBlur(1.1)).crop((1280,320,2048,1792));im.save(sys.argv[5],quality=82);print('skin map',sys.argv[5],'mouth',mth,'eyes',ec,'uv used',on.mean())
