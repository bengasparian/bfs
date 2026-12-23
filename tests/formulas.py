# The site's shown numbers, worked out again from the raw games (python tests/formulas.py): every record, points per game, margin, expected
# record, accuracy count and average forecast error; the page's odds against the data job's; and a forecast check on every sport.
import sys,os,json,math,subprocess,shutil,collections
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports.model import Model,bend,PARAMS
from sports.build import behind
bad=0
def ok(name,v,got=''):
    global bad
    bad+=not v;print('OK ' if v else 'BAD',name,'' if v else got)
J=lambda s:json.load(open(f'data/{s}.json',encoding='utf-8'))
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
        if (m['w'],m['l'],m.get('t',0))!=(w,l,t) and not behind(f"{m['w']}-{m['l']}-{m.get('t',0)}",(w,l,t),sum(d>D['asof']-1 for *_,d in r)):W.append((m.get('ab'),m['rec'],(w,l,t)))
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
# the league's standings page running behind the final scores (LSU, December 23, 2026) and the cases where the league is right
ok('standings a game behind',behind('12-0',(13,0,0),1));ok('no fresh game',not behind('12-0',(13,0,0),0));ok('a vacated win',not behind('9-4',(8,4,0),1));ok('a different result',not behind('12-1',(13,0,0),1))
print('ALL OK' if not bad else f'{bad} BAD');sys.exit(bool(bad))
