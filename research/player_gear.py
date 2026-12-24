# A new player's uniform, made on his own body in Blender:
#   blender --background --factory-startup --python-exit-code 1 --python research/player_gear.py -- <body.npz> <sport> <out.blend> [folder for pictures]
# Cloth is not a copy of the skin. Every piece starts as one smooth surface laid round him and round the pads he wears (so it bridges the
# groin, the seat and the navel as cloth does), is cut at its hems, pressed clear of the body, and takes his bone weights from the skin under it.
# body.npz (research/player_body.py, save()): P points (metres, y up, he looks along +z), Q quads, W bone weights, N names, J joints.
import bpy,bmesh,sys,os,math,numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
SRC,SPORT,OUT,*PIC=sys.argv[sys.argv.index('--')+1:];Z=np.load(SRC);P0,Q0,W0=Z['P'],Z['Q'],Z['W'];NM=[str(n) for n in Z['N']];J={n:Vector((p[0],-p[2],p[1])) for n,p in zip(NM,Z['J'])};I=NM.index
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;col=sc.collection;V=Vector
toB=lambda p:p[...,[0,2,1]]*np.array([1,-1,1])
def obj(name,P,F,mat=None):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(p) for p in P],[],[list(map(int,f)) for f in F]);me.update();o=bpy.data.objects.new(name,me);col.objects.link(o);me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if mat: me.materials.append(mat)
    return o
def pts(o): a=np.empty(len(o.data.vertices)*3);o.data.vertices.foreach_get('co',a);return a.reshape(-1,3)
def put(o,a): o.data.vertices.foreach_set('co',np.asarray(a,float).ravel());o.data.update()
def tris(o): o.data.calc_loop_triangles();a=np.empty(len(o.data.loop_triangles)*3,int);o.data.loop_triangles.foreach_get('vertices',a);return a.reshape(-1,3)
def apply(o,kind,**k):
    m=o.modifiers.new('m',kind)
    for a,b in k.items(): setattr(m,a,b)
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.modifier_apply(modifier=m.name);o.select_set(False)
BP=toB(P0);BODY=obj('body',BP,Q0);BT=tris(BODY);TREE=BVHTree.FromPolygons(BP.tolist(),BT.tolist())
def skinweights(P,only=None):      # each point goes with the skin under it, blended over the triangle it lies above
    W=np.zeros((len(P),len(NM)))
    for i,p in enumerate(P):
        c,n,f,d=TREE.find_nearest(V(p));t=BT[f];a,b,e=(V(BP[k]) for k in t);v0,v1,v2=b-a,e-a,c-a;d00,d01,d11,d20,d21=v0@v0,v0@v1,v1@v1,v2@v0,v2@v1;q=d00*d11-d01*d01 or 1e-12;y=(d11*d20-d01*d21)/q;z=(d00*d21-d01*d20)/q;W[i]=W0[t[0]]*(1-y-z)+W0[t[1]]*y+W0[t[2]]*z
    return W/np.maximum(W.sum(1,keepdims=True),1e-9)
def edges(o): a=np.empty(len(o.data.edges)*2,int);o.data.edges.foreach_get('vertices',a);return a.reshape(-1,2)
def lap(X,E,k,amt=.5,w=None):
    d=np.bincount(E.ravel(),minlength=len(X)).clip(1)[:,None]
    for _ in range(k): S=np.zeros_like(X);np.add.at(S,E[:,0],X[E[:,1]]);np.add.at(S,E[:,1],X[E[:,0]]);X=X+(amt if w is None else amt*w[:,None])*(S/d-X)
    return X
def border(o):
    n=np.zeros(len(o.data.edges),int);ek={tuple(sorted(e.vertices)):i for i,e in enumerate(o.data.edges)}
    for f in o.data.polygons:
        for e in f.edge_keys: n[ek[tuple(sorted(e))]]+=1
    return edges(o)[n==1]
def clear(P,tree,gap):      # out of whatever it lies on, by at least gap (metres, a number for each point)
    Q=P.copy()
    for i,p in enumerate(P):
        c,n,_,d=tree.find_nearest(V(p),.12)
        if c is None: continue
        s=(V(p)-c).dot(n)
        if s<gap[i]: Q[i]+=np.array(n)*(gap[i]-s)
    return Q
def tree_of(*O):
    P=[];F=[];n=0
    for o in O: a=pts(o);P.append(a);F.append(tris(o)+n);n+=len(a)
    return BVHTree.FromPolygons(np.concatenate(P).tolist(),np.concatenate(F).tolist())
def wrap(name,parts,cuts,voxel=.0075,smooth=30,gap=.004,mat=None,grow=.006,keep=None):
    """one surface round everything in parts, cut by planes (point, the way out), smoothed as cloth pulled over it, clear of it by gap"""
    A=[];F=[];n=0
    for o in parts: a=pts(o);A.append(a);F+=[[i+n for i in f.vertices] for f in o.data.polygons];n+=len(a)
    o=obj(name,np.concatenate(A),F,mat);apply(o,'REMESH',mode='VOXEL',voxel_size=voxel);b=bmesh.new();b.from_mesh(o.data)
    for c,d,*on in cuts:
        fs=[f for f in b.faces if on[0](f.calc_center_median())] if on else b.faces[:];g=list({v for f in fs for v in f.verts})+list({e for f in fs for e in f.edges})+fs;bmesh.ops.bisect_plane(b,geom=g,plane_co=c,plane_no=d,dist=1e-5)
        bmesh.ops.delete(b,geom=[f for f in b.faces if (f.calc_center_median()-c).dot(d)>0 and (not on or on[0](f.calc_center_median()))],context='FACES')
    if keep: bmesh.ops.delete(b,geom=[f for f in b.faces if not keep(f.calc_center_median())],context='FACES')
    # the piece itself, without what the voxels closed off inside him
    seen=set();best=[]
    for v in b.verts:
        if v in seen: continue
        st=[v];seen.add(v);g=[]
        while st:
            x=st.pop();g.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen: seen.add(y);st.append(y)
        if len(g)>len(best): best=g
    k=set(best);bmesh.ops.delete(b,geom=[v for v in b.verts if v not in k],context='VERTS');b.to_mesh(o.data);b.free();o.data.update();o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons))
    P=pts(o);E=edges(o);T=tree_of(*parts);g=np.full(len(P),gap);B=np.unique(border(o)) if len(border(o)) else np.zeros(0,int);w=np.ones(len(P));w[B]=0
    for _ in range(4): P=lap(P,E,smooth//4,.6,w);P=clear(P,T,g)
    P=lap(P,E,3,.4,w);put(o,P);return o
def hemline(o,X):      # every open edge runs as one even line, and the cloth next to it follows
    B=border(o);n=len(X);d=np.bincount(B.ravel(),minlength=n);on=d>=2;Y=X.copy()
    for _ in range(40): S=np.zeros_like(Y);np.add.at(S,B[:,0],Y[B[:,1]]);np.add.at(S,B[:,1],Y[B[:,0]]);Y[on]=.5*Y[on]+.5*S[on]/d[on][:,None]
    G=list(range(n))      # evening a loop out also draws it tight: each is let out again to the width it had
    def root(i):
        while G[i]!=i: G[i]=G[G[i]];i=G[i]
        return i
    for a,b in B: G[root(int(a))]=root(int(b))
    lab=np.array([root(int(i)) for i in np.nonzero(on)[0]]);ix=np.nonzero(on)[0]
    for q in np.unique(lab): j=ix[lab==q];c0,c1=X[j].mean(0),Y[j].mean(0);Y[j]=c0+(Y[j]-c1)*(np.linalg.norm(X[j]-c0,axis=1).mean()/max(1e-6,np.linalg.norm(Y[j]-c1,axis=1).mean()))
    D=Y-X;E=edges(o);w=on.astype(float);k=np.bincount(E.ravel(),minlength=n).clip(1)
    for _ in range(4): S=np.zeros_like(D);np.add.at(S,E[:,0],D[E[:,1]]);np.add.at(S,E[:,1],D[E[:,0]]);D=np.where(on[:,None],D,S/k[:,None]*.9)
    return X+D
def band(o,z0,z1,out,mat):
    b=bmesh.new();b.from_mesh(o.data)
    for z,d in((z0,-1),(z1,1)): bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(0,0,z),plane_no=(0,0,d),clear_outer=True)
    b.normal_update()
    for v in b.verts: v.co+=v.normal*out
    me=bpy.data.meshes.new('belt');b.to_mesh(me);b.free();t=bpy.data.objects.new('belt',me);col.objects.link(t);me.materials.clear();me.materials.append(mat);apply(t,'SOLIDIFY',thickness=.0034,offset=0);t.data.polygons.foreach_set('use_smooth',[True]*len(t.data.polygons));return t
def frame(a,b,front=V((0,-1,0))):      # along a limb, its front, its side
    d=(b-a).normalized();f=(front-d*front.dot(d)).normalized();return d,f,d.cross(f)
def bump(o,fn):      # raise the surface where something is worn under it
    o.data.update();N=np.array([v.normal[:] for v in o.data.vertices]);P=pts(o);h=np.array([fn(V(p),V(n)) for p,n in zip(P,N)]);E=edges(o);put(o,P+N*h[:,None]);return h
sm=lambda x,a,b:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a)))) if b>a else 1-(lambda t:t*t*(3-2*t))(min(1,max(0,(x-b)/(a-b))))
def material(n,c,r=.7,metal=0,bump_=0,scale=900,coat=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;p=t.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=metal;p.inputs['Coat Weight'].default_value=coat
    if bump_: x=t.nodes.new('ShaderNodeTexNoise');x.inputs['Scale'].default_value=scale;y=t.nodes.new('ShaderNodeBump');y.inputs['Strength'].default_value=bump_;y.inputs['Distance'].default_value=.001;t.links.new(x.outputs[0],y.inputs['Height']);t.links.new(y.outputs[0],p.inputs['Normal'])
    return m
MT={'skin':material('skin',(.40,.22,.14),.52),'jersey':material('jersey',(.62,.33,.03),.62,bump_=.3),'white':material('white',(.72,.72,.72),.55,bump_=.2),'black':material('black',(.02,.02,.022),.6),'shell':material('shell',(.62,.33,.03),.22,coat=1),'steel':material('steel',(.10,.10,.11),.35,.6),'pad':material('pad',(.05,.05,.055),.8),'shoe':material('shoe',(.02,.07,.45),.45)}
BODY.data.materials.append(MT['skin']);WEAR={};H=P0[:,1].max();u=H/1.85
def ball(name,c,r,rot=None):
    b=bmesh.new();bmesh.ops.create_icosphere(b,subdivisions=4,radius=1);me=bpy.data.meshes.new(name);b.to_mesh(me);b.free();o=bpy.data.objects.new(name,me);col.objects.link(o);M=Matrix.Translation(c)@(rot or Matrix())@Matrix.Diagonal((*r,1));me.transform(M);me.update();return o
def football():
    A={s:J[s+'Arm'] for s in('Left','Right')};EL={s:J[s+'ForeArm'] for s in A};HP={s:J[s+'UpLeg'] for s in A};KN={s:J[s+'Leg'] for s in A};AN={s:J[s+'Foot'] for s in A}
    # ---- jersey over shoulder pads: the pads are worn under it, so it is the jersey that is raised where they lie. They sit low and close: a
    # curved plate over the top of each shoulder that ends in a rounded edge half way down the deltoid, and flat plates on chest and back
    sy=A['Left'].z;hem=J['Hips'].z+.075*u;neck=J['Neck'];cut=[(V((0,0,hem)),V((0,0,-1))),(neck+V((0,-.02*u,.002*u)),V((0,-.50,1)).normalized(),lambda c:abs(c.x)<.13*u and c.z>sy)]
    for s,X in(('Left',1),('Right',-1)):
        d=(EL[s]-A[s]).normalized();cut.append((A[s]+d*.150*u,(d+V((-X*.30,0,0))).normalized(),lambda c,X=X,s=s,d=d:c.x*X>.16*u and (c-A[s]-d*max(0,(c-A[s]).dot(d))).length<.13*u))
    WEAR['shirt']=o=wrap('shirt',[BODY],cut,smooth=40,gap=.0045,mat=MT['jersey'])
    def pads(P,N):
        X=1 if P.x>0 else -1;s='Left' if X>0 else 'Right';d=(EL[s]-A[s]).normalized();r=P-A[s];t=r.dot(d)/u;x=abs(P.x)/u;z=(P.z-sy)/u;up=max(0,N.z)
        cap=sm(x,.070,.130)*sm(t,.128,.098)*sm(z,-.085,-.030)*(.50+.50*sm(N.z,-.45,.25))      # over the shoulder, thickest on top
        belly=(.056*math.exp(-((z+.35)/.13)**2)*sm(-N.y,-.35,.75)+.014*math.exp(-((z+.36)/.12)**2)*sm(abs(N.x),.3,.9))*sm(P.z,hem+.004,hem+.12) if 'lineman' in SRC else 0
        edge=math.exp(-((t-.092)/.020)**2)*sm(x,.14,.18)*sm(z,-.11,-.05)                        # its rounded edge
        plate=sm(x,.195,.150)*(.30*sm(z,-.42,-.25)+.70*sm(z,-.29,-.17))*sm(z,.045,.000)*sm(abs(N.y),.20,.60)            # chest and back
        rib=plate*.0022*math.cos(min(1,abs(x-.0)/.012)*math.pi)*(1 if x<.012 else 0)
        return belly*u+(.046*cap+.010*edge+(.017 if N.y<0 else .021)*plate*(1-cap)-abs(rib))*u
    bump(o,pads);E=edges(o);B=np.unique(border(o));w=np.ones(len(pts(o)));w[B]=.15;put(o,lap(pts(o),E,12,.55,w))
    # ---- pants: one smooth piece from the waist to under the knee, with the pads that sit inside them
    top=hem+.022*u;cut=[(V((0,0,top)),V((0,0,1)))]
    for s in A: d=(AN[s]-KN[s]).normalized();cut.append((KN[s]+d*.075*u,d,lambda c,s=s,X=(1 if s=='Left' else -1):c.x*X>0 and c.z<KN[s].z+.05))
    wt=skinweights
    def low(c): return c.z<top and abs(c.x)<.34*u
    LEG=[I(n) for n in NM if n.endswith(('UpLeg','UpLegUp','Leg','Foot'))]
    WEAR['pants']=p=wrap('pants',[BODY],cut,smooth=44,gap=.0035,mat=MT['white'])
    def padded(P,N):
        h=0
        for s,X in(('Left',1),('Right',-1)):
            if P.x*X<0: continue
            a,b=HP[s],KN[s];d,f,g=frame(a,b);L=(b-a).length;r=P-a;t=r.dot(d)/L;an=math.atan2(r.dot(g)*-X,r.dot(f))      # 0 in front, + toward the outside
            # the thigh pad: a rounded plate a little to the outside, ribbed; the knee pad: an oval cup; the hip pad under the belt
            w=sm(t,.40,.46)*sm(t,.80,.74)*sm(an,-.42,-.24)*sm(an,.92,.74);h+=w*(.0125+.0014*math.cos(t*L*2*math.pi/.030))
            q=P-b;k=((q.dot(g)/.052)**2+((q.dot(d)+.004)/.062)**2);h+=.0135*max(0,1-k)**.55*(1 if q.dot(f)>0 else 0)
            q=P-a;k=((q.dot(f)/.055)**2+((q.dot(d)+.045)/.060)**2);h+=.0075*max(0,1-k)**.6*(1 if abs(an-1.57)<.8 else 0)
        return h*u
    bump(p,padded);E=edges(p);put(p,lap(pts(p),E,2,.4))
    # ---- the belt (a band of the trousers themselves, a little further out), and socks and gloves close to the skin
    WEAR['belt']=t=band(p,top-.034*u,top-.004*u,.0055,MT['black']);x=pts(t);x[:,2]+=.010*np.clip((x[:,2]-top+.014)/.010,0,1);put(t,x)
    for s,X in(('Left',1),('Right',-1)):
        d=(AN[s]-KN[s]).normalized();e=(J[s+'Hand']-EL[s]).normalized()
        WEAR['sock'+s]=wrap('sock',[BODY],[(KN[s]+d*.115*u,-d),(V((0,0,0)),V((-X,0,0)))],voxel=.006,smooth=6,gap=.0022,mat=MT['white'],keep=lambda c,X=X,s=s:c.x*X>0 and .088*u<c.z<KN[s].z and (c-AN[s]).length<.6)      # (what is inside the shoe is left out)
        WEAR['glove'+s]=wrap('glove',[BODY],[(J[s+'Hand']-e*.045*u,-e)],voxel=.0032,smooth=4,gap=.0020,mat=MT['black'],keep=lambda c,s=s,e=e:(c-J[s+'Hand']).dot(e)>-.05*u and (c-J[s+'Hand']).length<.27*u)
    helmet();cleats(AN)
def tube(name,P,r,mat,closed=False,flat=1.):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=3;c.use_fill_caps=True;s=c.splines.new('NURBS');s.points.add(len(P)-1)
    for a,b in zip(s.points,P): a.co=(*b,1)
    s.use_endpoint_u=not closed;s.use_cyclic_u=closed;s.order_u=4;s.resolution_u=6;o=bpy.data.objects.new(name,c);col.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o=bpy.context.object;o.select_set(False);o.data.materials.append(mat);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));return o
def helmet():
    hw=W0[:,I('Head')]>.9;h=BP[hw];x=np.abs(h[:,0]);sk=h[h[:,2]>h[:,2].max()-.13*u];top=h[:,2].max();fr=sk[:,1].min();bk=sk[:,1].max();c=V((0,(fr+bk)/2+.004,top-.098));w=np.percentile(np.abs(sk[:,0]),99.5);R=V((w+.034,(bk-fr)/2+.032,.098+.030))
    nu,nv=96,64;P=[];F=[];keep={}
    def pt(a,b,g=0):      # a round him (0 = front), b from the crown (0) down to under the ears; the back of the shell comes down over the neck
        x,y,z=math.sin(a)*math.sin(b),-math.cos(a)*math.sin(b),math.cos(b);k=1.0-.05*max(0,-z);e=lambda q,n:math.copysign(abs(q)**n,q);bz=1.16 if z<0 else 1;k+=.030*sm(abs(x)*R.x,.044,.034)*sm(z,.34,.62)*(g==0);return c+V((e(x,.92)*(R.x-g)*k,e(y,.95)*(R.y-g)*(1.03 if y>0 else 1),e(z,.94)*(R.z-g)*bz))
    def edge(a):      # how far down the shell goes, all the way round
        a=abs(math.atan2(math.sin(a),math.cos(a)));brow=1.30;ear=2.40;nape=2.20
        return brow+(ear-brow)*sm(a,.70,.94) if a<.94 else ear+(nape-ear)*sm(a,1.7,2.6)
    def shell(g,name,mat,trim=0.):
        P=[pt(2*math.pi*i/nu,1e-3+(edge(2*math.pi*i/nu)-trim)*j/nv,g) for j in range(nv+1) for i in range(nu)];F=[[j*nu+i,(j+1)*nu+i,(j+1)*nu+(i+1)%nu,j*nu+(i+1)%nu] for j in range(nv) for i in range(nu)];return obj(name,P,F,mat)
    o=shell(0,'helmet',MT['shell']);b=bmesh.new();b.from_mesh(o.data);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free();apply(o,'SOLIDIFY',thickness=.0055,offset=-1);apply(o,'BEVEL',width=.0016,segments=2,limit_method='ANGLE',angle_limit=.9);WEAR['helmet']=o
    pd=shell(.0075,'padding',MT['pad'],.035);apply(pd,'SOLIDIFY',thickness=.012,offset=-1);WEAR['padding']=pd
    HOLES=[(1.62,-.050,.010,.012),(.42,.088,.006,.016),(2.55,.070,.007,.016),(2.35,.020,.007,.018)]
    # the face mask: round steel bars that follow one curve in front of the face, held at the temples
    BB=np.linspace(.6,2.7,240)
    def on(a,z,out=0.):      # the place on the shell this far round and at this height, or that much off it
        P=[pt(a,b) for b in BB];p=min(P,key=lambda q:abs(q.z-c.z-z));n=V(((p.x-c.x)/R.x,(p.y-c.y)/R.y,0)).normalized();return p+n*out
    def bar(z,a0,out,n=19): return [on(a,z,.003+out*sm(a0-abs(a),0,.62)) for a in np.linspace(-a0,a0,n)]
    M=[bar(-.022,1.10,.028),bar(-.054,1.16,.034),bar(-.090,1.12,.036),bar(-.122,.90,.030)];q=.036/R.x
    M+=[[on(X*q,z,.003+o_) for z,o_ in((-.020,.028),(-.054,.034),(-.090,.036),(-.123,.030))] for X in(-1,1)]
    M+=[[on(X*a,z,.004) for a,z in((1.10,-.022),(1.16,-.054),(1.12,-.090),(1.02,-.110),(.90,-.122))] for X in(-1,1)]
    T=[tube('bar%d'%i,p,.0046,MT['steel']) for i,p in enumerate(M)]
    for t in T: t.select_set(True)
    bpy.context.view_layer.objects.active=T[0];bpy.ops.object.join();T[0].name='mask';T[0].select_set(False);WEAR['mask']=T[0]
    L=[]      # ear holes and vents, dark, let into the shell
    for X in(-1,1):
        for a,z,w_,h_ in HOLES: b=ball('hole',on(X*a,z,-.0012),(w_,w_,h_));b.data.materials.append(MT['pad']);L.append(b)
    for b in L: b.select_set(True)
    WEAR['padding'].select_set(True);bpy.context.view_layer.objects.active=WEAR['padding'];bpy.ops.object.join();WEAR['padding'].select_set(False)
    # the chin strap: a cup on the chin and two straps a side up to the shell
    ch=h[(np.abs(h[:,0])<.02)&(h[:,2]<top-.200)&(h[:,2]>top-.235)];ch=V(ch[np.argmin(ch[:,1])]);cup=ball('strap',ch+V((0,.012,-.004)),(.031,.024,.021));cup.data.materials.append(MT['white']);S=[cup]
    for X in(-1,1):
        for z,a in((-.074,1.24),(-.112,1.42)): e=on(X*a,z,.002);m=(ch+e)/2+V((X*.016,-.002,-.005));S.append(tube('st',[ch+V((X*.024,.006,-.002)),m,e],.0042,MT['white']));b=ball('snap',e,(.0065,.0065,.0065));b.data.materials.append(MT['steel']);S.append(b)
    for t in S: t.select_set(True)
    bpy.context.view_layer.objects.active=cup;bpy.ops.object.join();cup.select_set(False);WEAR['strap']=cup
def collar(z,gap,mat='shoe',X=1,s_='Left'):
    c=J[s_+'Foot'];o=wrap('collar',[BODY],[(V((0,0,z)),V((.02,.10 if z<.13*u else .02,1)).normalized()),(V((0,0,.030*u)),V((.013,.017,-1)).normalized())],voxel=.006,smooth=14,gap=gap,mat=MT[mat],keep=lambda q:q.x*X>0 and q.z<z+.03 and q.z>.022*u and (V((q.x,q.y,0))-V((c.x,c.y,0))).length<.085*u+.35*max(0,.10*u-q.z));put(o,hemline(o,pts(o)));apply(o,'SOLIDIFY',thickness=.0035,offset=0);return o
def cleats(AN,mat='shoe',sole='white',studs=True,high=0.,top=.108,thick=.012,grow=.0065):
    # drawn section by section from the heel to the toe, to the length and width of his own foot
    for s,X in(('Left',1),('Right',-1)):
        a=AN[s];F=BP[(BP[:,0]*X>0)&(BP[:,2]<a.z*.75)];f=V((*np.array(J[s+'ToeBase']-a)[:2],0)).normalized();g=V((-f.y,f.x,0));o0=V((a.x,a.y,0));l=np.array([(V(p)-o0).dot(f) for p in F]);w=np.array([(V(p)-o0).dot(g) for p in F]);l0,l1=l.min()-.010,l.max()+.014;L=l1-l0;n=36;m=28;P=[];FC=[]
        ws=[(np.percentile(w[(l>l0+L*t-.02)&(l<l0+L*t+.02)],1),np.percentile(w[(l>l0+L*t-.02)&(l<l0+L*t+.02)],99)) if ((l>l0+L*t-.02)&(l<l0+L*t+.02)).sum()>3 else None for t in np.linspace(.03,.95,n)];ws=[x or (-.03,.03) for x in ws];ws=lap(np.array(ws),np.array([[i,i+1] for i in range(n-1)]),4,.5)
        T=np.linspace(0,1,n+2);zt=lambda t:float(np.interp(t,[0,.04,.14,.26,.36,.50,.68,.86,.96,1],[.040,.088,.108,.106,.100,.080,.060,.048,.036,.020]))*u+high*sm(t,.42,.24);zb=thick
        for i,t in enumerate(T):
            a0,a1=ws[min(n-1,max(0,i-1))];r=1. if 0<i<n+1 else .0;e=(1-max(0,(.10-t)/.10)**2.2)**.5 if t<.10 else (1-max(0,(t-.80)/.205)**2.4)**.5;c=(a0+a1)/2;hw=((a1-a0)/2+grow)*max(.05,e);x=o0+f*(l0+L*t);h=zt(t)*max(.25,e**.6)-zb
            for k in range(m): q=2*math.pi*k/m;co,si=math.cos(q),math.sin(q);y=c+hw*math.copysign(abs(co)**.80,co)*(1-.30*max(0,si)**1.5*(1 if t>.40 else .75));z=zb+h*(max(0,si)**.90) if si>0 else zb*(1-abs(si)**.35);P.append(x+g*y+V((0,0,z)))
        for i in range(n+1):
            for k in range(m): FC.append([i*m+k,i*m+(k+1)%m,(i+1)*m+(k+1)%m,(i+1)*m+k])
        FC+=[list(range(m))[::-1],[(n+1)*m+k for k in range(m)]];t_=obj('shoe'+s,P,FC,MT[mat]);b=bmesh.new();b.from_mesh(t_.data);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(t_.data);b.free();t_.data.materials.append(MT[sole])
        for q in t_.data.polygons: q.material_index=1 if np.mean([t_.data.vertices[i].co.z for i in q.vertices])<.0145 else 0
        ST=[];lace=[]
        for fy,xs in((.10,(-.45,.45)),(.24,(-.5,.5)),(.60,(-.62,.62)),(.72,(-.7,0,.7)),(.86,(-.55,.55))):
            a0,a1=ws[int(fy*(n-1))]
            for dx in xs: b=ball('stud',o0+f*(l0+L*fy)+g*((a0+a1)/2+dx*(a1-a0)/2)+V((0,0,-.004)),(.0062,.0062,.0095));b.data.materials.append(MT[sole]);ST.append(b)
        if studs:
            for t in np.linspace(.40,.62,6): a0,a1=ws[int(t*(n-1))];c=(a0+a1)/2;x=o0+f*(l0+L*t);z=zt(t);ST.append(tube('lace',[x+g*(c-.021)+V((0,0,z-.006)),x+g*c+V((0,0,z+.0022)),x+g*(c+.021)+V((0,0,z-.006))],.0022,MT['white']))
        if not studs:
            for b in ST: bpy.data.objects.remove(b)
            ST=[]
        ST.append(collar(top*u,.0062 if top<.15 else .0075,mat,X,s))
        for b in ST: b.select_set(True)
        t_.select_set(True);bpy.context.view_layer.objects.active=t_;bpy.ops.object.join();t_.select_set(False);WEAR['shoe'+s]=t_
# ================================================================== the other sports
SIMS=[];RIG={'helmet':'Head','padding':'Head','mask':'Head','strap':'Head','cap':'Head','visor':'Head','shoeLeft':'LeftFoot','shoeRight':'RightFoot','bladeLeft':'LeftFoot','bladeRight':'RightFoot'};FLAGS={}
SD=(('Left',1),('Right',-1));hipz=J['LeftUpLeg'].z;knz=J['LeftLeg'].z;waist=J['Hips'].z+.075*u;shz=J['LeftArm'].z
def limb(P,a,b): d=(b-a);L=d.length;d=d/L;t=(P-a).dot(d);return t,(P-a-d*t),d,L
def let_out(o,fn,k=10,gap=.003,legs=False):      # cloth that hangs away from him: fn(place, the way out) in metres
    h=bump(o,fn);E=edges(o);w=np.ones(len(h));w[np.unique(border(o))]=.2;P=lap(pts(o),E,k,.55,w)
    if legs: X=np.sign(P[:,0]);m=P[:,2]<hipz-.085*u;P[m,0]=X[m]*np.maximum(np.abs(P[m,0]),.005)
    put(o,clear(P,TREE,np.full(len(P),gap)))
def sleevecut(s,X,t,tilt=.12):      # cut across the upper arm (t up to its length) or the forearm (beyond it)
    a,b,c=J[s+'Arm'],J[s+'ForeArm'],J[s+'Hand'];L=(b-a).length
    p,d=(a+(b-a).normalized()*t,(b-a).normalized()) if t<L else (b+(c-b).normalized()*(t-L),(c-b).normalized())
    n=(d+V((-X*tilt,0,0))).normalized();lo=L*.4 if t<L else L
    return (p,n,lambda q,p=p,d=d,X=X:q.x*X>.13*u and q.z>J['Hips'].z-.25*u and (q-p-d*(q-p).dot(d)).length<.14*u and (q-p).dot(d)>-.10*u)
def letdown(o,z0,z1):
    b=bmesh.new();b.from_mesh(o.data);E=[e for e in b.edges if e.is_boundary and max(v.co.z for v in e.verts)<z0+.03 and all(abs(v.co.x)<.30*u for v in e.verts)];n=max(2,round((z0-z1)/.008))
    for v in {v for e in E for v in e.verts}: v.co.z=z0
    for i in range(n):
        r=bmesh.ops.extrude_edge_only(b,edges=E);vs=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)];E=[e for e in r['geom'] if isinstance(e,bmesh.types.BMEdge)]
        for v in vs: v.co.z-=(z0-z1)/n
    bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free();o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));E=edges(o);w=np.ones(len(pts(o)));w[np.unique(border(o))]=0;put(o,lap(pts(o),E,14,.55,w))
def jersey(sleeve,hem,loose,neckdrop=.0,smooth=30,mat='jersey',tank=False,sim=True,long=1.05,wide=1.03,bend=.08,pads=None,tucked=True):
    neck=J['Neck'];end=hem;hem=max(hem,hipz-.030*u);cut=[(V((0,0,hem)),V((0,0,-1)),lambda c:abs(c.x)<.27*u),(neck+V((0,-.02*u,-(.002+neckdrop)*u)),V((0,-.50-neckdrop*6,1)).normalized(),lambda c:abs(c.x)<.115*u and c.z>shz-.10*u)]
    for s_,X in SD: cut.append((V((X*.153*u,0,shz)),V((X,0,.10)).normalized(),lambda c,X=X:c.x*X>0 and c.z>shz-.215*u) if tank else sleevecut(s_,X,sleeve))
    # (a hand hanging below the hem is not part of it)
    o=WEAR['shirt']=wrap('shirt',[BODY],cut,smooth=smooth,gap=.004,mat=MT[mat]);let_out(o,loose)
    if end<hem-.001: letdown(o,hem,end);put(o,clear(pts(o),tree_of(BODY,WEAR['pants']),np.full(len(pts(o)),.004)))
    if pads: bump(o,pads);E=edges(o);w=np.ones(len(pts(o)));w[np.unique(border(o))]=.2;put(o,lap(pts(o),E,8,.5,w))
    if sim: SIMS.append(lambda:drape('shirt',wide,long,bend,.16,(lambda P:np.maximum(np.clip((hem+.016-P[:,2])/.008,0,1) if tucked else 0*P[:,0],.85*np.clip((P[:,2]-shz+.025*u)/(.035*u),0,1)*(np.abs(P[:,0])<.20*u))),colliders(None if tucked else 'pants',pads and 'shirt'),hempin=.10))
    return o
def under(o,d): o.data.update();N=np.array([v.normal[:] for v in o.data.vertices]);P=pts(o)-N*d;return P,tris(o),weigh(o.name.split('.')[0],o,P)
def colliders(*names):
    k=(BP[:,2]>.10*u)&(BP[:,2]<J['Neck'].z+.05);L=[(BP,BT[k[BT].all(1)],W0)]
    for n in names:
        if n and n in WEAR: L.append(under(WEAR[n],.001 if n!='shirt' else .010))
    return [L[-1]] if names and names[-1]=='shirt' else L
def hangs(o,top,hem):      # below the widest part of the seat and thigh, cloth falls straight or outward, never back in toward the leg
    P=pts(o)
    for s_,X in SD:
        a,b=J[s_+'UpLeg'],J[s_+'Leg'];m=np.nonzero((P[:,0]*X>0)&(P[:,2]<hipz+.02*u))[0];Q=P[m];t=np.clip((a.z-Q[:,2])/(a.z-b.z),0,1.2)[:,None];ax=np.array(a[:])+(np.array(b[:])-np.array(a[:]))*t;D=Q-ax;D[:,2]=0;r=np.linalg.norm(D,axis=1);an=((np.arctan2(D[:,0]*X,-D[:,1])/(2*math.pi)*36)%36).astype(int);z=Q[:,2]
        for k in range(36):
            j=np.nonzero(an==k)[0]
            if len(j)<3: continue
            o_=j[np.argsort(-z[j])];mx=np.maximum.accumulate(r[o_]);inner=math.sin((k+.5)/36*2*math.pi)<-.35;r[o_]=np.where(inner,r[o_],r[o_]+(mx-r[o_])*.9)
        P[m]=ax+D/np.maximum(np.linalg.norm(D,axis=1),1e-6)[:,None]*r[:,None];P[m,2]=z
    w=np.ones(len(P));w[np.unique(border(o))]=.3;put(o,lap(P,edges(o),10,.5,w));P=pts(o);k=P[:,2]<hipz-.085*u;P[k,0]=np.sign(P[k,0])*np.maximum(np.abs(P[k,0]),.005);put(o,clear(P,TREE,np.full(len(P),.004)))
def shorts(top,hem,a,b,mat='white',sim=True,long=1.03,bend=.10,legs=None):      # a: how far off him at the hip, b: at the hem
    cut=[(V((0,0,top)),V((0,0,1)),lambda c:abs(c.x)<.27*u)]
    for s_,X in SD: d=(J[s_+'Foot']-J[s_+'Leg']).normalized();cut.append((J[s_+'Leg']+V((0,0,hem-knz)),(d*.5+V((0,0,-1))).normalized(),lambda c,X=X:c.x*X>0 and c.z<hipz-.03 and abs(c.x)<.40*u))
    o=WEAR['pants']=wrap('pants',[BODY],cut,smooth=44,gap=.004,mat=MT[mat],keep=lambda c:abs(c.x)<.42*u)
    def fn(P,N):
        X=1 if P.x>0 else -1;t=min(1,max(0,(hipz+.05*u-P.z)/(hipz+.05*u-hem)));inner=.40 if N.x*X<-.2 else 1;return (.003+a*sm(P.z,top-.01,top-.10)*(1-t)+b*t)*inner
    let_out(o,fn,14,legs=True);FLAGS['shorts']=1;hangs(o,top,hem)
    if sim: SIMS.append(lambda:drape('pants',1.0,long,bend,.17,lambda P:np.clip((P[:,2]-top+.05)/.012,0,1),colliders(),hempin=.45))
    return o
def trousers(top,a,b,hem=.085,mat='white',long=1.03):
    cut=[(V((0,0,top)),V((0,0,1)),lambda c:abs(c.x)<.27*u)]
    for s_,X in SD: cut.append((V((0,0,hem*u)),V((0,0,-1)),lambda c,X=X:c.x*X>0 and c.z<hipz-.2))
    o=WEAR['pants']=wrap('pants',[BODY],cut,smooth=44,gap=.0035,mat=MT[mat],keep=lambda c:abs(c.x)<.42*u)
    def fn(P,N): X=1 if P.x>0 else -1;t=min(1,max(0,(hipz-P.z)/(hipz-.1)));return (.003+a*sm(P.z,top-.02,top-.14)*(1-t)+b*t)*(.55 if N.x*X<-.2 and P.z>knz else 1)
    let_out(o,fn,12,legs=True);SIMS.append(lambda:drape('pants',1.0,long,.16,.20,lambda P:np.maximum(np.clip((P[:,2]-top+.05)/.012,0,1),.0),colliders(),hempin=.25));return o
def belt(z0,z1,out,mat='black',lift=.010): p=WEAR['pants'];top=pts(p)[:,2].max();t=WEAR['belt']=band(p,z0,z1,out,MT[mat]);x=pts(t);x[:,2]+=lift*np.clip((x[:,2]-top+.014)/.010,0,1);put(t,x)
def socks(z,gap,mat='white',shin=None,smooth=6):
    for s_,X in SD:
        o=WEAR['sock'+s_]=wrap('sock',[BODY],[(V((0,0,z)),V((.021,.033,1)).normalized()),(V((0,0,0)),V((-X,0,0)))],voxel=.006,smooth=smooth,gap=gap,mat=MT[mat],keep=lambda c,X=X,s_=s_:c.x*X>0 and .088*u<c.z<z+.012 and (c-J[s_+'Foot']).length<.75)
        if shin: d,f,g=frame(J[s_+'Leg'],J[s_+'Foot']);bump(o,lambda P,N:shin((P-J[s_+'Leg']).dot(d)/(J[s_+'Foot']-J[s_+'Leg']).length,math.atan2(abs((P-J[s_+'Leg']).dot(g)),(P-J[s_+'Leg']).dot(f))));put(o,lap(pts(o),edges(o),5,.5))
def gloves(t,gap,mat='black',smooth=4,fn=None,voxel=.0035):
    for s_,X in SD:
        h=J[s_+'Hand'];e=(h-J[s_+'ForeArm']).normalized();o=WEAR['glove'+s_]=wrap('glove',[BODY],[(h-e*t*u,-e)],voxel=voxel,smooth=smooth,gap=gap,mat=MT[mat],keep=lambda c,h=h,e=e:(c-h).dot(e)>-(t+.005)*u and (c-h).length<.27*u)
        if fn: d,b,a=hand(s_);bump(o,lambda P,N:fn((P-h).dot(d)/u,N.dot(b)));put(o,lap(pts(o),edges(o),3,.5))
def hand(s_):      # along the hand, out of its back, toward the thumb
    h=J[s_+'Hand'];d=((J[s_+'HandMiddle1']+J[s_+'HandRing1'])/2-h).normalized();t=J[s_+'HandIndex1']-J[s_+'HandPinky1'];t=(t-d*t.dot(d)).normalized();b=d.cross(t);b=b if b.dot(V((1 if s_=='Left' else -1,0,.4)))>0 else -b;return d,b,t
def blob(name,L,voxel,smooth,mat,cuts=()):      # soft things: balls (centre, radius) and rounded bars (from, to, radius, radius) grown together
    O=[]
    for q in L:
        if len(q)==4:
            a,b,r0,r1=q;n=max(2,int((b-a).length/(min(r0,r1)*.35)));O+=[ball('q',a.lerp(b,i/n),(r0+(r1-r0)*i/n,)*3) for i in range(n+1)]
        else: O.append(ball('q',q[0],q[1],q[2] if len(q)>2 else None))
    for o in O: o.select_set(True)
    bpy.context.view_layer.objects.active=O[0];bpy.ops.object.join();o=bpy.context.object;o.select_set(False);apply(o,'REMESH',mode='VOXEL',voxel_size=voxel);put(o,lap(pts(o),edges(o),smooth,.55))
    if cuts:
        b=bmesh.new();b.from_mesh(o.data)
        for c,d in cuts: bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=c,plane_no=d,clear_outer=True)
        b.to_mesh(o.data);b.free()
    o.name=name;o.data.materials.clear();o.data.materials.append(mat);o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons));return o
def join(name,L):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in L: o.select_set(True)
    bpy.context.view_layer.objects.active=L[0];bpy.ops.object.join();o=bpy.context.object;o.select_set(False);o.name=name;return o
def rot(x,y,z): return Matrix((x,y,z)).transposed().to_4x4()
def skull():
    hw=W0[:,I('Head')]>.9;h=BP[hw];top=h[:,2].max();sk=h[h[:,2]>top-.13*u];f,b=sk[:,1].min(),sk[:,1].max();return V((0,(f+b)/2+.004,top-.098)),np.percentile(np.abs(sk[:,0]),99.5),(b-f)/2,top,h
def dome(name,add,edge,mat,thick=.004,nu=96,nv=48,bz=1.10,power=(.95,.97,.97),g=0.):      # a shell round the skull, open below a line edge(a)
    c,w,d,top,h=skull();R=V((w+add[0],d+add[1],.098+add[2]));e=lambda q,n:math.copysign(abs(q)**n,q)
    def pt(a,b,g=0.): x,y,z=math.sin(a)*math.sin(b),-math.cos(a)*math.sin(b),math.cos(b);k=1-.05*max(0,-z);return c+V((e(x,power[0])*(R.x-g)*k,e(y,power[1])*(R.y-g),e(z,power[2])*(R.z-g)*(bz if z<0 else 1)))
    P=[pt(2*math.pi*i/nu,1e-3+edge(abs(math.atan2(math.sin(2*math.pi*i/nu),math.cos(2*math.pi*i/nu))))*j/nv,g) for j in range(nv+1) for i in range(nu)];F=[[j*nu+i,(j+1)*nu+i,(j+1)*nu+(i+1)%nu,j*nu+(i+1)%nu] for j in range(nv) for i in range(nu)];o=obj(name,P,F,mat);b=bmesh.new();b.from_mesh(o.data);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free()
    if thick: apply(o,'SOLIDIFY',thickness=thick,offset=-1)
    BB=np.linspace(.4,2.8,240)
    def on(a,z,out=0.): p=min((pt(a,b) for b in BB),key=lambda q:abs(q.z-c.z-z));n=V(((p.x-c.x)/R.x,(p.y-c.y)/R.y,0)).normalized();return p+n*out
    return o,pt,on,c,R
def brim(pt,edge,half,length,droop,mat,thick=.003):      # out of the front of a cap or a batting helmet: curved from side to side, a little down
    n,m=33,9;P=[]
    for j in range(m):
        for i in range(n): a=(i/(n-1)*2-1)*half;p=pt(a,edge(abs(a)));t=j/(m-1);q=(a/half);P.append(p+V((0,-length*t*(1-abs(q)**2.6)**.5,-droop*t*t-.016*t*q*q)))
    F=[[j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i] for j in range(m-1) for i in range(n-1)];o=obj('brim',P,F,mat);apply(o,'SOLIDIFY',thickness=thick,offset=0);return o
def chinpoint(): c,w,d,top,h=skull();q=h[(np.abs(h[:,0])<.02)&(h[:,2]<top-.200)&(h[:,2]>top-.235)];return V(q[np.argmin(q[:,1])])
def shaft(t,a,b): return sm(t,a-.02,a+.02)*sm(t,b+.02,b-.02)
def drop(o):      # a hockey jersey over its pads: from the fullest part of the chest it falls straight to the hem; the sleeves hang from the elbow pads, with long folds
    P=pts(o);c=P[np.abs(P[:,0])<.17*u][:,1].mean();m=np.nonzero((np.abs(P[:,0])<.21*u)&(P[:,2]<shz-.09*u))[0];Q=P[m];y=c;D=np.stack([Q[:,0],Q[:,1]-y],1);r=np.linalg.norm(D,axis=1);an=(np.arctan2(D[:,1],D[:,0])/(2*math.pi)*48%48).astype(int)
    for k in range(48):
        j=np.nonzero(an==k)[0]
        if len(j)<3: continue
        i=j[np.argsort(-Q[j,2])];r[i]=r[i]+(np.maximum.accumulate(r[i])-r[i])*.85
    a=np.arctan2(D[:,1],D[:,0]);low=np.clip((shz-.16*u-Q[:,2])/(.30*u),0,1);r=r+low*u*(.0050*np.sin(a*7+.6)+.0035*np.sin(a*11+2.1+Q[:,2]*9));P[m,0]=D[:,0]/np.linalg.norm(D,axis=1)*r;P[m,1]=y+D[:,1]/np.linalg.norm(D,axis=1)*r
    w=np.ones(len(P));w[np.unique(border(o))]=.3;P=lap(P,edges(o),6,.5,w)
    for s_,X in SD:      # folds across the forearm where the sleeve is longer than the arm
        a,b=J[s_+'ForeArm'],J[s_+'Hand'];d=b-a;L=d.length;d=d/L
        for i in np.nonzero(P[:,0]*X>.20*u)[0]:
            q=V(P[i])-a;t=q.dot(d)/L
            if -.35<t<.95: v=(q-d*q.dot(d));n=v.normalized();ph=math.atan2(n.y,n.z);P[i]+=np.array(n)*u*.0036*math.sin(t*34+1.3*math.sin(ph))*sm(t,-.35,-.1)*sm(t,.95,.75)
    put(o,clear(P,tree_of(BODY,WEAR['pants']),np.full(len(P),.004)))
def basketball():
    top=waist+.030*u
    shorts(top,knz+.040*u,.016*u,.058*u,long=1.005,bend=.30);belt(top-.042*u,top-.003*u,.005,'jersey')
    jersey(None,waist,lambda P,N:(.004+.020*sm(P.z,shz-.08*u,waist+.09*u)*sm(P.z,waist+.005,waist+.07*u))*u,neckdrop=.030,tank=True,long=1.06,wide=1.05,bend=.06)
    socks(J['LeftFoot'].z+.135*u,.0030);cleats({s_:J[s_+'Foot'] for s_,_ in SD},studs=False,high=.008*u,thick=.020,grow=.0095,top=.128)
def soccer():
    shorts(waist+.02*u,knz+.100*u,.012*u,.050*u,long=1.005,bend=.25);FLAGS['bare']=1
    jersey(.205*u,hipz-.045*u,lambda P,N:(.004+.024*sm(P.z,shz-.10*u,hipz+.02*u)+(.013*sm(abs(P.x),.17*u,.26*u)))*u,neckdrop=.012,long=1.03,wide=1.05,bend=.05,tucked=False)
    socks(knz-.045*u,.0030,shin=lambda t,a:.006*shaft(t,.22,.78)*sm(a,1.0,.6));cleats({s_:J[s_+'Foot'] for s_,_ in SD})
    # a goalkeeper's long sleeves and gloves
    for s_,X in SD: a,b,c=sleevecut(s_,X,(J[s_+'ForeArm']-J[s_+'Arm']).length+(J[s_+'Hand']-J[s_+'ForeArm']).length-.012*u,0);d=(J[s_+'ForeArm']-J[s_+'Arm']).normalized();WEAR['sleeve'+s_]=wrap('sleeve',[BODY],[(a,b,lambda q,X=X:q.x*X>.2*u),(J[s_+'Arm']+d*.13*u,-d,lambda q:True)],smooth=10,gap=.004,mat=MT['jersey'],keep=lambda q,X=X:q.x*X>.17*u and q.z>J['Hips'].z-.2*u)
    gloves(.055,.0075,smooth=8,fn=lambda t,b:.005*max(0,-b)*sm(t,.02,.05))
def baseball():
    top=waist+.022*u;trousers(top,.012*u,.020*u);belt(top-.036*u,top-.004*u,.0055)
    jersey(.262*u,waist,lambda P,N:(.004+.014*sm(P.z,shz-.08*u,waist+.09*u)*sm(P.z,waist+.005,waist+.06*u)+.017*sm(abs(P.x),.17*u,.27*u))*u,neckdrop=.008,long=1.07,wide=1.05,bend=.08)
    socks(knz-.12*u,.0030);cleats({s_:J[s_+'Foot'] for s_,_ in SD})
    # batting helmet: brim, a flap over the ear that faces the pitcher (both, so he may bat either way), vents
    e=lambda a:1.34 if a<.95 else 1.34+(2.18-1.34)*sm(a,.98,1.20) if a<1.9 else 2.18+(1.86-2.18)*sm(a,1.95,2.25);o,pt,on,c,R=dome('helmet',(.022,.022,.020),e,MT['shell'],.005);b=brim(pt,e,.92,.062,.010,MT['shell'],.005);L=[o,b];WEAR['helmet']=join('helmet',L)
    # cap: six panels, a button, a curved brim
    e=lambda a:1.50+.10*sm(a,.6,2.2);o,pt,on,c,R=dome('cap',(.009,.010,.024),e,MT['jersey'],.0025,power=(1.,1.,.92));WEAR['cap']=join('cap',[o,brim(pt,e,.86,.072,.012,MT['jersey'],.003),ball('button',c+V((0,0,R.z+.001)),(.007,.007,.004))])
    # a fielder's glove on the left hand: four stalls and a thumb of thick leather, a deep pocket, a laced web, the heel
    d,b,t=hand('Left');h=J['LeftHand'];at=lambda x,y,z:h+(d*x+t*y-b*z)*u;L=[]
    for k,(y,x) in enumerate(((.040,.235),(.012,.250),(-.017,.246),(-.046,.225))): a=at(.075,y*.95,.012);m=at(x*.72,y*1.35,.014);z=at(x,y*1.45,.052);L+=[(a,m,.0215*u,.0195*u),(m,z,.0195*u,.0150*u)]
    L+=[(at(.020,.040,.014),at(.095,.098,.022),.026*u,.021*u),(at(.095,.098,.022),at(.165,.118,.056),.021*u,.015*u),(at(.012,.030,.018),at(.030,-.052,.018),.027*u,.027*u),(at(.030,-.052,.018),at(.110,-.066,.016),.026*u,.021*u),(at(.055,.020,.006),at(.060,-.035,.006),.030*u,.030*u)]
    m=blob('mitt',L,.0045,7,MT['black']);W_=[tube('w',[at(.125+.030*i,.050+.004*i,.030+.010*i),at(.125+.022*i,.082,.040+.010*i),at(.110+.024*i,.108+.003*i,.034+.008*i)],.0042*u,MT['black']) for i in range(4)]+[tube('w',[at(.115,.062+.016*i,.030),at(.165,.064+.018*i,.046),at(.210,.060+.020*i,.062)],.0042*u,MT['black']) for i in range(3)]
    WEAR['mitt']=join('mitt',[m]+W_);RIG['mitt']='LeftHand'
def hockey(goalie=False):
    top=waist+.05*u;k=1.35 if goalie else 1
    shorts(top,knz+.035*u,.021*u*k,.040*u*k,sim=False)
    def thigh(P,N): X=1 if P.x>0 else -1;s_='Left' if X>0 else 'Right';t,r,d,L=limb(P,J[s_+'UpLeg'],J[s_+'Leg']);return .008*u*shaft(t/L,.12,.70)*max(0,N.x*X*.6+max(0,-N.y)*.6)
    bump(WEAR['pants'],thigh);put(WEAR['pants'],lap(pts(WEAR['pants']),edges(WEAR['pants']),5,.5))
    def pads(P,N):
        X=1 if P.x>0 else -1;s_='Left' if X>0 else 'Right';x=abs(P.x)/u;z=(P.z-shz)/u;t,r,d,L=limb(P,J[s_+'Arm'],J[s_+'ForeArm']);t/=u;cap=sm(x,.070,.130)*sm(t,.150,.090)*sm(z,-.10,-.03)*(.5+.5*sm(N.z,-.45,.25));plate=sm(x,.19,.15)*sm(z,-.34,-.18)*sm(z,.045,0)*sm(abs(N.y),.2,.6)
        e=(P-J[s_+'ForeArm']).length/u;return (.026*k*cap+.013*k*plate*(1-cap)+.012*math.exp(-(e/.07)**2))*u
    aL=(J['LeftForeArm']-J['LeftArm']).length+(J['LeftHand']-J['LeftForeArm']).length
    jersey(aL-.045*u,hipz-(.115 if not goalie else .100)*u,lambda P,N:(.010+(.045 if goalie else .034)*sm(P.z,shz-.05*u,hipz+.05*u)+.022*sm(abs(P.x),.17*u,.28*u))*u,neckdrop=.0,pads=pads,tucked=False,sim=False);drop(WEAR['shirt'])
    socks(knz+.085*u,.0045,smooth=12,shin=lambda t,a:(.024*shaft(t,-.10,.82)*sm(a,1.45,.7)+.007*math.exp(-(t/.12)**2)*sm(a,1.4,.8))*u)
    gloves(.070,.0085,smooth=10,fn=lambda t,b:(.013*max(0,b)*sm(t,-.05,.0)*(.55+.45*abs(math.cos(t*math.pi/.030)))+.008*sm(t,.0,-.05))*u)
    cleats({s_:J[s_+'Foot'] for s_,_ in SD},studs=False,high=.006*u,grow=.009,top=.205)
    for s_,X in SD:      # runner: holder and steel, under the boot, as long as the foot
        P=pts(WEAR['shoe'+s_]);z0=P[:,2].min();q=P[P[:,2]<z0+.02];y0,y1=q[:,1].min(),q[:,1].max();fx=lambda y:np.median(q[np.abs(q[:,1]-y)<.02][:,0]);n=25;V_=[];F=[]
        for i in range(n):
            t=i/(n-1);y=y0+.012+(y1-y0-.030)*t;x=fx(y);low=z0-.047+.012*max(0,abs(t-.5)*2-.75)**1.5*4;hold=.004+.006*(1 if t<.30 or t>.70 else .25)
            for zz,w in((low,.0016),(z0-.030,.0018),(z0-.026,hold),(z0+.006,hold*1.8)): V_+=[(x-w,y,zz),(x+w,y,zz)]
        for i in range(n-1):
            for k_ in range(3): a=i*8+k_*2;F+=[[a,a+2,a+10,a+8],[a+1,a+9,a+11,a+3]]
            a=i*8;F+=[[a,a+8,a+9,a+1]]
        for i in(0,n-1): F+=[[i*8+k_*2+j for j in((0,1,3,2) if i==0 else (0,2,3,1))] for k_ in range(3)]
        WEAR['blade'+s_]=obj('blade',V_,F,MT['steel'])
    ch=chinpoint()
    if not goalie:
        e=lambda a:1.36+(1.95-1.36)*sm(a,.98,1.25) if a<1.75 else 1.95+(2.10-1.95)*sm(a,1.8,2.4);o,pt,on,c,R=dome('helmet',(.026,.026,.022),e,MT['shell'],.006,power=(.90,.93,.93));RB=[]      # ridges and vents, as on the real ones
        for X in(-1,1): RB+=[tube('r',[on(X*a,z,.0006) for a,z in((.35,.070),(.9,.078),(1.7,.074),(2.5,.060))],.0045,MT['shell']),tube('r',[on(X*a,z,.0004) for a,z in((.75,.030),(1.3,.036),(2.0,.030))],.0040,MT['shell'])]
        WEAR['helmet']=join('helmet',[o]+RB);H_=[]
        for X in(-1,1): H_+=[ball('v',on(X*a,z,-.0008),(.0055,.013,.005)) for a,z in((1.1,.056),(1.55,.056),(2.0,.052))]+[ball('v',on(X*1.52,-.040,-.001),(.004,.015,.017))]
        WEAR['padding']=join('padding',H_);n,m=33,10;P=[on((i/(n-1)*2-1)*1.18,.020-.088*j/(m-1)*(1-.18*abs(i/(n-1)*2-1)**3),.012*(1-abs(i/(n-1)*2-1)**4)+.004) for j in range(m) for i in range(n)];WEAR['visor']=obj('visor',P,[[j*n+i,(j+1)*n+i,(j+1)*n+i+1,j*n+i+1] for j in range(m-1) for i in range(n-1)],MT['steel'])
        WEAR['strap']=join('strap',[tube('st',[on(X*1.40,-.062,-.003),(ch+on(X*1.40,-.062))/2+V((X*.004,-.001,-.010)),ch+V((X*.004,.016,-.026))],.0032,MT['black']) for X in(-1,1)])
    else:
        e=lambda a:2.62+(2.30-2.62)*sm(a,1.2,1.9);o,pt,on,c,R=dome('helmet',(.030,.036,.026),e,MT['shell'],.006,nu=128,nv=80,bz=1.32,power=(.93,.93,.95));b=bmesh.new();b.from_mesh(o.data)      # the opening in front of the face, with a cage in it
        bmesh.ops.delete(b,geom=[f for f in b.faces if (lambda q:q.y<c.y and (abs(q.x)/.070)**3+(abs(q.z-c.z+.058)/.052)**3<1)(f.calc_center_median())],context='FACES');b.to_mesh(o.data);b.free();WEAR['helmet']=o
        g=lambda x,z:on(math.asin(max(-1,min(1,x/R.x))),z,.006)
        WEAR['mask']=join('mask',[tube('b',[g(x,z) for x in np.linspace(-.074,.074,15)],.0028,MT['steel']) for z in(-.022,-.044,-.066,-.088)]+[tube('b',[g(x,z) for z in np.linspace(-.004,-.112,11)],.0028,MT['steel']) for x in(-.050,-.026,0,.026,.050)])
        for s_,X in SD:      # leg pads: a face board with rolls on both sides, a knee break, from the skate's toe to the middle of the thigh
            a,b_=J[s_+'Leg'],J[s_+'Foot'];d,f,g_=frame(a,b_);L=(b_-a).length;at=lambda t,x,y:a+d*(t*L)+g_*x*u+f*y*u;Q=[]
            for i in range(54): t=-.42+1.44*i/53;w=.118 if t<.9 else .118-.12*(t-.9);y=.105+.022*max(0,-t)*1.4-.03*max(0,t-.75);Q+=[(at(t,x,y),(.040*u,.030*u,.026*u),rot(g_,f,d)) for x in np.linspace(-w+.03,w-.03,11)]
            Q+=[(at(-.40,x,.135),at(.95,x,.112),.026*u,.024*u) for x in(-.122,.122)]+[(at(t,-.10,.148),at(t,.10,.148),.017*u,.017*u) for t in(-.30,-.19,-.08)]
            WEAR['pad'+s_]=blob('pad',Q,.009,5,MT['white']);RIG['pad'+s_]=s_+'Leg'
        d,b_,t=hand('Right');h=J['RightHand'];at=lambda x,y,z:h+(d*x+t*y+b_*z)*u;WEAR['blocker']=blob('blocker',[(at(x,y,.060+.0012*abs(x*100-5)**1.1*.6),(.030*u,.030*u,.018*u),rot(d,t,b_)) for x in np.linspace(-.13,.20,20) for y in np.linspace(-.075,.075,11)],.008,5,MT['white']);RIG['blocker']='RightHand'
        d,b_,t=hand('Left');h=J['LeftHand'];at=lambda x,y,z:h+(d*x+t*y-b_*z)*u;Q=[(at(.10+.105*math.cos(a),.015+.105*math.sin(a),.030+.030*abs(math.cos(a))),(.026*u,)*3) for a in np.linspace(0,2*math.pi,40)]+[(at(.10+r*math.cos(a),.015+r*math.sin(a),.004+.9*r*r),(.022*u,)*3) for r in(0,.03,.06,.085) for a in np.linspace(0,2*math.pi,14)]+[(at(-.10,-.045,.0),at(.02,-.05,.004),.034*u,.036*u),(at(-.10,.045,.0),at(.02,.05,.004),.034*u,.036*u),(at(-.10,0,-.03),at(.03,0,-.03),.030*u,.030*u)]
        WEAR['mitt']=blob('mitt',Q,.007,5,MT['black']);RIG['mitt']='LeftHand'
def goalie(): hockey(True)
def boxing():
    top=waist+.055*u;shorts(top,knz+.070*u,.016*u,.060*u,long=1.005,bend=.22);belt(top-.085*u,top-.003*u,.006,'jersey');FLAGS['fist']=1
    socks(J['LeftFoot'].z+.185*u,.0035);cleats({s_:J[s_+'Foot'] for s_,_ in SD},studs=False,thick=.010,grow=.006,top=.235)
    for s_,X in SD:      # ten-ounce gloves: a thick rounded pad over the fist, the thumb tied against it, a long cuff laced up the wrist
        d,b,t=hand(s_);h=J[s_+'Hand'];at=lambda x,y,z:h+(d*x+t*y+b*z)*u;R_=rot(d,t,b)
        WEAR['glove'+s_]=blob('glove',[(at(.092,-.004,.014),(.086*u,.068*u,.060*u),R_),(at(.128,-.004,-.004),(.062*u,.066*u,.060*u),R_),(at(.088,-.004,-.028),(.068*u,.060*u,.044*u),R_),(at(.030,.044,-.022),at(.112,.066,-.040),.030*u,.028*u),(at(-.025,0,0),at(.045,0,0),.045*u,.055*u)],.005,8,MT['shell']);RIG['glove'+s_]=s_+'Hand'
        e=(h-J[s_+'ForeArm']).normalized();o=blob('cuff',[(h-e*.105*u,h-e*.010*u,.0405*u,.0395*u)],.005,6,MT['white'],[(h-e*.110*u,-e),(h+e*.002*u,e)]);T=clear(pts(o),TREE,np.full(len(pts(o)),.004));put(o,T);WEAR['cuff'+s_]=o
def weigh(n,o,P=None):      # whom each piece follows
    P=pts(o) if P is None else P;W=lap(skinweights(P),edges(o),8,.5)
    for s_ in('Left','Right'):
        if n=='pants' and 'shorts' in FLAGS:
            for q in('Leg',): W[:,I(s_+'UpLeg')]+=W[:,I(s_+q)];W[:,I(s_+q)]=0
        if n=='shirt':
            for q in('UpLeg','UpLegUp','Leg'):
                if s_+q in NM: x=W[:,I(s_+q)]*.55;W[:,I(s_+q)]-=x;W[:,I('Hips')]+=x
            if SPORT not in('hockey','goalie'):
                for q in NM:
                    if q.startswith(s_+'Hand'): W[:,I(s_+'ForeArm')]+=W[:,I(q)];W[:,I(q)]=0
    return W
{'football':football,'basketball':basketball,'soccer':soccer,'baseball':baseball,'hockey':hockey,'goalie':goalie,'boxing':boxing}[SPORT]()
for n,o in WEAR.items(): print('  ',n,len(o.data.vertices),'points')
# ------------------------------------------------------------------ rest pose to standing, so he is judged as he will be seen. On the way the
# cloth is simulated: he lowers his arms and stands, the jersey and trousers slide, catch, bunch and pull, and stay where they come to rest
def part(t):      # the bones part of the way from the sculpt's stance (0) to standing (1): turns and places
    R=np.zeros((len(NM),3,3));O=np.zeros((len(NM),3));R1=Z['R'];pa=Z['par'];Jm=Z['J']
    for i in range(len(NM)):
        loc=(R1[pa[i]].T@R1[i]) if pa[i]>=0 else R1[i];l=np.array(Matrix.Identity(3).to_quaternion().slerp(Matrix(loc.tolist()).to_quaternion(),t).to_matrix());R[i]=R[pa[i]]@l if pa[i]>=0 else l;O[i]=O[pa[i]]+R[pa[i]]@(Jm[i]-Jm[pa[i]]) if pa[i]>=0 else Jm[i]
    return R,O-np.einsum('ijk,ik->ij',R,Jm)
def carry(P,W,RT,back=False):
    R,T=RT;A=np.einsum('vb,bjk->vjk',W,R);t=W@T
    if back: return toB(np.linalg.solve(A,(P[:,[0,2,1]]*[1,1,-1]-t)[:,:,None])[:,:,0])
    return toB(np.einsum('vjk,vk->vj',A,P[:,[0,2,1]]*[1,1,-1])+t)
STEPS=10;KEYS=[part(k/STEPS) for k in range(STEPS+1)]
def moving(o,shapes,turn=30):
    o.shape_key_add(name='Basis')
    for k,q in enumerate(shapes[1:],1):
        a=o.shape_key_add(name='p%d'%k);a.data.foreach_set('co',q.ravel());a.slider_max=1
        for f,v in((turn*(k-1)/STEPS+1,0),(turn*k/STEPS+1,1),(turn*(k+1)/STEPS+1,0)):
            if k==STEPS and v==0 and f>turn+1: continue
            a.value=v;a.keyframe_insert('value',frame=f)
    act=o.data.shape_keys.animation_data.action
    for c in (act.fcurves if hasattr(act,'fcurves') else [c for l in act.layers for st in l.strips for cb in st.channelbags for c in cb.fcurves]):
        for p in c.keyframe_points: p.interpolation='LINEAR'
def drape(name,wide,long,bend,mass,pin,over,frames=95,grip=6,hempin=.55):
    """over: what it lies on, in the resting stance (points, triangles, bone weights)"""
    o=WEAR[name];P=pts(o);W=weigh(name,o);C=[]
    for k,(p,f,w) in enumerate(over):
        c=obj('c%d'%k,p,f);moving(c,[carry(p,w,K) for K in KEYS]);c.modifiers.new('c','COLLISION');c.collision.thickness_outer=.002;c.collision.thickness_inner=.03;c.collision.cloth_friction=grip;c.collision.damping=.5;C.append(c)
    g=obj('cloth',P,[f.vertices[:] for f in o.data.polygons]);moving(g,[carry(P,W,K) for K in KEYS]);y=P[:,2].max();Q=P.copy();ax=np.abs(P[:,0]);tr=np.clip((.20-ax)/.03,0,1)*(1 if name=='shirt' else 0);Q[:,0]*=1+(wide-1)*(tr if name=='shirt' else 0);Q[:,1]*=1+(wide-1)*(tr if name=='shirt' else 1);Q[:,2]=y-(y-P[:,2])*long
    r=g.shape_key_add(name='rest');r.data.foreach_set('co',Q.ravel());r.value=0;h=pin(P);B=np.unique(border(o));h[B]=np.maximum(h[B],hempin);v=g.vertex_groups.new(name='pin')
    for i in np.nonzero(h>.01)[0]: v.add([int(i)],float(h[i]),'REPLACE')
    m=g.modifiers.new('cloth','CLOTH');q=m.settings;q.quality=8;q.mass=mass;q.air_damping=1.5;q.tension_stiffness=20;q.compression_stiffness=8;q.shear_stiffness=5;q.bending_stiffness=bend;q.tension_damping=q.compression_damping=8;q.shear_damping=5;q.bending_damping=.6;q.vertex_group_mass='pin';q.pin_stiffness=1;q.rest_shape_key=r
    q=m.collision_settings;q.collision_quality=4;q.distance_min=.0025;q.friction=6;q.use_self_collision=True;q.self_distance_min=.0025;m.point_cache.frame_start=1;m.point_cache.frame_end=frames;sc.frame_start=1;sc.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    e=g.evaluated_get(bpy.context.evaluated_depsgraph_get());me=e.to_mesh();X=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',X);X=X.reshape(-1,3).copy();e.to_mesh_clear()
    for x in C+[g]: bpy.data.objects.remove(x)
    assert np.isfinite(X).all();X=hemline(o,X);X=lap(X,edges(o),2,.35);T=BVHTree.FromPolygons(np.concatenate([carry(p,w,KEYS[-1]) for p,f,w in over]).tolist(),np.concatenate([f+sum(len(q[0]) for q in over[:k]) for k,(p,f,w) in enumerate(over)]).tolist());X=clear(X,T,np.full(len(X),.0025));X=lap(X,edges(o),3,.45)
    B=carry(X,W,KEYS[-1],back=True);print('   ',name,'moved %.1f mm, most %.1f'%(np.linalg.norm(B-P,axis=1).mean()*1e3,np.linalg.norm(B-P,axis=1).max()*1e3),flush=True);put(o,B);return B,tris(o),W
for n,o in WEAR.items():      # what is not simulated has sewn hems too
    if n[:4] in('pant','sock','shir','slee','shor'): put(o,hemline(o,pts(o)))
if SPORT=='football':
    hz=J['Hips'].z+.075*u;ank=.10*u;k=(BP[:,2]>ank)&(BP[:,2]<J['Neck'].z+.05);tb=BT[k[BT].all(1)]
    # what the cloth lies on is him with his pads: the shape the pieces were given, just inside them
    def under(o,d):
        o.data.update();N=np.array([v.normal[:] for v in o.data.vertices]);P=pts(o)-N*d;return P,tris(o),weigh(o.name.split('.')[0],o,P)
    pz=pts(WEAR['pants']);tp=pz[:,2].max();a=under(WEAR['pants'],.0035)
    s0=under(WEAR['shirt'],.0045)
    drape('shirt',1.035,1.075,.10,.17,lambda P:np.maximum(np.clip((hz+.016-P[:,2])/.008,0,1),.35*((P[:,2]>J['Neck'].z-.03)&(np.abs(P[:,0])<.10))),[s0])
R=Z['R'] if 'R' in Z.files else None
def pose(o,rigid=None,name=''):
    P=pts(o);W=skinweights(P) if o is not BODY else W0
    if rigid: W=np.zeros_like(W);W[:,I(rigid)]=1
    else:
        if o is not BODY: W=weigh(name,o)
    T=Z['T'];Pg=P[:,[0,2,1]]*[1,1,-1];X=np.einsum('vb,bjk,vk->vj',W,R,Pg)+W@T;put(o,toB(X));o['weights']=1;return W
for f in SIMS if not os.environ.get('NOSIM') else []: f()
if os.environ.get('PARTS'):
    D={'FLAGS':np.array(sorted(FLAGS))}
    for n,o in WEAR.items():
        P=pts(o);W=np.zeros((len(P),len(NM)))
        if n in RIG: W[:,I(RIG[n])]=1
        else: W=weigh(n,o)
        if n.startswith('shoe'):      # the front of the shoe bends with the toes
            s_=n[4:];soft=weigh(n,o);a=np.array(J[s_+'ToeBase'][:]);d=a-np.array(J[s_+'Foot'][:]);d[2]=0;d/=np.linalg.norm(d);t=np.clip(((P-a)@d+.012)/.04,0,1);W[:,I(s_+'Foot')]=1-t;W[:,I(s_+'ToeBase')]=t;k=np.clip((P[:,2]-.082*u)/(.035*u),0,1)[:,None];W=W*(1-k)+soft*k      # (and the shaft with the shin)
        D[n+'_P']=P[:,[0,2,1]]*[1,1,-1];D[n+'_F']=tris(o);D[n+'_W']=W;D[n+'_M']=np.array([p.material_index for p in o.data.polygons])[np.array([t.polygon_index for t in o.data.loop_triangles])]
    np.savez_compressed(os.environ['PARTS'],**D)
KEEP={}
if R is not None:
    for n,o in WEAR.items(): KEEP[n]=pose(o,RIG.get(n),n)
    pose(BODY)
    lo=min(pts(o)[:,2].min() for o in WEAR.values())
    for o in [BODY]+list(WEAR.values()): p=pts(o);p[:,2]-=lo;put(o,p)
bpy.ops.wm.save_as_mainfile(filepath=OUT)
if PIC:
    sc.world=bpy.data.worlds.new('w');sc.world.use_nodes=True;b=sc.world.node_tree.nodes['Background'];b.inputs[0].default_value=(.45,.5,.58,1);b.inputs[1].default_value=.6
    for loc,e,s in(((3,-4,5),420,1.8),((-4,-4,3),170,3),((0,5,4),300,2)):
        l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=s;o=bpy.data.objects.new('l',l);o.location=loc;o.rotation_euler=(V((0,0,1))-V(loc)).to_track_quat('-Z','Y').to_euler();col.objects.link(o)
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));col.objects.link(cam);sc.camera=cam;sc.render.engine='CYCLES';sc.cycles.samples=28;sc.cycles.use_denoising=True;sc.view_settings.view_transform='Standard'
    m=H/2+.03
    for v,loc,at,lens,res in(('front',(0,-7,1.2),(0,0,m),92,(420,760)),('side',(7,0,1.2),(0,0,m),92,(420,760)),('back',(0,7,1.2),(0,0,m),92,(420,760)),('hips',(1.3,-3.2,1.05),(0,0,.86),120,(560,760)),('seat',(1.6,3.2,1.05),(0,0,.86),120,(560,760)),('head',(1.0,-2.4,1.80),(0,0,1.62),120,(560,760))):
        cam.location=loc;cam.rotation_euler=(V(at)-V(loc)).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens;sc.render.resolution_x,sc.render.resolution_y=res;sc.render.filepath=f'{PIC[0]}/{v}.png';bpy.ops.render.render(write_still=True)
