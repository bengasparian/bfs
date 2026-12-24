# The human the players are built on, straight from the sculpt (MakeHuman's, CC0): nothing is bent onto another skeleton. The joints are the
# sculpt's own, placed where the sculptor put them, so hips, seat, groin and shoulders keep the shape of a real man.
#   from human import Human;  h=Human(makehuman,muscle=.8,weight=.1,...)  ->  h.v (points, metres, feet on 0), h.quads, h.joint['l-knee'], h.weights
import os,json,numpy as np
class Human:
    def __init__(s,mh,muscle=.7,weight=0.,tall=1.80,african=.34,asian=.33,extra=(),art=None):
        s.D=os.path.join(mh,'makehuman','data');V=[];T=[];G={};g=None
        for l in open(os.path.join(s.D,'3dobjs','base.obj')):
            a=l.split()
            if not a: continue
            if a[0]=='v': V.append([float(x) for x in a[1:4]])
            elif a[0]=='vt': T.append([float(x) for x in a[1:3]])
            elif a[0]=='g': g=a[1];G.setdefault(g,[])
            elif a[0]=='f': G[g].append([tuple(int(x)-1 for x in q.split('/')[:2]) for q in a[1:]])
        s.n=len(V);s.uv=np.array(T);s.groups=G;v=np.array(V)
        # muscle 0 average, 1 most; weight -1 light, 0 average, 1 heavy
        for m,mw in (('maxmuscle',muscle),('averagemuscle',1-muscle)):
            for w,ww in (('averageweight',1-abs(weight)),('maxweight' if weight>0 else 'minweight',abs(weight))):
                if mw*ww: v=v+mw*ww*s.target('macrodetails/universal-male-young-%s-%s'%(m,w))
        for e,w in (('african',african),('asian',asian),('caucasian',1-african-asian)):
            if w: v=v+w*s.target('macrodetails/%s-male-young'%e)
        for n,w in extra: v=v+w*s.target(n)
        s.body=np.unique([i for f in G['body'] for i,_ in f]);lo=v[s.body][:,1].min();k=tall/np.ptp(v[s.body][:,1]);s.k=k;s.v=(v-[0,lo,0])*k
        s.quads=[[i for i,_ in f] for f in G['body']];s.joint={q[6:]:s.v[np.unique([i for f in G[q] for i,_ in f])].mean(0) for q in G if q.startswith('joint-')}
        s.weights=json.load(open(os.path.join(s.D,'rigs','default_weights.mhw')))['weights']
    def target(s,p):
        d=np.zeros((s.n,3))
        for l in open(os.path.join(s.D,'targets',p+'.target')):
            a=l.split()
            if len(a)>=4 and a[0][0]!='#': d[int(a[0])]=[float(x) for x in a[1:4]]
        return d
    def tape(s):      # what he measures, in centimetres
        J=s.joint;d=lambda a,b:float(np.linalg.norm(J[a]-J[b])*100);return dict(shoulder_joints=d('l-shoulder','r-shoulder'),upper_arm=d('l-shoulder','l-elbow'),forearm=d('l-elbow','l-hand'),hip_joints=d('l-upper-leg','r-upper-leg'),thigh=d('l-upper-leg','l-knee'),shin=d('l-knee','l-ankle'),hip_height=float(J['l-upper-leg'][1]*100))
