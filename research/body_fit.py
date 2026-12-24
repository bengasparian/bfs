# How real men are built, for web3d/frame.js.
#   python research/body_fit.py <ANSUR_II_MALE_Public.csv> <folder with _<sport>0/drape.npz>  ->  web3d/frame_data.js
# ANSUR II is the US Army's 2012 survey of 4,082 men, measured by hand (public release; tools.openlab.psu.edu/publicData). For each measure this fits
# size = a + b * height + c * weight, so a man of any height and weight gets the bones and girths people of that size really have.
# It also measures the pattern bodies the uniforms are cut on, so the game knows how far each part has to move to match.
import sys,os,csv,json,numpy as np
from scipy.spatial import ConvexHull
CSV,WORK=sys.argv[1:3];HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R=list(csv.DictReader(open(CSV,encoding='latin-1')));c=lambda k:np.array([float(r[k]) for r in R]);H=c('stature')/10;W=c('weightkg')/10;X=np.c_[np.ones(len(H)),H,W]
WANT=dict(acromion='acromialheight',biacromial='biacromialbreadth',bideltoid='bideltoidbreadth',upper='acromionradialelength',fore='radialestylionlength',hand='handlength',troch='trochanterionheight',knee='kneeheightmidpatella',foot='footlength',
 chestW='chestbreadth',chestD='chestdepth',waistW='waistbreadth',waistD='waistdepth',hipW='hipbreadth',hipD='buttockdepth',head='headcircumference',neck='neckcircumference',biceps='bicepscircumferenceflexed',forearm='forearmcircumferenceflexed',thigh='thighcircumference',calf='calfcircumference',cervicale='cervicaleheight')
fit={k:[float('%.5g'%x) for x in np.linalg.lstsq(X,c(v)/10,rcond=None)[0]] for k,v in WANT.items() if v in R[0]}
sd={k:float((c(WANT[k])/10-X@np.linalg.lstsq(X,c(WANT[k])/10,rcond=None)[0]).std()) for k in fit}
def girth(q):      # the length of a tape round these points
    h=ConvexHull(q);p=q[h.vertices];return float(np.linalg.norm(p-np.roll(p,1,0),axis=1).sum())
can={}
for d in sorted(os.listdir(WORK)):
    f=os.path.join(WORK,d,'drape.npz')
    if d[0]!='_' or not os.path.exists(f): continue
    B=np.load(f);N=[str(n) for n in B['names']];P=B['pos'];w=B['W'];J=dict(zip(N,B['joints']));ok=np.zeros(len(P),bool);ok[np.unique(B['F'])]=1;P=P[ok];w=w[ok];I=N.index      # (the skin only: the file also holds helper points that are never drawn)
    def ring(a,b,lo,hi,bones):      # the thickest (in cm) between two places along a limb
        ax=J[b]-J[a];L=np.linalg.norm(ax);ax/=L;e1=np.cross(ax,[0,0,1.] if abs(ax[2])<.9 else [0,1.,0]);e1/=np.linalg.norm(e1);e2=np.cross(ax,e1);m=w[:,[I(x) for x in bones]].sum(1)>.5;q=P[m]-J[a];s=q@ax/L;o=[]
        for t in np.linspace(lo,hi,12):
            k=np.abs(s-t)*L<.012
            if k.sum()>8: o.append(girth(np.c_[q[k]@e1,q[k]@e2]))
        return max(o)*100
    arm=w[:,[I(n) for n in N if 'Arm' in n or 'Hand' in n]].sum(1)
    def slab(y,dy=.012): k=(np.abs(P[:,1]-y)<dy)&(arm<.35);q=P[k];return float(np.ptp(q[:,0])*100),float(np.ptp(q[:,2])*100)
    hip=max((slab(y) for y in np.arange(.84,.97,.01)),key=lambda t:t[0]);hip=(hip[0],max(slab(y)[1] for y in np.arange(.86,1.0,.01)));ch=(slab(1.21)[0],slab(1.30)[1]);wa=slab(1.075)      # the chest's width is read under the armpits: with the arms held out, the muscles there spread it
    can[('goalie' if d.endswith('1') else d[1:-1])]={k:round(v,2) for k,v in dict(chestW=ch[0],chestD=ch[1],waistW=wa[0],waistD=wa[1],hipW=hip[0],hipD=hip[1],neck=ring('Neck','Head',.2,.6,['Neck']),biceps=ring('LeftArm','LeftForeArm',.45,.70,['LeftArm']),forearm=ring('LeftForeArm','LeftHand',.12,.35,['LeftForeArm']),thigh=ring('LeftUpLeg','LeftLeg',.18,.35,['LeftUpLeg']),calf=ring('LeftLeg','LeftFoot',.2,.45,['LeftLeg']),top=float(P[w[:,I('Head')]>.5][:,1].max()*100)).items()}
    print(d,can[('goalie' if d.endswith('1') else d[1:-1])])
open(os.path.join(HERE,'web3d','frame_data.js'),'w',encoding='utf-8',newline='\n').write('// Written by research/body_fit.py. FIT: size in centimetres = a + b * height (cm) + c * weight (kg), from the 4,082 men of ANSUR II.\n// CAN: the same measures on the pattern bodies the uniforms are cut on.\nexport const FIT='+json.dumps(fit,separators=(',',':'))+';\nexport const CAN='+json.dumps(can,separators=(',',':'))+';\n')
print('spread between men of one height and weight (cm):',{k:round(v,1) for k,v in sd.items()})
