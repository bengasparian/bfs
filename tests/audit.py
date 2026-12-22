"""Recomputes the numbers the site shows from the finished games themselves, and compares: records, scoring margins, streaks, last ten,
schedule strength, the rating charts, the pick record (right, log loss, Brier) and how honest the win chances are, then soccer tables and the
award chances. python tests/audit.py [folder, data by default]
A record can differ by a game for a few hours when the league's standings are ahead of the box scores; MLB's official record wins on suspended games."""
import json,sys,math,collections
base=sys.argv[1] if len(sys.argv)>1 else 'data'
def f(s): return json.load(open(f'{base}/{s}.json'))
for s in 'nfl nba wnba nhl mlb ncaaf ncaam'.split():
    d=f(s);T=d['teams'];G=[g for g in d['games']];R=[]
    n=collections.defaultdict(list)
    for g in G:
        if s in('nfl','nba','wnba','nhl','mlb') and g[7]: continue
        n[g[2]].append((g[1],g[4]-g[5],g[4],g[5],g[3],g[6]));n[g[3]].append((g[1],g[5]-g[4],g[5],g[4],g[2],1-g[6] if g[6] else None))
    bad=collections.Counter();ex={}
    for t in d['order']:
        m=T[t];L=sorted(n[t]);w=sum(x[1]>0 for x in L);l=sum(x[1]<0 for x in L)
        def ck(k,a,b,tol):
            if a is None or b is None: return
            if abs(a-b)>tol: bad[k]+=1;ex.setdefault(k,(m['n'],a,b))
        ck('w',m['w'],w,0);ck('l',m['l'],l,0)
        if L:
            ck('pf',m.get('pf'),sum(x[2] for x in L)/len(L),.06);ck('mov',m.get('mov'),sum(x[1] for x in L)/len(L),.06)
            z=L[-10:];a,b=[int(q) for q in m['l10'].split('-')[:2]];ck('l10w',a,sum(x[1]>0 for x in z),0)
            k=0
            for x in reversed(L):
                if (x[1]>0)-(x[1]<0)==(L[-1][1]>0)-(L[-1][1]<0): k+=1       # a tie ends a streak
                else: break
            ck('strk',int(m['strk'][1:]),k,0)
            if s!='ncaaf' and s!='ncaam': 
                allo=[g[3] if g[2]==t else g[2] for g in d['games'] if t in(g[2],g[3])];ck('sos',m.get('sos'),sum(T[o]['P'] for o in allo if o in T)/len(allo),.03)
        ck('hist',m['hist'][-1][1],m['P'],.011)
    gp=[g for g in d['games'] if g[6] and g[4]!=g[5]];N=len(gp);r=sum((g[6]>.5)==(g[4]>g[5]) for g in gp)
    b=sum((g[6]-(g[4]>g[5]))**2 for g in gp)/N;ll=-sum(math.log(g[6] if g[4]>g[5] else 1-g[6]) for g in gp)/N
    a=d['acc']['all'];print(s,'acc',a,'mine',N,r,round(ll,4),round(b,4));print('   mismatches',dict(bad),ex)
    # calibration
    B=collections.defaultdict(list)
    for g in gp:
        p=max(g[6],1-g[6]);B[min(9,int(p*10))].append(((g[6]>.5)==(g[4]>g[5]),p))
    print('   calib',{f'{k*10}s':(len(v),round(sum(x[1] for x in v)/len(v),3),round(sum(x[0] for x in v)/len(v),3)) for k,v in sorted(B.items())})

for s in 'epl laliga bund seriea ligue1 mls'.split():
    d=f(s);T=d['teams'];q=collections.defaultdict(lambda:[0,0,0,0,0]);bad=[]
    for g in d['games']:
        h,a=g[4],g[5]
        for t,x,y in((g[2],h,a),(g[3],a,h)): q[t][0 if x>y else 1 if x==y else 2]+=1;q[t][3]+=x;q[t][4]+=y
    for t in d['order']:
        m=T[t]
        if [m['w'],m['d'],m['l'],m['gf'],m['ga']]!=[int(v) for v in q[t]]: bad.append((m['n'],m['rec'],q[t]))
        if m.get('pts') is not None and m['pts']!=3*m['w']+m['d']: bad.append((m['n'],'points',m['pts']))
    G=[g for g in d['games'] if g[6]];N=len(G);r=sum((g[6],g[7],g[8]).index(max(g[6:9]))==(0 if g[4]>g[5] else 1 if g[4]==g[5] else 2) for g in G)
    print(s,'acc',d['acc']['all'],'mine',N,r,'| teams that differ',len(bad),bad[:2],'| home win',round(sum(g[6] for g in G)/N,3),round(sum(g[4]>g[5] for g in G)/N,3),'draw',round(sum(g[7] for g in G)/N,3),round(sum(g[4]==g[5] for g in G)/N,3),
          '| sums',{k:round(sum(T[t].get(k,0) for t in d['order']),2) for k in('p1','ptop','prel','ppo') if any(k in T[t] for t in d['order'])})
L=f('leaders')
for k,v in L['sports'].items():
    for a in v.get('awards',[]):
        W=[r['p'] for r in a.get('rows',[]) if r.get('p') is not None]
        if W: print(k,a['k'],'chances add to',round(sum(W),2),'top',a['rows'][0]['n'],W[0],'in order',all(x>=y for x,y in zip(W,W[1:])))
