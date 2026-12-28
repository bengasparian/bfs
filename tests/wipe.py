# account deletion: intercept the database calls and list what would be deleted (nothing leaves this machine)
import json
from playwright.sync_api import sync_playwright
log=[]
def h(r):
    u=r.request.url;b=r.request.post_data
    if ':commit' in u:
        w=json.loads(b)['writes'];n=lambda x:x['delete'].split('/documents/')[1];log.append((len(w),n(w[0]),n(w[-1])));r.fulfill(json={})
    elif ':runQuery' in u:
        c=json.loads(b)['structuredQuery']['from'][0]['collectionId'];r.fulfill(json=[{"document":{"name":"projects/x/databases/(default)/documents/"+c+"/D"+str(i),"fields":{}}} for i in range(2)])
    else: r.fulfill(json={"name":"projects/x/databases/(default)/documents/profiles/U1","fields":{"uname":{"stringValue":"ben"}}})
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page();pg.goto("http://127.0.0.1:8790/local.html");pg.wait_for_timeout(1500)
    pg.route("**/firestore.googleapis.com/**",h);pg.evaluate("localStorage.setItem('ff_auth',JSON.stringify({uid:'U1',tok:'t',idToken:'t',exp:Date.now()+9e9,expires:Date.now()+9e9}))")
    r=pg.evaluate("(async()=>{try{fbToken=async()=>'t'}catch(e){}try{await memberWipe('U1');return 'done'}catch(e){return String(e)}})()")
    got={x[1].split('/')[0] for x in log};want={'profiles','scores','wallets','online','posts','follows','friends','matches','dms','picks','best','weeks','daily','usernames'}
    print('ALL OK' if r=='done' and got>=want else f'BAD {r} missing {want-got}',len(log),'groups,',sum(x[0] for x in log),'deletes')
