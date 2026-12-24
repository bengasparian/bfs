# A new player's body: the sculpt (human.py), its own length and girth controls set until he measures what a man of that height and weight
# measures (ANSUR II, web3d/frame_data.js), and the games' skeleton placed inside it, on the sculpt's own joints and with the sculpt's own weights.
#   body(makehuman,'receiver') -> Body: h (the sculpt), J (joints by the games' names), W (weights), names, parent, tape (model against real)
# Three bones on each side are helpers the recorded moves know nothing about: ArmUp and UpLegUp follow the limb but not its twist, ForeArmLow
# takes half the turn of the hand. So shoulder, groin and forearm twist little by little, the way they do in a man, and never pinch.
import os,re,json,numpy as np
from scipy.spatial import ConvexHull
from human import Human
HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# height (cm), weight (kg), how lean (1 an athlete, 0 like the men of the survey), and where the sculpt starts: muscle, weight
BUILDS={'receiver':(185,91,1,.85,-.10),'back':(181,97,1,.95,.10),'quarterback':(191,100,.8,.7,.05),'linebacker':(188,109,.9,.95,.25),'lineman':(196,142,.15,.75,.95),
 'guard':(190,88,1,.75,-.25),'center':(211,115,1,.8,-.10),'light':(176,64,1,.8,-.55),'heavy':(193,109,.8,.95,.25),'pitcher':(190,95,.7,.65,.05),'hitter':(186,96,.8,.8,.10),'catcher':(185,97,.6,.75,.20),
 'skater':(185,91,.9,.75,.0),'goalie':(188,91,.8,.65,.0),'soccer':(181,76,1,.65,-.30)}
FIT=json.loads(re.search(r'FIT=(\{.*?\});',open(HERE+'/web3d/frame_data.js',encoding='utf-8').read())[1])
def real(H,W,lean=1.):
    M={k:a+b*H+c*W for k,(a,b,c) in FIT.items()}
    # an athlete carries less at the waist and more on the limbs than a soldier of the same height and weight
    o=dict(shoulder=M['biacromial']*.44*2/2,upper=M['upper']*.846,fore=M['fore'],thighL=None,neck=M['neck'],biceps=M['biceps']*(1+.05*lean),forearm=M['forearm']*(1+.03*lean),thigh=M['thigh']*(1+.01*lean),calf=M['calf'],waistW=M['waistW']*(1-.09*lean),chestW=M['chestW']*(1+.03*lean),hipW=M['hipW']*(1-.015*lean),knee=M['knee'],foot=M['foot'],hand=M['hand'])
    o['shoulder']=M['biacromial']*.88;return o
SL=[('upper','measure/measure-upperarm-length'),('fore','measure/measure-lowerarm-length'),('shoulder','measure/measure-shoulder-dist'),('biceps','measure/measure-upperarm-circ'),('neck','measure/measure-neck-circ'),('thigh','measure/measure-thigh-circ'),('calf','measure/measure-calf-circ'),('waistW','measure/measure-waist-circ'),('chestW','measure/measure-bust-circ'),('hipW','measure/measure-hips-circ'),('knee','measure/measure-lowerleg-height')]
GIRTH=[('forearm','armslegs/%s-lowerarm-scale-vert','armslegs/%s-lowerarm-scale-depth')]      # (its 'horiz' runs along the arm: it would lengthen it)
MAP={'root':'Hips','spine05':'Spine','spine04':'Spine','spine03':'Spine1','spine02':'Spine2','spine01':'Spine2','neck01':'Neck','neck02':'Neck','neck03':'Neck'}
def route(b):
    n,_,sd=b.partition('.');L={'L':'Left','R':'Right','':''}[sd]
    if n in MAP: return MAP[n]
    if n.startswith('pelvis'): return 'Hips'
    if n=='breast': return 'Spine2'
    if n in('clavicle','shoulder01'): return L+'Shoulder'
    for a,b_ in (('upperarm01','ArmUp'),('upperarm02','Arm'),('lowerarm01','ForeArm'),('lowerarm02','ForeArmLow'),('upperleg01','UpLegUp'),('upperleg02','UpLeg'),('lowerleg','Leg'),('foot','Foot'),('toe','ToeBase'),('wrist','Hand'),('metacarpal','Hand')):
        if n.startswith(a): return L+b_
    m=re.match(r'finger(\d)-(\d)',n)
    if m: return L+'Hand'+('Thumb','Index','Middle','Ring','Pinky')[int(m[1])-1]+m[2]
    return 'Head'
class Body: pass
def section(P,quads_E,axis_o,axis_d,t):      # the outline where a plane cuts the skin: its points
    s=(P-axis_o)@axis_d-t;a,b=quads_E.T;c=(s[a]<0)!=(s[b]<0);a,b=a[c],b[c];u=s[a]/(s[a]-s[b]);return P[a]+(P[b]-P[a])*u[:,None]
def tapeline(q,d):
    e1=np.cross(d,[0,0,1.] if abs(d[2])<.9 else [0,1.,0]);e1/=np.linalg.norm(e1);x=np.c_[q@e1,q@np.cross(d,e1)];h=ConvexHull(x);p=x[h.vertices];return float(np.linalg.norm(p-np.roll(p,1,0),axis=1).sum())*100
def weights(h):
    names=['Hips','Spine','Spine1','Spine2','Neck','Head'];par=[-1,0,1,2,3,4]
    for L in('Left','Right'):
        a=len(names);names+=[L+x for x in('Shoulder','Arm','ArmUp','ForeArm','ForeArmLow','Hand')];par+=[3,a,a+1,a+1,a+3,a+3]
        for f in('Thumb','Index','Middle','Ring','Pinky'):
            for k in(1,2,3): names.append(f'{L}Hand{f}{k}');par.append(a+5 if k==1 else len(names)-2)
        c=len(names);names+=[L+x for x in('UpLeg','UpLegUp','Leg','Foot','ToeBase')];par+=[0,c,c,c+2,c+3]
    I={n:i for i,n in enumerate(names)};W=np.zeros((h.n,len(names)))
    for b,l in h.weights.items():
        if len(l): x=np.array(l,float);np.add.at(W[:,I[route(b)]],x[:,0].astype(int),x[:,1])
    return names,par,W/np.maximum(W.sum(1,keepdims=True),1e-9)
def joints(h,names):
    G=h.joint;J={'Hips':G['pelvis'] if 'pelvis' in G else (G['l-upper-leg']+G['r-upper-leg'])/2,'Spine':G['spine-4'],'Spine1':G['spine-3'],'Spine2':G['spine-2'],'Neck':G['neck'],'Head':G['head']}
    for L,s in(('Left','l-'),('Right','r-')):
        g=lambda n:G[s+n];J.update({L+'Shoulder':g('clavicle'),L+'Arm':g('shoulder'),L+'ArmUp':g('shoulder'),L+'ForeArm':g('elbow'),L+'ForeArmLow':(g('elbow')+g('hand'))/2,L+'Hand':g('hand'),L+'UpLeg':g('upper-leg'),L+'UpLegUp':g('upper-leg'),L+'Leg':g('knee'),L+'Foot':g('ankle'),L+'ToeBase':g('foot-1')})
        for i,f in enumerate(('Thumb','Index','Middle','Ring','Pinky'),1):
            for k in(1,2,3): J[f'{L}Hand{f}{k}']=g(f'finger-{i}-{k}')
    return J
def measure(h,E,On={}):      # On: for each limb, the edges of the skin that belong to it, so a tape round an arm never catches the ribs
    J=h.joint;P=h.v;d=lambda a,b:float(np.linalg.norm(J[a]-J[b])*100)
    def limb(a,b,lo,hi,side=True,E=E,of=max):
        ax=J[b]-J[a];L=np.linalg.norm(ax);ax=ax/L;o=[]
        for t in np.linspace(lo,hi,7):
            q=section(P,E,J[a],ax,t*L);c=J[a]+ax*t*L;q=q[(np.linalg.norm(q-c,axis=1)<.17)&((q[:,0]*np.sign(J[a][0])>.004) if side else True)]
            if len(q)>8: o.append(tapeline(q,ax))
        return of(o)
    def wide(y,x=.30):
        q=section(P,E,np.array([0,y,0.]),np.array([0,1.,0]),0);q=q[np.abs(q[:,0])<x];return float(np.ptp(q[:,0])*100)
    H=P[h.body][:,1].max();y=lambda f:f*H/1.80
    return dict(shoulder=d('l-shoulder','r-shoulder'),upper=d('l-shoulder','l-elbow'),fore=d('l-elbow','l-hand'),biceps=limb('l-shoulder','l-elbow',.45,.75,E=On['arm']),forearm=limb('l-elbow','l-hand',.10,.35,E=On['arm']),neck=limb('neck','head',.2,.8,False,On['neck'],min),thigh=limb('l-upper-leg','l-knee',.22,.40,E=On['leg']),calf=limb('l-knee','l-ankle',.2,.45,E=On['leg']),waistW=wide(y(1.09)),chestW=min(wide(y(f),.24) for f in(1.20,1.22)),hipW=max(wide(y(f)) for f in(.88,.91,.94)),knee=float(J['l-knee'][1]*100-.9))
def body(mh,kind,steps=5,say=print):
    H,Wt,lean,mus,wt=BUILDS[kind];want=real(H,Wt,lean);h=Human(mh,muscle=mus,weight=wt,tall=H/100);E=np.unique(np.sort(np.array([e for q in h.quads for e in zip(q,q[1:]+q[:1])]),1),axis=0);base=h.v/h.k;G={}
    T={}
    for k,n in SL: T[k]=(h.target(n+'-incr'),h.target(n+'-decr'))
    for k,*ns in GIRTH: T[k]=tuple(sum(h.target(n%s+x) for n in ns for s in'lr') for x in('-incr','-decr'))
    nm,_,W0=weights(h);pick=lambda pat,t=.5:E[(W0[:,[i for i,n in enumerate(nm) if re.search(pat,n)]].sum(1)>t)[E].all(1)];On=dict(arm=pick('Left(Arm|ForeArm|Hand)'),leg=pick('Left(UpLeg|Leg|Foot)'),neck=pick('^(Neck|Head)$',.6))
    w={k:0. for k in T};jx={q[6:]:np.unique([i for f in h.groups[q] for i,_ in f]) for q in h.groups if q.startswith('joint-')}
    def put():
        v=base+sum((x*T[k][0] if x>=0 else -x*T[k][1]) for k,x in w.items());lo=v[h.body][:,1].min();h.k=H/100/np.ptp(v[h.body][:,1]);h.v=(v-[0,lo,0])*h.k;h.joint={n:h.v[i].mean(0) for n,i in jx.items()};return measure(h,E,On)
    m=put()
    for it in range(steps):      # each control moves its own measure most: turned in proportion, over and over, until the sum is right
        for k in w:
            e=want[k]-m[k];old=w[k];w[k]=float(np.clip(old+(.25 if e>0 else -.25),-1.6,1.6));g=(put()[k]-m[k])/(w[k]-old) if w[k]!=old else 0;w[k]=float(np.clip(old+e/g,-1.6,1.6)) if g>1e-3 else old;m=put()
    b=Body();b.h=h;b.names,b.parent,b.W=weights(h);b.J=joints(h,b.names);b.kind=kind;b.set=w;b.tape={k:(m[k],want[k]) for k in m};b.edges=E
    say(kind,f'{H} cm {Wt} kg | '+', '.join(f'{k} {a:.1f}/{r:.1f}' for k,(a,r) in b.tape.items()));say('   controls:',{k:round(x,2) for k,x in w.items()});return b
# ------------------------------------------------------------------ posing, to look at him (the games do the same sums, web3d/)
def between(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
    if c<-.9999: q=np.cross(a,[1,0,0.]);q/=np.linalg.norm(q);return 2*np.outer(q,q)-np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axis(d,deg):
    d=np.array(d,float);d/=np.linalg.norm(d);a=np.radians(deg);K=np.array([[0,-d[2],d[1]],[d[2],0,-d[0]],[-d[1],d[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
AIM={'Shoulder':'Arm','Arm':'ForeArm','ForeArm':'Hand','UpLeg':'Leg','Leg':'Foot'}
def pose(b,p):
    """p: {'trunk':(lean deg forward, side, turn), 'chest': the same on top of it, 'LeftArm':(dir),...,'LeftHand': turn about the forearm in degrees, 'LeftFoot':(pitch,yaw)}"""
    I={n:i for i,n in enumerate(b.names)};R=[None]*len(b.names);O=[None]*len(b.names);e=lambda t:axis([0,1,0],t[2])@axis([1,0,0],t[0])@axis([0,0,1],t[1]);tr=e(p.get('trunk',(0,0,0)));ch=e(p.get('chest',(0,0,0)))
    from scipy.spatial.transform import Rotation as Ro
    part=lambda t:Ro.from_rotvec(Ro.from_matrix(ch).as_rotvec()*t).as_matrix()
    for i,n in enumerate(b.names):
        pa=b.parent[i];Rp=R[pa] if pa>=0 else np.eye(3);r=Rp;sd='Left' if n.startswith('Left') else 'Right' if n.startswith('Right') else '';k=n[len(sd):]
        if n=='Hips': r=tr
        elif n in('Spine','Spine1','Spine2'): r=tr@part({'Spine':.34,'Spine1':.67,'Spine2':1}[n])
        elif n=='Head' and 'Head' in p: r=e(p['Head'])
        elif n=='Neck' and 'Head' in p: r=Ro.from_matrix(np.array([Rp,e(p['Head'])])).mean().as_matrix()
        elif k in AIM and n in p:
            d0=b.J[sd+AIM[k]]-b.J[n];base_=Rp if k!='Leg' else Rp;r=between(base_@d0,np.array(p[n],float))@base_
            if k=='Arm' and sd+'ForeArm' in p:      # the upper arm turns about itself until the elbow, which only bends one way, can point the forearm where it goes
                u=np.array(p[n],float);u/=np.linalg.norm(u);f=np.array(p[sd+'ForeArm'],float);f=f-u*(f@u)
                if np.linalg.norm(f)>.12*np.linalg.norm(p[sd+'ForeArm']): h0=r@b.J_bend[sd];h0=h0-u*(h0@u);r=between(h0,f)@r if h0@f>-.999*np.linalg.norm(h0)*np.linalg.norm(f) else axis(u,180)@r
            if k=='UpLeg' and sd+'Leg' in p:
                u=np.array(p[n],float);u/=np.linalg.norm(u);f=np.array(p[sd+'Leg'],float);f=f-u*(f@u)
                if np.linalg.norm(f)>.15*np.linalg.norm(p[sd+'Leg']): h0=r@np.array([0,0,-1.]);h0=h0-u*(h0@u);r=between(h0,f)@r
        elif k=='ArmUp' and sd+'Arm' in p: r=between(R[I[sd+'Shoulder']]@(b.J[sd+'ForeArm']-b.J[sd+'Arm']),np.array(p[sd+'Arm'],float))@R[I[sd+'Shoulder']]
        elif k=='UpLegUp' and sd+'UpLeg' in p: r=between(R[0]@(b.J[sd+'Leg']-b.J[sd+'UpLeg']),np.array(p[sd+'UpLeg'],float))@R[0]
        elif k in('ForeArmLow','Hand') and sd+'Hand' in p: d=R[I[sd+'ForeArm']]@(b.J[sd+'Hand']-b.J[sd+'ForeArm']);r=axis(d,p[sd+'Hand']*(.5 if k=='ForeArmLow' else 1))@R[I[sd+'ForeArm']]
        elif k=='Foot' and n in p: r=axis([0,1,0],p[n][1])@axis([1,0,0],p[n][0])
        R[i]=r;O[i]=b.J[n] if pa<0 else O[pa]+R[pa]@(b.J[n]-b.J[b.names[pa]])
    R=np.array(R);O=np.array(O);Jm=np.array([b.J[n] for n in b.names]);T=O-np.einsum('ijk,ik->ij',R,Jm);P=np.einsum('vb,bjk,vk->vj',b.W,R,b.h.v)+b.W@T;P[:,1]-=P[b.h.body][:,1].min();return P,R,O
def bends(b):      # which way each elbow bends: the forearm of the sculpt is already bent a little, that is the way
    b.J_bend={}
    for sd in('Left','Right'):
        u=b.J[sd+'ForeArm']-b.J[sd+'Arm'];u=u/np.linalg.norm(u);f=b.J[sd+'Hand']-b.J[sd+'ForeArm'];f=f-u*(f@u);b.J_bend[sd]=f/np.linalg.norm(f)
    return b
STAND=dict(LeftArm=(.20,-1,.0),RightArm=(-.20,-1,.0),LeftForeArm=(.10,-1,.16),RightForeArm=(-.10,-1,.16),LeftHand=-55,RightHand=55,LeftUpLeg=(.11,-1,.0),RightUpLeg=(-.11,-1,.0),LeftLeg=(.05,-1,-.03),RightLeg=(-.05,-1,-.03),LeftFoot=(0,14),RightFoot=(0,-14))
def save(b,path):      # for research/player_gear.py
    bends(b);_,R,O=pose(b,STAND);Jm=np.array([b.J[n] for n in b.names]);np.savez(path,P=b.h.v[b.h.body[0]:b.h.body[-1]+1],Q=np.array([q for q in b.h.quads if len(q)==4]),W=b.W[b.h.body[0]:b.h.body[-1]+1],N=b.names,J=Jm,par=b.parent,R=R,T=O-np.einsum('ijk,ik->ij',R,Jm))
if __name__=='__main__':
    import sys;save(body(sys.argv[1],sys.argv[2]),sys.argv[3])
