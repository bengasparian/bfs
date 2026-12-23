# The faces: fourteen different men and five things a face can do, each made from MakeHuman's own face shapes (CC0 1.0) and the face units
# contributed to it by Mika Suominen (CC0 1.0). Read by research/athlete_build.py; web3d/faces.js gives each head its skin, hair and brows.
# A head is a mix of three ancestries, an age (0 young .. 1 old) and shapes with weights; 'x:' stands for both sides (l- and r-).
import os
HEADS={
 # name: (african, asian, caucasian, age, {shape: weight})
 'h01':(1,0,0,.12,{'head/head-oval':.5,'nose/nose-scale-horiz-incr':.5,'chin/chin-width-incr':.4,'x:cheek/cheek-bones-incr':.5,'x:ears/ear-wing-incr':.25}),
 'h02':(.9,0,.1,.30,{'head/head-square':.8,'chin/chin-width-incr':.9,'chin/chin-prominent-incr':.5,'nose/nose-width3-incr':.6,'eyebrows/eyebrows-trans-down':.6,'forehead/forehead-trans-forward':.3,'mouth/mouth-scale-horiz-incr':.5}),
 'h03':(.75,.05,.2,.05,{'head/head-scale-vert-incr':.6,'head/head-fat-decr':.9,'x:cheek/cheek-bones-incr':.9,'chin/chin-height-incr':.5,'nose/nose-scale-vert-incr':.5,'mouth/mouth-scale-horiz-incr':.4,'x:ears/ear-wing-incr':.5}),
 'h04':(1,0,0,.22,{'head/head-round':.8,'head/head-fat-incr':.35,'nose/nose-volume-incr':.7,'mouth/mouth-lowerlip-volume-incr':.6,'mouth/mouth-upperlip-volume-incr':.6,'x:eyes/eye-scale-incr':.4,'chin/chin-height-decr':.4}),
 'h05':(.55,0,.45,.10,{'head/head-diamond':.7,'x:cheek/cheek-bones-incr':.8,'nose/nose-hump-incr':.5,'nose/nose-width2-decr':.4,'chin/chin-triangle':.5,'eyebrows/eyebrows-angle-up':.6}),
 'h06':(.35,.1,.55,.34,{'head/head-rectangular':.8,'chin/chin-prominent-incr':.8,'chin/chin-cleft-incr':.6,'eyebrows/eyebrows-trans-forward':.8,'x:eyes/eye-height2-decr':.5,'nose/nose-scale-vert-incr':.4}),
 'h07':(0,0,1,.10,{'head/head-oval':.6,'nose/nose-scale-horiz-decr':.5,'nose/nose-point-up':.5,'chin/chin-triangle':.4,'x:eyes/eye-scale-incr':.3,'mouth/mouth-scale-horiz-decr':.3,'x:ears/ear-wing-incr':.6}),
 'h08':(0,0,1,.42,{'head/head-square':.9,'chin/chin-width-incr':.8,'chin/chin-prominent-incr':.6,'chin/chin-cleft-incr':.8,'eyebrows/eyebrows-trans-forward':1,'eyebrows/eyebrows-trans-down':.7,'nose/nose-hump-incr':.8,'mouth/mouth-upperlip-volume-decr':.5}),
 'h09':(0,0,1,.24,{'head/head-scale-vert-incr':.7,'head/head-fat-decr':.6,'nose/nose-scale-depth-incr':.7,'nose/nose-greek-incr':.6,'nose/nose-scale-vert-incr':.7,'chin/chin-height-incr':.6,'mouth/mouth-lowerlip-volume-decr':.4}),
 'h10':(0,.1,.9,.18,{'head/head-round':.7,'head/head-fat-incr':.5,'nose/nose-point-width-incr':.6,'nose/nose-scale-vert-decr':.4,'chin/chin-width-incr':.3,'x:cheek/cheek-volume-incr':.6,'x:eyes/eye-height2-decr':.3}),
 'h11':(0,1,0,.10,{'head/head-oval':.6,'x:cheek/cheek-bones-incr':.6,'chin/chin-triangle':.4,'nose/nose-scale-horiz-incr':.2,'eyebrows/eyebrows-trans-up':.3}),
 'h12':(.05,.95,0,.32,{'head/head-square':.7,'x:cheek/cheek-bones-incr':.7,'chin/chin-width-incr':.7,'eyebrows/eyebrows-trans-down':.5,'nose/nose-width1-incr':.5,'mouth/mouth-scale-horiz-incr':.4}),
 'h13':(.15,.45,.4,.20,{'head/head-triangular':.5,'nose/nose-greek-incr':.4,'nose/nose-hump-incr':.4,'mouth/mouth-lowerlip-volume-incr':.5,'eyebrows/eyebrows-angle-down':.5,'chin/chin-prominent-incr':.5,'x:eyes/eye-trans-out':.4}),
 'h14':(.6,.25,.15,.48,{'head/head-rectangular':.6,'head/head-fat-incr':.3,'nose/nose-volume-incr':.5,'mouth/mouth-laugh-lines-in':.8,'chin/chin-jaw-drop-incr':.4,'x:cheek/cheek-inner-decr':.5,'forehead/forehead-nubian-incr':.4}),
}
F='faceunits/'
MOODS={
 'blink':{F+'eyeBlinkLeft':1,F+'eyeBlinkRight':1},
 'joy':{F+'mouthSmileLeft':.85,F+'mouthSmileRight':.85,F+'cheekSquintLeft':.7,F+'cheekSquintRight':.7,F+'jawOpen':.26,F+'mouthUpperUpLeft':.35,F+'mouthUpperUpRight':.35,F+'browOuterUpLeft':.3,F+'browOuterUpRight':.3},
 'effort':{F+'browDownLeft':.9,F+'browDownRight':.9,F+'eyeSquintLeft':.7,F+'eyeSquintRight':.7,F+'noseSneerLeft':.6,F+'noseSneerRight':.6,F+'mouthStretchLeft':.6,F+'mouthStretchRight':.6,F+'jawOpen':.14,F+'mouthUpperUpLeft':.3,F+'mouthUpperUpRight':.3},
 'down':{F+'browInnerUp':.8,F+'mouthFrownLeft':.8,F+'mouthFrownRight':.8,F+'eyeSquintLeft':.35,F+'eyeSquintRight':.35,F+'mouthShrugLower':.4,F+'mouthPressLeft':.4,F+'mouthPressRight':.4},
 'open':{F+'jawOpen':.55,F+'browOuterUpLeft':.25,F+'browOuterUpRight':.25},
}
def recipe(name):      # -> [(target file without its ending, weight)]
    af,as_,ca,age,S=HEADS[name];o=[]
    for e,w in (('african',af),('asian',as_),('caucasian',ca)):
        if w: o+=[('macrodetails/%s-male-young'%e,w*(1-age)),('macrodetails/%s-male-old'%e,w*age)]
    for k,w in S.items():
        if k.startswith('x:'): d,n=k[2:].split('/');o+=[(d+'/l-'+n,w),(d+'/r-'+n,w)]
        else: o.append((k,w))
    return o
def find(name,*roots):
    for r in roots:
        p=os.path.join(r,name+'.target')
        if os.path.exists(p): return p
    raise SystemExit('no such face shape: '+name)
