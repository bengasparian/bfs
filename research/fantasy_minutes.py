"""Fantasy, NBA and NHL: is it better to project minutes and per-minute production apart? Fitted on two of 2024-2026, scored on the third, each in turn.
Yes in 6 of 6 (error NBA 5.63 to 5.57, NHL .288 to .281 in 2026).
    BFS_CACHE=folder python research/fantasy_minutes.py nba     (or nhl)"""
import sys,os,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from scipy.optimize import minimize
C=os.environ.get("BFS_CACHE","cache")+"/";sp=sys.argv[1]
def load(y):
    if sp=='nba':
        d=pd.read_parquet(C+f'espn_nba_player_boxscores__player_box_{y}.parquet');d=d[(d.season_type==2)]
        for c in('points','rebounds','assists','steals','blocks','turnovers','field_goals_made','field_goals_attempted','free_throws_made','free_throws_attempted','three_point_field_goals_made','minutes'):d[c]=pd.to_numeric(d[c],errors='coerce').fillna(0)
        d=d[d.minutes>0];fp=d.points+d.rebounds+2*d.assists+4*d.steals+4*d.blocks-2*d.turnovers+2*d.field_goals_made-d.field_goals_attempted+d.free_throws_made-d.free_throws_attempted+d.three_point_field_goals_made
        return pd.DataFrame({'pid':d.athlete_id.astype('int64').astype(str),'date':pd.to_datetime(d.game_date),'fp':fp.astype(float),'m':d.minutes.astype(float)})
    d=pd.read_parquet(C+f'nhl_skater_boxscores__skater_box_{y}.parquet');d=d[d.game_id.astype(str).str[4:6]=='02'];fp=2*d.goals+d.assists+.5*d.power_play_goals+.1*d.shots_on_goal+.1*d.hits+.5*d.blocked_shots
    t=d[[c for c in d.columns if 'toi' in c.lower() or 'time_on' in c.lower()][0]];m=t.astype(str).str.split(':').apply(lambda x:int(x[0])+int(x[1])/60 if len(x)==2 and x[0].isdigit() else np.nan) if t.dtype==object or str(t.dtype).startswith('str') else t.astype(float)
    return pd.DataFrame({'pid':d.player_id.astype('int64').astype(str),'date':pd.to_datetime(d.game_date),'fp':fp.astype(float),'m':m})
def samp(Y):
    R=[]
    for y in Y:
        c=load(y);p=load(y-1).groupby('pid').agg(P=('fp','mean'),PM=('m','mean'),pn=('fp','size'));d0,d1=c.date.min(),c.date.max()
        for q in(.15,.3,.45,.6,.75):
            k=d0+(d1-d0)*q;b=c[c.date<k];a=c[c.date>=k].groupby('pid').fp.agg(T='mean',w='size');s=b.groupby('pid').agg(S=('fp','mean'),SM=('m','mean'),n=('fp','size'));l=b[b.date>=k-pd.Timedelta(days=15)].groupby('pid').agg(L=('fp','mean'),LM=('m','mean'),ln=('fp','size'))
            x=s[s.n>=3].join(l).join(p).join(a,how='inner');x=x[x.w>=10];pop=x.S.mean();x.loc[~(x.ln>=2),['L','LM']]=np.nan;x['L']=x.L.fillna(x.S);x['LM']=x.LM.fillna(x.SM);bad=~(x.pn>=10);x.loc[bad,'P']=pop*.7;x.loc[bad,'PM']=x.SM.mean()*.8;x['y']=y;R.append(x)
    return pd.concat(R)
rm=lambda p,D:np.sqrt(np.average((p-D['T'])**2,weights=D.w))
old=lambda x,D:(1-x[1])*(D.n*D.S+x[0]*D.P)/(D.n+x[0])+x[1]*D.L
def new(x,D):
    k1,k2,r2,r1=x;rate=((D.n*D.S+k1*D.P)/(D.n*D.SM+k1*D.PM));mn=(1-r2)*(D.n*D.SM+k2*D.PM)/(D.n+k2)+r2*D.LM
    return rate*mn*(1-r1)+r1*D.L
D=samp(range(2024,2027));res=[]
for ty in(2024,2025,2026):
    tr,te=D[D.y!=ty],D[D.y==ty];a=min((minimize(lambda x:rm(old(x,tr),tr),x0,bounds=[(0,200),(0,1)],method='L-BFGS-B') for x0 in([10,.1],[30,.2])),key=lambda r:r.fun).x;b=min((minimize(lambda x:rm(new(x,tr),tr),x0,bounds=[(0,200),(0,200),(0,1),(0,1)],method='L-BFGS-B') for x0 in([20,5,.3,.05],[40,2,.5,0])),key=lambda r:r.fun).x
    print(sp,ty,'old',rm(old(a,te),te).round(3),a.round(2),'rate x minutes',rm(new(b,te),te).round(3),b.round(2),len(te),flush=True)
