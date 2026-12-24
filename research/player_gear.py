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
        d=(EL[s]-A[s]).normalized();cut.append((A[s]+d*.125*u,d,lambda c,X=X,s=s,d=d:c.x*X>.16*u and (c-A[s]-d*max(0,(c-A[s]).dot(d))).length<.13*u))
    WEAR['shirt']=o=wrap('shirt',[BODY],cut,smooth=40,gap=.0045,mat=MT['jersey'])
    def pads(P,N):
        X=1 if P.x>0 else -1;s='Left' if X>0 else 'Right';d=(EL[s]-A[s]).normalized();r=P-A[s];t=r.dot(d)/u;x=abs(P.x)/u;z=(P.z-sy)/u;up=max(0,N.z)
        cap=sm(x,.075,.125)*sm(t,.112,.080)*sm(z,-.075,-.020)*(.45+.55*sm(N.z,-.35,.35))      # over the shoulder, thickest on top
        edge=math.exp(-((t-.078)/.022)**2)*sm(x,.14,.18)*sm(z,-.10,-.04)                        # its rounded edge
        plate=sm(x,.190,.150)*sm(z,-.225,-.170)*sm(z,.045,.000)*sm(abs(N.y),.25,.65)            # chest and back
        rib=plate*.0022*math.cos(min(1,abs(x-.0)/.012)*math.pi)*(1 if x<.012 else 0)
        return (.026*cap+.006*edge+.0155*plate*(1-cap)-abs(rib))*u
    bump(o,pads);E=edges(o);B=np.unique(border(o));w=np.ones(len(pts(o)));w[B]=.15;put(o,lap(pts(o),E,16,.55,w))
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
    # ---- the belt, and socks and gloves close to the skin
    P=pts(p);b=np.unique(border(p));b=b[P[b,2]>hem];q=P[b];an=np.arctan2(q[:,0],-(q[:,1]-q[:,1].mean()));k=np.argsort(an)[::6];ring=[V(q[i])+V((q[i][0],q[i][1]-q[:,1].mean(),0)).normalized()*.001+V((0,0,-.014)) for i in k]
    WEAR['belt']=t=tube('belt',ring,.0145,MT['black'],True);x=pts(t);R_=np.array([r[:] for r in ring]);n=np.array([R_[np.argmin(((R_-y)**2).sum(1))] for y in x]);e=x-n;e[:,:2]*=.28;put(t,n+e)
    for s,X in(('Left',1),('Right',-1)):
        d=(AN[s]-KN[s]).normalized();e=(J[s+'Hand']-EL[s]).normalized()
        WEAR['sock'+s]=wrap('sock',[BODY],[(KN[s]+d*.115*u,-d),(V((0,0,0)),V((-X,0,0)))],voxel=.006,smooth=6,gap=.0022,mat=MT['white'],keep=lambda c,X=X,s=s:c.x*X>0 and c.z<KN[s].z and (c-AN[s]).length<.6)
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
        x,y,z=math.sin(a)*math.sin(b),-math.cos(a)*math.sin(b),math.cos(b);k=1.0-.05*max(0,-z);e=lambda q,n:math.copysign(abs(q)**n,q);bz=1.16 if z<0 else 1;return c+V((e(x,.92)*(R.x-g)*k,e(y,.95)*(R.y-g)*(1.03 if y>0 else 1),e(z,.94)*(R.z-g)*bz))
    def edge(a):      # how far down the shell goes, all the way round
        a=abs(math.atan2(math.sin(a),math.cos(a)));brow=1.22;ear=2.30;nape=2.18
        return brow+(ear-brow)*sm(a,.62,1.02) if a<1.02 else ear+(nape-ear)*sm(a,1.7,2.6)
    def shell(g,name,mat,trim=0.):
        P=[pt(2*math.pi*i/nu,1e-3+(edge(2*math.pi*i/nu)-trim)*j/nv,g) for j in range(nv+1) for i in range(nu)];F=[[j*nu+i,(j+1)*nu+i,(j+1)*nu+(i+1)%nu,j*nu+(i+1)%nu] for j in range(nv) for i in range(nu)];return obj(name,P,F,mat)
    o=shell(0,'helmet',MT['shell']);b=bmesh.new();b.from_mesh(o.data);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free();apply(o,'SOLIDIFY',thickness=.0055,offset=-1);apply(o,'BEVEL',width=.0016,segments=2,limit_method='ANGLE',angle_limit=.9);WEAR['helmet']=o
    pd=shell(.0075,'padding',MT['pad'],.035);apply(pd,'SOLIDIFY',thickness=.012,offset=-1);WEAR['padding']=pd
    # the face mask: round steel bars that follow one curve in front of the face, held at the temples
    def bar(z,a0,out,n=17,drop=0): return [c+V((math.sin(a)*(R.x+.004),-math.cos(a)*(R.y+out)*(1 if abs(a)<1 else 1),z-drop*math.cos(a))) for a in np.linspace(-a0,a0,n)]
    M=[bar(-.020,1.12,.030),bar(-.052,1.18,.038),bar(-.090,1.12,.040),bar(-.122,.86,.036)];M+=[[c+V((X*.034,-(R.y+o_)*math.cos(.034/R.x),z)) for z,o_ in((-.018,.030),(-.052,.038),(-.090,.040),(-.123,.036))] for X in(-1,1)];M+=[[c+V((X*math.sin(a)*(R.x+.004),-math.cos(a)*(R.y+.034),z)) for a,z in((1.12,-.020),(1.17,-.05),(1.12,-.090),(.98,-.112),(.86,-.122))] for X in(-1,1)]
    T=[tube('bar%d'%i,p,.0046,MT['steel']) for i,p in enumerate(M)]
    for t in T: t.select_set(True)
    bpy.context.view_layer.objects.active=T[0];bpy.ops.object.join();T[0].name='mask';T[0].select_set(False);WEAR['mask']=T[0]
    # the chin strap: a cup on the chin and two straps a side up to the shell
    ch=h[(np.abs(h[:,0])<.02)&(h[:,2]<top-.200)&(h[:,2]>top-.235)];ch=V(ch[np.argmin(ch[:,1])]);cup=ball('strap',ch+V((0,.012,-.004)),(.031,.024,.021));cup.data.materials.append(MT['white']);S=[cup]
    for X in(-1,1):
        for z,a in((-.062,1.32),(-.108,1.50)): e=c+V((X*math.sin(a)*(R.x+.003),-math.cos(a)*R.y,z));m=(ch+e)/2+V((X*.022,-.004,-.006));S.append(tube('st',[ch+V((X*.024,.006,-.002)),m,e],.0052,MT['white']))
    for t in S: t.select_set(True)
    bpy.context.view_layer.objects.active=cup;bpy.ops.object.join();cup.select_set(False);WEAR['strap']=cup
def cleats(AN,mat='shoe',sole='white',studs=True,high=0.):
    # drawn section by section from the heel to the toe, to the length and width of his own foot
    for s,X in(('Left',1),('Right',-1)):
        a=AN[s];F=BP[(BP[:,0]*X>0)&(BP[:,2]<a.z*.75)];f=V((*np.array(J[s+'ToeBase']-a)[:2],0)).normalized();g=V((-f.y,f.x,0));o0=V((a.x,a.y,0));l=np.array([(V(p)-o0).dot(f) for p in F]);w=np.array([(V(p)-o0).dot(g) for p in F]);l0,l1=l.min()-.010,l.max()+.014;L=l1-l0;n=36;m=28;P=[];FC=[]
        ws=[(np.percentile(w[(l>l0+L*t-.02)&(l<l0+L*t+.02)],1),np.percentile(w[(l>l0+L*t-.02)&(l<l0+L*t+.02)],99)) if ((l>l0+L*t-.02)&(l<l0+L*t+.02)).sum()>3 else None for t in np.linspace(.03,.95,n)];ws=[x or (-.03,.03) for x in ws];ws=lap(np.array(ws),np.array([[i,i+1] for i in range(n-1)]),4,.5)
        T=np.linspace(0,1,n+2);zt=lambda t:float(np.interp(t,[0,.04,.14,.26,.36,.50,.68,.86,.96,1],[.034,.072,.092,.094,.092,.076,.058,.047,.035,.020]))*u+high*sm(t,.42,.24);zb=.012
        for i,t in enumerate(T):
            a0,a1=ws[min(n-1,max(0,i-1))];r=1. if 0<i<n+1 else .0;e=(1-max(0,(.10-t)/.10)**2.2)**.5 if t<.10 else (1-max(0,(t-.80)/.205)**2.4)**.5;c=(a0+a1)/2;hw=((a1-a0)/2+.0065)*max(.05,e);x=o0+f*(l0+L*t);h=zt(t)*max(.25,e**.6)-zb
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
        for b in ST: b.select_set(True)
        t_.select_set(True);bpy.context.view_layer.objects.active=t_;bpy.ops.object.join();t_.select_set(False);WEAR['shoe'+s]=t_
{'football':football}[SPORT]()
for n,o in WEAR.items(): print('  ',n,len(o.data.vertices),'points')
# ------------------------------------------------------------------ rest pose to standing, so he is judged as he will be seen
R=Z['R'] if 'R' in Z.files else None
def pose(o,rigid=None):
    P=pts(o);W=skinweights(P) if o is not BODY else W0
    if rigid: W=np.zeros_like(W);W[:,I(rigid)]=1
    else:
        if o is not BODY: W=lap(W,edges(o),8,.5)
    T=Z['T'];Pg=P[:,[0,2,1]]*[1,1,-1];X=np.einsum('vb,bjk,vk->vj',W,R,Pg)+W@T;put(o,toB(X));o['weights']=1;return W
KEEP={}
if R is not None:
    for n,o in WEAR.items(): KEEP[n]=pose(o,{'helmet':'Head','padding':'Head','mask':'Head','strap':'Head','shoeLeft':'LeftFoot','shoeRight':'RightFoot'}.get(n))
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
