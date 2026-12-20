# Builds a smooth, human-shaped body for the BFS athlete on the model's own skeleton (same bones, same animations):
# a signed-distance body made of tapered limbs and an athletic torso, blended smoothly, turned into a mesh (marching cubes),
# smoothed, and skinned to the bones by distance. Writes assets3d/athlete.glb with the new body in place of the mannequin's.
import sys,json,struct,numpy as np
sys.path.insert(0,'.')
from body_glb import load,acc
from skimage.measure import marching_cubes
SRC='/home/claude/body/xbot_orig.glb'
j,b=load(SRC)
sk=j['skins'][0];names=[j['nodes'][k]['name'].replace('mixamorig:','') for k in sk['joints']]
IBM=acc(j,b,sk['inverseBindMatrices']).reshape(-1,4,4)
P={n:np.linalg.inv(m.T)[:3,3] for n,m in zip(names,IBM)};JI={n:i for i,n in enumerate(names)}
parent={}
for k in sk['joints']:
    for c in j['nodes'][k].get('children',[]):
        if c in sk['joints']: parent[j['nodes'][c]['name'].replace('mixamorig:','')]=j['nodes'][k]['name'].replace('mixamorig:','')
def mid(a,b,t=.5): return P[a]*(1-t)+P[b]*t
prims=[]   # (a, b, ra, rb, bone, scale(xyz) or None)
BULK=1.12   # an athlete's build: everything but the hands a bit fuller than a plain mannequin
def cone(a,b,ra,rb,bone,sc=(1,1,1),pa=None,pb=None):
    k=1 if 'Hand' in bone else BULK
    prims.append((np.array(P[a] if pa is None else pa,float),np.array(P[b] if pb is None else pb,float),ra*k,rb*k,bone,np.array(sc,float)))
for s,X in (('Left',1),('Right',-1)):
    # legs: thigh, knee, calf (with the calf muscle behind), ankle, shoe
    cone(s+'UpLeg',s+'Leg',.090,.056,s+'UpLeg',pa=P[s+'UpLeg']+np.array([0,.02,0]))
    cone(s+'UpLeg',s+'Leg',.070,.050,s+'UpLeg',pa=mid(s+'UpLeg',s+'Leg',.25)+np.array([0,0,.022]),pb=mid(s+'UpLeg',s+'Leg',.8)+np.array([0,0,.012]))   # quads
    cone(s+'Leg',s+'Foot',.054,.036,s+'Leg')
    cone(s+'Leg',s+'Foot',.052,.034,s+'Leg',pa=mid(s+'Leg',s+'Foot',.18)+np.array([0,0,-.022]),pb=mid(s+'Leg',s+'Foot',.55)+np.array([0,0,-.012]))   # calf
    cone(s+'Foot',s+'ToeBase',.047,.043,s+'Foot',pa=P[s+'Foot']+np.array([0,-.032,-.045]),pb=P[s+'ToeBase']+np.array([0,-.028,0]),sc=(1,.78,1))
    cone(s+'ToeBase',s+'Toe_End',.043,.036,s+'ToeBase',pa=P[s+'ToeBase']+np.array([0,-.028,0]),pb=P[s+'Toe_End']+np.array([0,-.004,-.004]),sc=(1,.72,1))
    # arms: shoulder cap (deltoid), upper arm with biceps and triceps, forearm, wrist, a flat hand, fingers together, thumb
    cone(s+'Shoulder',s+'Arm',.070,.060,s+'Shoulder',pa=mid(s+'Shoulder',s+'Arm',.3),pb=P[s+'Arm']+np.array([X*.01,-.005,0]))
    cone(s+'Arm',s+'ForeArm',.058,.044,s+'Arm',pa=P[s+'Arm']+np.array([X*.02,0,0]))
    cone(s+'Arm',s+'ForeArm',.044,.036,s+'Arm',pa=mid(s+'Arm',s+'ForeArm',.3)+np.array([0,0,.016]),pb=mid(s+'Arm',s+'ForeArm',.75)+np.array([0,0,.012]))  # biceps
    cone(s+'ForeArm',s+'Hand',.044,.030,s+'ForeArm',sc=(1,.85,1))
    cone(s+'Hand',s+'HandMiddle1',.030,.028,s+'Hand',pa=P[s+'Hand']+np.array([X*.012,0,0]),sc=(1,.5,1))
    cone(s+'Hand',s+'HandIndex1',.026,.024,s+'Hand',pa=P[s+'Hand']+np.array([X*.012,0,0]),sc=(1,.5,1))
    cone(s+'Hand',s+'HandPinky1',.024,.022,s+'Hand',pa=P[s+'Hand']+np.array([X*.012,0,0]),sc=(1,.5,1))
    for f in ('Index','Middle','Ring','Pinky'):
        last=next((s+'Hand'+f+str(k) for k in (4,3) if s+'Hand'+f+str(k) in P),None)
        if last: cone(s+'Hand'+f+'1',last,.0105,.009,s+'Hand'+f+'1',sc=(1,.9,1))
    if s+'HandThumb1' in P:
        lt=next((s+'HandThumb'+str(k) for k in (4,3) if s+'HandThumb'+str(k) in P),s+'HandThumb2')
        cone(s+'HandThumb1',lt,.014,.010,s+'HandThumb1')
# torso: pelvis and glutes, waist, ribcage and chest, upper back, collarbones and traps, neck
L,R=P['LeftUpLeg'],P['RightUpLeg']
cone('Hips','Hips',.105,.105,'Hips',pa=L+np.array([-.025,.045,0]),pb=R+np.array([.025,.045,0]),sc=(1,1,.85))
cone('Hips','Hips',.075,.075,'Hips',pa=L+np.array([-.03,.02,-.05]),pb=R+np.array([.03,.02,-.05]))                 # glutes
cone('Hips','Spine',.115,.112,'Hips',sc=(1,1,.72))
cone('Spine','Spine1',.112,.122,'Spine',sc=(1,1,.70))
cone('Spine1','Spine2',.126,.142,'Spine1',sc=(1.04,1,.68))
cone('Spine2','Neck',.130,.10,'Spine2',pa=P['Spine2'],pb=P['Neck']+np.array([0,-.05,0]),sc=(1,1,.66))
cone('Spine2','Spine2',.075,.075,'Spine2',pa=P['LeftShoulder']+np.array([.0,-.10,.045]),pb=P['RightShoulder']+np.array([-.0,-.10,.045]))     # chest
cone('Spine2','Spine2',.07,.07,'Spine2',pa=P['LeftShoulder']+np.array([-.01,-.08,-.035]),pb=P['RightShoulder']+np.array([.01,-.08,-.035]))  # upper back
cone('LeftShoulder','RightShoulder',.058,.058,'Spine2',pa=mid('LeftShoulder','LeftArm',.5)+np.array([0,-.012,0]),pb=mid('RightShoulder','RightArm',.5)+np.array([0,-.012,0]))  # collarbones
cone('Neck','Neck',.06,.06,'Neck',pa=P['Neck']+np.array([0,-.035,0]),pb=P['Neck']+np.array([0,.0,0]),sc=(1.35,1,1.05))   # traps into the neck
cone('Neck','Head',.054,.05,'Neck',pa=P['Neck']+np.array([0,-.03,0]),pb=P['Head']+np.array([0,-.02,.005]))
# signed distance to a tapered capsule ("round cone", Inigo Quilez), in a space squashed by sc around the segment
def rcone(Q,a,b,ra,rb,sc):
    c=(a+b)/2;q=(Q-c)/sc+c
    ba=b-a;l2=ba@ba
    if l2<1e-10: return np.linalg.norm(q-a,axis=1)-ra
    rr=ra-rb;a2=l2-rr*rr;il2=1/l2
    pa=q-a;y=pa@ba;z=y-l2;xv=pa*l2-np.outer(y,ba);x2=(xv*xv).sum(1);y2=y*y*l2;z2=z*z*l2
    k=np.sign(rr)*rr*rr*x2
    d=np.where(np.sign(z)*a2*z2>k,np.sqrt(x2+z2)*il2-rb,np.where(np.sign(y)*a2*y2<k,np.sqrt(x2+y2)*il2-ra,(np.sqrt(x2*a2*il2)+y*rr)*il2-ra))
    return d*min(sc)   # keep it a conservative distance after the squash
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
H=float(sys.argv[1]) if len(sys.argv)>1 else .011
lo=np.array([-.98,-.03,-.22]);hi=np.array([.98,1.64,.26])
xs=np.arange(lo[0],hi[0],H);ys=np.arange(lo[1],hi[1],H);zs=np.arange(lo[2],hi[2],H)
G=np.stack(np.meshgrid(xs,ys,zs,indexing='ij'),-1).reshape(-1,3)
D=np.full(len(G),1e9)
for (a,b_,ra,rb,bone,sc) in prims:
    D=smin(D,rcone(G,a,b_,ra,rb,sc),.028)
D=D.reshape(len(xs),len(ys),len(zs))
V,F,N,_=marching_cubes(D,0,spacing=(H,H,H));V+=lo
F=F[:,[0,2,1]]   # outward winding for three.js
print('verts',len(V),'faces',len(F))
# Taubin smoothing (shrink-free)
from scipy.sparse import coo_matrix,diags
n=len(V);I=np.concatenate([F[:,0],F[:,1],F[:,2],F[:,1],F[:,2],F[:,0]]);Jx=np.concatenate([F[:,1],F[:,2],F[:,0],F[:,0],F[:,1],F[:,2]])
A=coo_matrix((np.ones(len(I)),(I,Jx)),shape=(n,n)).tocsr();A.data[:]=1;deg=np.asarray(A.sum(1)).ravel();Lm=diags(1/np.maximum(deg,1))@A
for _ in range(6):
    V=V+.5*(Lm@V-V);V=V-.53*(Lm@V-V)
# normals from faces
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);Nn=np.zeros_like(V)
for k in range(3): np.add.at(Nn,F[:,k],fn)
Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)+1e-12
# skin weights: each primitive pulls its vertices to its bone, softly near its ends toward the neighbouring bone
dist=np.stack([rcone(V,a,b_,ra,rb,sc) for (a,b_,ra,rb,bone,sc) in prims],1)
dmin=dist.min(1,keepdims=True);soft=np.exp(-(dist-dmin)/.010)
Wb=np.zeros((n,len(names)))
for i,(a,b_,ra,rb,bone,sc) in enumerate(prims):
    ba=b_-a;l2=max(ba@ba,1e-9);t=np.clip(((V-a)@ba)/l2,0,1)
    w=soft[:,i];bi=JI[bone];p=parent.get(bone)
    share=np.clip((.18-t)/.18,0,1)*.5 if (p and l2>1e-6 and bone not in ('Hips',)) else np.zeros(n)
    Wb[:,bi]+=w*(1-share)
    if p: Wb[:,JI[p]]+=w*share
top=np.argsort(-Wb,1)[:,:4];tw=np.take_along_axis(Wb,top,1);tw/=tw.sum(1,keepdims=True)
# ---- write the GLB: the new body replaces Beta_Surface; the joint caps (Beta_Joints) are dropped
def add(arr,ctype,typ,target=None,minmax=False):
    global b
    data=np.ascontiguousarray(arr).tobytes();pad=(-len(b))%4;b+=b'\0'*pad;off=len(b);b+=data
    j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(data),**({'target':target} if target else {})})
    a={'bufferView':len(j['bufferViews'])-1,'componentType':ctype,'count':len(arr),'type':typ}
    if minmax: a['min']=arr.min(0).tolist();a['max']=arr.max(0).tolist()
    j['accessors'].append(a);return len(j['accessors'])-1
prim=j['meshes'][1]['primitives'][0]
prim['attributes']={'POSITION':add(V.astype(np.float32),5126,'VEC3',34962,True),'NORMAL':add(Nn.astype(np.float32),5126,'VEC3',34962),
 'JOINTS_0':add(top.astype(np.uint16),5123,'VEC4',34962),'WEIGHTS_0':add(tw.astype(np.float32),5126,'VEC4',34962)}
prim['indices']=add(F.astype(np.uint32).ravel(),5125,'SCALAR',34963)
arm=next(n for n in j['nodes'] if n.get('name')=='Armature');arm['children']=[c for c in arm['children'] if j['nodes'][c].get('name')!='Beta_Joints']
# compact: copy only the buffer views still referenced into a fresh buffer
used=set()
for a in j['accessors']: used.add(a['bufferView'])
refd=set()
def walk(o):
    if isinstance(o,dict):
        for k,v in o.items():
            if k in ('indices','POSITION','NORMAL','JOINTS_0','WEIGHTS_0','TEXCOORD_0','inverseBindMatrices','input','output') and isinstance(v,int): refd.add(v)
            walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
walk({k:v for k,v in j.items() if k!='accessors'})
nb=bytearray();vmap={}
for ai in sorted(refd):
    a=j['accessors'][ai];bv=a['bufferView']
    if bv in vmap: continue
    v=j['bufferViews'][bv];pad=(-len(nb))%4;nb+=b'\0'*pad;src=b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']];no=len(nb);nb+=src;nv=dict(v);nv['byteOffset']=no;vmap[bv]=nv
newviews=[];idx={}
for bv,nv in vmap.items(): idx[bv]=len(newviews);newviews.append(nv)
newacc=[];aidx={}
for ai in sorted(refd):
    a=dict(j['accessors'][ai]);a['bufferView']=idx[a['bufferView']];aidx[ai]=len(newacc);newacc.append(a)
def remap(o):
    if isinstance(o,dict):
        for k,v in list(o.items()):
            if k in ('indices','POSITION','NORMAL','JOINTS_0','WEIGHTS_0','TEXCOORD_0','inverseBindMatrices','input','output') and isinstance(v,int): o[k]=aidx[v]
            else: remap(v)
    elif isinstance(o,list):
        for v in o: remap(v)
for k in list(j.keys()):
    if k not in ('accessors','bufferViews'): remap(j[k])
j['accessors']=newacc;j['bufferViews']=newviews
# the joint-cap mesh is no longer used by any node: drop it (meshes are renumbered)
j['meshes']=[j['meshes'][1]]
for nd in j['nodes']:
    if 'mesh' in nd: nd['mesh']=0
j['nodes'][[i for i,nd in enumerate(j['nodes']) if nd.get('name')=='Beta_Joints'][0]].pop('mesh',None)
j['nodes'][[i for i,nd in enumerate(j['nodes']) if nd.get('name')=='Beta_Joints'][0]].pop('skin',None)
j['buffers']=[{'byteLength':len(nb)}];j['asset']['generator']='BFS body builder (smooth athletic body on the original skeleton)'
js=json.dumps(j,separators=(',',':')).encode();js+=b' '*((-len(js))%4);nb+=b'\0'*((-len(nb))%4)
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(nb))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(nb),b'BIN\0')+bytes(nb)
open(sys.argv[2] if len(sys.argv)>2 else '/home/claude/body/athlete.glb','wb').write(out);print('bytes',len(out))
