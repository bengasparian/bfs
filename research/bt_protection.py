"""Baseball: does a great hitter on deck help the man at the plate ("protection")? Every plate appearance of 2022-2025, each hitter against himself with better and
worse hitters behind him, the pitcher's quality taken out.
    BFS_CACHE=<folder> python research/bt_protection.py
December 29, 2026: over 720,392 plate appearances a great hitter on deck (+.040 of weighted on-base average) was worth -.0012 +- .0012. Nothing, so BFS doesn't count it."""
import os, sys
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import sources as S, pranks as K
L=[]
for y in(2022,2023,2024,2025):
    d=S.sdv('mlb_pbp',f'mlb_pbp_{y}')
    d=d[d.event_type.notna()].copy();e=d.event_type;d=d[~(e.isin(K.NOTPA)|e.str.startswith('pickoff')|e.str.startswith('caught_stealing'))].sort_values(['game_pk','at_bat_index']);d['w']=d.event_type.map(K.WOBA).fillna(0);d['bb']=d.event_type.eq('walk').astype(float);d['y']=y
    n=d.groupby('batter_id').w.agg(['sum','size']);mu=d.w.mean();q=(n['sum']+mu*200)/(n['size']+200);pn=d.groupby('pitcher_id').w.agg(['sum','size']);pq=(pn['sum']+mu*200)/(pn['size']+200)
    g=d.groupby(['game_pk','half_inning']);d['nx']=g.batter_id.shift(-1);d['nq']=d.nx.map(q);d['b']=d.batter_id.map(q);d['p']=d.pitcher_id.map(pq);L.append(d[['w','bb','nq','b','p','y','batter_id']].dropna())
d=pd.concat(L);print(len(d), 'plate appearances')
for t in('w','bb'):
    # the same hitter with better and worse hitters behind him
    x=d.copy()
    for c in(t,'nq','p'):x[c]=x[c]-x.groupby(['y','batter_id'])[c].transform('mean')
    A=x[['nq','p']].values;b=np.linalg.lstsq(A,x[t].values,rcond=None)[0];r=x[t].values-A@b;se=np.sqrt(np.diag(np.linalg.inv(A.T@A))*r.var());print(t,'a great hitter on deck (+.040) is worth',round(b[0]*.04,5),'+-',round(se[0]*.04,5))
