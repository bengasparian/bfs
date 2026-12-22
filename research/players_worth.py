"""Baseball and hockey player rankings: does playing time belong in them?

Part "votes": how high the players MVP, Cy Young, Hart and Norris voters picked stand on each version of the list (basketball's MVP too).
Part "next": how well each version calls the value players give the season after.
First run "tables" once per sport to build the season tables. Results (2016-2026): baseball's MVP votes went from a typical place of 22 to 11 and the
Cy Young's from 12 to 5, and the next season was called better in 7 of 7; hockey's Hart votes went from 5 to 4; basketball gained nothing, so it stays per minute.

    BFS_CACHE=folder python research/players_worth.py tables mlb 2017 2026
    BFS_CACHE=folder python research/players_worth.py votes mlb     (or nba, nhl)
    BFS_CACHE=folder python research/players_worth.py next mlb
"""
import sys, os, json, numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports import pranks as Q, sources as S
from scipy.stats import spearmanr
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CACHE = S.CACHE; what = sys.argv.pop(1)
if what == 'tables':
    sp=sys.argv[1];M=Q.MODEL[sp];V=json.load(open(HERE+'/sports/award_votes.json'))[sp]
    def tab(y):
        f=CACHE+f'/pr1_{sp}_{y}.parquet'
        if os.path.exists(f):t=pd.read_parquet(f)
        else:
            try:t={'nba':Q.bball_table('nba'),'nhl':Q.nhl_table,'mlb':Q.mlb_table}[sp](y,False)
            except Exception as e:print(y,'no',str(e)[:60]);return None
            if t is None:print(y,'none');return None
            t['pid']=t.pid.astype(str)
        return t.assign(season=y)
    Y=range(int(sys.argv[2]),int(sys.argv[3])+1);D=pd.concat([t for t in map(tab,Y) if t is not None],ignore_index=True)
    if sp=='mlb':K=json.load(open(CACHE+'/mlb_names.json'));D['nm']=D.pid.str[1:].map(K).fillna(D.nm)
    D.to_parquet(CACHE+f'/worth_{sp}.parquet');print(sp,sorted(D.season.unique()))

if what == 'votes':
    V=json.load(open(HERE+'/sports/award_votes.json'))
    def score(nm,rank_by,votes):
        """how high the voters' choices stand: vote-weighted mean of log2(rank); and the rank match among the players with votes"""
        if sp=='nhl':nm=nm.str.replace(r'^(\S)\S*\s',r'\1 ',regex=True);votes=[(n[0]+' '+n.split(' ',1)[1],w) for n,w in votes if ' ' in n]
        r=rank_by.rank(ascending=False);k=nm.map(Q.nk);b=pd.Series(r.values,index=k.values).groupby(level=0).min();x=[(b[Q.nk(n)],w) for n,w in votes if Q.nk(n) in b.index]
        if len(x)<3:return None
        a=np.array(x,float);return (np.log2(a[:,0])*a[:,1]).sum()/a[:,1].sum(),spearmanr(-a[:,0],a[:,1])[0],(a[:5,0]<=10).mean()
    def show(tag,R):
        R=[x for x in R if x]
        if not R:print(tag,'none');return
        a=np.array(R);print(f'   {tag:32s} seasons {len(R)} | typical rank of a vote {2**a[:,0].mean():6.1f} | match among voted {a[:,1].mean():.3f} | top-5 vote-getters in our top 10: {100*a[:,2].mean():.0f}%',flush=True)
    for sp in sys.argv[1:]:
        D=pd.read_parquet(CACHE+f'/worth_{sp}.parquet');M=Q.MODEL[sp];print(sp);res={}
        for y in sorted(D.season.unique()):
            d=D[D.season==y];ys=str(y)
            if sp=='nba':
                if ys not in V[sp]['mvp']:continue
                D['grp']='ALL';L=Q.level(D,list(M['w']),y,1,M['reg'],M['prior'],only=True);v=sum(L[c]*k for c,k in M['w'].items());x=d.set_index('pid').join(v.rename('v'));x['v']=x.v;x=x[x.den>.35*x.den.nlargest(300).median()]
                res.setdefault('per minute (now)',[]).append(score(x.nm,x.v,V[sp]['mvp'][ys]))
                for rp in(-1,-2,-3,-5):res.setdefault(f'above {rp} x minutes a game',[]).append(score(x.nm,(x.v-rp)*x.mpg,V[sp]['mvp'][ys]));res.setdefault(f'above {rp} x season minutes',[]).append(score(x.nm,(x.v-rp)*x.den,V[sp]['mvp'][ys]))
            if sp=='nhl':
                if ys not in V[sp]['hart']:continue
                P=[]
                for g in 'FD':
                    e=D[D.grp==g];L=Q.level(e,list(M['w']),y,1,M['reg'],only=True);v=sum(L[c]*k for c,k in M['w'].items());x=e[e.season==y].set_index('pid');x['v']=v;top=x.den.nlargest(288 if g=='F' else 160).index;s=x.v.reindex(top);x['z']=(x.v-s.mean())/s.std()*M['acc'][g];x['m']=s.mean();x['sd']=s.std();P.append(x)
                x=pd.concat(P);x=x[x.den>6.5*x.gp.max()];x['toi']=x.den/x.gp;h=[(n,w) for n,w in V[sp]['hart'][ys]]
                res.setdefault('per minute, by position (now)',[]).append(score(x.nm,x.z,h))
                for k in(.5,1,1.5,2):res.setdefault(f'goals above ({k} sd under avg) x ice time',[]).append(score(x.nm,(x.v-x.m+k*x.sd)*x.toi,h))
                if ys in V[sp]['norris']:
                    q=x[x.grp=='D'];res.setdefault('Norris per minute (now)',[]).append(score(q.nm,q.z,V[sp]['norris'][ys]))
                    for k in(.5,1,2):res.setdefault(f'Norris {k} x ice time',[]).append(score(q.nm,(q.v-q.m+k*q.sd)*q.toi,V[sp]['norris'][ys]))
            if sp=='mlb':
                z0=lambda c:D[c].fillna(0);D['runs']=np.where(D.grp=='BAT',sum(z0(c)*k for c,k in M['bat']['w'].items())/1.2+.7*(z0('oaa')+z0('frm'))+D.pos.map(Q.POSADJ).fillna(0)*D.den/600,-sum(z0(c)*k for c,k in M['pit']['w'].items())/1.2-np.where(D.pos=='RP',.009,0)*D.den)
                P=[]
                for g,m,n in(('BAT','bat',270),('PIT','pit',300)):
                    e=D[D.grp==g];v=Q.level(e,['runs'],y,1,M[m]['reg'],only=True).runs;x=e[e.season==y].set_index('pid');x['v']=v;s=x.v.reindex(x.den.nlargest(n).index);x['z']=(x.v-s.mean())/s.std()*M[m]['acc'];x['m']=s.mean();P.append(x)
                x=pd.concat(P);x=x[x.den>=np.where(x.pos=='RP',130,200)*x.den.max()/750]
                for lg in('al','nl'):
                    if ys not in V[sp][lg+'mvp']:continue
                    vt=V[sp][lg+'mvp'][ys];cy=V[sp][lg+'cy'].get(ys) or []
                    res.setdefault('MVP per appearance (now)',[]).append(score(x.nm,x.z,vt));p=x[x.grp=='PIT'];res.setdefault('CY per appearance (now)',[]).append(score(p.nm,p.z,cy))
                    for rb,rp in((20,14),(20,20),(20,30)):
                        val=(x.v-x.m)*x.den+np.where(x.grp=='BAT',rb/600,np.where(x.pos=='RP',.5*rp,rp)/700)*x.den;res.setdefault(f'MVP runs above replacement {rb}/{rp}',[]).append(score(x.nm,val,vt));res.setdefault(f'CY runs above replacement {rp}',[]).append(score(p.nm,val.reindex(p.index),cy))
        for t,R in res.items():show(t,R)

if what == 'next':
    # does "now" call next season's total value better with playing time in it?
    for sp in sys.argv[1:]:
        D=pd.read_parquet(CACHE+f'/worth_{sp}.parquet');M=Q.MODEL[sp];out={}
        if sp=='mlb':
            z0=lambda c:D[c].fillna(0);D['runs']=np.where(D.grp=='BAT',sum(z0(c)*k for c,k in M['bat']['w'].items())/1.2+.7*(z0('oaa')+z0('frm'))+D.pos.map(Q.POSADJ).fillna(0)*D.den/600,-sum(z0(c)*k for c,k in M['pit']['w'].items())/1.2-np.where(D.pos=='RP',.009,0)*D.den)
            G={'BAT':(M['bat'],270,20/600),'PIT':(M['pit'],300,14/700)};W=['runs']
        else:G={'F':({**M,'acc':M['acc']['F']},288,None),'D':({**M,'acc':M['acc']['D']},160,None)};W=list(M['w'])
        for y in range(int(D.season.min())+2,2026):
            P=[]
            for g,(m,n,rep) in G.items():
                e=D[(D.grp==g)];w=m['w'] if sp=='nhl' else {'runs':1}
                L=Q.level(e[e.season<=y],W,y,m['dec'],m['reg']);v=sum(L[c]*k for c,k in w.items());a=e[e.season==y].set_index('pid').den
                nx=e[e.season==y+1].set_index('pid');t=sum(nx[c].fillna(0)*k/nx.den for c,k in w.items());s=v.reindex(a.nlargest(n).index);r=rep if rep is not None else 2*s.std();tn=t.reindex(nx.den.nlargest(n).index)
                tot=(t-tn.mean()+(rep if rep is not None else 2*tn.std()))*nx.den;pt=e[e.season<=y].assign(k=lambda q:.5**(y-q.season));full=e.groupby('season').den.max();pt['d']=pt.den/pt.season.map(full);p1=(pt.k*pt.d).groupby(pt.pid).sum()/1.75
                x=pd.DataFrame({'v':v-s.mean()+r,'z':(v-s.mean())/s.std()*m['acc'],'last':a,'pt':p1,'tot':tot,'pos':e.sort_values('season').drop_duplicates('pid',keep='last').set_index('pid').pos});x['g']=g;P.append(x)
            x=pd.concat(P);x=x[x['last'].notna()&(x['last']>.3*x.groupby('g')['last'].transform('max'))|((x.pos=='RP')&(x['last']>130))];x['tot']=x.tot.fillna(0)
            role=x.groupby(['g',x.pos if sp=='mlb' else x.g]).pt.transform('median')
            for t,q in(('rate only (now)',x.z),('x own playing time',x.v*x.pt),('x half own, half role',x.v*(x.pt+role)/2),('x role',x.v*role)):out.setdefault(t,[]).append((spearmanr(q,x.tot)[0],x.tot[q.nlargest(25).index].mean()/x.tot.nlargest(25).mean()))
        print(sp)
        for t,r in out.items():print(f'  {t:26s} match with next season total {np.mean([a for a,_ in r]):.3f} | top 25 kept {100*np.mean([b for _,b in r]):.0f}% of the best possible, seasons {len(r)}, better than rate in {sum(a[1]>b[1] for a,b in zip(r,out["rate only (now)"]))}')
