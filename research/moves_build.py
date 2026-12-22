# Puts real motion-capture moves on the BFS athletes: a pitcher's delivery, a batter's swing, jump shots, kicks and a goalie's shuffle.
#   python research/moves_build.py <cmu-mocap checkout>/data assets3d/moves.json
# For every bone we keep how far it has turned from the T-pose; the athletes start from a T-pose too, so the same turns move them
# the same way (web3d/core.js, ath.move). Each move is turned to face +z (or, for the batter, to hit toward his left, +x), slowed
# to 40 frames a second and stored in whole numbers. Credit for the recordings: see mocap.py.
import sys,json,base64,numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.ndimage import gaussian_filter1d
from mocap import bvh,world
SRC,OUT=(sys.argv+['',''])[1:3]
MAP=[('Hips','Hips'),('Spine','LowerBack'),('Spine1','Spine'),('Spine2','Spine1'),('Neck','Neck1'),('Head','Head')]+[(s+b,s+b) for s in('Left','Right') for b in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase')]
REST={}
for s,X in(('Left',1),('Right',-1)): REST[s+'Arm']=REST[s+'ForeArm']=[X,0,0];REST[s+'UpLeg']=REST[s+'Leg']=[0,-1,0]
LEG=.968-.028       # the athletes' hip height above the toe joint; the recordings are scaled to it
def clip(f,a,b,key,face,fps=40):
    J,M=bvh(f'{SRC}/{f}');Q,P=world(J,M);ix={j['n']:k for k,j in enumerate(J) if j['n'] and not j['n'].endswith('_end')};k=LEG/(P[0,ix['LeftUpLeg'],1]-P[0,ix['LeftToeBase'],1]);P=P*k;Y0=P[0,ix['LeftToeBase'],1]-.028
    # which way the move goes: the horizontal direction of a joint's speed, or the way the chest faces, at the key frame
    if face[0]=='v': v=gaussian_filter1d(P[:,ix[face[1]]],3,axis=0);d=v[key+5]-v[key-5]
    else: d=(Q[ix['Spine1']][key]*Q[ix['Spine1']][0].inv()).apply([0,0,1])
    yaw=np.arctan2(d[0],d[2]);T=R.from_euler('y',(face[2] if len(face)>2 else 0)-yaw);fr=np.arange(key-round((key-a)/(120/fps))*(120/fps),b+1,120/fps).round().astype(int);fr=fr[(fr>0)&(fr<len(M))];out=[]
    for dst,src in MAP:
        i=ix[src];D=Q[i]*Q[i][0].inv()
        if dst in REST:
            c=[j for j in range(len(J)) if J[j]['p']==i][0];d0=Q[i][0].apply(J[c]['o']);C,_=R.align_vectors([d0/np.linalg.norm(d0)],[REST[dst]]);D=D*C
        q=(T*D)[fr].as_quat();
        for n in range(1,len(q)):
            if q[n]@q[n-1]<0: q[n]*=-1
        q=gaussian_filter1d(q,.6,axis=0);q/=np.linalg.norm(q,axis=1,keepdims=True);out.append(q)
    h=T.apply(P[:,ix['Hips']]-[0,Y0,0]);base=h[key]*[1,0,1];h=gaussian_filter1d((h-base)[fr],.6,axis=0)
    data=np.concatenate([np.round(np.stack(out,1)*32767).astype('<i2').ravel(),np.round(h*4096).astype('<i2').ravel()])
    toes={s:np.round(((T.apply(P[:,ix[s+'Foot']]-[0,Y0,0]))-base)[key],2).tolist() for s in('Left','Right')}
    return dict(n=len(fr),fps=fps,key=int(np.argmin(abs(fr-key))),d=base64.b64encode(data.tobytes()).decode()),toes
MOVES=dict(
 pitch=('124/124_01.bvh',290,575,447,('v','RightHand')),
 swing=('124/124_07.bvh',262,440,342,('v','RightHand',np.pi/2)),
 jumper=('124/124_05.bvh',285,520,430,('c',)),
 freethrow=('124/124_04.bvh',520,700,617,('c',)),
 kick=('010/10_03.bvh',1,300,137,('v','RightFoot')),
 kick2=('010/10_02.bvh',250,440,351,('v','RightFoot')),
 shuffle=('102/102_27.bvh',1,170,86,('c',)),
)
if __name__=='__main__':
    o={'bones':[a for a,_ in MAP],'moves':{}}
    for n,a in MOVES.items(): o['moves'][n],t=clip(*a);print(n,{k:v for k,v in o['moves'][n].items() if k!='d'},'feet at the key frame',t)
    json.dump(o,open(OUT,'w'),separators=(',',':'));print(len(json.dumps(o)),'bytes')
