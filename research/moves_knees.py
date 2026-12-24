# Knees in the recorded moves bend one way only. One clip of the library (79_91: throw1 and sling) has him standing on knees that bend forwards, which the games' joint
# rules (web3d/joints.js) can only answer by wringing his hips. The knee is put on the other side of the line from hip to ankle: hips and feet stay exactly where they were.
#   python research/moves_knees.py [--check]      (--check: fails when a knee is bent the wrong way in a third of a move or more)
import json,base64,os,sys
import numpy as np
from scipy.spatial.transform import Rotation as R
HERE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets3d');FILES=['moves','moves_baseball','moves_basketball','moves_football','moves_soccer'];CHECK='--check' in sys.argv
D=np.array([0,-1.,0]);THIGH,SHIN=.437,.424      # metres, on the games' man of 1.80 m
un=lambda v:v/(np.linalg.norm(v,axis=1,keepdims=True)+1e-12)
def swing(q,a,b):      # turned by the smallest turn that takes a to b
    c=np.cross(a,b);s=np.linalg.norm(c,axis=1);return R.from_rotvec(un(c)*np.arctan2(s,(a*b).sum(1))[:,None])*q
bad=0
for f in FILES:
    P=os.path.join(HERE,f+'.json');J=json.load(open(P,encoding='utf-8'));B=J['bones'];nb=len(B);ch=0
    for n,m in J['moves'].items():
        a=np.frombuffer(base64.b64decode(m['d']),'<i2').copy();k=3 if m.get('q3') else 4;N=m['n']*nb;q=a[:N*k].reshape(N,k)/32767.
        if k==3: q=np.c_[q,np.sqrt(np.maximum(0,1-(q**2).sum(1)))]
        q=q.reshape(m['n'],nb,4)
        for L in('Left','Right'):
            iu,il=B.index(L+'UpLeg'),B.index(L+'Leg');U=R.from_quat(q[:,iu]);S=R.from_quat(q[:,il]);u=U.apply(D);v=S.apply(D);w=U.inv().apply(v);bend=np.degrees(np.arctan2(-w[:,2],np.hypot(w[:,0],w[:,1])))
            if np.mean(bend<-8)<.33: continue
            print('%-17s %-8s %s knee bends forwards, up to %d degrees'%(f,n,L.lower(),-bend.min()))
            if CHECK: bad+=1;continue
            ax=un(THIGH*u+SHIN*v);t=(bend<0)[:,None];u2=np.where(t,2*(u*ax).sum(1)[:,None]*ax-u,u);v2=np.where(t,2*(v*ax).sum(1)[:,None]*ax-v,v)
            for i_,G in((iu,swing(U,u,u2)),(il,swing(S,v,v2))):
                g=G.as_quat();g=g*np.where(g[:,3:]<0,-1,1) if k==3 else g*np.where((g*q[:,i_]).sum(1)<0,-1,1)[:,None]
                for i in range(m['n']): s=(i*nb+i_)*k;a[s:s+k]=np.round(g[i,:k]*32767).astype('<i2')
            ch+=1
        m['d']=base64.b64encode(a.tobytes()).decode()
    if ch: open(P,'w',encoding='utf-8',newline='').write(json.dumps(J,separators=(',',':'),ensure_ascii=False))
if bad: sys.exit('BAD: %d knees bend the wrong way'%bad)
print('knees ok')
