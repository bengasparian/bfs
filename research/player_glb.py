# Puts a new player into the games' format.
#   python research/player_glb.py <makehuman> <build> <parts.npz from player_gear.py> <donor.glb> <out.glb> [bare]
# donor.glb gives the names of the joints, how each is turned at rest (arms straight out: the recorded moves are written against that) and the
# idle, walk and run clips. The skin keeps the sculpt's own stance as its resting one, arms half down, which is close to how he plays, so it
# bends far less than a body modelled with its arms out. Three helper joints a side (ArmUp, ForeArmLow, UpLegUp) are turned by web3d/twist.js.
# Every point also carries _REST: where it lies on the pattern the uniforms are drawn on (a man of 1.80 m, arms straight out, the donor's joints),
# whatever his own build: numbers, stripes, seams and hairlines are drawn by it, so they land on the same place of every man.
import sys,os,json,struct,re,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import player_body as PB,athlete_proxy as AP
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix,diags
MH,KIND,PARTS,DONOR,OUT=sys.argv[1:6];ART=os.environ.get('BFS_ART',os.path.expanduser('~/.bfs-art'));b=PB.bends(PB.body(MH,KIND));h=b.h;pos=h.v;G=h.groups;VT=h.uv
H=pos[h.body][:,1].max();U=1.80/H;pos=pos*U;b.J={k:v*U for k,v in b.J.items()}      # kept as a man of 1.80 m; the game makes him as tall as he is
# ------------------------------------------------------------------ the donor's skeleton
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
raw=open(DONOR,'rb').read();jl=struct.unpack('<I',raw[12:16])[0];js=json.loads(raw[20:20+jl]);bin0=raw[28+jl:]
def acc(i):
    a=js['accessors'][i];v=js['bufferViews'][a['bufferView']];n=NC[a['type']];x=np.frombuffer(bin0,CT[a['componentType']],a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n);return np.maximum(x/np.iinfo(x.dtype).max,-1).astype('f4') if a.get('normalized') else x
sk=js['skins'][0];nodes=js['nodes'];names=[nodes[k]['name'].split(':')[-1] for k in sk['joints']];JI={n:i for i,n in enumerate(names)};BW=np.array([np.linalg.inv(m.reshape(4,4).T.astype(float)) for m in acc(sk['inverseBindMatrices'])]);D0={n:BW[i][:3,3].copy() for n,i in JI.items()};TR={n:BW[i][:3,:3].copy() for n,i in JI.items()}
nodeof={k:i for i,k in enumerate(sk['joints'])};par={nodeof[c]:nodeof[k] for k in sk['joints'] for c in nodes[k].get('children',[]) if c in nodeof}
# ------------------------------------------------------------------ where each joint rests, in the sculpt's stance (J) and with the arms out (T), and
# how the one is turned into the other (R)
unit=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def fr(d,r): d=unit(d);r=np.asarray(r,float);r=unit(r-d*(r@d));return np.stack([d,r,np.cross(d,r)],1)
J=dict(b.J);R={n:np.eye(3) for n in names};T={};Z=np.array([0,0,1.]);S=lambda n:J[n]
for n in('Hips','Spine','Spine1','Spine2','Neck','Head'): T[n]=J[n].copy()
def after(n,p): T[n]=T[p]+R[p].T@(J[n]-J[p])      # a joint that hangs on p
for L,X in(('Left',1),('Right',-1)):
    T[L+'Shoulder']=J[L+'Shoulder'].copy();T[L+'Arm']=J[L+'Arm'].copy();palm=lambda Q:Q[L+'HandIndex1']-Q[L+'HandPinky1']
    u=J[L+'ForeArm']-J[L+'Arm'];f=J[L+'Hand']-J[L+'ForeArm'];hd=(J[L+'HandMiddle1']+J[L+'HandRing1'])/2-J[L+'Hand'];du,df,dh=D0[L+'ForeArm']-D0[L+'Arm'],D0[L+'Hand']-D0[L+'ForeArm'],(D0[L+'HandMiddle1']+D0[L+'HandRing1'])/2-D0[L+'Hand']
    R[L+'Arm']=fr(u,b.J_bend[L])@fr(du,Z).T;R[L+'ForeArm']=fr(f,-unit(u)+b.J_bend[L]*.0 if np.linalg.norm(np.cross(unit(u),unit(f)))<.05 else b.J_bend[L])@fr(df,Z).T;R[L+'Hand']=fr(hd,palm(J))@fr(dh,palm(D0)).T
    after(L+'ForeArm',L+'Arm');after(L+'Hand',L+'ForeArm')
    for i in('Thumb','Index','Middle','Ring','Pinky'):
        for k in(1,2,3):
            n=f'{L}Hand{i}{k}';p=L+'Hand' if k==1 else f'{L}Hand{i}{k-1}';after(n,p);a=J[f'{L}Hand{i}{k+1}']-J[n] if k<3 else J[n]-J[f'{L}Hand{i}{k-1}'];a0=D0[f'{L}Hand{i}{k+1}']-D0[n];R[n]=fr(a,palm(J))@fr(a0,palm(D0)).T if i!='Thumb' else fr(a,palm(J))@fr(R[L+'Hand'].T@unit(J[L+'HandThumb2']-J[L+'HandThumb1']),palm(D0)).T
    T[L+'UpLeg']=J[L+'UpLeg'].copy();a=J[L+'Leg']-J[L+'UpLeg'];c=J[L+'Foot']-J[L+'Leg'];ft=J[L+'ToeBase']-J[L+'Foot'];ft[1]=0;f0=D0[L+'ToeBase']-D0[L+'Foot'];f0[1]=0;dn=np.array([X*.012,-1,0.]);kn=unit(Z+.55*unit(ft))
    R[L+'UpLeg']=fr(a,kn)@fr(dn,Z).T;R[L+'Leg']=fr(c,kn)@fr(dn,Z).T;R[L+'Foot']=R[L+'ToeBase']=fr(ft,[0,1,0])@fr(f0,[0,1,0]).T;after(L+'Leg',L+'UpLeg');after(L+'Foot',L+'Leg');after(L+'ToeBase',L+'Foot')
dy=J['LeftFoot'][1]-T['LeftFoot'][1]
for n in list(T): T[n]=T[n]+[0,dy,0]
par_name={names[c]:names[p] for c,p in par.items()}
HELP={}      # the helpers sit where their joint sits, turned as it is
for L in('Left','Right'):
    for q,p in(('ArmUp','Arm'),('ForeArmLow','ForeArm'),('UpLegUp','UpLeg')):
        n=L+q;HELP[n]=L+p;T[n]=T[L+p]+(R[L+p].T@(J[n]-J[L+p]));R[n]=R[L+p]
        if q=='ForeArmLow':      # half way to how the hand is turned
            d=unit(J[L+'Hand']-J[L+'ForeArm']);M=R[L+'Hand']@R[L+'ForeArm'].T;ax=np.array([M[2,1]-M[1,2],M[0,2]-M[2,0],M[1,0]-M[0,1]]);an=np.arctan2(ax@d/2,(np.trace(M)-1)/2);R[n]=PB.axis(d,np.degrees(an)/2)@R[L+p]
        TR[n]=TR[L+p];names.append(n);JI[n]=len(names)-1;nodes.append({'name':'mixamorig:'+n});k=len(nodes)-1;pk=sk['joints'][JI[L+p]];nodes[pk].setdefault('children',[]).append(k);sk['joints'].append(k);nodeof[k]=JI[n];par[JI[n]]=JI[L+p]
for i,n in enumerate(names):      # ends (top of the head, fingertips, eyes): where they were on their parent
    if n not in T:
        p=names[par[i]];o=D0[n]-D0[p];T[n]=T[p]+o;J[n]=J[p]+R[p]@o;R[n]=R[p]
Bt=np.tile(np.eye(4),(len(names),1,1));Bj=Bt.copy()
for i,n in enumerate(names): Bt[i,:3,:3]=TR[n];Bt[i,:3,3]=T[n];Bj[i,:3,:3]=R[n]@TR[n];Bj[i,:3,3]=J[n]
arm=np.linalg.inv(BW[0])      # what the hips hang from, out of the donor
p0=nodes[sk['joints'][0]];L0=np.eye(4);q=p0.get('rotation',[0,0,0,1]);x,y,z,w=q;L0[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(p0.get('scale',[1,1,1]));L0[:3,3]=p0['translation'];Wp=BW[0]@np.linalg.inv(L0)
for i,k in enumerate(sk['joints']):
    M=np.linalg.inv(Bt[par[i]] if i in par else Wp)@Bt[i];nd=nodes[k];nd['translation']=M[:3,3].tolist()
    if names[i] in HELP: nd['rotation']=[0,0,0,1]
# ------------------------------------------------------------------ the pieces
W=np.zeros((h.n,len(names)))
for i,n in enumerate(b.names): W[:,JI[n]]=b.W[:,i]
tri=lambda F:np.array([[f[0],f[k],f[k+1]] for f in F for k in range(1,len(f)-1)])
unit_=lambda v:v/(np.linalg.norm(v,axis=1,keepdims=True)+1e-9)
def normals(p,F):
    n=np.cross(p[F[:,1]]-p[F[:,0]],p[F[:,2]]-p[F[:,0]]);N=np.zeros_like(p)
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def lap(n,F):
    I=F[:,[0,1,2,1,2,0]].T.ravel();K=F[:,[1,2,0,0,1,2]].T.ravel();A=coo_matrix((np.ones(len(I)),(I,K)),shape=(n,n)).tocsr();A.data[:]=1;return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def rim(F): s={(a,b_) for t in F.tolist() for a,b_ in((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};return np.unique([e for e in s if (e[1],e[0]) not in s]) if len(F) else np.zeros(0,int)
class M_:
    def __init__(s,p,F,W,uv=None,N=None,id=False): s.p,s.F,s.W,s.uv,s.id=p,F,W,uv,id;s.N=normals(p,F) if N is None else N;s.hem=None
parts={};Q=np.load(PARTS);bn=b.names
def piece(*ns):
    P=[];F=[];w=[];n=0
    for k in ns: P.append(Q[k+'_P']*U);F.append(Q[k+'_F']+n);x=np.zeros((len(P[-1]),len(names)));x[:,[JI[q] for q in bn]]=Q[k+'_W'];w.append(x);n+=len(P[-1])
    return M_(np.vstack(P),np.vstack(F),np.vstack(w))
def mend(m):
    # small holes (the cut for a short sleeve can also catch the shirt beside the armpit) are sewn shut
    s={(a,c) for t in m.F.tolist() for a,c in((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};nx={a:c for a,c in s if (c,a) not in s};seen=set()
    for v in list(nx):
        if v in seen: continue
        L=[v];seen.add(v)
        while nx.get(L[-1]) is not None and nx[L[-1]] not in seen: L.append(nx[L[-1]]);seen.add(L[-1])
        q=m.p[L];per=np.linalg.norm(q-np.roll(q,-1,0),axis=1).sum()
        if len(L)<3 or per>.24: continue
        k=len(m.p);m.p=np.vstack([m.p,q.mean(0)[None]]);m.W=np.vstack([m.W,m.W[L].mean(0)[None]]);m.F=np.vstack([m.F,[[b_,a,k] for a,b_ in zip(L,L[1:]+L[:1])]]);print('  mended a hole',len(L),q.mean(0).round(2),round(float(per),3))
    m.N=normals(m.p,m.F)
def sleeves(m):
    # a sleeve goes with the arm that is in it. The underside of one hangs beside the ribs, so 'the nearest part of his body' is often the wrong one: here
    # the way along the cloth from the end of the sleeve says what is sleeve and what is shirt, and the seam lies where his own armpit and shoulder are
    from scipy.sparse.csgraph import dijkstra
    r=rim(m.F);n=len(m.p);I=m.F[:,[0,1,2]].ravel();K=m.F[:,[1,2,0]].ravel();A=coo_matrix((np.linalg.norm(m.p[I]-m.p[K],axis=1)+1e-6,(I,K)),shape=(n,n)).tocsr();A=A.maximum(A.T);SK=[]
    body=np.unique(tri(G['body'])[:,:,0]);done=0
    for L in('Left','Right'):
        sel=[i for i,q in enumerate(names) if q.startswith(L) and ('Arm' in q or 'Hand' in q)];aw=W[body][:,sel].sum(1);S_,E_=J[L+'Arm'],J[L+'ForeArm'];ax=unit(E_-S_);ln=np.linalg.norm(E_-S_);up=np.array([0,1.,0]);up=unit(up-ax*(up@ax))
        near=cKDTree(pos[body]).query(m.p[r])[1];sg=np.sign(S_[0]);hem=r[(aw[near]>.6)&(m.p[r][:,0]*sg>0)]
        if len(hem)<8: continue
        ds=dijkstra(A,directed=False,indices=hem,min_only=True)
        def where(p): v=p-S_;t=v@ax;q=v-np.outer(t,ax);return t,(q@up)/(np.linalg.norm(q,axis=1)+1e-9)
        tb,cb=where(pos[body]);seam=(aw>.35)&(aw<.65)&(tb>-.08)&(tb<ln*.8);lo=tb[seam&(cb<-.6)];hi=tb[seam&(cb>.5)];lo=np.median(lo) if len(lo) else .09;hi=np.median(hi) if len(hi) else .0
        th,ch=where(m.p[hem]);el=th[ch<-.3];eh=th[ch>.3];a=(np.median(el) if len(el) else np.median(th))-lo;b_=(np.median(eh) if len(eh) else np.median(th))-hi
        t,c=where(m.p);l=np.maximum(.03,a+(b_-a)*(1+c)/2);hw=np.clip(l-.022,.018,.07)      # (the last two centimetres of a sleeve go with the arm and with nothing else)
        if np.median(th)>ln*1.15:      # a long sleeve: measured along the cloth itself, from the wrist to where the armpit is
            q=m.p-(S_+ax*lo-up*.07);k0=np.argmin((q**2).sum(1));k1=np.argmin(((m.p-(S_+ax*hi+up*.09))**2).sum(1));l=ds[k0]+(ds[k1]-ds[k0])*(1+c)/2;hw=np.full(n,.06)
        x=np.clip((ds-(l-hw))/(2*hw),0,1);f=1-x*x*(3-2*x);f[~np.isfinite(ds)]=0
        o=[i for i in range(len(names)) if i not in sel];wa=m.W[:,sel].copy();wt=m.W[:,o].copy();bad=wa.sum(1)<.15;arm_=body[aw>.7];wa[bad]=W[arm_[cKDTree(pos[arm_]).query(m.p[bad])[1]]][:,sel];bt=wt.sum(1)<.15;tr_=body[aw<.3];wt[bt]=W[tr_[cKDTree(pos[tr_]).query(m.p[bt])[1]]][:,o]
        side=m.p[:,0]*sg>-.02;wa/=wa.sum(1,keepdims=True)+1e-9;wt/=wt.sum(1,keepdims=True)+1e-9;Wn=np.zeros_like(m.W);Wn[:,sel]=wa*f[:,None];Wn[:,o]=wt*(1-f)[:,None];use=side&((f>0)|(m.W[:,sel].sum(1)>0));m.W[use]=Wn[use];done+=1
        if np.median(th)<ln*1.15:      # the end of a short sleeve: it moves exactly as the arm under it does, and stands clear of it all the way round
            SK.append((ds,arm_,hem,ax))
        print('  sleeve',L,'armpit',round(float(a),3),'shoulder',round(float(b_),3))
    if done: Lp=lap(n,m.F);m.W=.25*m.W+.75*(Lp@(Lp@m.W));m.W/=m.W.sum(1,keepdims=True)
    s_h={(a,c) for t in m.F.tolist() for a,c in((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};E_h=[x for x in s_h if (x[1],x[0]) not in s_h];Nb=normals(pos,tri(G['body'])[:,:,0]);Lp=lap(n,m.F)
    for ds,arm_,hem,ax in SK:
        near=np.isfinite(ds)&(ds<.075);k=1-np.clip((ds[near]-.025)/.05,0,1);T_=cKDTree(pos[arm_])
        dd,j=T_.query(m.p[near],k=6);w_=1/(dd+.004);w_/=w_.sum(1,keepdims=True);m.W[near]=m.W[near]*(1-k)[:,None]+(W[arm_[j]]*w_[:,:,None]).sum(1)*k[:,None]
        # its edge is one straight cut, and the last centimetres of cloth lie evenly round the arm
        c=m.p[hem].mean(0);nr=np.linalg.svd(m.p[hem]-c)[2][2];nr=nr*np.sign(nr@ax);dv=((c-m.p[hem])@nr)/max(.5,nr@ax);jh=cKDTree(m.p[hem]).query(m.p[near],k=4)[1];kk=1-np.clip(ds[near]/.075,0,1);kk=kk*kk*(3-2*kk);m.p[near]+=ax*(dv[jh].mean(1)*kk)[:,None]
        bd=[(a_,c_) for a_,c_ in E_h if a_ in set(hem.tolist())];Lh=coo_matrix((np.ones(2*len(bd)),([a_ for a_,_ in bd]+[c_ for _,c_ in bd],[c_ for _,c_ in bd]+[a_ for a_,_ in bd])),shape=(n,n)).tocsr();dg=np.asarray(Lh.sum(1)).ravel();Lh=diags(1/np.maximum(dg,1))@Lh;on_=dg>0;band=np.zeros(n);band[near]=1-np.clip((ds[near]-.03)/.04,0,1)
        for r_ in range(60):
            q=Lp@m.p;q[on_]=(Lh@m.p)[on_];m.p=m.p+(.5*band)[:,None]*(q-m.p)
            if r_%6==5: j=arm_[T_.query(m.p[near])[1]];g=((m.p[near]-pos[j])*Nb[j]).sum(1);m.p[near]+=Nb[j]*(np.maximum(0,.011-g)*band[near])[:,None]
        for _ in range(4):
            j=arm_[T_.query(m.p[near])[1]];g=((m.p[near]-pos[j])*Nb[j]).sum(1);mv=np.zeros((n,3));mv[near]=Nb[j]*(np.maximum(0,.010-g)*k)[:,None];m.p=m.p+.5*mv+.5*(Lp@mv)
        m.W/=m.W.sum(1,keepdims=True)
    m.N=normals(m.p,m.F)
have=sorted({k[:-2] for k in Q.files if k!='FLAGS'});FL=set(Q['FLAGS'].tolist()) if 'FLAGS' in Q.files else set();two=lambda n:[n+s for s in('Left','Right')] if n+'Left' in have else [n]
for n in('shirt','pants','belt','sock','glove','helmet','padding','mask','strap','shoe','cuff','cap','visor','blade','sleeve','pad','mitt','blocker'):
    if two(n)[0] in have:
        m=parts[n]=piece(*two(n))
        if n in('shirt','pants','belt'): mend(m)
        if n=='shirt': sleeves(m)
        if n=='pants' and 'shirt' not in have:      # nothing over the waistband: it moves with the small of his back and his belly, or it stands off him when he bends
            bv=np.unique(tri(G['body'])[:,:,0]);tr=bv[W[bv][:,[i for i,q in enumerate(names) if 'Arm' in q or 'Hand' in q]].sum(1)<.2];k=np.clip((m.p[:,1]-(m.p[:,1].max()-.15))/.09,0,1);dd,j=cKDTree(pos[tr]).query(m.p,k=6);w_=1/(dd+.004);w_/=w_.sum(1,keepdims=True);m.W=m.W*(1-k)[:,None]+(W[tr[j]]*w_[:,:,None]).sum(1)*k[:,None]
        if n in('shirt','pants','sock','sleeve'):      # cloth has an inside: its open edges are turned in
            e=rim(m.F);m.hem=m.p[e].copy();N=m.N[e];ix={v:len(m.p)+i for i,v in enumerate(e)};s={(a,c) for t in m.F.tolist() for a,c in((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};E=[x for x in s if (x[1],x[0]) not in s];m.p=np.vstack([m.p,m.p[e]-N*.006]);m.W=np.vstack([m.W,m.W[e]]);m.F=np.vstack([m.F,[t for a,c in E for t in([c,a,ix[a]],[c,ix[a],ix[c]])]]);m.N=normals(m.p,m.F)
# a goalie wears a chest and arm protector under his shirt: it stands well off him at the chest, the belly, the shoulders and the upper arms
if KIND=='goalie' and 'shirt' in parts:
    s=parts['shirt'];d=cKDTree(s.hem).query(s.p)[0];up=s.W[:,[i for i,q in enumerate(names) if 'Arm' in q and 'Fore' not in q]].sum(1);fo=s.W[:,[i for i,q in enumerate(names) if 'ForeArm' in q]].sum(1);tk=1-np.clip(up+fo,0,1)
    a=np.clip(d/.10,0,1);a=a*a*(3-2*a)*(.040*tk+.030*up+.014*fo);Lp=lap(len(s.p),s.F);N=s.N.copy()
    for _ in range(12): N=Lp@N;a=.5*a+.5*(Lp@a)
    s.p=s.p+unit_(N)*a[:,None];s.N=normals(s.p,s.F)
# socks under trousers lie a little deeper than they do on him, so they do not come through at the shin
if 'sock' in parts and 'pants' in parts and 'shorts' not in FL:
    s,q=parts['sock'],parts['pants'];d,i=cKDTree(q.p).query(s.p);t=np.clip((cKDTree(q.hem).query(s.p)[0]-.010)/.03,0,1)*(d<.05)*(((q.p[i]-s.p)*q.N[i]).sum(1)>-.012)*(s.p[:,1]<q.p[:,1].max());s.p=s.p-s.N*(.011*t)[:,None]
# a goalie's leg pads go with the shin, and reach up in front of the thigh: they stand clear of his shorts all the way up
if 'pad' in parts and 'pants' in parts:
    s,q=parts['pad'],parts['pants'];y0,y1=s.p[:,1].min(),s.p[:,1].max();bn_=np.linspace(y0,y1,40);need=np.zeros(40);fr=s.N[:,2]>.3;kt=cKDTree(q.p[q.N[:,2]>.2][:,:2]);qz=q.p[q.N[:,2]>.2][:,2]
    dq,iq=kt.query(s.p[:,:2]);gap=np.where((dq<.02)&fr,qz[iq]+.034-s.p[:,2],0);np.maximum.at(need,np.clip(((s.p[:,1]-y0)/(y1-y0)*39).round().astype(int),0,39),gap)
    need=np.maximum.accumulate(need)
    for _ in range(10): need=np.convolve(np.r_[need[0],need,need[-1]],[.25,.5,.25],'valid')
    s.p[:,2]+=np.interp(s.p[:,1],bn_,need);s.N=normals(s.p,s.F);print('  pads forward by',need.max().round(3))
CLOTH=cKDTree(np.vstack([parts[n].p for n in('shirt','pants','sock','glove','shoe','cuff','belt') if n in parts and not (n=='glove' and 'bare' in FL)]))
def under(ix):      # is there really cloth in front of this bit of skin?
    hit=np.zeros(len(ix),bool)
    for t in np.arange(-.014,.16,.008): hit|=CLOTH.query(pos[ix]+NB[ix]*t)[0]<.013
    return hit
# skin that no eye can reach is left out: under cloth, well up from its hem (a sleeve or the leg of a pair of shorts rides up as he moves), and what is
# left of it under there lies a little deeper than it does on him, so it cannot come through the cloth when he bends
UPH=.09;deep=np.zeros(h.n);BT=tri(G['body']);BF=BT[:,:,0];NB=normals(pos,BF);cover=np.zeros(h.n,bool);bi=np.unique(BF)
for n in('shirt','pants','sock','glove','shoe','cuff'):
    if n not in parts or (n=='glove' and 'bare' in FL): continue      # (a goalkeeper's gloves are worn by one man of eleven)
    m=parts[n];d,i=cKDTree(m.p).query(pos[bi]);inside=((m.p[i]-pos[bi])*m.N[i]).sum(1)>-.001;e=m.hem if m.hem is not None else m.p[rim(m.F)] if len(rim(m.F)) else None;e0=e
    # a hem that lies over or under the next piece (trousers over socks, socks in shoes) shows no skin
    if e is not None and len(e) and n in('pants','sock','shoe'):
        for o in('pants','sock','shoe'):
            if o!=n and o in parts and not (o=='pants' and 'shorts' in FL) and not (n=='pants' and 'shorts' in FL): e=e[cKDTree(parts[o].p).query(e)[0]>.016] if len(e) else e
    far=cKDTree(e).query(pos[bi])[0]>(UPH if n=='pants' or n=='shirt' else .045) if e is not None and len(e) else np.ones(len(bi),bool)
    # the side of his chest is close to the end of the sleeve as the crow flies, but no eye gets there: for the trunk only the collar and the waist count
    if n=='shirt' and e is not None and len(e):
        aw=W[:,[i for i,q in enumerate(names) if q in('LeftArm','RightArm','LeftForeArm','RightForeArm')]].sum(1);te=e[aw[bi][cKDTree(pos[bi]).query(e)[1]]<.5];t_=aw[bi]<.45
        if len(te): far[t_]=cKDTree(te).query(pos[bi][t_])[0]>.045
        # and with sleeves on, the whole armpit is inside, whichever way the nearest bit of cloth happens to face
        if len(te) and len(te)<len(e)*.9: pit=(aw[bi]<.62)&(d<.14)&(cKDTree(te).query(pos[bi])[0]>.045)&(cKDTree(e).query(pos[bi])[0]>.012)&(pos[bi][:,1]>te[:,1].min()+.045)&(pos[bi][:,1]<te[:,1].max());cover[bi[pit]]=True
    cover[bi[(d<(.14 if n=='shirt' else .055))&inside&far]]=True
    if e is not None and len(e):
        q=cKDTree(e).query(pos[bi])[0];ok_=(d<.05)*((m.p[i]-pos[bi])*m.N[i]).sum(1).__gt__(-.006);deep[bi]=np.maximum(deep[bi],np.clip((q-.012)/.035,0,1)*ok_*(.010 if n=='shirt' else .007))
        # up a short sleeve the arm lies deeper still (the underside of the sleeve hangs behind when he lifts or drops it), and so does the slope of the shoulder beside the collar
        if n=='shirt': deep[bi]=np.maximum(deep[bi],np.clip((q-.008)/.040,0,1)*(((m.p[i]-pos[bi])*m.N[i]).sum(1)>-.012)*(d<.05)*under(bi)*np.where(aw[bi]>.5,.021,.015))
    if n=='shoe' and e0 is not None and len(e0): cover|=(W[:,[i for i,q in enumerate(names) if 'Foot' in q or 'Toe' in q]].sum(1)>.5)&(pos[:,1]<np.percentile(e0[:,1],10)-.012)      # (nothing of his foot shows below the collar of his shoe)
cover[bi]&=under(bi)
if 'fist' in FL: cover|=W[:,[i for i,n in enumerate(names) if 'Hand' in n]].sum(1)>.5      # his hands are inside the gloves
# wherever his skin has been cut there has to be cloth over the edge of the cut: a hole anybody could see stops the build
def seen_holes():
    gone=cover[BF].all(1);s={}
    for t,g in zip(BF.tolist(),gone):
        for a,c in((t[0],t[1]),(t[1],t[2]),(t[2],t[0])): s.setdefault((min(a,c),max(a,c)),[]).append(g)
    e=np.unique([v for k,g in s.items() if len(g)==2 and g[0]!=g[1] for v in k]);
    # (measured apart from the cut itself: a straight line out of the skin against the triangles of the cloth)
    T_=np.vstack([parts[n].p[parts[n].F] for n in('shirt','pants','sock','glove','shoe','cuff','belt') if n in parts and not (n=='glove' and 'bare' in FL)]);a,u_,v_=T_[:,0],T_[:,1]-T_[:,0],T_[:,2]-T_[:,0];C_=cKDTree(T_.mean(1));out=[]
    for i in e:
        o=pos[i]-NB[i]*.02;k=C_.query_ball_point(pos[i]+NB[i]*.07,.11);d_=NB[i];h_=np.cross(d_,v_[k]);A_=(u_[k]*h_).sum(1);A_=np.where(np.abs(A_)<1e-12,1e-12,A_);s_=o-a[k];U_=(s_*h_).sum(1)/A_;q_=np.cross(s_,u_[k]);V_=q_@d_/A_;t_=(v_[k]*q_).sum(1)/A_
        if not ((U_>-.05)&(V_>-.05)&(U_+V_<1.05)&(t_>0)&(t_<.2)).any(): out.append(i)
    return np.array(out,int)
for _ in range(40):
    bad_=seen_holes()
    if not len(bad_): break
    cover[bad_]=False      # skin is put back where the cut would show
print('  edges of cut skin in plain sight:',len(bad_),[] if not len(bad_) else pos[bad_[:4]].round(2).tolist())
if len(bad_)>0: sys.exit('Error: a hole in his skin that shows')
UVT=VT[BT[:,:,1]];hu,hv=UVT[:,:,0],UVT[:,:,1];inh=((hu>.638)&(hv>.145)&(hv<.82)).all(1);inm=((hu>.757)&(hu<.925)&(hv<.137)).all(1);sR=((hu<.078)&(hv>.546)&(hv<.634)).all(1);sL=((hu>.085)&(hu<.152)&(hv>.546)&(hv<.634)).all(1);HEADF=inh|inm|sR|sL
def cutout(sel,uv,hide): f=BT[sel&~hide[BF].all(1)];key,inv=np.unique(f.reshape(-1,2),axis=0,return_inverse=True);return M_((pos-NB*deep[:,None])[key[:,0]],inv.reshape(-1,3),W[key[:,0]],uv[key[:,1]],NB[key[:,0]])
HV=np.stack([(VT[:,0]*2048-1280)/768,((1-VT[:,1])*2048-320)/1536],1)
for u0,v0,w_,h_,x_ in((.757,.011,.169,.127,2),(.011,.546,.068,.089,110),(.085,.546,.068,.089,170)):
    m=(VT[:,0]>=u0-1e-6)&(VT[:,0]<=u0+w_)&(VT[:,1]>=v0)&(VT[:,1]<=v0+h_);HV[m]=np.stack([(x_+2+(VT[m,0]-u0)/w_*(96 if x_<9 else 50))/768,(1476+(1-(VT[m,1]-v0)/h_)*56)/1536],1)
LEGF=np.zeros(len(BF),bool)
if 'pants' in parts and 'shorts' not in FL and 'shirt' in parts:      # what is left of his skin between the belt and the knees could only ever show as a tear in his trousers: it is cloth, not skin
    q=parts['pants'];hp=W[:,[i for i,n in enumerate(names) if n=='Hips' or 'UpLeg' in n]].sum(1);hy=J['LeftLeg'][1]+.06;f=(~cover[BF].all(1))&(hp[BF]>.5).all(1)&(pos[BF][:,:,1]>hy).all(1)&~HEADF
    if f.any():
        ix,inv=np.unique(BF[f].ravel(),return_inverse=True);j=cKDTree(q.p).query(pos[ix])[1];n0=len(q.p);print('  skin under his trousers made cloth:',int(f.sum()),'triangles')
        q.p=np.vstack([q.p,(pos-NB*np.maximum(deep,.009)[:,None])[ix]]);q.F=np.vstack([q.F,inv.reshape(-1,3)+n0]);q.W=np.vstack([q.W,q.W[j]]);q.uv=None if q.uv is None else np.vstack([q.uv,q.uv[j]]);q.N=np.vstack([q.N,q.N[j]]);q.patch=(n0,j);LEGF=f
AR=HEADF&(W[BF][:,:,JI['Head']]+W[BF][:,:,JI['Neck']]<.01).all(2) if False else HEADF&(np.abs(pos[BF][:,:,0]).min(1)>.3);parts['skin']=cutout((~HEADF|AR)&~LEGF,VT*[1,-1]+[0,1],cover);hd=cutout(HEADF,HV,np.zeros(h.n,bool));hd.F=hd.F[np.abs(hd.p[hd.F][:,:,0]).min(1)<=.3];hd.id=True;parts['head']=hd
one=np.zeros(len(names));one[JI['Head']]=1;P=[];F=[];uv=[];n0=0;EC=[]
for g in('helper-l-eye','helper-r-eye'):
    ix=np.unique([i for f in G[g] for i,_ in f]);l={v:k for k,v in enumerate(ix)};q=pos[ix];c=(q.max(0)+q.min(0))/2;r=np.ptp(q[:,1])/2;EC.append(c);P.append(q);F.append(np.vectorize(l.get)(tri(G[g])[:,:,0])+n0);n0+=len(ix);uv.append((q-c)[:,:2]/r*.5+.5)
P=np.vstack(P);parts['eye']=M_(P,np.vstack(F),np.tile(one,(len(P),1)),np.vstack(uv),id=True)
D=os.path.join(ART,'players','_'+KIND);os.makedirs(D,exist_ok=True);np.savez(D+'/base.npz',base=pos,lo=0.,S=1.,a=np.zeros(3),o=np.zeros(3),M=np.eye(3));p,f,ot=AP.fitted(ART+'/system/eyelashes/eyelashes02/eyelashes02.mhclo',D);key,inv=np.unique(f.reshape(-1,2),axis=0,return_inverse=True);parts['lash']=M_(p[key[:,0]],inv.reshape(-1,3),np.tile(one,(len(key),1)),ot[key[:,1]]*[1,-1]+[0,1],id=True)
f=np.vstack([np.c_[tri(G[g])[:,:,0],np.full(len(tri(G[g])),k)] for k,g in enumerate(('helper-upper-teeth','helper-lower-teeth','helper-tongue'))]);key,inv=np.unique(np.concatenate([f[:,[0,3]],f[:,[1,3]],f[:,[2,3]]]),axis=0,return_inverse=True);n=len(f);inv=inv.ravel();parts['teeth']=M_(pos[key[:,0]],np.stack([inv[:n],inv[n:2*n],inv[2*n:]],1),np.tile(one,(len(key),1)),np.stack([(key[:,1]+.5)/3,0*key[:,1]],1),id=True)
# soft contact shading: how much open sky each point sees, from 96 directions, standing as he does in the sculpt
def sky():
    L=list(parts.values());Pn=np.vstack([m.p for m in L]);o=np.cumsum([0]+[len(m.p) for m in L]);Fn=np.vstack([m.F+o[i] for i,m in enumerate(L)]);Nn=np.vstack([m.N for m in L]);C=Pn[Fn];S_=np.vstack([C.mean(1),(C[:,0]+C[:,1])/2,(C[:,1]+C[:,2])/2,(C[:,2]+C[:,0])/2,Pn]);k=np.arange(96)+.5;ph=np.arccos(1-2*k/96);th=np.pi*(1+5**.5)*k;t=np.zeros(len(Pn));w=np.zeros(len(Pn));e=.007
    for d in np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1):
        a=unit(np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0]));c=np.cross(d,a);g=lambda q:(np.clip(np.floor((q@a+1.6)/e).astype(int),0,639),np.clip(np.floor((q@c+2.3)/e).astype(int),0,639));Zb=np.full((640,640),-9.);np.maximum.at(Zb,g(S_),S_@d);s=Nn@d;m=s>.05;q=Pn[m]+Nn[m]*.004;t[m]+=s[m]*(Zb[g(q)]<q@d+.009);w[m]+=s[m]
    A=np.clip(t/np.maximum(w,1e-6),0,1)
    for i,m in enumerate(L):
        a=A[o[i]:o[i+1]];l=lap(len(a),m.F)
        for _ in range(2): a=.5*a+.5*(l@a)
        m.ao=a
sky()
if hasattr(parts.get('pants'),'patch'): n0,j=parts['pants'].patch;a=parts['pants'].ao;a[n0:]=np.maximum(a[j],np.median(a))      # (as light as the cloth round it: shaded as the hidden place it is, it shows as a dark hole)
# ------------------------------------------------------------------ write it
nb=bytearray();ac=[];bv=[]
def put(a,ct,ty,mm=False,norm=False,tgt=None):
    a=np.ascontiguousarray(a);nb.extend(b'\0'*((-len(nb))%4));bv.append({'buffer':0,'byteOffset':len(nb),'byteLength':a.nbytes,**({'target':tgt} if tgt else {})});nb.extend(a.tobytes());d={'bufferView':len(bv)-1,'componentType':ct,'count':len(a),'type':ty}
    if mm: d['min']=np.atleast_1d(a.min(0)).tolist();d['max']=np.atleast_1d(a.max(0)).tolist()
    if norm: d['normalized']=True
    ac.append(d);return len(ac)-1
# each joint's part of him is laid on the pattern's: turned as the pattern is, and as long; the head goes by its eyes, which are the same points
def donor(name):
    m=next(m for m in js['meshes'] if m['name']==name)['primitives'][0]['attributes'];t=acc(m['TEXCOORD_1']);return acc(m['POSITION']).astype(float)[np.argsort(np.round(t[:,0]*256)+256*np.round(t[:,1]*256))]
e0=np.vstack([donor('eye'),donor('teeth')]);e1=np.vstack([parts['eye'].p,parts['teeth'].p]);c0,c1=e0.mean(0),e1.mean(0);HS=((e0-c0)*(e1-c1)).sum()/((e0-c0)**2).sum();HD=c1-HS*c0;print('  head: scale %.4f, eyes and teeth within %.2f mm'%(HS,1e3*np.abs(e1-HS*e0-HD).max()))
KID={'Hips':'Spine','Spine':'Spine1','Spine1':'Spine2','Spine2':'Neck','Neck':'Head'}
for L in('Left','Right'): KID.update({L+'Shoulder':L+'Arm',L+'Arm':L+'ForeArm',L+'ForeArm':L+'Hand',L+'UpLeg':L+'Leg',L+'Leg':L+'Foot'})
Rm=[];Tm=[]
for n in names:
    q=HELP.get(n,n)
    if q=='Head' or (q in par_name and par_name[q]=='Head'): A=np.eye(3)/HS;Rm.append(A);Tm.append(-HD/HS);continue
    if q in('Hips','Spine','Spine1','Spine2','LeftShoulder','RightShoulder'):
        h0,s0,h1,s1=D0['LeftUpLeg'],D0['LeftArm'],J['LeftUpLeg'],J['LeftArm'];k=(s0[1]-h0[1])/(s1[1]-h1[1]);A=np.diag([1.,k,1.]);A[2,1]=((s0[2]-s1[2])-(h0[2]-h1[2]))/(s1[1]-h1[1]);Rm.append(A);Tm.append(np.array([0,h0[1]-k*h1[1],h0[2]-h1[2]-A[2,1]*h1[1]]));continue
    A=R[q].T
    if q in KID:
        a=D0[KID[q]]-D0[q];s=np.linalg.norm(a)/np.linalg.norm(J[KID[q]]-J[q]);d=unit(a);A=(np.eye(3)+(s-1)*np.outer(d,d))@A
    Rm.append(A);Tm.append(D0[q]-A@J[q])
Rm=np.array(Rm);Tm=np.array(Tm);meshes=[];mats=[]
for nm,m in parts.items():
    w=m.W.copy();w[w<.01]=0;top=np.argsort(-w,1,kind='stable')[:,:4];tw=np.take_along_axis(w,top,1);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9);t8=np.floor(tw*255).astype(int);t8[:,0]+=255-t8.sum(1);top[t8==0]=0;rest=np.einsum('vb,bjk,vk->vj',m.W,Rm,m.p)+m.W@Tm
    c=np.full((len(m.p),4),255,'u1');c[:,0]=np.clip(m.ao,0,1)*255
    if m.hem is not None: c[:,1]=np.clip(cKDTree(m.hem).query(m.p)[0]/.06,0,1)*255
    at={'POSITION':put(m.p.astype('f4'),5126,'VEC3',True,tgt=34962),'NORMAL':put(m.N.astype('f4'),5126,'VEC3',tgt=34962),'JOINTS_0':put(top.astype('u1'),5121,'VEC4',tgt=34962),'WEIGHTS_0':put(t8.astype('u1'),5121,'VEC4',norm=True,tgt=34962),'COLOR_0':put(c,5121,'VEC4',norm=True,tgt=34962),'_REST':put(rest.astype('f4'),5126,'VEC3',tgt=34962)}
    if m.uv is not None: at['TEXCOORD_0']=put(m.uv.astype('f4'),5126,'VEC2',tgt=34962)
    if m.id: at['TEXCOORD_1']=put(np.stack([np.arange(len(m.p))%256,np.arange(len(m.p))//256],1).astype('f4')/256,5126,'VEC2',tgt=34962)
    meshes.append({'name':nm,'primitives':[{'attributes':at,'indices':put(m.F.astype('u4').ravel(),5125,'SCALAR',tgt=34963),'material':len(mats)}]});mats.append({'name':nm,'pbrMetallicRoughness':{'roughnessFactor':.8,'metallicFactor':0}});print(f'  {nm}: {len(m.p)} points, {len(m.F)} triangles')
old=[i for i,n in enumerate(nodes) if 'mesh' in n];pa=next(i for i,n in enumerate(nodes) if old[0] in n.get('children',[]))
for i in old: nodes[i].pop('mesh');nodes[i].pop('skin',None);nodes[pa]['children'].remove(i)
for k,m in enumerate(meshes): nodes.append({'name':m['name'],'mesh':k,'skin':0});nodes[pa]['children'].append(len(nodes)-1)
sk['inverseBindMatrices']=put(np.array([np.linalg.inv(m).T.ravel() for m in Bj]).astype('f4'),5126,'MAT4');leg=T['LeftUpLeg'][1]/D0['LeftUpLeg'][1];an=[]
for a in js['animations']:
    ch=[];sm=[]
    for c in a['channels']:
        k=c['target'];nm=nodes[k['node']]['name'].split(':')[-1];s=a['samplers'][c['sampler']]
        if k['path']=='rotation' or (k['path']=='translation' and nm=='Hips'):
            o=acc(s['output']).astype(float)
            if k['path']=='translation':      # his hips ride as high as his own legs hold them
                x=np.c_[o,np.ones(len(o))]@Wp.T;x[:,:3]=(x[:,:3]-[0,0,0])*leg;x[:,1]+=T['Hips'][1]-D0['Hips'][1]*leg;o=(x@np.linalg.inv(Wp).T)[:,:3]
            sm.append({'input':put(acc(s['input']).ravel().astype('f4'),5126,'SCALAR',True),'output':put(o.astype('f4'),5126,'VEC4' if k['path']=='rotation' else 'VEC3'),'interpolation':'LINEAR'});ch.append({'sampler':len(sm)-1,'target':dict(k)})
    an.append({'name':a['name'],'channels':ch,'samplers':sm})
# how thick he is, in what he wears, for the games' contact (web3d/contact.js): half the width, the front and the back of the hips and of the chest,
# the head with its helmet, the limbs. In metres, for the man of 1.80 m
def girths():
    P=[];Wd=[]
    for n,m in parts.items():
        if n in('eye','lash','teeth','blade','pad','blocker','mitt','mask','visor','strap','cap'): continue
        P.append(m.p);Wd.append(m.W)
    P=np.vstack(P);D=np.array(names)[np.vstack(Wd).argmax(1)];pc=lambda x,q:round(float(np.percentile(x,q)),4);on=lambda *n:np.isin(D,n);o={}
    def trunk(m,a,b):
        q=P[m];t=np.clip((q[:,1]-a[1])/(b[1]-a[1]),0,1)[:,None];r=q-(a+(b-a)*t);f=r[:,2]>0;mid=np.abs(r[:,0])<.07;return [pc(np.abs(q[:,0]),93),pc(r[f&mid][:,2],80),pc(-r[~f&mid][:,2],80)]
    o['h']=trunk(on('Hips','Spine','LeftUpLegUp','RightUpLegUp')&(P[:,1]>J['LeftUpLeg'][1]-.03)&(P[:,1]<J['Spine1'][1]),J['Hips'],J['Spine1']);o['c']=trunk(on('Spine1','Spine2','LeftShoulder','RightShoulder')&(P[:,1]>J['Spine1'][1])&(P[:,1]<J['LeftArm'][1]+.02)&(np.abs(P[:,0])<abs(J['LeftArm'][0])+.03),J['Spine1'],J['Neck'])
    # how far he comes out in front, at five heights up the hips and five up the chest: a belly or a pad is not a flat board (web3d/contact.js)
    def front(m,a,b):
        q=P[m];d=b-a;t=((q-a)@d)/(d@d);r=q-a-np.outer(np.clip(t,0,1),d);w_=np.linspace(0,1,5);v=[]
        for x in w_:
            k=(np.abs(t-x)<.16)&(np.abs(r[:,0])<.09)&(r[:,2]>0);v.append(pc(r[k][:,2],93) if k.sum()>8 else None)
        g=[i for i,x in enumerate(v) if x is not None];return [round(float(np.interp(i,g,[v[j] for j in g])),4) for i in range(5)]
    tk=on('Hips','Spine','Spine1','Spine2','LeftShoulder','RightShoulder','LeftUpLegUp','RightUpLegUp');o['hf']=front(tk,J['Hips']-[0,.05,0],J['Spine1']);o['cf']=front(tk,J['Spine1'],J['Spine1']+(J['Neck']-J['Spine1'])*.72)
    def tube(ns,a,b,t0,t1):
        r=[]
        for L in('Left','Right'):
            q=P[on(*[L+n for n in ns])];A=J[L+a];d=J[L+b]-A;t=(q-A)@d/(d@d);k=(t>t0)&(t<t1);r+=list(np.linalg.norm(q[k]-A-np.outer(t[k],d),axis=1))
        return pc(r,72)
    o['ar']=tube(('Arm','ArmUp'),'Arm','ForeArm',.45,.95);o['fa']=tube(('ForeArm','ForeArmLow'),'ForeArm','Hand',.15,.9);o['th']=tube(('UpLeg','UpLegUp'),'UpLeg','Leg',.35,.9);o['sh']=tube(('Leg',),'Leg','Foot',.10,.85)
    r=[]      # the shoulder with its pad, round the joint; the hand; the foot in its shoe
    for L in('Left','Right'): q=P[on(L+'Arm',L+'ArmUp',L+'Shoulder')];A=J[L+'Arm'];d=J[L+'ForeArm']-A;d/=np.linalg.norm(d);t=(q-A)@d;r+=list(np.linalg.norm(q-A,axis=1)[(t>-.03)&(t<.10)])
    o['sp']=pc(r,72);o['hn']=.030;o['ft']=.046
    q=P[on('Head')];q=q[q[:,1]>J['Head'][1]+.02];y=(q[:,1].max()+J['Head'][1]+.02)/2;o['hy']=round(float(y-J['Head'][1]),4);o['hd']=pc(np.linalg.norm(q-[0,y,(q[:,2].max()+q[:,2].min())/2],axis=1),60)
    if 'fist' in FL: q=np.vstack([parts['glove'].p]);q=q[q[:,0]>0];o['gl']=pc(np.linalg.norm(q-q.mean(0),axis=1),62)
    print('  thick:',o);return o
nodes[js['scenes'][0]['nodes'][0]]['extras']={'player':1,'size':girths(),'hair':[round(float(x),5) for x in(HS,*HD)],'high':round(float(H),4),'leg':round(float(leg),4),'ankle':round(float(J['LeftFoot'][1]-min(0,parts['shoe'].p[:,1].min() if 'shoe' in parts else 0)),4),'head':[round(float(x),4) for x in J['Head']],'eyes':[round(float(x),4) for x in(EC[0]+EC[1])/2]}
O={'asset':{'version':'2.0','generator':'BFS player builder. Body: MakeHuman, CC0 1.0'},'scene':0,'scenes':js['scenes'],'nodes':nodes,'meshes':meshes,'materials':mats,'skins':[sk],'animations':an,'accessors':ac,'bufferViews':bv,'buffers':[{'byteLength':len(nb)}]}
nb.extend(b'\0'*((-len(nb))%4));O['buffers'][0]['byteLength']=len(nb);s=json.dumps(O,separators=(',',':')).encode();s+=b' '*((-len(s))%4)
open(OUT,'wb').write(struct.pack('<III',0x46546C67,2,28+len(s)+len(nb))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(nb),b'BIN\0')+bytes(nb));print(KIND,'legs',round(leg,3),'of the donor;',len(names),'joints; bytes',28+len(s)+len(nb))
