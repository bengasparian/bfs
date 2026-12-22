# Reads CMU motion-capture recordings (BVH) and turns them onto the BFS athletes' skeleton.
# The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
# (Free to use, also inside products; the recordings themselves are not for resale.) BVH conversion by B. Hahne, cgspeed.com.
import re,numpy as np
from scipy.spatial.transform import Rotation as R
def bvh(path):
    t=open(path).read();h,m=t.split('MOTION');tok=re.findall(r'[^\s]+',h);st=[];J=[];i=0;ch=0
    while i<len(tok):
        k=tok[i]
        if k in('ROOT','JOINT'): J.append(dict(n=tok[i+1],p=st[-1] if st else -1,o=None,c=None,ci=0));cur=len(J)-1;i+=2
        elif k=='End': J.append(dict(n=J[st[-1]]['n']+'_end',p=st[-1],o=None,c=[],ci=0));cur=len(J)-1;i+=2
        elif k=='{': st.append(cur);i+=1
        elif k=='}': st.pop();i+=1
        elif k=='OFFSET': J[st[-1]]['o']=np.array(list(map(float,tok[i+1:i+4])));i+=4
        elif k=='CHANNELS': c=int(tok[i+1]);J[st[-1]]['c']=tok[i+2:i+2+c];J[st[-1]]['ci']=ch;ch+=c;i+=2+c
        else: i+=1
    L=m.strip().split('\n');D=np.array([list(map(float,x.split())) for x in L[2:] if x.strip()]);return J,D
def world(J,D):      # every joint's world rotation and position, frame by frame (frame 0 is the T-pose)
    n=len(D);Q=[None]*len(J);P=np.zeros((n,len(J),3))
    for k,j in enumerate(J):
        c=j['c'];rot=[x for x in c if 'rot' in x];r=R.identity(n);off=np.tile(j['o'],(n,1))
        if rot: r=R.from_euler(''.join(x[0] for x in rot),D[:,[j['ci']+c.index(x) for x in rot]],degrees=True)
        if any('pos' in x for x in c): off=D[:,[j['ci']+c.index(a+'position') for a in 'XYZ']]
        if j['p']<0: Q[k]=r;P[:,k]=off
        else: Q[k]=Q[j['p']]*r;P[:,k]=P[:,j['p']]+Q[j['p']].apply(off)
    return Q,P
