# Fits a MakeHuman proxy (a .mhclo with its .obj: hair, brows, lashes, a beard) to the body research/athlete_build.py wrote to body.npz.
# Each of its points hangs from three points of the body, so it follows any head.
import os,numpy as np
def read_obj(p):      # points, texture coordinates, faces as [(point, texture), ...]
    V=[];T=[];F=[]
    for l in open(p,encoding='utf-8',errors='ignore'):
        a=l.split()
        if not a: continue
        if a[0]=='v': V.append([float(x) for x in a[1:4]])
        elif a[0]=='vt': T.append([float(x) for x in a[1:3]])
        elif a[0]=='f': F.append([tuple(int(x)-1 for x in q.split('/')[:2]) for q in a[1:]])
    return np.array(V),np.array(T),F
def read_clo(p):      # which three points, their weights, the offset, the three scales, and the shape's file
    vs=[];sc={};on=False;ob=None
    for l in open(p,encoding='utf-8',errors='ignore'):
        a=l.split()
        if not a or a[0][0]=='#': continue
        if a[0] in('x_scale','y_scale','z_scale'): sc[a[0][0]]=(int(a[1]),int(a[2]),float(a[3]))
        elif a[0]=='obj_file': ob=a[1]
        elif a[0]=='verts': on=True
        elif on and a[0][0].isdigit(): vs.append(([int(a[0])]*3,[1,0,0],[0,0,0]) if len(a)<6 else ([int(x) for x in a[:3]],[float(x) for x in a[3:6]],([float(x) for x in a[6:9]]+[0,0,0])[:3]))
        elif a[0]=='delete_verts': on=False
    return np.array([v[0] for v in vs]),np.array([v[1] for v in vs]),np.array([v[2] for v in vs]),sc,os.path.join(os.path.dirname(p),ob)
def fitted(path,work):      # points in metres on the game's body, triangles (n, 3, [point, texture]), texture coordinates
    D=np.load(work+'/base.npz');base,A,o,M=D['base'],D['a'],D['o'],D['M'];lo,S=float(D['lo']),float(D['S']);ix,w,of,sc,ob=read_clo(path)
    k=np.array([abs(base[sc[c][0],i]-base[sc[c][1],i])/sc[c][2] if c in sc else 1 for i,c in enumerate('xyz')]);p=(base[ix]*w[:,:,None]).sum(1)+of*k;p=((p-[0,lo,0])*S-A)@M.T+o
    V,T,F=read_obj(ob);return p,np.array([[f[0],f[i],f[i+1]] for f in F for i in range(1,len(f)-1)]),T
