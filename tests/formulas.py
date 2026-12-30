# The site's shown numbers, worked out again from the raw games (python tests/formulas.py): every record, points per game, margin, expected
# record, accuracy count and average forecast error; the page's odds against the data job's; and a forecast check on every sport, band by band.
# python tests/formulas.py [folder, data by default]
import sys,os,json,math,subprocess,shutil,collections
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports.model import Model,bend,PARAMS
from sports.build import behind,odd_records,stuck
import sports.stories_more as X
bad=0
def ok(name,v,got=''):
    global bad
    bad+=not v;print('OK ' if v else 'BAD',name,'' if v else got)
F=sys.argv[1] if len(sys.argv)>1 else 'data';J=lambda s:json.load(open(f'{F}/{s}.json',encoding='utf-8'))
BAND={}
for sp in ('nba','nhl','mlb','nfl','ncaam','ncaaf','wnba'):
    D=J(sp);T=D['teams'];pro=sp not in ('ncaam','ncaaf');R=collections.defaultdict(list);W=[]
    for g in D['games']:
        if g[4] is None or g[5] is None:continue
        if g[7]==2 or (pro and g[7]):continue
        R[g[2]].append((g[4],g[5],g[1]));R[g[3]].append((g[5],g[4],g[1]))
    for k,m in T.items():
        r=R.get(k)
        if not r:continue
        w=sum(a>b for a,b,_ in r);l=sum(a<b for a,b,_ in r);t=sum(a==b for a,b,_ in r)
        if (m['w'],m['l'],m.get('t',0))!=(w,l,t):
            # only a college record exactly one day late is let through, and named; anything else is wrong
            q=[(x,y) for x,y,d in r if d<D['asof']-1];b4=(sum(x>y for x,y in q),sum(x<y for x,y in q),sum(x==y for x,y in q))
            if not pro and behind(f"{m['w']}-{m['l']}-{m.get('t',0)}",(w,l,t),b4):print('   late by a day in this file, right in the next one:',m.get('n'),m['rec'],'has played to',(w,l))
            else:W.append((m.get('ab'),m['rec'],(w,l,t)))
        if m.get('mov') is not None and abs(m['mov']-sum(a-b for a,b,_ in r)/len(r))>.011:W.append((m.get('ab'),'margin',m['mov']))
        x=PARAMS[sp].get('pyth',2.0);pf=sum(a for a,*_ in r)/len(r);pa=sum(b for _,b,_ in r)/len(r)
        e=pf**x/(pf**x+pa**x) if pf+pa else 0
        if m.get('pyth') is not None and abs(m['pyth']-e)>.00051:W.append((m.get('ab'),'expected record',m['pyth'],e))
        if m.get('pyth') is not None and m['gp']==len(r) and abs(m['luck']-(w+t/2-e*len(r)))>.0501:W.append((m.get('ab'),'luck',m['luck'],w+t/2-e*len(r)))
    ok(f'{sp}: records, margins, expected records ({len(T)} teams)',not W,W[:5])
    # the forecast: favorites should win about as often as BFS says. Three standard errors off is a formula to look at again.
    G=[g for g in D['games'] if g[6] is not None and g[4] is not None and g[4]!=g[5]]
    if len(G)>=100:
        f=[max(g[6],1-g[6]) for g in G];won=sum((g[4]>g[5])==(g[6]>=.5) for g in G);z=(won-sum(f))/math.sqrt(sum(p*(1-p) for p in f));ok(f'{sp}: favorites won {won} of {len(G)}, BFS said {sum(f):.0f} ({z:+.1f} standard errors)',abs(z)<3)
        # and in each band by itself, where too high in one place can't hide behind too low in another; fixed chances (a school outside the division) left out
        O=set(D['order']);H=[g for g in G if g[2] in O and g[3] in O]
        for lo in (.5,.6,.7,.8,.9):
            q=[(max(g[6],1-g[6]),(g[4]>g[5])==(g[6]>=.5)) for g in H if lo<=max(g[6],1-g[6])<lo+.1]
            if len(q)>=60:
                zb=(sum(y for _,y in q)-sum(p for p,_ in q))/math.sqrt(sum(p*(1-p) for p,_ in q));k=f'{sp} {lo:.0%}';BAND[k]=zb
                if abs(zb)>=2.5:print(f'   look at {sp}, favorites of {lo:.0%} to {lo+.1:.0%}: said {sum(p for p,_ in q)/len(q):.3f}, won {sum(y for _,y in q)/len(q):.3f} of {len(q)} ({zb:+.1f} standard errors)')
        ll=-sum(math.log(g[6] if g[4]>g[5] else 1-g[6]) for g in G)/len(G);ok(f'{sp}: better than a coin (log loss {ll:.3f} against 0.693)',ll<.69)
# the bend: swapping the teams gives the opposite chance, a better team never gets a worse one, and only college basketball has it
b=PARAMS['ncaam']['bend'];Z=[i/20 for i in range(-160,161)]
ok('bend is even-handed',all(abs(bend(z,b)+bend(-z,b))<1e-9 for z in Z));ok('bend keeps the order',all(bend(x,b)<bend(y,b) for x,y in zip(Z,Z[1:])));ok('only where it was tested',[s for s in PARAMS if isinstance(PARAMS[s],dict) and PARAMS[s].get('bend')]==['ncaam'])
# the page works its own odds out for a game the data job doesn't list: the same number, to the last digit
src=open('web/bfs_core.js',encoding='utf-8').read();fn=src[src.index('function winP('):];fn=fn[:fn.index('\n')]
node=shutil.which('node') or r'C:\Program Files\nodejs\node.exe'
for sp in ('ncaam','nba'):
    m=Model(sp);q=[-30,-9,-2,0,1.5,8,22,40];js=json.loads(subprocess.run([node,'-e',fn+f";console.log(JSON.stringify({q}.map(x=>winP({json.dumps({'s':m.s,'bend':m.bend})},x))))"],capture_output=True,text=True).stdout)
    ok(f'{sp}: the page and the data job give the same odds',all(abs(a-1/(1+math.exp(-bend(m.s*x,m.bend))))<1e-12 for a,x in zip(js,q)),js)
# no band anywhere may be four standard errors out: with some 30 bands that is never chance
ok(f'every band of every sport ({len(BAND)})',all(abs(z)<4 for z in BAND.values()),{k:round(z,1) for k,z in BAND.items() if abs(z)>=4})
# every way the odds are made bends them exactly once, and only in college basketball
for sp in ('ncaam','nba'):
    m=Model(sp);want=lambda z:1/(1+math.exp(-bend(z,m.bend)));plain=lambda f:(setattr(m,'bend',None),f(),setattr(m,'bend',PARAMS[sp].get('bend')))[1]
    ways={'prob':lambda:m.prob(6,1,m.home_edge(2.0,0,5),False,2,2),'prob_raw':lambda:m.prob_raw(6,40,2,2,n=5)}
    if m.ro:ways['prob_roster']=lambda:m.prob_roster(6,40,2,2,1.5,n=5)
    for n,f in ways.items():p=plain(f);ok(f'{sp} {n}: bent once',abs(f()-want(math.log(p/(1-p))))<1e-12,(p,f()))
    q=X.winp({'s':m.s,'hfa':0,'bend':m.bend},6,0,1);ok(f'{sp} stories: bent once',abs(q-want(m.s*6))<1e-12,q)
# a page a day late (LSU, December 23, 2026) against the cases where the league is right
ok('a day late',behind('12-0',(13,0,0),(12,0,0)));ok('nothing new',not behind('12-0',(12,0,0),(12,0,0)));ok('a different result',not behind('12-1',(13,0,0),(12,0,0)));ok('two days late is not trusted',not behind('11-0',(13,0,0),(12,0,0)))
ok('a page stuck for a week, but the opponent has the game',stuck('12-0',(13,0,0),'W',('4-9',(4,9,0))));ok('missing from both pages: it does not count',not stuck('12-0',(13,0,0),'W',('4-8',(4,9,0))));ok('two games short is not trusted',not stuck('11-0',(13,0,0),'W',('4-9',(4,9,0))))
ok('a vacated win stays vacated',not behind('9-4',(10,4,0),(9,4,0),odd=True) and not behind('9-4',(10,4,0),(10,3,0)))
g=lambda i,d,a,b:[i,d,'A','B',a,b,.5,0,0];prev=lambda w,l:{'season':1,'asof':100.,'teams':{'A':{'gp':w+l},'B':{'gp':3}},'games':[g('1',10,1,0),g('2',20,1,0),g('3',30,1,0),g('4',99.5,1,0)]}
ok('a record that was short before is remembered',odd_records(prev(2,0),1)=={'A'});ok('one that was only late is not',odd_records(prev(3,0),1)==set());p2=prev(3,0);p2['games'][3][1]=98.3;ok('nor one a day and a half late',odd_records(p2,1)==set());ok('last season is not used',odd_records(prev(2,0),2)==set())
# what a player does for his team beyond his own numbers: made-up games where the answer is known
import numpy as np,pandas as pd
from sports import impact as IP,races as RC,strength as ST
rng=np.random.default_rng(3);TM=['A','B','C','D'];ROS={t:{'QB':1,'WR':4,'OL':6,'CB':4,'LB':4,'IDL':3} for t in TM};pos={f'{t}{q}{i}':q for t in TM for q,n in ROS[t].items() for i in range(n)};ON={'QB':1,'WR':3,'OL':5,'CB':3,'LB':3,'IDL':2};hid={'AWR0':.12,'BIDL0':.12};R=[];Q=[]
for y in (2024,2025):
    for k in range(4500):
        o,d=rng.choice(TM,2,replace=False);f=lambda t,off:[x for q,n in ON.items() if (q in IP.OFF)==off for x in rng.choice([f'{t}{q}{i}' for i in range(ROS[t][q])],n,replace=False)];u,v=f(o,True),f(d,False);run=k%2;g=f'{y}_{k//60:02d}_{o}_{d}'
        R.append((g,k,y,1+k//300,o,d,o,1-run,run,0,0,sum(hid.get(x,0) for x in u)*run*1.-sum(hid.get(x,0) for x in v)*run+rng.normal(0,.6),0,1));Q.append((g,k,';'.join(f'{x:<11}'.replace(' ','_') for x in u),';'.join(f'{x:<11}'.replace(' ','_') for x in v)))
F={y:pd.DataFrame([r for r in R if r[2]==y],columns=IP.PC) for y in (2024,2025)};FP={y:pd.DataFrame([q for q in Q if q[0][:4]==str(y)],columns=['nflverse_game_id','play_id','offense_players','defense_players']) for y in (2024,2025)}
get=lambda u,n,f:F.get(int(n[9:13])) if 'pbp' in n else FP.get(int(n[10:14])) if 'part' in n else None
PO={f'{x:<11}'.replace(' ','_'):q for x,q in pos.items()};z_,co=IP.fit(2026,{x:0. for x in PO},PO,{},get);w=lambda x:f'{x:<11}'.replace(' ','_')
ok('hidden impact: the receiver who opens the run game is found',z_.ir[z_.pos=='WR'].idxmax()==w('AWR0') and z_.ir[w('AWR0')]>.004,z_.ir.nlargest(3).to_dict());ok('and the lineman who takes on two blockers',z_.ir[z_.pos=='IDL'].idxmax()==w('BIDL0') and z_.ir[w('BIDL0')]>.004);ok('on runs, where it was put',abs(z_.ip[w('AWR0')])<z_.ir[w('AWR0')]/2,z_.ip[w('AWR0')])
oo=IP.on_off(2025,PO,get);ok('with him and without him, the plain way',w('AWR0') in oo and oo[w('AWR0')][2]>oo[w('AWR0')][3]+4,oo.get(w('AWR0')))
co1={f:{q:(.05 if q in IP.OFF else -.05) for q in IP.PN} for f in 'pr'};sl={'QB':1,'WR':3};full=IP.unit(['q','a','b','c'],{'q':1.,'a':1.,'b':1.,'c':1.},{'q':'QB','a':'WR','b':'WR','c':'WR'},{'q':1.,'a':1.,'b':0.,'c':0.},{'a':.01},co1,sl);less=IP.unit(['q','b','c'],{'q':1.,'b':1.,'c':1.},{'q':'QB','b':'WR','c':'WR'},{'q':1.,'b':0.,'c':0.},{},co1,sl)
ok('a lineup without its best receiver is worth less',full[0]-less[0]>0 and abs(full[0]-less[0]-.05*63*(1-IP.UNK))<1e-9 and abs(full[1]-.63)<1e-9,(full,less))
p=np.array([.5,.3,.2]);q=RC.lift(p,RC.zfill([0.,2.,1.]),.8);ok('award chances after impact still add to one',abs(q.sum()-1)<1e-12 and q[1]>.3 and q[0]<.5,q);ok('no impact numbers, no change',np.allclose(RC.lift(p,RC.zfill([None,None,3.]),.8),p))
V={'v':{'1':1.,'2':-1.},'g':{'9':.5},'mu':0.};H_=ST.nhl([('2026-10-01',1,'X',{'1':20.,'2':20.},'9',True),('2026-10-03',2,'X',{'2':20.},'9',True)],V)['X'];r_=H_['rows'][0];ok('hockey roster: the star sits, the team is worth less that night',r_[3][0]==0 and abs(r_[4]+5)<1e-9 and r_[3][1]==.5,r_);ok('a game counts only for the ones after it',len(H_['rows'])==1 and H_['now'][0]<0,H_['now'])
bb=pd.DataFrame({'date':['a','b','c'],'gid':[1,2,3],'tid':[7]*3,'n':['P Q']*3,'pid':[1]*3,'mn':[36.]*3,'gs':[30.]*3,'pm':[10.]*3});b0=ST.bball('nba',bb,({'pq':0.},-2.));b1=ST.bball('nba',bb,({'pq':0.},-2.),{'b':[-3.,.3,.2],'reg':1500});ok('last seasons only: the level stays',b0['7']['now']==0);ok('with this season: it moves, by the minutes played',abs(b1['7']['now']-(108*-3+36*(.3*90+.2*30))/(1500+108))<1e-9 and b1['7']['fixed']==0,b1['7']['now'])
ok('nothing from the same night goes in',b1['7']['rows'][1][2]==(1500*0+36*-3+36*(.3*30+.2*10))/1536,b1['7']['rows'][1])
m=Model('nhl');T_=m.power({'a':.2,'b':0.},{'a':1550,'b':1500},['a','b'],{'a':1.,'b':0.},{'a':.3,'b':.1});ok('hockey power and the game chance agree',abs(m.prob(T_['a'],T_['b'],m.home_edge(.05,.4),False,2,2)-m.prob_roster(.25,50+35,2,2,.2,0.,False,0,1.4))<1e-9)
m=Model('nfl');ok('the NFL ranking stays on results',m.lw==0 and m.aux_kind=='market' and not m.ro['rank'])
print('ALL OK' if not bad else f'{bad} BAD');sys.exit(bool(bad))
