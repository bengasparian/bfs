# The faults found by reading a story of every kind in every sport, each kept from coming back (python tests/stories.py). The first part asks the
# generators directly; the second reads every stored story (data/stories.json) the way the site would show it after the next hourly run.
import sys,os,json,re,datetime
sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import sports.stories as S, sports.stories_more as X, sports.stories_season as SE, sports.stories_news as N, sports.explain as E, sports.stories_soccer as SO
bad=0
def ok(name,v,got=''):
    global bad
    bad+=not v;print('OK ' if v else 'BAD',name,'' if v else got)
# a team whose newest box score hasn't arrived isn't written up "without him" yet; one that is up to date is, and a playoff game doesn't hold it back
import pandas as pd
from sports.stories_deep import late_box
GG=lambda day,post=0:['x',day,'7','2',3,1,.5,post,0]
BX=pd.DataFrame({'date':pd.to_datetime(['2026-12-20','2026-12-22'])}); D1=(pd.Timestamp('2026-12-23T00:30Z')-pd.Timestamp('2000-01-01',tz='UTC'))/pd.Timedelta(days=1)   # 7:30 pm Eastern on the 22nd
ok('up to date is not late',not late_box({'games':[GG(D1-2),GG(D1)]},'7',BX))
ok('a missing box score is late',late_box({'games':[GG(D1),GG(D1+1)]},'7',BX))
ok('a game not played yet is not late',not late_box({'games':[GG(D1),['x',D1+1,'7','2',None,None,.5,0,0]]},'7',BX))
ok('a playoff game does not hold it back',not late_box({'games':[GG(D1),GG(D1+1,1)]},'7',BX))
from sports.explain import enrich
from sports.stories_news import sidelined
CH={'sport':'nfl','kind':'chase','blocks':[{'chart':{'type':'line','title':'Receiving yards, game by game','plain':True,'series':[{'name':'A','pts':[[1,90]]},{'name':'B','pts':[[1,80]]}]}},{'learn':{'t':'How to read this chart','fold':True,'p':['Each line adds up yards.']}}]}
enrich(CH,None,charts_only=True);ok('a record chase counts yards, not wins',len(CH['blocks'])==2 and 'win' not in json.dumps(CH['blocks']))
ok('an injured starter is not called the fourth back',sidelined({'inj':'Out'}) and sidelined({'inj':'IR'}) and not sidelined({'inj':'Questionable'}) and not sidelined({}))
# an upset names the regulars who sat it out: not a bench player, not somebody traded away
def pbox():
    R=[]
    for k in range(1,13):
        d=f'2026-12-{k:02d}'
        for who,tm,mn,pt in (('Star','1',35,30.),('Role','1',30,10.),('Bench','1',9,3.),('Gone','1' if k<9 else '3',34,20.),('Foe','2',33,25.)):
            if k==12 and who in('Star','Bench'):mn=None
            R.append(dict(game_id=k,game_date=d,athlete_id=hash(who)%10**6,athlete_display_name=who,team_id=int(tm),minutes=mn,points=pt if mn else None))
    return pd.DataFrame(R)
v=S.missing(pbox(),12,'1');ok('the star who sat out is named, and only he is',v==[('Star',30.0)],v);ok('nobody missing on the other side',S.missing(pbox(),12,'2')==[]);ok('no box score yet, no claim',S.missing(pbox(),99,'1')==[])
ok('another team is not held back',not late_box({'games':[GG(D1),GG(D1+1)]},'9',BX))
# a team whose season is over gets no "how worried should it be?" piece; one with a game to come, or a league still in its regular season, does
row=lambda h,a,hs,as_,post=0,day=9850:['x',day,h,a,hs,as_,.5,post,0]
ok('a lost bowl ends it',S.done('ncaaf',{'games':[row('1','2',10,20,1)],'next':[]},'1') and S.done('ncaaf',{'games':[row('1','2',10,20,1)],'next':[]},'2'))
ok('a playoff loss with another game to come does not',not S.done('nba',{'games':[row('1','2',90,99,1)],'next':[{'h':'2','a':'1'}]},'1'))
ok('a playoff winner waiting for its next opponent is not done',not S.done('nfl',{'games':[row('1','2',20,10,1)],'next':[]},'1'))
ok('a team that missed the playoffs is',S.done('nba',{'games':[row('3','4',90,99),row('1','2',90,99,1,9860)],'next':[{'h':'2','a':'1'}]},'3'))
ok('a week off in the regular season is not the end',not S.done('nfl',{'games':[row('3','4',9,24)],'next':[{'h':'1','a':'2'}],'rest':[]},'3'))
OLD={'id':'t','sport':'nhl','kind':'regress','title':'','dek':'','blocks':[{'p':'The fitted line is: second-half margin = +0.06 + **0.52** × first-half margin. At 0.52, a team that was +10 goals a game early is expected to be about +5.2 later: it keeps'}]}
S.mend(OLD);ok('no hockey team is ten goals better a game','+1 goal a game early is expected to be about +0.58 later: it keeps' in OLD['blocks'][0]['p'],OLD['blocks'][0]['p'])
# a preview whose chance isn't what its rating gap alone gives says so, and names what moved it; an early award lead isn't called safe
from sports.stories_preview import beyond
class Sd:
    def __init__(s,n): s.name=n
SA,NY=Sd('the Spurs'),Sd('the Knicks'); MO=lambda **k:{'model':{'s':.1867,'c':[.16,.04],**k}}
v=beyond(MO(ro={}),{'p':.464},'nba',-3.43,NY,SA,SA);ok('no roster rating, not named','roster' not in v and "each team's rest" in v,v)
v=beyond(MO(ro={'out':1}),{'p':.464},'nba',-3.43,NY,SA,SA);ok('the gap is turned into a chance','a 65% favorite' in v and 'back to 54%' in v and 'player by player' in v,v)
v=beyond({'model':{'s':.1482,'c':[.23]}},{'p':.251,'spread':-7.5},'nfl',-5.6,NY,SA,SA);ok('football names the betting line','the betting line' in v and 'lifts it to 75%' in v,v)
ok('a chance the gap explains needs no more',beyond(MO(ro={'out':1}),{'p':.36},'nba',-3.43,NY,SA,SA)=='')
v=SE.track(.37,.88);ok('an award lead comes with its record','won 67% of the time' in v and '80%' in v,v);ok('one goal is written out',S.close_by('nhl','goals')=='one goal' and S.close_by('nba','points')=='5 points or fewer')
# a forecast that misses by almost four standard errors is not chance, one that misses by two can be; every group that is off is named
row=lambda lo,p,y,n:{'lo':lo,'hi':lo+.1,'p':p,'y':y,'n':n,'z':(y-p)/(p*(1-p)/n)**.5}
R=[row(.5,.549,.517,315),row(.6,.647,.589,358),row(.7,.75,.671,444),row(.8,.854,.841,521)];v=X._calib_verdict(R,min(R,key=lambda r:r['z']),2094,2030,-3.5)
ok('a big miss is called a real flaw','real flaw' in v and 'chance alone almost never' in v,v);ok('the other group that is off is named','60' in v and 'same direction' in v,v)
R=[row(.7,.744,.647,102),row(.5,.556,.553,114)];v=X._calib_verdict(R,R[0],271,287,-1.7);ok('a small miss is left open','before anybody calls it a flaw' in v,v)
# one good day can close a gap of one goal, not of two shutouts, and 14 goals to 12 is no safe lead in December
ok('two shutouts','one good day' not in SE._lead_says('shutouts',2,6) and 'a night' in SE._lead_says('shutouts',2,6));ok('a one-goal lead','nothing' in SE._lead_says('goals',1,14));ok('14 goals to 12','big night' in SE._lead_says('goals',2,14))
# 35 games of his team's 36 (22-12-2) is not every game
ok('he missed one',not N.played_all('22-12-2',35));ok('he missed none',N.played_all('22-12-2',36))
ok('conference names',E.conf_('Southeastern')=='the SEC' and E.conf_('Conference USA')=='Conference USA' and E.conf_('Big Ten')=='the Big Ten')
# a preview goes when its game is over, not three days later, also over New Year
pv=lambda t:{'kind':'preview','blocks':[{'p':f'**A** at **B**, Monday, {t} on ESPN.'}]};at=lambda *a:datetime.datetime(*a,tzinfo=datetime.timezone.utc)
ok('played last night',S.played(pv('December 21, 10:00 PM ET'),at(2026,12,22,14)));ok('still being played',not S.played(pv('December 21, 10:00 PM ET'),at(2026,12,22,5)));ok('tomorrow',not S.played(pv('December 23, 7:00 PM ET'),at(2026,12,22,14)))
ok('next year',not S.played(pv('January 2, 1:00 PM ET'),at(2026,12,30,14)));ok('last year',S.played(pv('December 31, 1:00 PM ET'),at(2027,1,2,14)))
# the claims an outside reader caught on December 23, 2026
ok('a big lead says nothing about the calendar','to play' not in SE._lead_says('sacks',4,13))
mk=lambda k,p,dek='':{'kind':k,'sport':'nhl','dek':dek,'blocks':[{'p':p}]}
s=mk('turn','x','-2.7 goals a game worse since Nov 12');S.mend(s);ok('worse is not minus',s['dek']=='2.7 goals a game worse since Nov 12',s['dek'])
s=mk('close',"They have **-4.0 wins** against model 2's expectation. x");s['blocks'].append({'p':"luck has no memory, so a lucky team's close-game record drifts"});S.mend(s);ok('an unlucky team is called unlucky','4.0 wins behind' in s['blocks'][0]['p'] and 'an unlucky team' in s['blocks'][1]['p'],s['blocks'])
s=mk('upset','A 27% underdog should win about 26 times in 100 tries, so');S.mend(s);ok('27% is 27 in 100','27 times' in s['blocks'][0]['p'])
def soc(pt=.5,p1=0,off=0,de=0,pH=.5,pA=.25):
    T={k:{'n':k,'s':k,'rk':i+1,'P':0,'off':off,'def':de,'p1':p1,'ptop':pt,'prel':0,'xpts':60} for i,k in enumerate('AB')};D={'sport':'epl','teams':T,'rules':{'top':4,'rel':3},'games':[]}
    return ' '.join(b['p'] for b in SO.preview_body(D,{'pH':pH,'pD':1-pH-pA,'pA':pA},'A','B') if 'p' in b)
ok('97% to finish in the top four is not short of it','short of' not in soc(pt=.974) and 'all but sure' in soc(pt=.974),soc(pt=.974));ok('a bad team is called below average','below average at both ends' in soc(off=-.3,de=-.63),soc(off=-.3,de=-.63));ok('an even match has no off day','off day' not in soc(pH=.37,pA=.34),soc(pH=.37,pA=.34))
# soccer previews say more than the odds, and never the same empty line
for lg in ('epl','laliga','bund','seriea','ligue1'):
    f=f'data/{lg}.json'
    if not os.path.exists(f):continue
    D=json.load(open(f,encoding='utf-8'));T=D['teams'];g=next((g for g in D['next'] if g['h'] in T and g['a'] in T),None)
    if not g or D.get('state')!='in':continue
    B=SO.preview_body(D,g,g['h'],g['a']);t=' '.join(b['p'] for b in B if 'p' in b);ok(f'{lg} preview has a body',len(t.split())>90 and sum('h' in b for b in B)>=3,t[:200]);ok(f'{lg} preview reads clean',not re.search(r"None|nan|\{|\}|  |\.\.",t),t[:300])
# every stored story, after the corrections
L=json.load(open('data/stories.json',encoding='utf-8'))['stories'];P=[(None,r'\bnan\b|\bNone\b(?! of)|\{\w+\}|undefined','a value that is missing'),(None,r"Don't skip the middle",'the empty draw line'),('calib',r'(?:2\.[6-9]|[3-9]\.\d) standard errors .*can still be chance','a big miss called chance'),
 ('nhl',r'Shootout specialists|a missed kick','another sport in a hockey story'),('news',r"hasn't missed a game",'a claim about games missed'),(None,r'as safe as a lead gets','a lead called safe')]
hit={}
for s in L:
    S.mend(s);t='\n'.join(b['p'] for b in s['blocks'] if isinstance(b,dict) and isinstance(b.get('p'),str))
    for k,a,n in P:
        if (k in (None,s['kind'],s['sport'])) and re.search(a,t):hit.setdefault(n,[]).append(s['id'])
for _,_,n in P:ok('no story has '+n,n not in hit,hit.get(n,[])[:3])
# the game breakdowns and the hour a piece comes out
from sports import stories_game as SG;import pandas as pd
ok('a play reads clean',SG.play("(1:52) (Shotgun) 8-K.Cousins pass short middle intended for 87-T.Hockenson INTERCEPTED by 52-K.Chaisson [99-X.Y]. The Replay Official reviewed")=='K. Cousins pass short middle intended for T. Hockenson INTERCEPTED by K. Chaisson',SG.play("(1:52) (Shotgun) 8-K.Cousins pass short middle intended for 87-T.Hockenson INTERCEPTED by 52-K.Chaisson [99-X.Y]. The Replay Official reviewed"))
d=pd.DataFrame([(1,1,11,0,2,0,'a'),(2,1,5,30.,2,3,'b'),(3,4,0,10.,102,100,'c'),(4,5,3,0,104,103,'e')],columns='game_play_number period_number clock_minutes clock_seconds home_score away_score text'.split()).assign(clock_display_value='x');d.loc[0,'clock_minutes']=12;f,q,rg=SG.flow(d,True)
ok('the score flow keeps time',q==720 and rg==4 and [(round(x[0]),x[1]) for x in f]==[(0,2),(390,-1),(2870,2),(3000,1)],f)
hrs=[S.slot({'sport':a,'kind':'deep','sub':b}) for a in ('nfl','nba','nhl','ncaam') for b in S.SUBS if b!='game'];ok('daily pieces are spread over the day',min(hrs)>=11 and max(hrs)<=21 and max(hrs.count(h) for h in hrs)<=5,hrs);ok('what just happened comes out at once',S.slot({'sport':'nba','kind':'deep','sub':'game'})==0 and S.slot({'sport':'nba','kind':'upset'})==0)
print('ALL OK' if not bad else f'{bad} BAD');sys.exit(bool(bad))
