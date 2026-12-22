"""MLS: are the win chances too sure of themselves? Fits how much to trust the gap between two teams on one half of the season and scores it on the other.
2026 (538 matches): the best multiplier was .65 (90% range .41 to .91); log loss fell in both halves. The five European leagues showed no such thing.
    python research/mls_trust.py [league]"""
import sys,json,numpy as np
from scipy.optimize import minimize_scalar,minimize
D=json.load(open(f"data/{sys.argv[1] if len(sys.argv) > 1 else 'mls'}.json"));G=[g for g in D['games'] if g[4] is not None];P=np.array([g[6:9] for g in G],float);P/=P.sum(1,keepdims=True);o=np.array([0 if g[4]>g[5] else 2 if g[4]<g[5] else 1 for g in G]);n=len(o)
L=lambda P,o:-np.log(P[np.arange(len(o)),o]).mean()
# back to z and c
z=(np.log(P[:,0]/(1-P[:,0]))-np.log(P[:,2]/(1-P[:,2])))/2;c=-(np.log(P[:,0]/(1-P[:,0]))+np.log(P[:,2]/(1-P[:,2])))/2
def pr(z,c):
    h=1/(1+np.exp(c-z));a=1/(1+np.exp(c+z));Q=np.c_[h,np.clip(1-h-a,1e-6,1),a];return Q/Q.sum(1,keepdims=True)
print(n,'now',L(P,o),'c',c.mean(),'mean home p',P[:,0].mean(),'real',(o==0).mean(),'draw',P[:,1].mean(),(o==1).mean(),'mean z',z.mean())
h=np.arange(n)
for name,a,b in(('fit first half, test second',h<n//2,h>=n//2),('reverse',h>=n//2,h<n//2)):
    f=lambda t:L(pr(t[0]*(z[a]-z.mean())+t[1],t[2]),o[a]);r=minimize(f,[1,z.mean(),c.mean()],method='Nelder-Mead').x;print(name,r.round(3),'now',L(P[b],o[b]).round(4),'refit',L(pr(r[0]*(z[b]-z.mean())+r[1],r[2]),o[b]).round(4))
rng=np.random.default_rng(1);B=[]
for _ in range(300):
    i=rng.integers(0,n,n);B.append(minimize_scalar(lambda k:L(pr(k*(z[i]-z.mean())+z.mean(),c[i]),o[i]),bounds=(0,2),method='bounded').x)
print('best confidence multiplier, middle 90%',np.percentile(B,[5,50,95]).round(2))
