# Real folds for the players: hangs each uniform on its body in Blender's cloth simulation and presses the folds into the model.
#   blender --background --factory-startup --python-exit-code 1 --python research/cloth_blender.py -- <sport> <in.glb> <out.glb>
# The shirt and shorts from research/athlete_build.py are the pattern. They are cut a little fuller than they are drawn, held where a
# real one is held (the shoulders, the waistband) and dropped. Only the folds are kept (how far each point ends up in or out of the
# smooth cloth, about a centimetre at most): the outline, the edges, the triangles and the bone weights stay exactly as they were, so
# nothing can sag, tear or uncover the places where the skin under the cloth was removed. Takes well under a minute a sport.
import bpy,sys,os,time,numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import addon_utils;addon_utils.enable('io_scene_gltf2')
from glb_edit import Model
SPORT,SRC,OUT=sys.argv[sys.argv.index('--')+1:][:3];T0=time.time()
# w: how much fuller than drawn, pin: held above this height, bend: stiffness, out/in: the most a fold may stand out or sink in (metres), gain: how much of it is kept
LOOSE_S=dict(w=1.17,pin=1.43,bend=.03,out=.016,inn=.006,gain=2.4);LOOSE_P=dict(w=1.20,pin=1.0,bend=.04,out=.018,inn=.006,gain=2.4)
TIGHT_S=dict(w=1.08,pin=1.43,bend=.06,out=.007,inn=.003,gain=1.4);TIGHT_P=dict(w=1.06,pin=1.0,bend=.08,out=.005,inn=.003,gain=1.2)
CUT={'basketball':(LOOSE_S,LOOSE_P),'soccer':(LOOSE_S,LOOSE_P),'keeper':(LOOSE_S,LOOSE_P),'football':(TIGHT_S,TIGHT_P),'baseball':(LOOSE_S,dict(TIGHT_P,w=1.12,out=.010,gain=1.8)),'pitcher':(LOOSE_S,dict(TIGHT_P,w=1.12,out=.010,gain=1.8)),
     'hockey':(dict(LOOSE_S,bend=.14),dict(LOOSE_P,bend=.4,out=.008)),'goalie':(dict(LOOSE_S,bend=.14),dict(LOOSE_P,bend=.4,out=.008)),'boxing':(None,LOOSE_P)}[SPORT]
FRAMES=45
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
def drop(name,P,F,cut):
    sc=bpy.context.scene;N=normals(P,F);u=mesh('under',P-N*.007,F);u.modifiers.new('c','COLLISION');c=u.collision;c.thickness_outer=.002;c.thickness_inner=.02;c.damping=.5;c.cloth_friction=8
    o=mesh(name,P,F);o.shape_key_add(name='Basis');y0=P[:,1].min();w=1+(cut['w']-1)*np.clip((cut['pin']-P[:,1])/.10,0,1);R=P.copy();ax=np.abs(P[:,0]);s=np.where(P[:,0]>=0,1.,-1.)
    if name=='pants': cx=s*.104*np.clip((.90-P[:,1])/.06,0,1);R[:,0]=cx+(P[:,0]-cx)*w;R[:,2]=P[:,2]*w
    else:      # the trunk is fuller round, the sleeves (they point sideways in the resting pose) fuller round the arm
        a=np.clip((ax-.20)/.05,0,1)*(P[:,1]>1.2);ws=1+(cut['w']-1)*np.clip((ax-.24)/.08,0,1);R[:,0]=P[:,0]*(1+(w-1)*(1-a));R[:,2]=-.022*a+(P[:,2]+.022*a)*(w*(1-a)+ws*a);R[:,1]=np.where(a>0,1.437+(P[:,1]-1.437)*(1+(ws-1)*a),P[:,1])
    k=o.shape_key_add(name='rest');k.data.foreach_set('co',R.ravel());k.value=0;h=np.clip((P[:,1]-cut['pin'])/.03,0,1);b=border(F);h[b]=np.maximum(h[b],.5 if name=='shirt' else .3);g=o.vertex_groups.new(name='pin')
    for i in np.nonzero(h>0)[0]: g.add([int(i)],float(h[i]),'REPLACE')
    m=o.modifiers.new('cloth','CLOTH');s=m.settings;s.quality=8;s.mass=.15;s.air_damping=2;s.tension_stiffness=s.compression_stiffness=20;s.shear_stiffness=8;s.bending_stiffness=cut['bend'];s.tension_damping=s.compression_damping=10;s.bending_damping=1
    s.vertex_group_mass='pin';s.pin_stiffness=1;s.rest_shape_key=k;q=m.collision_settings;q.collision_quality=3;q.distance_min=.002;q.use_self_collision=False;m.point_cache.frame_start=1;m.point_cache.frame_end=FRAMES;sc.frame_start=1;sc.frame_end=FRAMES
    for f in range(1,FRAMES+1): sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=e.to_mesh();Q=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',Q);Q=Q.reshape(-1,3).copy();e.to_mesh_clear();bpy.data.objects.remove(o);bpy.data.objects.remove(u);assert np.isfinite(Q).all();return Q,N
def slim(P):      # hockey: the shoulder caps stood out like balloons; a real pad sits close, so draw them in toward the arm
    ax=np.abs(P[:,0]);k=np.exp(-((ax-.235)/.085)**2)*np.clip((P[:,1]-1.26)/.08,0,1);r=np.hypot(P[:,1]-1.437,P[:,2]+.022);q=np.where(r>.078,(.078+(r-.078)*.45)/np.maximum(r,1e-6),1);q=1+(q-1)*k;Q=P.copy();Q[:,1]=1.437+(P[:,1]-1.437)*q;Q[:,2]=-.022+(P[:,2]+.022)*q;return Q
def press(M,name,cut):
    P,F,N0,W,C=M.part(name);P=slim(P) if SPORT in('hockey','goalie') and name=='shirt' else P;A,G,ia=weld(P,F)
    # the turned-in hem is left out of the simulation and rides along with the cloth it belongs to
    f=G[~np.isin(G,border(G)).any(1)];u,i=np.unique(f,return_inverse=True);p=A[u];f=i.reshape(-1,3);Q,N=drop(name,p,f,cut);E=adj(f)
    d=np.einsum('ij,ij->i',Q-p,N);d=lap(d,E,1);d=(d-lap(d,E,40))*cut['gain'];d=np.where(d>0,cut['out']*np.tanh(d/cut['out']),cut['inn']*np.tanh(d/cut['inn']))
    ax=np.abs(p[:,0]);fade=np.clip((.985-p[:,1])/.08,0,1) if name=='pants' else np.where(ax>.24,1,1-.8*np.clip((p[:,1]-1.20)/.07,0,1));d*=fade      # flat under the belt, and across the chest where the number is
    t=KDTree(len(p));[t.insert(Vector(x),j) for j,x in enumerate(p)];t.balance();near=np.array([t.find(Vector(x))[1] for x in A]);D=N[near]*d[near][:,None];B=A+D
    # the light follows the folds: turn each old normal by as much as the smooth cloth under it turned
    n0,n1=normals(A,G),normals(B,G);n=N0+(n1-n0)[ia]*1.15;n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9);C=C.copy();C[:,0]*=1-np.clip(-d[near][ia]/cut['inn'],0,1)*.30
    M.put(name,P+D[ia],F,n,W,C);print(SPORT,name,len(p),'points; folds from %.1f to %.1f mm, typical %.1f'%(d.min()*1e3,d.max()*1e3,d.std()*1e3),'%.0f s'%(time.time()-T0),flush=True)
M=Model(SRC);bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.gravity=(0,-9.81,0);sc.render.fps=30
for n,c in zip(('shirt','pants'),CUT):
    if c and n in M.names(): press(M,n,c)
print('wrote',OUT,M.save(OUT),'bytes, was',os.path.getsize(SRC),flush=True)
