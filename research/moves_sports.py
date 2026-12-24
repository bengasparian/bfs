# More recorded moves for the games, one file per sport (assets3d/moves_<sport>.json), from the same library as moves_build.py:
#   python research/moves_sports.py <cmu-mocap checkout>/data assets3d [sport]
# A move is (file, first, last, key[, how he is turned]) in 40ths of a second. "loop" moves are one stride (or one slide): the join is
# found by itself, his travel and turning are taken out and kept as a speed, so the game can run them at the pace he is moving.
# Stored as three whole numbers a bone (the fourth follows: every turn is a unit quaternion). Credit for the recordings: mocap.py.
import sys,json,base64,numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.ndimage import gaussian_filter1d
from mocap import bvh,world
from moves_build import MAP,REST,LEG
SRC,OUT=sys.argv[1:3];ONLY=sys.argv[3:]
C={}
def load(f):
    if f not in C:
        J,M=bvh(f'{SRC}/{int(f.split("_")[0]):03d}/{f}.bvh');M=np.concatenate([M[:1],M[1::3]]);Q,P=world(J,M);C[f]=(J,Q,P)
    return C[f]
# turn: 't' the way he travels from the start to the key frame, 'h0' the way his hips face at the start, 'v' the way his hips travel, 'c' the way his chest faces, 'h' the way his hips face (each averaged over the clip for a loop, at the
# key frame for a move), 'f:<bone>' the way that bone is moving at the key frame, or 'to:<bone>' from his hips to that bone at the key frame; the number after it is added on (degrees)
def clip(f,a,b,key=None,turn='c',add=0,loop=None,smooth=.6,ball=None,tk=None,ref=0,**kw):
    J,Q,P=load(f);ix={j['n']:k for k,j in enumerate(J) if j['n'] and not j['n'].endswith('_end')}
    k=LEG/(P[0,ix['LeftUpLeg'],1]-P[0,ix['LeftToeBase'],1]);P=P*k;Y0=P[ref,ix['LeftToeBase'],1]-.028;H=P[:,ix['Hips']]
    D={dst:Q[ix[src]]*Q[ix[src]][0].inv() for dst,src in MAP}
    for dst in REST:
        i=ix[dict(MAP)[dst]];c=[j for j in range(len(J)) if J[j]['p']==i][0];d0=Q[i][0].apply(J[c]['o']);cc,_=R.align_vectors([d0/np.linalg.norm(d0)],[REST[dst]]);D[dst]=D[dst]*cc
    if loop:     # the best place to join it up: the frame most like the first one, about one stride later
        g=np.arange(a,min(b,len(P)-1)+1);d=D['Hips'][g].apply([0,0,1]);T=R.from_euler('y',(-np.arctan2(d[:,0],d[:,2]))[:,None])
        F=np.concatenate([(T*D[n][g]).apply(ax)*(1.6 if 'Leg' in n or 'Foot' in n else 1) for n,_ in MAP if 'Toe' not in n for ax in([0,0,1],[0,1,0],[1,0,0])],1);best=None
        for i in range(min(loop[2],len(g)-loop[0]-1)):
            for L in range(loop[0],loop[1]+1):
                if i+L+1>=len(g): break
                e=np.linalg.norm(F[i+L]-F[i])+np.linalg.norm(F[i+L+1]-F[i+1])
                if best is None or e<best[0]: best=(e,a+i,L)
        e,a,L=best;b=a+L;key=a
    fr=np.arange(a,b+1)
    def ang(v): return np.arctan2(v[...,0],v[...,2])
    if turn=='v': v=gaussian_filter1d(H,3,axis=0);d=v[b]-v[a] if loop else v[min(key+5,len(v)-1)]-v[key-5]
    elif turn=='t': d=(H[key]-H[a])*[1,0,1]
    elif turn[:2]=='f:': d=P[key+2,ix[turn[2:]]]-P[key-1,ix[turn[2:]]]
    elif turn[:3]=='to:': t_=tk or key;d=P[t_,ix[turn[3:]]]-H[t_]
    elif turn=='h0': d=D['Hips'][a].apply([0,0,1])
    else:
        w=D['Spine1' if turn=='c' else 'Hips'].apply([0,0,1]);w[:,1]=0;d=w[fr].mean(0) if loop else w[key]
    yaw0=ang(d);T=R.from_euler('y',np.radians(add)-yaw0)
    h=T.apply(H-[0,Y0,0]);out={}
    if loop:     # straighten the drift in heading, then in place, over the clip
        n=b-a;hy=np.unwrap(ang((T*D['Hips'])[fr].apply([0,0,1])));dy=hy[-1]-hy[0];u=np.arange(n+1)/n;TT=R.from_euler('y',(-dy*(u-.5))[:,None])
        v=(h[b]-h[a])/n*40;h=h[fr]-h[a]*[1,0,1];h=h-np.outer(u,(h[-1]-h[0])*[1,0,1]);h[:,[0,2]]-=h[:,[0,2]].mean(0);out['v']=[round(float(v[0]),2),round(float(v[2]),2)]
        q=[(TT*(T*D[dst])[fr]).as_quat() for dst,_ in MAP]
        # the last third eases onto the start, so the join does not show
        K=max(4,n//3);nq=[]
        for x in q:
            for m in range(1,len(x)):
                if x[m]@x[m-1]<0: x[m]*=-1
            e_=R.from_quat(x[0])*R.from_quat(x[-1]).inv();rv=e_.as_rotvec();y=x.copy()
            for m in range(K+1): y[n-K+m]=(R.from_rotvec(rv*(m/K)**2*(3-2*m/K))*R.from_quat(x[n-K+m])).as_quat()
            nq.append(y)
        q=nq;h[:,1]+=(h[0,1]-h[-1,1])*np.clip((np.arange(n+1)-(n-K))/K,0,1);kf=0
    else:
        q=[]
        for dst,_ in MAP:
            x=(T*D[dst])[fr].as_quat()
            for m in range(1,len(x)):
                if x[m]@x[m-1]<0: x[m]*=-1
            x=gaussian_filter1d(x,smooth,axis=0);q.append(x/np.linalg.norm(x,axis=1,keepdims=True))
        base=h[key]*[1,0,1];h=gaussian_filter1d((h-base)[fr],smooth,axis=0);kf=key-a
    q=np.stack(q,1);q=q*np.where(q[...,3:]<0,-1,1)
    dat=np.concatenate([np.round(q[...,:3]*32767).astype('<i2').ravel(),np.round(h*4096).astype('<i2').ravel()])
    out.update(n=len(fr),fps=40,key=int(kf),q3=1,d=base64.b64encode(dat.tobytes()).decode())
    if loop: out['loop']=1
    if ball: out['rel']=int(P[a:b,ix[ball+'Hand'],1].argmin())      # the bottom of the push: the ball leaves his hand here
    for m in kw: out[m]=kw[m]
    info=dict(sec=round(len(fr)/40,2),v=out.get('v'),hip=[round(float(h[:,1].min()),2),round(float(h[:,1].max()),2)],trav=[round(float(x),2) for x in (h[-1]-h[0])]) 
    if loop: info['join']=round(float(best[0]),2);info['at']=(a,b);info['rel']=out.get('rel')
    return out,info
SPORTS=dict(
 basketball=dict(
  dribrun=dict(f='78_32',a=26,b=56,turn='v',loop=(20,24,6),ball='Right'),
  dribwalk=dict(f='06_02',a=100,b=200,turn='v',loop=(30,42,40),ball='Right'),
  dribback=dict(f='06_06',a=30,b=134,turn='h',loop=(28,46,50),ball='Right'),
  dribside=dict(f='06_08',a=10,b=114,turn='h',loop=(24,44,50),ball='Right'),
  dribstand=dict(f='06_12',a=195,b=240,turn='h',loop=(27,30,6),ball='Right'),
  driblow=dict(f='06_13',a=706,b=740,turn='h',loop=(17,20,8),ball='Right'),
  slide=dict(f='78_29',a=20,b=57,turn='c',loop=(16,24,14)),
  sprint=dict(f='16_46',a=1,b=46,turn='v',loop=(24,30,16)),      # elbows at a right angle, a real push off, both feet off the floor between steps
  cross=dict(f='06_13',a=676,b=708,key=690,turn='h'),
  tween=dict(f='06_13',a=1112,b=1142,key=1126,turn='h'),
  back=dict(f='06_13',a=806,b=838,key=823,turn='h'),
  spin=dict(f='78_13',a=1,b=52,key=24,turn='v'),
  spin2=dict(f='78_17',a=1,b=54,key=20,turn='v'),
  feint=dict(f='78_20',a=1,b=46,key=14,turn='h'),
  fake=dict(f='78_22',a=62,b=122,key=90,turn='c'),
  start=dict(f='78_32',a=4,b=44,key=18,turn='v'),
  layup=dict(f='124_06',a=84,b=186,key=138,turn='t'),
  pullup=dict(f='06_14',a=54,b=132,key=95,turn='c'),
  jumper2=dict(f='06_15',a=61,b=138,key=114,turn='c'),
  setshot=dict(f='124_03',a=128,b=215,key=169,turn='c')),
 baseball=dict(
  dash=dict(f='143_01',a=1,b=33,turn='v',loop=(26,30,3)),
  jog=dict(f='02_03',a=1,b=60,turn='v',loop=(24,38,14)),
  run5=dict(f='16_46',a=1,b=46,turn='v',loop=(24,30,16)),
  divef=dict(f='90_16',a=112,b=172,key=149,turn='t',add=169),
  toss=dict(f='141_11',a=78,b=126,key=105,turn='to:RightHand',tk=108),
  sling=dict(f='79_91',a=58,b=112,key=84,turn='to:RightHand',tk=90)),
 soccer=dict(
  place=dict(f='10_01',a=150,b=232,key=199,turn='f:RightFoot'),      # side foot, a short run
  curl=dict(f='10_05',a=54,b=132,key=100,turn='f:RightFoot'),
  laces=dict(f='10_06',a=90,b=170,key=137,turn='f:RightFoot'),
  drive=dict(f='11_01',a=82,b=172,key=136,turn='f:RightFoot'),        # everything he has
  jog=dict(f='02_03',a=1,b=60,turn='v',loop=(24,38,14)),
  run5=dict(f='16_46',a=1,b=46,turn='v',loop=(24,30,16)),
  leap=dict(f='13_40',a=16,b=104,key=60,turn='h0'),
  divef=dict(f='90_16',a=112,b=172,key=149,turn='t',add=169)),
 football=dict(
  dash=dict(f='143_01',a=1,b=33,turn='v',loop=(26,30,3)),       # flat out
  spinr=dict(f='78_17',a=1,b=54,key=20,turn='v'),
  run1=dict(f='78_12',a=2,b=34,turn='v',loop=(24,27,4)),       # a sprint
  run2=dict(f='127_08',a=5,b=40,turn='v',loop=(23,27,8)),      # long and upright
  run3=dict(f='127_06',a=28,b=58,turn='v',loop=(24,27,5)),     # high knees
  run4=dict(f='16_45',a=1,b=60,turn='v',loop=(22,32,20)),      # low and compact
  run5=dict(f='16_46',a=1,b=46,turn='v',loop=(24,30,16)),
  run6=dict(f='09_01',a=1,b=60,turn='v',loop=(22,32,14)),      # easy
  run7=dict(f='16_35',a=1,b=60,turn='v',loop=(22,34,20)),      # heavy
  jog=dict(f='02_03',a=1,b=60,turn='v',loop=(24,38,14)),
  shuffle=dict(f='78_29',a=20,b=57,turn='c',loop=(16,24,14)),
  juke=dict(f='127_14',a=10,b=46,key=26,turn='t'),
  cut=dict(f='127_10',a=14,b=50,key=32,turn='t'),
  push=dict(f='82_06',a=95,b=250,turn='v',loop=(55,100,50)),      # driving a heavy load: blocking
  hurdle=dict(f='127_25',a=12,b=60,key=33,turn='t'),
  roll=dict(f='127_23',a=14,b=84,key=40,turn='t'),
  divef=dict(f='90_16',a=112,b=172,key=149,turn='t',add=169),
  fallb=dict(f='90_18',a=18,b=80,key=45,turn='h0'),
  throw1=dict(f='79_91',a=48,b=112,key=84,turn='to:RightHand',tk=90),
  throw2=dict(f='34_02',a=284,b=338,key=317,turn='to:RightHand',tk=322),
  throw3=dict(f='33_01',a=168,b=205,key=187,turn='to:RightHand',tk=190)),
 boxing=dict(       # orthodox: left hand and left foot lead. Each is turned so that the punch goes straight ahead
  jab=dict(f='15_13',a=2801,b=2832,key=2813,turn='to:LeftHand',tk=2814),
  cross=dict(f='13_17',a=64,b=99,key=80,turn='to:RightHand',tk=81),
  cross2=dict(f='13_17',a=862,b=893,key=875,turn='to:RightHand',tk=875),
  bodyr=dict(f='14_03',a=1152,b=1182,key=1167,turn='to:RightHand',tk=1167),
  hook=dict(f='14_01',a=962,b=989,key=974,turn='to:LeftHand',tk=974),
  hook2=dict(f='15_13',a=2716,b=2748,key=2733,turn='to:LeftHand',tk=2734),
  upper=dict(f='17_10',a=709,b=742,key=724,turn='to:RightHand',tk=724),
  upper2=dict(f='14_03',a=817,b=850,key=831,turn='to:RightHand',tk=832),
  bodyl=dict(f='15_13',a=2179,b=2210,key=2194,turn='to:LeftHand',tk=2195),
  hookr=dict(f='79_08',a=95,b=122,key=107,turn='to:RightHand',tk=107),
  duck=dict(f='17_10',a=228,b=258,key=244,turn='c',add=-30)),
 floor=dict(        # getting up: from his front, from his back
  upf=dict(f='140_01',a=56,b=205,key=150,ref=205,turn='h'),
  upb=dict(f='140_08',a=61,b=222,key=190,ref=222,turn='h')))
if __name__=='__main__':
    for sp,L in SPORTS.items():
        if ONLY and sp not in ONLY: continue
        o={'bones':[a for a,_ in MAP],'moves':{}}
        for n,m in L.items():
            o['moves'][n],i=clip(**m);print(sp,n,i)
        s=json.dumps(o,separators=(',',':'));open(f'{OUT}/moves_{sp}.json','w').write(s);print(sp,len(s),'bytes')
