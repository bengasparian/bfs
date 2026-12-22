"""Should baseball ratings adjust for the ballpark?   BFS_CACHE=<season files> python research/park_bt.py
fair test: rate each man on seasons before y with and without the park, then ask which lines up better with his y season in ROAD games only (many parks, so no home park in the answer)"""
import sys,os,json,numpy as np,pandas as pd;import os.path as P;sys.path.insert(0,P.join(P.dirname(P.abspath(__file__)),'..'))
from sports import pranks as K,sources as S
S.STATS.setdefault('fail',[]);M=json.load(open(K.HERE+'/players_model.json'))['mlb'];Y=range(2016,2027);T={}
L=[]
for y in Y: t=K.mlb_table(y,False);t['season']=y;L.append(t)
T['b']=pd.concat(L,ignore_index=True);A,B=T['b'].copy(),T['b'].copy();q=A.pf.astype(float);hit=A.grp=='BAT'     # mlb_table adjusts hitters: 0 = nobody adjusted, 1 = everybody
for c in ('w','xw'): A[c]=A[c].astype(float).where(~hit,A[c].astype(float)*q);B[c]=B[c].astype(float).where(hit,B[c].astype(float)/q)
T={'0':A,'1':B}
R=[]
for y in Y:
    d=S.sdv("mlb_pbp",f"mlb_pbp_{y}");g=S.sdv("mlb_schedules",f"mlb_schedule_{y}").drop_duplicates('game_pk').set_index('game_pk');d=d[d.event_type.notna()&d.game_pk.isin(g[g.game_type=='R'].index)];e=d.event_type;d=d[~(e.isin(K.NOTPA)|e.str.startswith('pickoff')|e.str.startswith('caught'))];w=d.event_type.map(K.WOBA).fillna(0);top=d.half_inning.eq('top')
    for p,c,m in(('b','batter_id',top),('p','pitcher_id',~top)):
        q=w[m].groupby(d[c][m]).agg(['mean','size']);R.append(pd.DataFrame({'pid':p+q.index.astype(int).astype(str),'season':y,'t':q['mean'].values,'n':q['size'].values}))
R=pd.concat(R)
for g,m,mn in(('BAT',M['bat'],130),('PIT',M['pit'],110)):
    Z={}
    for pk in '01':
        d=T[pk];d=d[d.grp==g].copy();d[list(m['w'])]=d[list(m['w'])].astype(float).fillna(0)
        for y in range(2018,2027):
            h=d[(d.season<y)&(d.season>=y-3)];f=K.level(h,list(m['w']),y-1,m['dec'],m['reg'],None);f=f[f.n_eff>=100];Z[pk,y]=sum(f[c]*k for c,k in m['w'].items())
    out=[]
    for y in range(2018,2027):
        r=R[(R.season==y)&(R.n>=mn)].set_index('pid');z=pd.DataFrame({'a':Z['0',y],'b':Z['1',y]}).join(r,how='inner');wt=z.n;c=lambda u:np.cov(z[u],z.t,aweights=wt)[0,1]/np.sqrt(np.cov(z[u],aweights=wt)*np.cov(z.t,aweights=wt));out.append((y,len(z),round(float(c('a')),4),round(float(c('b')),4)))
    o=np.array(out);print(g,out);print(g,'mean without',o[:,2].mean().round(4),'with park',o[:,3].mean().round(4),'better in',int((o[:,3]>o[:,2]).sum()),'of',len(o))
