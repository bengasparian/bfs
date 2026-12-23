# Hangs each uniform on its body: real cloth, in Blender's cloth simulation.
#   blender --background --factory-startup --python-exit-code 1 --python research/cloth_blender.py -- <sport> <in.glb> <out.glb>
# The shirt and shorts from research/athlete_build.py are the pattern, cut with the ease a real one has. The body (with its shoulder pads,
# where the sport has them) starts in the resting pose, lowers its arms and stands; the cloth falls on it, slides, catches and folds. Where
# it comes to rest is what ships, carried back to the resting pose through the bones, so it hangs just so whenever he stands naturally.
# Triangles, bone weights and hems stay as they were. The body comes from <folder of in.glb>/_<sport><goalie>/drape.npz.
import bpy,sys,os,time,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import addon_utils;addon_utils.enable('io_scene_gltf2')
from glb_edit import Model
SPORT,SRC,OUT=sys.argv[sys.argv.index('--')+1:][:3];T0=time.time();GO=SPORT=='goalie'
B=np.load(os.path.join(os.path.dirname(os.path.abspath(SRC)),f"_{'hockey' if GO else SPORT}{GO:d}",'drape.npz'));NM=[str(n) for n in B['names']];JO=B['joints'];PA=B['parent']
# w: ease round the body, l: ease in length, bend: stiffness of the cloth, mass: kg a square metre, comp: how much it resists being pushed together
CUT={'basketball':(dict(w=1.0,l=1.005,bend=.10,mass=.17),dict(w=1.07,l=1,bend=.08,mass=.18)),
 'soccer':(dict(w=1.05,l=1.0,bend=.05,mass=.14),dict(w=1.06,l=1,bend=.07,mass=.15)),
 'football':(dict(w=.985,l=1.0,bend=.5,mass=.22),None),
 'baseball':(dict(w=1.06,l=1.05,bend=.09,mass=.20),dict(w=1.0,l=1.02,bend=.12,mass=.24)),
 'hockey':(dict(w=1.05,l=1.0,bend=.16,mass=.28),dict(w=1.02,l=1,bend=2.5,mass=.35)),
 'goalie':(dict(w=1.05,l=1.0,bend=.16,mass=.28),dict(w=1.02,l=1,bend=2.5,mass=.35)),
 'boxing':(None,dict(w=1.10,l=1.02,bend=.03,mass=.12))}[SPORT]
TUCK=SPORT in('basketball','football','baseball');STEPS,TURN,FRAMES=12,24,75
def adj(F):
    E=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);return np.unique(np.vstack([E,E[:,::-1]]),axis=0)
def lap(X,E,k,amt=.5):
    d=np.bincount(E[:,0],minlength=len(X)).clip(1);d=d if X.ndim==1 else d[:,None]
    for _ in range(k): S=np.zeros_like(X);np.add.at(S,E[:,0],X[E[:,1]]);X=X+amt*(S/d-X)
    return X
def normals(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);N=np.zeros_like(P)
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def weld(P,F):      # points on top of each other become one
    u,i=np.unique(np.round(P*4096).astype(int),axis=0,return_inverse=True);i=i.ravel();Q=np.zeros((len(u),3));np.add.at(Q,i,P);Q/=np.bincount(i)[:,None];G=i[F];return Q,G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,2]!=G[:,0])],i
def border(F):
    s={(a,b) for t in F.tolist() for a,b in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};return np.unique([e for e in s if (e[1],e[0]) not in s])
def mesh(name,P,F):
    me=bpy.data.meshes.new(name);me.from_pydata(P.tolist(),[],F.tolist());me.update();o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o);return o
def rot(ax,deg):
    a=np.radians(deg);c,s=np.cos(a),np.sin(a);return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def pose(t):      # the bones part of the way (0..1) from the resting pose to standing: arms down and a little out, elbows soft, feet apart
    R={}
    for s,X in (('Left',1),('Right',-1)): R[s+'Shoulder']=rot('z',-6*X*t);R[s+'Arm']=rot('z',-58*X*t);R[s+'ForeArm']=rot('y',-22*X*t);R[s+'UpLeg']=rot('z',4*X*t)
    M=[None]*len(NM)
    def g(i):
        if M[i] is None:
            m=np.eye(4);r=R.get(NM[i],np.eye(3));m[:3,:3]=r;m[:3,3]=JO[i]-r@JO[i];M[i]=m if PA[i]<0 else g(PA[i])@m
        return M[i]
    return np.array([g(i) for i in range(len(NM))])
KEY=[pose(k/STEPS) for k in range(STEPS+1)]
def skin(P,W,M,back=False):
    A=np.einsum('ij,jkl->ikl',W/W.sum(1,keepdims=True),M)
    return np.linalg.solve(A[:,:3,:3],(P-A[:,:3,3])[:,:,None])[:,:,0] if back else np.einsum('ikl,il->ik',A[:,:3,:3],P)+A[:,:3,3]
def moving(o,shapes):      # shape keys that pass from one to the next over the first TURN frames
    o.shape_key_add(name='Basis')
    for k,q in enumerate(shapes[1:],1):
        s=o.shape_key_add(name='p%d'%k);s.data.foreach_set('co',q.ravel());s.slider_max=1
        for f,v in ((TURN*(k-1)/STEPS+1,0),(TURN*k/STEPS+1,1),(TURN*(k+1)/STEPS+1,0)):
            if k==STEPS and v==0 and f>TURN+1: continue
            s.value=v;s.keyframe_insert('value',frame=f)
    ad=o.data.shape_keys.animation_data;act=ad.action
    fc=act.fcurves if hasattr(act,'fcurves') else [c for l in act.layers for st in l.strips for cb in st.channelbags for c in cb.fcurves]
    for c in fc:
        for p in c.keyframe_points: p.interpolation='LINEAR'
def solidbody(name,P,F,W,thick=.0022,grip=12):
    o=mesh(name,P,F);moving(o,[skin(P,W,M) for M in KEY]);o.modifiers.new('c','COLLISION');c=o.collision;c.thickness_outer=thick;c.thickness_inner=.03;c.damping=.6;c.cloth_friction=grip*.5;return o
def used(P,F,W):
    u,i=np.unique(F,return_inverse=True);return P[u],i.reshape(-1,3),W[u]
def body():      # what the cloth lies on: him, without head, hands and feet, and his pads
    P,F,W=B['pos'],B['F'],B['W'];ax=np.abs(P[:,0]);k=(P[:,1]<1.60)&(ax<.74)&(P[:,1]>.03);L=[]
    if len(B['pp']):      # under the pads the body itself is left out: the pads are the surface there
        q=B['pp'];kp=(q[:,1]>1.15)&(np.abs(q[:,0])<.285);pf=B['pf'][kp[B['pf']].all(1)];p,f,w=used(q,pf,B['pw']);N=normals(p,f);L.append((p,f,w))
    L.append(used(P,F[k[F].all(1)],W));return L
def clear(Q,over,gap=.0028,at=-1):      # nothing of him comes through the cloth
    for p,f,w in over:
        q=skin(p,w,KEY[at]);t=BVHTree.FromPolygons(q.tolist(),f.tolist())
        for i,x in enumerate(Q):
            c,n,_,d=t.find_nearest(Vector(x),.05)
            if c is not None:
                s=(Vector(x)-c).dot(n)
                if s<gap: Q[i]+=np.array(n)*(gap-s)
    return Q
def hang(name,P,F,W,cut,over):
    sc=bpy.context.scene;OB=[solidbody('b%d'%i,*b,grip=2 if len(b[0])<4000 and i==len(over)-1 and len(over)>1 else 12) for i,b in enumerate(over)];S0=P.copy();E=adj(F)
    for _ in range(6): S0=clear(S0,over,.006,0);S0=np.where((P[:,1]<1.10)[:,None],lap(S0,E,2,.4),S0)      # it starts clear of whatever it will lie on
    S0=clear(S0,over,.006,0);o=mesh(name,S0,F);moving(o,[skin(S0,W,M) for M in KEY])
    ax=np.abs(P[:,0]);s=np.where(P[:,0]>=0,1.,-1.);R=P.copy();y1=P[:,1].max()
    if name=='pants':
        k=np.clip((y1-.04-P[:,1])/.08,0,1);w=1+(cut['w']-1)*k;cx=s*.104*np.clip((.90-P[:,1])/.06,0,1);R[:,0]=cx+(P[:,0]-cx)*w;R[:,2]=P[:,2]*w;R[:,1]=y1-(y1-P[:,1])*cut['l']
    else:
        a=np.clip((ax-.20)/.05,0,1)*(P[:,1]>1.2);k=np.clip((1.42-P[:,1])/.10,0,1);w=1+(cut['w']-1)*k;ws=1+((cut['w']-1)*np.clip((ax-.24)/.08,0,1) if SPORT!='football' else -.07*np.clip((ax-.27)/.03,0,1))
        R[:,0]=P[:,0]*(1+(w-1)*(1-a));R[:,2]=-.022*a+(P[:,2]+.022*a)*(w*(1-a)+ws*a);R[:,1]=np.where(a>0,1.437+(P[:,1]-1.437)*(1+(ws-1)*a),y1-(y1-P[:,1])*cut['l'])
    r=o.shape_key_add(name='rest');r.data.foreach_set('co',R.ravel());r.value=0
    b=border(F);h=np.zeros(len(P));top=b[P[b,1]>(1.36 if name=='shirt' else y1-.03)]
    if name=='pants': h=np.clip((P[:,1]-((1.030 if SPORT=='boxing' else y1-.045)))/.012,0,1)
    else:
        n_=top[np.abs(P[top,0])<.15];h[n_]=.35      # the collar keeps its place
        if TUCK: h=np.maximum(h,np.clip((1.062-P[:,1])/.012,0,1))
    g=o.vertex_groups.new(name='pin')
    for i in np.nonzero(h>0)[0]: g.add([int(i)],float(h[i]),'REPLACE')
    m=o.modifiers.new('cloth','CLOTH');s_=m.settings;s_.quality=9;s_.mass=cut['mass'];s_.air_damping=1.5;s_.tension_stiffness=18;s_.compression_stiffness=9;s_.shear_stiffness=5;s_.bending_stiffness=cut['bend'];s_.tension_damping=s_.compression_damping=8;s_.shear_damping=5;s_.bending_damping=.6
    s_.vertex_group_mass='pin';s_.pin_stiffness=1;s_.rest_shape_key=r;q=m.collision_settings;q.collision_quality=4;q.distance_min=.0025;q.friction=12;q.use_self_collision=name=='shirt';q.self_distance_min=.003;q.self_friction=6
    m.point_cache.frame_start=1;m.point_cache.frame_end=FRAMES;sc.frame_start=1;sc.frame_end=FRAMES
    for f in range(1,FRAMES+1): sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=e.to_mesh();Q=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',Q);Q=Q.reshape(-1,3).copy();e.to_mesh_clear()
    for x in [o]+OB: bpy.data.objects.remove(x)
    assert np.isfinite(Q).all();return Q
def even(P,F,N,space=.0085):      # the body's mesh is very fine at the nipples and the navel, where cloth would knot: the simulation gets evenly spaced points
    t=KDTree(len(P));[t.insert(Vector(x),j) for j,x in enumerate(P)];t.balance();own=np.full(len(P),-1);E=adj(F);nb=[[] for _ in P];[nb[a].append(b) for a,b in E]
    d2=np.array([np.linalg.norm(P[nb[i]]-P[i],axis=1).mean() if nb[i] else 9 for i in range(len(P))]);b=np.zeros(len(P),bool);b[border(F)]=1
    for i in np.lexsort((-d2,~b)):
        if own[i]>=0: continue
        own[i]=i;st=[i];sp=space*(.8 if b[i] else 1)
        while st:      # neighbours along the cloth, never across to the other leg
            for j in nb[st.pop()]:
                if own[j]<0 and np.linalg.norm(P[j]-P[i])<sp and N[i]@N[j]>.2 and not (b[j] and not b[i]): own[j]=i;st.append(j)
    u,i=np.unique(own,return_inverse=True);G=i[F];G=G[(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,2]!=G[:,0])];_,k=np.unique(np.sort(G,1),axis=0,return_index=True);G=G[np.sort(k)];v,j=np.unique(G,return_inverse=True);return u[v],j.reshape(-1,3)
def carry(A,NA,p,N,D,k=6):      # what the drape did to the nearest points of the same side of the cloth, blended
    t=KDTree(len(p));[t.insert(Vector(x),j) for j,x in enumerate(p)];t.balance();out=np.zeros_like(A)
    for i,x in enumerate(A):
        s=0;v=0
        for _,j,d in t.find_n(Vector(x),k*2):
            if N[j]@NA[i]<.1 or (x[1]<.85 and x[0]*p[j][0]<0): continue
            q=1/(d+.0015)**2;s+=q;v=v+q*D[j]
        out[i]=v/s if s else D[t.find(Vector(x))[1]]
    return out
def press(M,name,cut,over):
    P,F,N0,W,C=M.part(name);A,G,ia=weld(P,F);WA=np.zeros((len(A),W.shape[1]));np.add.at(WA,ia,W);WA/=WA.sum(1,keepdims=True)
    # the turned-in hem is left out of the simulation and rides along with the cloth it belongs to
    f=G[~np.isin(G,border(G)).any(1)];u,i=np.unique(f,return_inverse=True);p=A[u];f=i.reshape(-1,3);w=WA[u];nn=normals(A,G);N_=nn[u];s_,f=even(p,f,N_);p,w,N_=p[s_],w[s_],N_[s_];E=adj(f)
    Q=hang(name,p,f,w,cut,over);b=border(f);Q=lap(Q,E,2,.35);Q=clear(Q,over)
    D=skin(Q,w,KEY[-1],back=True)-p;ln=np.linalg.norm(D,axis=1);print('   moved: typical %.1f, most %.1f mm'%(ln.mean()*1e3,ln.max()*1e3));D*=np.minimum(1,.09/np.maximum(ln,1e-9))[:,None]
    rim=np.isin(np.arange(len(A)),border(G));t=KDTree(len(u));[t.insert(Vector(A[j]),int(j)) for j in u];t.balance();NA=nn.copy()
    for j in np.nonzero(rim)[0]: NA[j]=nn[next((q for _,q,_ in t.find_n(Vector(A[j]),12) if not(A[j][1]<.85 and A[j][0]*A[q][0]<0)),t.find(Vector(A[j]))[1])]
    DA=carry(A,NA,p,N_,D);R_=[[] for _ in A]
    for a_,b_ in adj(G):
        if rim[a_] and not rim[b_]: R_[a_].append(b_)
    for j in np.nonzero(rim)[0]:      # a turned-in hem goes wherever the edge it is sewn to goes
        if R_[j]: DA[j]=DA[min(R_[j],key=lambda q:np.linalg.norm(A[q]-A[j]))]
    B1=A+DA
    if name=='shirt':      # the body's own fine points (nipples, navel) are not to be seen through a jersey
        x,yy=np.abs(A[:,0]),A[:,1];sp=np.maximum(np.clip((.055-np.hypot(x-.10,yy-1.305))/.02,0,1),np.clip((.045-np.hypot(x,yy-1.10))/.02,0,1))*(A[:,2]>0)*~rim;EE=adj(G);dg=np.bincount(EE[:,0],minlength=len(A)).clip(1)[:,None]
        for _ in range(260): S2=np.zeros_like(B1);np.add.at(S2,EE[:,0],B1[EE[:,1]]);B1+=.5*sp[:,None]*(S2/dg-B1)
    outer=np.unique([q for r in R_ for q in r]).astype(int)
    for S_ in (np.nonzero(rim)[0],outer):      # and every edge runs as one even line
        on=np.zeros(len(A),bool);on[S_]=1;EE=adj(G);EE=EE[on[EE].all(1)];dg=np.bincount(EE[:,0],minlength=len(A));two=on&(dg>=2)
        for _ in range(14): S2=np.zeros_like(B1);np.add.at(S2,EE[:,0],B1[EE[:,1]]);B1[two]=.5*B1[two]+.5*(S2[two]/dg[two,None])
    DA=B1-A
    n0,n1=normals(A,G),normals(B1,G);n=N0+(n1-n0)[ia];n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    # hollows between folds see less sky
    EA=adj(G);h=np.einsum('ij,ij->i',B1-lap(B1,EA,12),n1);C=C.copy();C[:,0]*=1-np.clip(-h[ia]/.006,0,1)*.30
    M.put(name,P+DA[ia],F,n,W,C);print(SPORT,name,len(p),'points; folds typical %.1f mm'%(h.std()*1e3),'%.0f s'%(time.time()-T0),flush=True);return p+D,f,w
M=Model(SRC);bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.gravity=(0,-9.81,0);sc.render.fps=30;H=body();done={}
if CUT[1]: done['pants']=press(M,'pants',CUT[1],H[-1:])
if CUT[0]: press(M,'shirt',CUT[0],H+([done['pants']] if not TUCK and 'pants' in done else []))
print('wrote',OUT,M.save(OUT),'bytes, was',os.path.getsize(SRC),flush=True)
