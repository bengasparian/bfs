# The players' hair, grown here lock by lock on the games' head: each lock is a narrow strip of a few dozen strands that leaves the scalp, bends the way
# that part of the head is combed, and ends in loose tips. In the games every root is set on the man's own scalp (seat() in web3d/faces.js).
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
    V=np.zeros((len(p),8),'<i2');V[:,:3]=np.round(p*8000)*2;V[:,3]=np.round(np.clip(s,0,.12)*20000);V[:,4:6]=np.round(np.clip(U,0,1)*2047)*16;qo=q/np.abs(q).sum(1,keepdims=True);o=np.where(qo[:,2:3]>=0,qo[:,:2],(1-np.abs(qo[:,1::-1]))*np.where(qo[:,:2]>=0,1,-1));V[:,6:8]=np.round(o*127)*258
    c=p[F].mean(1);k=np.round((c-c.min(0))/.02).astype(int);F=F if name!='cap' else F[np.lexsort(k.T)];head.append({'name':name,'n':len(p),'f':int(F.size)});blob.append((V,F.astype('<u4')));print(f'  {name}: {len(p)} points, {len(F)} triangles')
blob=[];head=[]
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
# ---------------------------------------------------------------- locks of hair
tri=np.vstack([hd[:,[0,1,2]],hd[:,[0,2,3]]]);ear=lambda p:(np.abs(p[:,0])>.072)&(p[:,1]-ec[1]<.030)&(p[:,2]-ec[2]>-.115)
def roots(gap,seed,edge=0.):      # places on the scalp inside the hairline, gap apart
    r=np.random.default_rng(seed);S=[]
    for t in tri:
        q=pos[t];ar=np.linalg.norm(np.cross(q[1]-q[0],q[2]-q[0]))/2
        for _ in range(r.poisson(ar*8/gap**2)): a,b=r.random(2);a,b=(1-a,1-b) if a+b>1 else (a,b);S.append(q[0]*(1-a-b)+q[1]*a+q[2]*b)
    S=np.array(S);S=S[(line(S)>edge+r.random(len(S))*.004)&~ear(S)];r.shuffle(S);t=cKDTree(S);on=np.ones(len(S),bool)
    for i in range(len(S)):
        if on[i]:
            for j in t.query_ball_point(S[i],gap):
                if j>i: on[j]=False
    return S[on]
def nrm(v): return v/(np.linalg.norm(v)+1e-9)
def sm(x,a,b): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def grow(name,gap,fn,m,seed,width,curl=None,edge=0.,clear=.0012):
    """fn(root, normal, how far up the crown 0..1, rng) -> length, the way it is combed, how much it stands up (0..1)"""
    r=np.random.default_rng(seed);R=roots(gap,seed,edge);P_=[];F_=[];U_=[];C_=[]
    for q in R:
        d,i=T.query(q,k=3);n_=nrm((N[i]/np.maximum(d,1e-5)[:,None]).sum(0));top=float(sm(q[1]-ec[1],.045,.095));L,comb,lift=fn(q,n_,top,r);e_=(1-float(sm(line(q[None])[0],.002,.022)))*float(sm(q[2]-ec[2],-.085,-.050)) if name!='hair02' else 0;L*=1-.45*e_;lift=min(.92,lift+.62*e_);comb=np.asarray(comb,float);comb=nrm(comb-n_*(comb@n_));dr=nrm(n_*lift+comb*(1-lift));pt=[q-n_*.0015];st=L/m
        for k in range(m):
            x=pt[-1]+dr*st;x=out(x[None],clear+.0032*r.random()*min(1,k))[0][0];pt.append(x);_,j=T.query(x);nn=N[j];c=nrm(comb-nn*(comb@nn));dr=nrm(dr+(c-dr)*(.75-.45*lift)*2.2/m+np.array([0,-.16,0])*L/.03/m)
        pt=np.array(pt);tg=np.gradient(pt,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True)+1e-9;n0=len(P_)*2;w=width*(.8+.4*r.random());col=r.integers(8);fl=r.random()<.5;roll=r.normal(0,.30)
        if curl:
            rad,turns=curl;ph=r.random()*6.28;e1=np.cross(tg,[.31,.2,.93]);e1/=np.linalg.norm(e1,axis=1,keepdims=True);e2=np.cross(tg,e1);tt=np.linspace(0,1,m+1);an=ph+tt*turns*6.28*(.85+.3*r.random());rr=(rad*(.75+.5*r.random())*np.clip(tt*5,0,1)*(1-.25*tt))[:,None];side_=e1*np.cos(an)[:,None]+e2*np.sin(an)[:,None];pt=pt+side_*rr;pt[1:]=out(pt[1:],clear)[0]
        for k in range(m+1):
            _,j=T.query(pt[k]);s_=np.cross(tg[k],N[j]);s_=nrm(s_) if np.linalg.norm(s_)>1e-3 else np.array([1.,0,0]);u_=np.cross(s_,tg[k]);s_=nrm(s_*np.cos(roll)+u_*np.sin(roll));hw=w/2*(1-.25*(k/m)**2)
            if curl: s_=nrm(tg[k]*1.0+s_*.35)
            P_.append(pt[k]-s_*hw);P_.append(pt[k]+s_*hw);v=(k/m)*.96+.02;x0,x1=(col+.05)/8,(col+.95)/8;U_+=[[x1 if fl else x0,v],[x0 if fl else x1,v]]
        n0=len(C_)*2*(m+1);C_.append(q);F_+=[[n0+k*2,n0+k*2+1,n0+k*2+2] for k in range(m)]+[[n0+k*2+1,n0+k*2+3,n0+k*2+2] for k in range(m)]
    put(name,np.array(P_),np.array(F_),np.array(U_),blob,head);head[-1]['card']=2*(m+1)
def strands(name,seed,wave=0.,thick=1.0,k=13,start=.45):      # eight locks side by side: strands of every length, darker at the root, loose at the tips
    from PIL import ImageDraw
    S=3;Wd,Ht=512*S,512*S;A=Image.new('L',(Wd,Ht),0);B=Image.new('L',(Wd,Ht),90);da,db=ImageDraw.Draw(A),ImageDraw.Draw(B);r=np.random.default_rng(seed);cw=Wd/8
    for c in range(8):
        for i in range(k):
            x0=(c+.10+.80*(i+r.random())/k)*cw;end=r.uniform(start,1.) if i%4 else 1.;mid=(c+.5)*cw+r.normal(0,.16)*cw;pull=r.uniform(.0,.55);ph=r.random()*6.28;b=int(np.clip(r.normal(128,42),40,235));n=26;last=None
            for j in range(n+1):
                t=j/n*end;x=x0+(mid-x0)*pull*t**1.6+wave*cw*np.sin(t*9+ph)*t;y=t*Ht*.985;w=S*thick*(3.0*(1-.72*(j/n)**2.2))
                if last: da.line([last,(x,y)],fill=255,width=max(1,int(round(w))));db.line([last,(x,y)],fill=int(b*(.62+.38*min(1,t*3))),width=max(1,int(round(w+S))))
                last=(x,y)
    a=np.asarray(A.resize((512,512),Image.LANCZOS),float);l=np.asarray(B.resize((512,512),Image.LANCZOS),float);Image.fromarray(np.hstack([l,a]).astype('u1')).save(f'{OUT}/skin/hair_{name}.webp',quality=76,method=6)
fwd=np.array([0,-.15,1.]);back_=np.array([0,-.35,-1.]);dn=np.array([0,-1.,0]);X=lambda q:np.array([np.sign(q[0]) or 1.,0,0])
crown=ec+np.array([.012,.115,-.150])
def side_dir(q): return dn*1.0+back_*.45*float(q[2]-ec[2]>-.12)
def whorl(q): d=q-crown;return nrm(np.array([d[0],0,d[2]])+np.array([-d[2],0,d[0]])*.35)      # round the crown hair grows outward in a spiral
def messy(q,n,top,r):      # short, pushed forward and roughed up by hand
    c=whorl(q)*.7+fwd*.9+r.normal(0,.42,3);return (.014*(1-top)+.036*top)*r.uniform(.75,1.25),c*top+side_dir(q)*(1-top),.18+.34*top*r.uniform(.4,1.2)
def crop_(q,n,top,r):      # clipped short all over, forward on top
    return (.009*(1-top)+.024*top)*r.uniform(.8,1.2),(whorl(q)*.5+fwd+r.normal(0,.22,3))*top+side_dir(q)*(1-top),.22+.36*top
def swept(q,n,top,r):      # parted on his left and combed over and back, high in front
    front=float(sm(q[2]-ec[2],-.075,-.010));c=np.array([-.75,.10,-.85])+r.normal(0,.13,3)
    if q[0]>.040: c=np.array([.55,-.6,-.65])+r.normal(0,.10,3)
    return (.020*(1-top)+(.050+.012*front)*top)*r.uniform(.85,1.12),c*top+(back_+dn*.8)*(1-top),.10+top*(.16+.34*front)
def curly(q,n,top,r):      # loose curls on top, short sides
    return (.006*(1-top)+.040*top)*r.uniform(.75,1.2),(whorl(q)*.6+fwd*.4+r.normal(0,.5,3))*top+side_dir(q)*(1-top),.45+.3*top
strands('short01',3,.03);strands('hair02',5,.02,.9,15,.6);strands('crop',7,.0,1.0,12,.35);strands('curls',9,.0,1.5,7,.8)
grow('short01',.0060,messy,3,11,.0118,clear=.0030);grow('crop',.0056,crop_,3,12,.0104,clear=.0036);grow('hair02',.0062,swept,5,13,.0118);grow('curls',.0078,curly,9,14,.0056,curl=(.0050,2.6),edge=.002)
# locs: ropes that leave the scalp, lie over it and hang, thicker at the root, each with its own length and drift
rng=np.random.default_rng(4);P_=[];F_=[];U_=[];seeds=roots(.0128,21,.004)
for q in seeds:
    d,i=T.query(q);v=N[i].copy();x=q[0];side=np.array([np.sign(x) if abs(x)>.010 else rng.choice([-1,1]),0,0]);fr=float(sm(q[2]-ec[2],-.085,-.020));top=float(sm(q[1]-ec[1],.045,.095));aim=v*(.30+.10*top)+side*(.55+.45*fr)*(.25+.75*top)+np.array([0,.0-.7*(1-top),-.62*top]);aim/=np.linalg.norm(aim)
    L=rng.uniform(.095,.135)*(.62+.38*top);m=8;pt=[q-v*.003];dr=aim;st=L/m
    for k in range(m): dr=dr+np.array([0,-.40,0])+rng.normal(0,.06,3);dr/=np.linalg.norm(dr);pt.append(out((pt[-1]+dr*st)[None],.0045+.0050*rng.random()*min(1,k/2))[0][0])
    pt=np.array(pt);tg=np.gradient(pt,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);a=np.cross(tg[0],[.3,.1,.9]);n0=sum(map(len,P_));sd=5;ring=[];r0=rng.uniform(.0034,.0043)
    for k,(x,t) in enumerate(zip(pt,tg)):
        a=a-t*(a@t);a/=np.linalg.norm(a);b=np.cross(t,a);r=r0*(1-.10*k/m)*(1+.07*rng.normal()) if k<m else r0*.55
        for j in range(sd+1): th=2*np.pi*j/sd;ring.append(x+r*(np.cos(th)*a+np.sin(th)*b));U_.append([j/sd*.25+.02,(k/m)*.96+.02])
    P_.append(np.array(ring));F_+=[[n0+k*(sd+1)+j,n0+k*(sd+1)+j+1,n0+(k+1)*(sd+1)+j] for k in range(m) for j in range(sd)]+[[n0+k*(sd+1)+j+1,n0+(k+1)*(sd+1)+j+1,n0+(k+1)*(sd+1)+j] for k in range(m) for j in range(sd)]
y,x=np.mgrid[0:512,0:512]/512.;tw=.5+.5*np.sin((y*30+x*8+.6*np.sin(y*41))*2*np.pi*.5);g=np.random.default_rng(1).random((512,512));l=np.clip(.30+.20*tw+.34*(g-.5),0,1);Image.fromarray((np.hstack([l,np.ones_like(l)])*255).astype('u1')).save(OUT+'/skin/hair_locs.webp',quality=70,method=6);put('locs',np.vstack(P_),np.array(F_),np.array(U_),blob,head);head[-1]['card']=(m+1)*(sd+1);print('  locs:',len(seeds))
# the lashes' picture
a=np.asarray(Image.open(ART+'/system/eyelashes/eyelashes02/eyelashes02.png').convert('RGBA').resize((256,256),Image.LANCZOS))[:,:,3];Image.fromarray(a).save(OUT+'/skin/lash.webp',quality=80)
b=b''
for h,(V,F) in zip(head,blob): h['v']=len(b);b+=V.tobytes();h['i']=len(b);b+=F.tobytes()
open(WORK+'/hair_raw.bin','wb').write(b);json.dump(head,open(WORK+'/hair_raw.json','w'))
