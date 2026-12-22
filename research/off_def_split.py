"""do offense and defense that add up to BFS Power predict the next week's team scores better than the separate fit?"""
# python research/off_def_split.py nba 2027. December 2026: better in 17 of 35 seasons over seven sports, worse in all five NFL seasons: not adopted.
import sys,os,numpy as np,pandas as pd
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports import games as G
from sports.model import Model,elo,elo_at,off_def,PARAMS
s,cur=sys.argv[1],int(sys.argv[2]);M=Model(s,roster=False)
g=(G.from_nflverse(cur) if s=='nfl' else G.from_sdv(s,cur));g=g[g.done].sort_values('t',kind='stable').reset_index(drop=True)
if s=='ncaaf':g=g[(g.div_h=='fbs')&(g.div_a=='fbs')].reset_index(drop=True)
if s=='ncaam':
    n=pd.concat([g.season.astype(str)+g.home,g.season.astype(str)+g.away]).value_counts();g=g[((g.season.astype(str)+g.home).map(n)>=12)&((g.season.astype(str)+g.away).map(n)>=12)].reset_index(drop=True)
_,_,EH,_=elo(g,**{k:PARAMS[s]['elo'][k] for k in('K','home','revert','mov')})
tot=[]
for y in range(cur-4,cur+1):
    c=g[g.season==y]
    if len(c)<100:continue
    st=float(c.t.min());teams=sorted(set(c.home)|set(c.away));r=[]
    step=21 if s=='ncaam' else 14 if s in('nba','nhl','mlb') else 7
    for d in np.arange(st+21,float(c.t.max()),step):
        nx=c[(c.t>=d)&(c.t<d+7)];
        if not len(nx):continue
        h=g[(g.season>=y-1)&(g.t<d)];al=sorted(set(h.home)|set(h.away)|set(teams));R,_=M.ratings(g,al,d,y)
        P=M.power(R,elo_at(EH,d,st,PARAMS[s]['elo']['revert']),teams);m=np.mean(list(P.values()));P={t:v-m for t,v in P.items()}
        o,e=off_def(g,al,d,y,M.p['half'],M.p['carry']);mo=np.mean([o[t] for t in teams]);me=np.mean([e[t] for t in teams])
        mu=h.hs.mean()/2+h.as_.mean()/2;hh=(h.hs.mean()-h.as_.mean())/2
        for a,b,x,z,ne in zip(nx.home,nx.away,nx.hs,nx.as_,nx.neutral):
            q=lambda t:(P[t]-(o[t]-mo)-(e[t]-me))/2
            for u,v,pt,k in((a,b,x,1),(b,a,z,-1)):
                A=mu+(0 if ne else k*hh)+o[u]-mo-(e[v]-me);r.append((pt,A,A+q(u)-q(v)))
    r=np.array(r,float);f=lambda j:np.sqrt(np.mean((r[:,0]-r[:,j])**2));print(s,y,len(r),'separate',round(f(1),4),'adds up',round(f(2),4),'better' if f(2)<f(1) else 'WORSE',flush=True)
