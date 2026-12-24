/* BFS Community, Twitter-style: a home feed (everyone, or the people you follow), likes, reposts and quotes, threaded
   replies, hashtags and what is trending, game threads, profiles with follows, and direct messages.
   It runs on the same Firestore project and REST helpers as the accounts (fsFetch, FSB, fsName, wDel...), and the
   rules in firestore.rules decide what each member may write. Until the new rules are published (SOC.v2 === false),
   the community keeps working the old way and the new buttons stay hidden. Loaded after the main script: the
   functions below replace the older renderCommunity, cmLoad, cmPost, cmComposer and cmSubmit. */
const SOC={v2:null,likes:new Set(),following:null,prof:new Map(),busy:false,dm:null,dmTimer:null,quote:null,reply:null};
// the sports a post can be tagged with: the database rules accept these (newer sports post untagged until the rules list them)
const SPOK0=['','nfl','nba','nhl','mlb','ncaaf','ncaam','mma','boxing'];
const SPOK={includes:k=>(window.BFSPLAY&&BFSPLAY.live()?Object.keys(SPN):SPOK0).includes(k)};      // the new rules (Play) accept every sport
const SPN={'':'All sports',nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',soccer:'Soccer',wnba:'WNBA',ncaaf:'College football',ncaam:'College hoops',mma:'UFC',boxing:'Boxing'};
Object.assign(CMK,{post:'Post'});if(CM.draft&&CM.draft.kind==='take'&&!CM.draft.text)CM.draft.kind='post';
// ---- Firestore values with lists (tags, members) and counters
const sv=v=>Array.isArray(v)?{arrayValue:{values:v.map(sv)}}:fsV(v);
const sfx=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,sv(v)]));
const unv=v=>'arrayValue' in v?((v.arrayValue.values)||[]).map(unv):'stringValue' in v?v.stringValue:'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'booleanValue' in v?v.booleanValue:'timestampValue' in v?v.timestampValue:null;
const sdoc=j=>Object.assign(Object.fromEntries(Object.entries(j.fields||{}).map(([k,v])=>[k,unv(v)])),{_id:j.name.split('/').pop()});
const W2=(p,o,opt={})=>Object.assign({update:{name:fsName(p),fields:sfx(o)}},opt.mask?{updateMask:{fieldPaths:opt.mask}}:{},opt.create?{currentDocument:{exists:false}}:{},
 (opt.now||opt.inc)?{updateTransforms:[...(opt.now||[]).map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'})),...Object.entries(opt.inc||{}).map(([f,n])=>({fieldPath:f,increment:{integerValue:String(n)}}))]}:{});
async function sq(sqry,parent,auth){const j=await fsFetch(`${FSB()}${parent?'/'+parent:''}:runQuery?key=${encodeURIComponent(FBC.apiKey)}`,{method:'POST',body:JSON.stringify({structuredQuery:sqry})},auth);return (j||[]).filter(x=>x.document).map(x=>sdoc(x.document))}
async function sget(p,auth){try{return sdoc(await fsFetch(`${FSB()}/${p}?key=${encodeURIComponent(FBC.apiKey)}`,{method:'GET'},auth))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
const eq=(f,v)=>({fieldFilter:{field:{fieldPath:f},op:'EQUAL',value:sv(v)}});
const posts=(where,limit=100)=>sq(Object.assign({from:[{collectionId:'posts'}],limit},where?{where}:{}));
const byNew=L=>L.sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
const me=()=>ACC.user&&ACC.user.uid;
async function socCheck(){if(SOC.v2!==null||!MEMBERS())return SOC.v2;try{await sq({from:[{collectionId:'follows'}],limit:1});SOC.v2=true}catch(e){SOC.v2=/PERMISSION/.test(String(e.message))?false:null}return SOC.v2}
async function myLikes(L){const u=me();if(!u||!SOC.v2)return;const ids=L.map(p=>p._id).filter(id=>!SOC.likes.has(id+'?'));if(!ids.length)return;
 try{const r=await fsFetch(`${FSB()}:batchGet`,{method:'POST',body:JSON.stringify({documents:ids.map(id=>fsName(`posts/${id}/likes/${u}`))})},true);
  (r||[]).forEach(x=>{const id=(x.found||{name:x.missing||''}).name.split('/').slice(-3)[0];SOC.likes.add(id+'?');if(x.found)SOC.likes.add(id)})}catch(e){}}
async function myFollows(){const u=me();if(!u||!SOC.v2){SOC.following=new Set();return}if(SOC.following)return;
 try{SOC.following=new Set((await sq({from:[{collectionId:'follows'}],where:eq('uid',u),limit:500})).map(f=>f.target))}catch(e){SOC.following=new Set()}}
// ---- the feed
async function cmLoad(more){RECAT=0;try{await socCheck();
  const kind=CM.kind||'all';let L;
  if(kind==='following'&&SOC.v2&&me()){await myFollows();const ids=[...SOC.following].slice(0,30);L=ids.length?byNew(await sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:'uid'},op:'IN',value:sv(ids)}},limit:150})):[]}
  else if(kind.startsWith('sport:')&&SOC.v2)L=byNew(await posts(eq('sport',kind.slice(6)),150));
  else L=await sq(Object.assign({from:[{collectionId:'posts'}],orderBy:[{field:{fieldPath:'created'},direction:'DESCENDING'}],limit:60},more&&CM.posts&&CM.posts.length?{startAt:{values:[{timestampValue:CM.posts[CM.posts.length-1].created}],before:false}}:{}));
  CM.posts=more?(CM.posts||[]).concat(L):L;CM.more=kind==='all'&&L.length===60;CM.at=Date.now();CM.err='';await Promise.all([myLikes(CM.posts),myFollows()]);await quotes(CM.posts)}
 catch(e){CM.err=fsErr(e);if(!CM.posts)CM.posts=[]}renderCommunity()}
const QC=new Map();
async function quotes(L){const ids=[...new Set(L.map(p=>p.quote).filter(id=>id&&!QC.has(id)))];await Promise.all(ids.map(async id=>{try{QC.set(id,await sget('posts/'+id))}catch(e){QC.set(id,null)}}))}
function rich(t){return esc(t||'').replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g,'<a href="$1" target="_blank" rel="nofollow noopener ugc">$1</a>')
 .replace(/(^|[^\w&])#([A-Za-z0-9_]{1,30})/g,'$1<a href="#tag/$2" class="cmtag">#$2</a>').replace(/(^|[^\w])@([A-Za-z0-9_]{3,20})/g,'$1<a href="#u/$2" class="cmat">@$2</a>').replace(/\n/g,'<br>')}
const tagsOf=t=>[...new Set((String(t).match(/#[A-Za-z0-9_]{1,30}/g)||[]).map(x=>x.slice(1).toLowerCase()))].slice(0,10);
function qcard(q){if(!q)return '<div class="cmq m">That post was deleted.</div>';return `<a class="cmq" href="#post/${esc(q._id)}">${uAv(q,22)}<b>${esc(q.username||'member')}</b> <span class="sub">${q.created?agoTxt(q.created):''}</span><div>${rich((q.text||'').slice(0,280))}${(q.text||'').length>280?'…':''}</div></a>`}
function cmPost(x,opt={}){const u=me(),own=x.uid===u,hid=(x.rc||0)>=3&&!own&&!isAdmin(),t=x.created?new Date(x.created):null;
 if(hid)return `<article class="cmpost hid"><p class="m">A post hidden after reports, waiting for review.</p></article>`;
 if(x.kind==='repost'){const q=QC.get(x.quote);if(!q)return '';return `<div class="cmrp"><span class="sub">🔁 <a href="#u/${esc(x.username)}">${esc(x.username)}</a> reposted</span>${own?` <button type="button" class="linkbtn" data-cmdel="${esc(x._id)}">Undo</button>`:''}</div>`+cmPost(q,opt)}
 const pic=x.pic&&(x.picOk||own||isAdmin())?`<img class="cmpic" src="${esc(x.pic)}" alt="Picture posted by ${esc(x.username||'a member')}" loading="lazy">${!x.picOk?'<span class="cmpend">Picture waiting for review: only you and the site owner see it</span>':''}`:x.pic?'<p class="m cmpend">Picture waiting for review</p>':'';
 const liked=SOC.likes.has(x._id),v2=SOC.v2&&!opt.lite;
 const acts=v2?`<div class="cmbar"><a class="cmbtn" href="#post/${esc(x.root||x._id)}" title="Reply">💬 <span>${x.replies||''}</span></a><button type="button" class="cmbtn" data-rp="${esc(x._id)}" title="Repost or quote">🔁 <span>${x.reposts||''}</span></button><button type="button" class="cmbtn${liked?' on':''}" data-like="${esc(x._id)}" title="${liked?'Unlike':'Like'}" aria-pressed="${liked}">${liked?'♥':'♡'} <span>${x.likes||''}</span></button><button type="button" class="cmbtn" data-share="${esc(x._id)}" title="Copy link">↗</button></div>`:'';
 return `<article class="cmpost" data-post="${esc(x._id)}"><header><a href="#u/${esc(x.username||'')}">${uAv(x,38)}</a><div><a class="cmun" href="#u/${esc(x.username||'')}"><b>${esc(x.username||'member')}</b></a> ${x.sport?`<a class="cmsp" href="#s/${esc(x.sport)}/${x.sport==='mma'?'events':x.sport==='boxing'?'champs':'scores'}">${esc(SPN[x.sport]||x.sport)}</a>`:''} ${x.kind&&x.kind!=='post'?`<span class="cmk ${esc(x.kind)}">${CMK[x.kind]||'Post'}</span>`:''}<div class="sub">${t?`<a href="#post/${esc(x._id)}">${agoTxt(t.toISOString())}</a>`:''}${x.reply&&!opt.inThread?' · a reply':''}${x.game?` · <a href="#g/${esc(x.game.replace(':','/'))}">game thread</a>`:''}</div></div>
 <div class="cmact">${own||isAdmin()?`<button type="button" class="ghost" data-cmdel="${esc(x._id)}" aria-label="Delete post">Delete</button>`:u?`<button type="button" class="ghost" data-cmrep="${esc(x._id)}" aria-label="Report post">Report</button>`:''}${isAdmin()&&x.pic&&!x.picOk?`<button type="button" class="btn" data-cmok="${esc(x._id)}">Approve picture</button>`:''}</div></header>
 <p class="cmtext">${rich(x.text)}</p>${x.quote?qcard(QC.get(x.quote)):''}${cmRef(x)}${pic}${acts}</article>`}
function cmComposer(o={}){if(!MEMBERS())return `<p class="m">Community posts work on BFS's own site.</p>`;
 if(!ACC.user)return o.reply||o.game?`<p class="m"><a href="#" data-openacc="main">Create an account</a> or <a href="#" data-openacc="signin">sign in</a> to reply.</p>`:`<div class="cmjoin"><b>Join the conversation</b><p class="m">Anyone can read. Create a free account to post, reply, like, follow people and send messages.</p><p class="cmgo"><button class="btn" type="button" data-openacc="main">Create account</button><button class="ghost" type="button" data-openacc="signin">Sign in</button></p></div>`;
 if(!PROF.me)return `<div class="cmjoin"><b>Pick a username to post</b><button class="btn" type="button" data-openacc="username">Pick a username</button></div>`;
 if(ACC.user.ev===false)return `<div class="cmjoin"><b>Verify your email to post</b><p class="m">We sent a link to ${esc(ACC.user.email||'your email')}. Open it, then press Check again.</p><button class="btn" type="button" data-cmev="check">Check again</button> <button class="ghost" type="button" data-cmev="send">Send the link again</button></div>`;
 const d=CM.draft,sub=o.reply||o.game;
 let sp=o.sport!=null?o.sport:(d.sport!=null&&d.sport!==''?d.sport:((CM.kind||'').startsWith('sport:')?CM.kind.slice(6):''));if(BFS.isSoc(sp))sp='soccer';if(!SPOK.includes(sp))sp='';
 return `<form class="cmform${sub?' cmsub':''}" id="${o.id||'cm_form'}"><div class="cmrow">${uAv(Object.assign({uid:ACC.user.uid},PROF.me),sub?30:40,true)}<div class="cmin">
 ${o.reply?`<input type="hidden" name="reply" value="${esc(o.reply)}"><input type="hidden" name="root" value="${esc(o.root||o.reply)}">`:''}${o.game?`<input type="hidden" name="game" value="${esc(o.game)}">`:''}${SOC.quote&&!sub?`<input type="hidden" name="quote" value="${esc(SOC.quote)}">`:''}
 <textarea name="text" maxlength="1000" rows="${sub?2:3}" placeholder="${esc(o.ph||"What's happening in sports?")}">${sub?'':esc(d.text)}</textarea>
 ${SOC.quote&&!sub?`${qcard(QC.get(SOC.quote))}<button type="button" class="linkbtn" data-unq>Remove quote</button>`:''}
 ${CM.pic&&!sub?`<div class="cmprev"><img src="${esc(CM.pic)}" alt="Your picture"><button type="button" class="ghost" data-cmpicx>Remove</button><span class="sub">Shows to others once the site owner approves it.</span></div>`:''}
 <div class="cmtools">${sub?'':'<label class="cmico" title="Add a picture"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8 8"/></svg><span class="srx">Add a picture</span><input type="file" name="pic" accept="image/*" hidden></label>'}${SOC.v2?`<select name="sport" class="cmsps" aria-label="Sport">${Object.entries(SPN).filter(([k])=>SPOK.includes(k)).map(([k,v])=>`<option value="${k}"${sp===k?' selected':''}>${k?v:'Any sport'}</option>`).join('')}</select>`:''}<span class="sub cmcount">${1000-(sub?0:d.text.length)}</span><button class="btn" type="submit"${CM.busy?' disabled':''}>${CM.busy?'Posting&hellip;':o.reply?'Reply':'Post'}</button></div>
 ${CM.err&&!sub?`<p class="accerr" role="alert">${CM.err}</p>`:''}</div></div></form>`}
function feedTabs(){const k=CM.kind||'all';const T=[['all','For you'],...(SOC.v2&&me()?[['following','Following']]:[]),...Object.entries(SPN).filter(([s])=>s).map(([s,n])=>['sport:'+s,SPS2[s]||n])];
 return T.map(([v,n])=>`<button type="button" role="tab" data-p="${v}" class="${k===v?'on':''}" aria-selected="${k===v}">${esc(n)}</button>`).join('')}
const SPS2={ncaaf:'CFB',ncaam:'CBB'};
// recent posts (one read shared by the side panels, the home page's trending list and search)
let REC=null,RECAT=0;
async function socRecent(){if(REC&&Date.now()-RECAT<60000)return REC;try{REC=await sq({from:[{collectionId:'posts'}],orderBy:[{field:{fieldPath:'created'},direction:'DESCENDING'}],limit:300});RECAT=Date.now()}catch(e){REC=REC||[]}return REC}
async function trending(sport){const rec=await socRecent();const cut=Date.now()-72*36e5,cnt={};rec.forEach(p=>{if(new Date(p.created)>cut&&(!sport||p.sport===sport))(p.tags||[]).forEach(t=>cnt[t]=(cnt[t]||0)+1)});return Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,8)}
async function sideHtml(){if(!SOC.v2)return '';
 const rec=await socRecent();const tr=await trending(CM.kind&&CM.kind.startsWith('sport:')?CM.kind.slice(6):'');const who={};rec.forEach(p=>{if(p.uid!==me()&&p.username)who[p.uid]=who[p.uid]||p});
 const fol=Object.values(who).filter(p=>!(SOC.following||new Set()).has(p.uid)).slice(0,5);
 return `<div class="panel"><h2>Trending</h2>${tr.length?`<ol class="cmtr">${tr.map(([t,n])=>`<li><a href="#tag/${esc(t)}">#${esc(t)}</a><span class="sub">${n} post${n>1?'s':''}</span></li>`).join('')}</ol>`:'<p class="m">Add #hashtags to your posts and the most used ones show up here.</p>'}</div>
 ${fol.length?`<div class="panel"><h2>Who to follow</h2>${fol.map(p=>`<div class="cmwho"><a href="#u/${esc(p.username)}">${uAv(p,34)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>${me()?`<button type="button" class="ghost" data-follow="${esc(p.uid)}">Follow</button>`:''}</div>`).join('')}</div>`:''}
 <div class="panel"><h2>Game threads</h2><p class="m">Open any game from the scores and talk about it live in its thread.</p><a class="ghost" href="#s/all/scores">Today's games</a></div>`}
// your account, social-media style: picture, name, handle, counts and the main places
let MEC=null,MECAT=0;
async function meCard(){const u=me();
 if(!u||!PROF.me)return `<div class="panel cmme out"><div class="cmmeh"><b>BFS Community</b><p class="m">Talk sports with fans of every team: posts, replies, likes, follows, hashtags, game threads and messages.</p>${ACC.user?'<button class="btn" type="button" data-openacc="username">Pick a username</button>':'<button class="btn" type="button" data-openacc="main">Create account</button> <button class="ghost" type="button" data-openacc="signin">Sign in</button>'}</div></div>`;
 if(!MEC||Date.now()-MECAT>60000){try{const [n,fl,fg]=await Promise.all([posts(eq('uid',u),300),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',u),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',u),limit:1000}):[]]);MEC={posts:n.filter(x=>x.kind!=='repost').length,fl:fl.length,fg:fg.length};MECAT=Date.now()}catch(e){MEC=MEC||{posts:'–',fl:'–',fg:'–'}}}
 const p=PROF.me,k=CM.kind||'all';
 return `<div class="panel cmme"><a class="cmmeh" href="#u/${esc(p.username)}">${uAv(Object.assign({uid:u},p),56,true)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>
 <div class="cmcnt"><a href="#u/${esc(p.username)}"><b>${MEC.posts}</b><small>Posts</small></a><a href="#u/${esc(p.username)}"><b>${MEC.fl}</b><small>Followers</small></a><a href="#u/${esc(p.username)}"><b>${MEC.fg}</b><small>Following</small></a></div>
 <nav class="cmnav"><button type="button" data-p="all" class="${k==='all'?'on':''}">🏠 Home feed</button>${SOC.v2?`<button type="button" data-p="following" class="${k==='following'?'on':''}">👥 Following</button><a href="#dm">✉️ Messages</a>`:''}<a href="#u/${esc(p.username)}">👤 Profile</a><button type="button" data-openacc="main">⚙️ Account</button></nav></div>`}
function renderCommunity(){const el=g('cm_feed');if(!el)return;const nw=g('cm_new');if(nw)nw.innerHTML=cmComposer();
 const kb=g('cm_kind');if(kb)kb.innerHTML=feedTabs();
 if(!MEMBERS()){el.innerHTML='<p class="m">The Community tab works on BFS\'s own site.</p>';return}
 const k=CM.kind||'all';
 if(CM.posts==null||CM.loaded!==k){if(CM.posts==null)el.innerHTML='<p class="m">Loading posts&hellip;</p>';if(!CM.loading){CM.loading=true;CM.loaded=k;cmLoad().finally(()=>{CM.loading=false})}if(CM.posts==null)return}
 let L=CM.posts.filter(x=>!x.reply||k==='following');if(k.startsWith('sport:'))L=L.filter(x=>x.sport===k.slice(6));
 if(SOC.v2===false&&!g('cm_v1note'))el.insertAdjacentHTML('beforebegin','<p class="m" id="cm_v1note">Replies, likes, follows and messages turn on as soon as the site owner publishes the new community rules.</p>');
 el.innerHTML=L.length?L.map(x=>cmPost(x)).join(''):`<div class="cmempty">${CM.err||(k==='following'?'<b>Your following feed is empty.</b><p class="m">Follow people from their profile or from "Who to follow", and their posts show up here.</p>':k.startsWith('sport:')?`<b>No ${esc(SPN[k.slice(6)]||'')} posts yet.</b><p class="m">Start the conversation: pick ${esc(SPN[k.slice(6)]||'the sport')} under your post.</p>`:'<b>No posts yet.</b><p class="m">Be the first.</p>')}</div>`;
 const mb=g('cm_more');if(mb)mb.hidden=!CM.more;
 const sd=g('cm_trend');if(sd&&SOC.v2&&(Date.now()-(SOC.sideAt||0)>60000||SOC.sideK!==k)){SOC.sideAt=Date.now();SOC.sideK=k;sideHtml().then(h=>{sd.innerHTML=h})}
 const mc=g('cm_me');if(mc)meCard().then(h=>{mc.innerHTML=h})}
// search: posts, people and hashtags (bfs_news.js asks)
async function search(q){const Q=String(q||'').trim().toLowerCase().replace(/^[#@]/,'');if(Q.length<2||!MEMBERS())return [];const out=[];
 const rec=await socRecent();const toks=Q.split(/\s+/).filter(Boolean);
 rec.filter(p=>p.kind!=='repost'&&toks.every(t=>(String(p.text||'')+' '+(p.username||'')+' '+(p.tags||[]).join(' ')).toLowerCase().includes(t))).slice(0,30)
  .forEach(p=>out.push({k:'post',n:String(p.text||'').slice(0,120)+((p.text||'').length>120?'…':''),sub:`@${p.username||'member'} · ${p.created?agoTxt(p.created):''}${p.sport?' · '+(SPN[p.sport]||''):''}`,h:`#post/${p.root||p._id}`}));
 const users={};rec.forEach(p=>{if(p.username&&p.username.toLowerCase().includes(Q))users[p.username]=p});
 try{if(/^[a-z0-9_]{3,20}$/.test(Q)&&!Object.keys(users).some(u=>u.toLowerCase()===Q)){const un=await sget('usernames/'+Q);if(un){const pr=await sget('profiles/'+un.uid);if(pr)users[pr.username]=Object.assign({uid:un.uid},pr)}}}catch(e){}
 Object.values(users).slice(0,10).forEach(p=>out.push({k:'person',n:p.username,sub:`@${String(p.username).toLowerCase()} · BFS member`,h:`#u/${p.username}`}));
 const tags={};rec.forEach(p=>(p.tags||[]).forEach(t=>{if(t.includes(Q.replace(/\s+/g,'')))tags[t]=(tags[t]||0)+1}));
 Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,8).forEach(([t,n])=>out.push({k:'tag',n:'#'+t,sub:`${n} recent post${n>1?'s':''}`,h:`#tag/${t}`}));
 return out}
async function cmSubmit(f){if(CM.busy)return;const fd=new FormData(f),text=String(fd.get('text')||'').trim(),kind=fd.get('kind')||(fd.get('reply')?'post':'post');CM.err='';
 const reply=String(fd.get('reply')||''),root=String(fd.get('root')||''),game=String(fd.get('game')||''),quote=String(fd.get('quote')||''),sport=SPOK.includes(String(fd.get('sport')||''))?String(fd.get('sport')||''):'';
 const inline=f.id!=='cm_form',fail=m=>{if(inline)toast(m,'warn');else{CM.err=m;renderCommunity()}};
 if(!text)return fail('Write something first.');const c=modCheck(text);if(!c.ok)return fail(c.why);
 let ref='';const att=f.att&&f.att.checked;if(att&&kind==='trade'&&MTA.a.length&&MTA.b.length)ref=JSON.stringify({t:'trade',a:MTA.a.slice(0,5),b:MTA.b.slice(0,5)});
 if(att&&kind==='parlay'&&SLIP.length)ref=JSON.stringify({t:'parlay',legs:SLIP.slice(0,8).map(s=>({id:s.id,k:s.k,line:s.line,lean:s.lean}))});
 CM.busy=true;if(!inline)renderCommunity();
 try{const uid=me(),p=PROF.me,id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const base={uid,username:p.username,av:p.av,pic:inline?'':(CM.pic||''),picOk:false,kind:SOC.v2?kind:(kind==='post'?'take':kind),text,ref,rc:0};
  const extra=SOC.v2?{sport,tags:tagsOf(text),reply,root,quote,game,likes:0,replies:0,reposts:0}:{};
  const w=[wUp('profiles/'+uid,{},{mask:[],now:['lastPost']}),W2('posts/'+id,Object.assign(base,extra),{create:true,now:['created']})];
  if(SOC.v2&&reply)w.push(W2('posts/'+reply,{},{mask:[],inc:{replies:1}}));
  if(SOC.v2&&quote)w.push(W2('posts/'+quote,{},{mask:[],inc:{reposts:1}}));
  await fsCommit(w);
  if(!inline){const hadPic=!!CM.pic;CM.draft={kind,text:'',sport};CM.pic='';SOC.quote=null;toast(hadPic?'Posted. Your picture shows to others once it is approved.':'Posted','ok');await cmLoad()}
  else{toast(reply?'Replied':'Posted','ok');f.reset();if(reply)openThread(root||reply,true);if(game)gameThread(game)}}
 catch(e){const m=/PERMISSION_DENIED/.test(String(e.message))?'BFS turned that post down: wait 20 seconds between posts, verify your email, and keep to the community rules.':fsErr(e);CM.busy=false;return fail(m)}
 CM.busy=false;if(!inline)renderCommunity()}
// ---- likes, reposts, follows, share
async function like(id,btn){const u=me();if(!u){toast('Sign in to like posts','info');return}const on=SOC.likes.has(id);
 const w=on?[wDel(`posts/${id}/likes/${u}`),W2('posts/'+id,{},{mask:[],inc:{likes:-1}})]:[W2(`posts/${id}/likes/${u}`,{},{create:true,now:['created']}),W2('posts/'+id,{},{mask:[],inc:{likes:1}})];
 try{await fsCommit(w);on?SOC.likes.delete(id):SOC.likes.add(id);const n=btn.querySelector('span'),v=(+n.textContent||0)+(on?-1:1);n.textContent=v||'';btn.classList.toggle('on',!on);btn.firstChild.textContent=on?'♡ ':'♥ ';btn.setAttribute('aria-pressed',String(!on));
  [CM.posts||[],SOC.thread||[]].forEach(L=>L.forEach(p=>{if(p._id===id)p.likes=Math.max(0,(p.likes||0)+(on?-1:1))}))}catch(e){toast(fsErr(e),'warn')}}
async function repost(id){const u=me();if(!u){toast('Sign in to repost','info');return}
 const ch=await new Promise(res=>{const b=document.createElement('div');b.className='cmmenu';b.innerHTML='<button type="button" data-v="r">🔁 Repost</button><button type="button" data-v="q">✎ Quote with your take</button><button type="button" data-v="x">Cancel</button>';document.body.appendChild(b);b.onclick=e=>{const v=e.target.closest('[data-v]');if(!v)return;b.remove();res(v.dataset.v)}});
 if(ch==='q'){if(!QC.has(id))await quotes([{quote:id}]);SOC.quote=id;try{BFS.closeOv()}catch(e){}if(document.body.dataset.tab!=='community')showTab('community');renderCommunity();setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t)t.focus()},50);return}
 if(ch!=='r')return;const p=PROF.me,nid=Date.now().toString(36)+Math.random().toString(36).slice(2,8),o=QC.get(id)||(CM.posts||[]).find(x=>x._id===id)||{};
 try{await fsCommit([wUp('profiles/'+u,{},{mask:[],now:['lastPost']}),W2('posts/'+nid,{uid:u,username:p.username,av:p.av,pic:'',picOk:false,kind:'repost',text:'',ref:'',rc:0,sport:o.sport||'',tags:[],reply:'',root:'',quote:id,game:'',likes:0,replies:0,reposts:0},{create:true,now:['created']}),W2('posts/'+id,{},{mask:[],inc:{reposts:1}})]);toast('Reposted','ok');await cmLoad()}
 catch(e){toast(/PERMISSION/.test(String(e.message))?'Wait 20 seconds between posts and reposts.':fsErr(e),'warn')}}
async function follow(uid,btn){const u=me();if(!u){toast('Sign in to follow people','info');return}await myFollows();const on=SOC.following.has(uid);
 try{await fsCommit([on?wDel(`follows/${u}_${uid}`):W2(`follows/${u}_${uid}`,{uid:u,target:uid},{create:true,now:['created']})]);on?SOC.following.delete(uid):SOC.following.add(uid);if(btn)btn.textContent=on?'Follow':'Following';toast(on?'Unfollowed':'Following','ok')}catch(e){toast(fsErr(e),'warn')}}
// ---- pages: a thread, a profile, a hashtag, messages (shown in the BFS overlay)
async function openThread(id,keep){if(!keep)BFS.ov('<div class="bload">Loading…</div>','story');
 try{await socCheck();let p=await sget('posts/'+id);if(!p){BFS.ov('<div class="panel">That post was deleted.</div>','story');return}const root=p.root||p._id;if(root!==p._id)p=await sget('posts/'+root)||p;
  const R=SOC.v2?(await posts(eq('root',root),300)).sort((a,b)=>String(a.created).localeCompare(String(b.created))):[];SOC.thread=[p,...R];await Promise.all([myLikes(SOC.thread),quotes(SOC.thread)]);
  const kids={};R.forEach(r=>(kids[r.reply]=kids[r.reply]||[]).push(r));
  const tree=(pid,d)=>(kids[pid]||[]).map(r=>`<div class="cmth d${Math.min(d,3)}">${cmPost(r,{inThread:1})}<div class="cmrbox"><button type="button" class="linkbtn" data-replyto="${esc(r._id)}" data-root="${esc(root)}">Reply to ${esc(r.username)}</button></div>${tree(r._id,d+1)}</div>`).join('');
  BFS.ov(`<h2>Thread</h2>${cmPost(p,{inThread:1})}${SOC.v2?`<div class="cmrbox" id="cm_rbox">${cmComposer({id:'cm_reply',reply:p._id,root,sport:p.sport||'',ph:`Reply to ${p.username}`})}</div>`:''}<h3>${R.length} repl${R.length===1?'y':'ies'}</h3>${tree(p._id,1)||'<p class="m">No replies yet.</p>'}`,'story')}
 catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
async function openProfile(name){BFS.ov('<div class="bload">Loading…</div>','team');
 try{await socCheck();const un=await sget('usernames/'+String(name).toLowerCase());if(!un){BFS.ov('<div class="panel">No member with that username.</div>','team');return}const uid=un.uid;
  const [pr,L,fl,fg]=await Promise.all([sget('profiles/'+uid),posts(eq('uid',uid),100),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',uid),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',uid),limit:1000}):[]]);
  byNew(L);await Promise.all([myLikes(L),quotes(L),myFollows()]);const mine=uid===me(),fol=(SOC.following||new Set()).has(uid),followsMe=fg.some(f=>f.target===me());
  BFS.ov(`<div class="tmh">${uAv(Object.assign({uid},pr||{}),64)}<div><h2>${esc((pr&&pr.username)||name)}</h2><div class="bmut">${L.filter(x=>x.kind!=='repost').length} posts · <b>${fl.length}</b> followers · <b>${fg.length}</b> following${followsMe?' · follows you':''}</div></div>
  <div class="tmp">${!mine&&me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(uid)}">${fol?'Following':'Follow'}</button>${followsMe?` <button type="button" class="ghost" data-dmto="${esc(uid)}" data-dmname="${esc(pr&&pr.username||name)}">Message</button>`:''}`:''}</div></div>
  ${L.length?L.map(x=>cmPost(x)).join(''):'<p class="m">No posts yet.</p>'}`,'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}}
async function openTag(t){BFS.ov('<div class="bload">Loading…</div>','story');
 try{await socCheck();if(!SOC.v2){BFS.ov('<div class="panel">Hashtags turn on with the new community rules.</div>','story');return}const L=byNew(await sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:'tags'},op:'ARRAY_CONTAINS',value:{stringValue:String(t).toLowerCase()}}},limit:150}));
  await Promise.all([myLikes(L),quotes(L)]);BFS.ov(`<h2>#${esc(t)}</h2><p class="m">${L.length} post${L.length===1?'':'s'}</p>${L.map(x=>cmPost(x)).join('')||'<p class="m">No posts with this hashtag yet.</p>'}`,'story')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
const cidOf=(a,b)=>a<b?a+'_'+b:b+'_'+a;
async function openDMs(cid,other){const u=me();if(!u){BFS.ov('<div class="panel">Sign in to send and read messages.</div>','story');return}clearInterval(SOC.dmTimer);
 try{await socCheck();if(!SOC.v2){BFS.ov('<div class="panel">Messages turn on with the new community rules.</div>','story');return}
  const C=(await sq({from:[{collectionId:'dms'}],where:{fieldFilter:{field:{fieldPath:'members'},op:'ARRAY_CONTAINS',value:{stringValue:u}}},limit:100},'',true)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const names=new Map();await Promise.all([...new Set(C.flatMap(c=>c.members).concat(other?[other.uid]:[]))].filter(x=>x!==u).map(async id=>{const p=await sget('profiles/'+id).catch(()=>null);names.set(id,p||{username:'member'})}));
  let body='';if(cid){const exists=C.some(c=>c._id===cid);const M=exists?(await sq({from:[{collectionId:'msgs'}],orderBy:[{field:{fieldPath:'created'},direction:'ASCENDING'}],limit:300},'dms/'+cid,true)):[];
   const oid=cid.split('_').find(x=>x!==u),op=names.get(oid)||{username:other&&other.name||'member'};
   body=`<div class="dmhead">${uAv(Object.assign({uid:oid},op),30)} <b>${esc(op.username)}</b></div><div class="dmlist" id="dm_list">${M.map(m=>`<div class="dm ${m.uid===u?'me':''}"><span>${rich(m.text)}</span><small class="sub">${m.created?agoTxt(m.created):''}</small></div>`).join('')||'<p class="m">Say hi.</p>'}</div>
   <form class="dmform" id="dm_form" data-cid="${esc(cid)}" data-new="${exists?'':'1'}" data-other="${esc(oid)}"><input name="text" maxlength="1000" autocomplete="off" placeholder="Message ${esc(op.username)}" required><button class="btn" type="submit">Send</button></form>`;
   SOC.dmTimer=setInterval(()=>{const o=g('bfsov');if(!o||o.hidden||!g('dm_list')){clearInterval(SOC.dmTimer);return}openDMs(cid)},15000)}
  BFS.ov(`<h2>Messages</h2><div class="dmgrid"><div class="dmconv">${C.map(c=>{const oid=c.members.find(x=>x!==u),op=names.get(oid)||{};return `<a class="${c._id===cid?'on':''}" href="#dm/${esc(c._id)}">${uAv(Object.assign({uid:oid},op),28)}<span><b>${esc(op.username||'member')}</b><small class="sub">${esc((c.last||'').slice(0,40))}</small></span></a>`}).join('')||'<p class="m">No conversations yet. You can message people who follow you, from their profile.</p>'}</div><div class="dmmain">${body||'<p class="m">Pick a conversation.</p>'}</div></div>`,'story');
  const l=g('dm_list');if(l)l.scrollTop=l.scrollHeight}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
async function dmSend(f){const u=me(),cid=f.dataset.cid,text=f.text.value.trim();if(!text)return;const c=modCheck(text);if(!c.ok){toast(c.why,'warn');return}
 const mid=Date.now().toString(36)+Math.random().toString(36).slice(2,6),ms=cid.split('_');
 const w=[f.dataset.new?W2('dms/'+cid,{members:ms,last:text.slice(0,200),by:u},{create:true,now:['at']}):W2('dms/'+cid,{last:text.slice(0,200),by:u},{mask:['last','by'],now:['at']}),W2(`dms/${cid}/msgs/${mid}`,{uid:u,text},{create:true,now:['created']})];
 try{await fsCommit(w);openDMs(cid)}catch(e){toast(/PERMISSION/.test(String(e.message))?(f.dataset.new?'You can start a conversation only with someone who follows you.':'That message was turned down: keep to the community rules, and wait a second between messages.'):fsErr(e),'warn')}}
// ---- game threads (inside the BFS game page)
async function gameThread(key){const el=g('bfs_gt');if(!el)return;try{await socCheck();if(!SOC.v2){el.innerHTML='';return}
 const L=byNew(await posts(eq('game',key),200));await Promise.all([myLikes(L),quotes(L)]);
 el.innerHTML=`<h3>Game thread <small class="bmut">${L.length} post${L.length===1?'':'s'}</small></h3>${cmComposer({id:'cm_game',game:key,sport:key.split(':')[0],ph:'What are you seeing in this game?'})}${L.map(x=>cmPost(x)).join('')}`}catch(e){el.innerHTML=''}}
// ---- clicks and routes
document.addEventListener('click',e=>{const t=e.target;
 const lk=t.closest('[data-like]');if(lk){e.preventDefault();like(lk.dataset.like,lk);return}
 const rp=t.closest('[data-rp]');if(rp){e.preventDefault();repost(rp.dataset.rp);return}
 const fo=t.closest('[data-follow]');if(fo){e.preventDefault();follow(fo.dataset.follow,fo);return}
 const sh=t.closest('[data-share]');if(sh){const u=location.origin+location.pathname+'#post/'+sh.dataset.share;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>toast('Link copied','ok')).catch(()=>prompt('Copy this link',u));return}
 const uq=t.closest('[data-unq]');if(uq){SOC.quote=null;renderCommunity();return}
 const ry=t.closest('[data-replyto]');if(ry){const box=ry.parentElement;if(box.querySelector('form'))return;box.insertAdjacentHTML('beforeend',cmComposer({id:'cm_reply_'+ry.dataset.replyto,reply:ry.dataset.replyto,root:ry.dataset.root,ph:'Your reply'}));return}
 const dm=t.closest('[data-dmto]');if(dm){const u=me();location.hash='dm/'+cidOf(u,dm.dataset.dmto);SOC.dmOther={uid:dm.dataset.dmto,name:dm.dataset.dmname};return}});
document.addEventListener('submit',e=>{const f=e.target;if(f.id==='dm_form'){e.preventDefault();dmSend(f);return}
 if(f.classList.contains('cmform')&&f.id!=='cm_form'){e.preventDefault();e.stopImmediatePropagation();cmSubmit(f)}},true);
(()=>{const r0=BFS.route;BFS.route=h=>{const [k,a]=String(h||'').split('/');
 if(!['post','u','tag','dm'].includes(k)||(k!=='dm'&&!a))return r0(h);
 if(!['community','hub'].includes(document.body.dataset.tab)){ROUTING=true;try{showTab('community')}finally{ROUTING=false}}
 setHash(h,false);
 if(k==='post')openThread(a);else if(k==='u')openProfile(a);else if(k==='tag')openTag(a);else openDMs(a||null,SOC.dmOther);
 return true}})();
document.addEventListener('change',e=>{const f=e.target.closest('#cm_form');if(f&&e.target.name==='sport')CM.draft.sport=e.target.value});
// the game page asks for its thread
(()=>{const s0=BFS.showGame;BFS.showGame=async(sport,id)=>{await s0(sport,id);const box=document.querySelector('#bfsovc');if(box&&MEMBERS()){box.insertAdjacentHTML('beforeend','<div id="bfs_gt"></div>');gameThread(`${sport}:${id}`)}}})();
window.BFSSOC={openThread,openProfile,openTag,openDMs,gameThread,SOC,search,trending};
// the profile card's feed buttons
document.addEventListener('click',e=>{const b=e.target.closest('#cm_me [data-p]');if(b){CM.kind=b.dataset.p;renderCommunity()}});

/* BFS Community as a social app: one bar with For you, Following, Explore, Notifications, Messages and Profile.
   - For you / Following: the feeds, with sport chips under them.
   - Explore: what is trending, the most liked posts of the week, photos, people to follow, the sports.
   - Notifications: likes, replies, quotes, reposts, new followers and @mentions, worked out from the posts themselves
     (nothing new is stored), with an unread count.
   - Messages: the inbox and the chat, inside the page.
   - Profile: a grid of posts (Instagram style), replies, saved posts, followers and following lists.
   Saved posts and muted people live in this browser only (nobody else sees them). Loaded after bfs_social.js. */
(()=>{
const lsJ=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},lsW=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
SOC.saved=new Set(lsJ('bfs_saved',[]));SOC.muted=new Set(lsJ('bfs_muted',[]));
const IC={all:'<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',following:'<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.3 3.2-5 6-5s5.2 1.7 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14c1.6.7 2.6 2.4 3 5"/>',
 explore:'<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',notifs:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
 dm:'<path d="M4 5h16v11H9l-5 4z"/>',me:'<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'};
const NAV=[['all','For you'],['following','Following'],['explore','Explore'],['notifs','Alerts'],['dm','Messages'],['me','Profile']];
const FEEDS=k=>k==='all'||k==='following'||String(k).startsWith('sport:');
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
// ---- the bar
window.feedTabs=function(){const k=CM.kind||'all',v2=SOC.v2&&me();
 const top=NAV.filter(([v])=>v==='all'||v==='explore'||v2).map(([v,n])=>{const on=v===k||(v==='all'&&String(k).startsWith('sport:'));
  return `<button type="button" role="tab" data-p="${v}" class="cmtb${on?' on':''}" aria-selected="${on}">${svg(v)}<span>${n}</span>${v==='notifs'&&NTF.unread?`<em class="cmbadge">${NTF.unread>99?'99+':NTF.unread}</em>`:''}</button>`}).join('');
 const chips=FEEDS(k)&&k!=='following'?`<div class="cmchips">${[['all','All sports'],...Object.entries(SPN).filter(([s])=>s).map(([s,n])=>['sport:'+s,SPS2[s]||n])].map(([v,n])=>`<button type="button" data-p="${v}" class="${k===v?'on':''}">${esc(n)}</button>`).join('')}</div>`:'';
 return `<div class="cmtop">${top}</div>${chips}`};
// ---- muted people never show in your feeds; saved posts are kept for you
const cp0=window.cmPost;window.cmPost=function(x,opt={}){if(x&&SOC.muted.has(x.uid)&&x.uid!==me()&&!opt.inThread)return '';let h=cp0(x,opt);if(!h||!x||x.kind==='repost'||!h.includes('class="cmbar"'))return h;
 const svd=SOC.saved.has(x._id);return h.replace(/<\/div><\/article>$/,`<button type="button" class="cmbtn cmsave${svd?' on':''}" data-save="${esc(x._id)}" title="${svd?'Unsave':'Save'}" aria-pressed="${svd}">${svd?'★':'☆'}</button><button type="button" class="cmbtn cmmore" data-pmenu="${esc(x._id)}" data-puid="${esc(x.uid||'')}" data-puser="${esc(x.username||'')}" title="More" aria-label="More options">⋯</button></div></article>`)};
// ---- views
const VIEWS={explore,notifs,dm:dmView,me:()=>meView()};
const rc0=window.renderCommunity;
window.renderCommunity=function(){const k=CM.kind||'all';
 if(FEEDS(k)||!VIEWS[k]){rc0();const nw=g('cm_new');if(nw)nw.hidden=false;return}
 const kb=g('cm_kind');if(kb)kb.innerHTML=feedTabs();const nw=g('cm_new');if(nw){nw.innerHTML='';nw.hidden=true}const mb=g('cm_more');if(mb)mb.hidden=true;
 const el=g('cm_feed');if(!el)return;if(!MEMBERS()){el.innerHTML='<p class="m">The Community tab works on BFS\'s own site.</p>';return}
 el.innerHTML='<div class="bload">Loading…</div>';const want=k;
 Promise.resolve(VIEWS[k](el)).catch(e=>{if(CM.kind===want)el.innerHTML=`<div class="cmempty">${fsErr(e)}</div>`});
 const mc=g('cm_me');if(mc)meCard().then(h=>{mc.innerHTML=h});const sd=g('cm_trend');if(sd&&SOC.v2&&!sd.innerHTML)sideHtml().then(h=>{sd.innerHTML=h})};
const paint=(el,k,h)=>{if(CM.kind===k&&el.isConnected)el.innerHTML=h};
// Explore: trending, top posts of the week, photos, people, sports
async function explore(el){await socCheck();const rec=await socRecent();const L=rec.filter(p=>p.kind!=='repost'&&!p.reply&&!(SOC.muted.has(p.uid)&&p.uid!==me()));
 const wk=Date.now()-7*864e5,top=L.filter(p=>new Date(p.created)>wk).sort((a,b)=>((b.likes||0)*2+(b.replies||0)*3+(b.reposts||0)*3)-((a.likes||0)*2+(a.replies||0)*3+(a.reposts||0)*3)).slice(0,6);
 const tr=await trending(''),pics=L.filter(p=>p.pic&&p.picOk).slice(0,9);
 const who={};rec.forEach(p=>{if(p.uid!==me()&&p.username&&!who[p.uid])who[p.uid]={...p,n:0};if(who[p.uid])who[p.uid].n++});
 const ppl=Object.values(who).filter(p=>!(SOC.following||new Set()).has(p.uid)).sort((a,b)=>b.n-a.n).slice(0,8);
 const bySp={};L.forEach(p=>{if(p.sport)bySp[p.sport]=(bySp[p.sport]||0)+1});
 await Promise.all([myLikes(top),quotes(top)]);
 paint(el,'explore',`<div class="cmexp">
  <section><h2 class="cmh2">Trending now</h2>${tr.length?`<div class="cmtrend">${tr.map(([t,n],i)=>`<a href="#tag/${esc(t)}"><small>${i+1} · trending</small><b>#${esc(t)}</b><small>${n} post${n>1?'s':''} in 3 days</small></a>`).join('')}</div>`:'<p class="m">No hashtags yet. Add a #hashtag to a post and it can trend here.</p>'}</section>
  <section><h2 class="cmh2">Sports</h2><div class="cmspg">${Object.entries(SPN).filter(([s])=>s).map(([s,n])=>`<button type="button" data-p="sport:${s}"><span>${esc(n)}</span><small>${bySp[s]||0} recent post${bySp[s]===1?'':'s'}</small></button>`).join('')}</div></section>
  ${ppl.length?`<section><h2 class="cmh2">People to follow</h2><div class="cmppl">${ppl.map(p=>`<div class="cmpc"><a href="#u/${esc(p.username)}">${uAv(p,56)}<b>${esc(p.username)}</b><small class="sub">${p.n} recent post${p.n>1?'s':''}</small></a>${me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(p.uid)}">Follow</button>`:''}</div>`).join('')}</div></section>`:''}
  ${pics.length?`<section><h2 class="cmh2">Photos</h2>${grid(pics)}</section>`:''}
  <section><h2 class="cmh2">Top posts this week</h2>${top.length?top.map(x=>cmPost(x)).join(''):'<p class="m">Nothing yet this week. Post something!</p>'}</section></div>`)}
// a grid of posts: the picture if it has an approved one, otherwise the words on a card in the sport's color
const SPC={nfl:'#22c55e',nba:'#f97316',nhl:'#38bdf8',mlb:'#ef4444',soccer:'#a3e635',wnba:'#fb923c',ncaaf:'#eab308',ncaam:'#6366f1',mma:'#e11d48',boxing:'#f43f5e'};
function grid(L){return `<div class="cmgrid">${L.map(p=>{const pic=p.pic&&(p.picOk||p.uid===me());return `<a class="cmgt${pic?' pic':''}" href="#post/${esc(p.root||p._id)}" style="--sc:${SPC[p.sport]||'var(--acc)'}">${pic?`<img src="${esc(p.pic)}" alt="" loading="lazy">`:`<span>${esc(String(p.text||'').slice(0,120))}</span>`}<i>♥ ${p.likes||0} · 💬 ${p.replies||0}</i>${p.sport?`<em>${esc(SPN[p.sport]||p.sport)}</em>`:''}</a>`}).join('')}</div>`}
// Notifications: worked out from posts, likes and follows that point at you
const NTF={at:0,list:null,unread:0};const SEEN='bfs_ntf_seen';
const pname=new Map();async function prof(uid){if(!pname.has(uid))pname.set(uid,sget('profiles/'+uid).catch(()=>null));return await pname.get(uid)}
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};
async function loadNtf(force){const u=me();if(!u||!SOC.v2||!PROF.me)return [];if(NTF.list&&!force&&Date.now()-NTF.at<60000)return NTF.list;
 const mine=(await posts(eq('uid',u),100)).filter(p=>p.kind!=='repost');const ids=mine.map(p=>p._id),byId=Object.fromEntries(mine.map(p=>[p._id,p]));const out=[];
 const q=async(f)=>(await Promise.all(chunk(ids,30).map(c=>sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:f},op:'IN',value:sv(c)}},limit:200})))).flat();
 const [rep,quo,fol,rec]=await Promise.all([ids.length?q('reply'):[],ids.length?q('quote'):[],sq({from:[{collectionId:'follows'}],where:eq('target',u),limit:300}),socRecent()]);
 rep.filter(p=>p.uid!==u).forEach(p=>out.push({t:p.created,k:'reply',who:p,post:p,on:byId[p.reply]}));
 quo.filter(p=>p.uid!==u).forEach(p=>out.push({t:p.created,k:p.kind==='repost'?'repost':'quote',who:p,post:p,on:byId[p.quote]}));
 fol.forEach(f=>out.push({t:f.created,k:'follow',uid:f.uid}));
 const at=new RegExp('(^|[^\\w])@'+String(PROF.me.username).replace(/[^A-Za-z0-9_]/g,'')+'\\b','i');
 rec.filter(p=>p.uid!==u&&at.test(p.text||'')&&!rep.some(r=>r._id===p._id)).forEach(p=>out.push({t:p.created,k:'mention',who:p,post:p}));
 const liked=mine.filter(p=>(p.likes||0)>0).slice(0,15);
 const L=await Promise.all(liked.map(p=>sq({from:[{collectionId:'likes'}],limit:50},'posts/'+p._id).then(r=>r.map(x=>({t:x.created,k:'like',uid:x._id,on:p}))).catch(()=>[])));
 L.flat().filter(x=>x.uid!==u).forEach(x=>out.push(x));
 await Promise.all([...new Set(out.filter(x=>x.uid).map(x=>x.uid))].map(prof));
 out.forEach(x=>{if(x.uid&&!x.who){const p=pname.get(x.uid);x.whoP=p}});
 NTF.list=out.filter(x=>x.t).sort((a,b)=>String(b.t).localeCompare(String(a.t))).slice(0,150);NTF.at=Date.now();
 const seen=lsJ(SEEN,'');NTF.unread=NTF.list.filter(x=>String(x.t)>seen).length;return NTF.list}
const NTXT={reply:'replied to your post',quote:'quoted your post',repost:'reposted your post',follow:'started following you',mention:'mentioned you',like:'liked your post'};
const NIC={reply:'💬',quote:'✎',repost:'🔁',follow:'👤',mention:'@',like:'♥'};
async function notifs(el){if(!me()){paint(el,'notifs','<div class="cmempty"><b>Sign in to see your notifications.</b></div>');return}
 await socCheck();const L=await loadNtf(true);const seen=lsJ(SEEN,'');const ws=await Promise.all(L.map(x=>x.uid?prof(x.uid):x.who));
 const F=CM.nf||'all';const fl=[['all','All'],['like','Likes'],['reply','Replies'],['follow','Follows'],['mention','Mentions']];
 const rows=L.map((x,i)=>({...x,w:ws[i]||{username:'member'}})).filter(x=>F==='all'||x.k===F||(F==='reply'&&(x.k==='quote'||x.k==='repost')));
 const day=t=>{const d=(Date.now()-new Date(t))/864e5;return d<1?'Today':d<7?'This week':'Earlier'};let last='';
 paint(el,'notifs',`<div class="cmnf"><div class="cmchips">${fl.map(([v,n])=>`<button type="button" data-nf="${v}" class="${F===v?'on':''}">${n}</button>`).join('')}</div>
  ${rows.length?rows.map(x=>{const hd=day(x.t)!==last?`<h3 class="cmday">${last=day(x.t)}</h3>`:'';const name=x.w.username||'member',href=x.post?`#post/${esc(x.post.root||x.post._id)}`:x.on?`#post/${esc(x.on.root||x.on._id)}`:`#u/${esc(name)}`;
   return `${hd}<a class="cmni${String(x.t)>seen?' new':''}" href="${href}"><span class="cmnic k-${x.k}">${NIC[x.k]}</span>${uAv(Object.assign({uid:x.uid||x.w.uid},x.w),36)}<span class="cmnt"><span><b>${esc(name)}</b> ${NTXT[x.k]}${x.post&&x.post.text?`: <q>${esc(String(x.post.text).slice(0,90))}</q>`:x.on&&x.on.text?` <q>${esc(String(x.on.text).slice(0,70))}</q>`:''}</span><small class="sub">${agoTxt(x.t)}</small></span>${x.k==='follow'&&!(SOC.following||new Set()).has(x.uid)?`<button type="button" class="btn" data-follow="${esc(x.uid)}">Follow back</button>`:''}</a>`}).join(''):'<div class="cmempty"><b>Nothing here yet.</b><p class="m">When people like, reply to, quote or repost your posts, follow you or mention you with @'+esc(PROF.me?PROF.me.username:'you')+', it shows up here.</p></div>'}</div>`);
 if(L.length)lsW(SEEN,String(L[0].t));NTF.unread=0;const kb=g('cm_kind');if(kb&&CM.kind==='notifs')kb.innerHTML=feedTabs()}
// Messages, inside the page: the inbox on the left, the chat on the right (one column on phones)
let DMT=null;
async function dmView(el,cid){const u=me();if(!u){paint(el,'dm','<div class="cmempty"><b>Sign in to send and read messages.</b></div>');return}await socCheck();clearInterval(DMT);
 const C=(await sq({from:[{collectionId:'dms'}],where:{fieldFilter:{field:{fieldPath:'members'},op:'ARRAY_CONTAINS',value:{stringValue:u}}},limit:100},'',true)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 await Promise.all(C.flatMap(c=>c.members).filter(x=>x!==u).map(prof));cid=cid||SOC.dmCid||'';
 let body='';if(cid&&C.some(c=>c._id===cid)){const M=await sq({from:[{collectionId:'msgs'}],orderBy:[{field:{fieldPath:'created'},direction:'ASCENDING'}],limit:300},'dms/'+cid,true);
  const oid=cid.split('_').find(x=>x!==u),op=(await prof(oid))||{username:'member'};
  body=`<div class="dmhead"><button type="button" class="ghost dmback" data-dmc="">←</button><a href="#u/${esc(op.username)}">${uAv(Object.assign({uid:oid},op),32)} <b>${esc(op.username)}</b></a></div><div class="dmlist" id="dm_list">${M.map(m=>`<div class="dm ${m.uid===u?'me':''}"><span>${rich(m.text)}</span><small class="sub">${m.created?agoTxt(m.created):''}</small></div>`).join('')||'<p class="m">Say hi.</p>'}</div>
  <form class="dmform" id="dm_form" data-cid="${esc(cid)}" data-other="${esc(oid)}" data-inline="1"><input name="text" maxlength="1000" autocomplete="off" placeholder="Message ${esc(op.username)}" required><button class="btn" type="submit">Send</button></form>`}
 paint(el,'dm',`<div class="dmgrid cmdm${cid?' open':''}"><div class="dmconv">${C.map(c=>{const oid=c.members.find(x=>x!==u),op=pname.get(oid);return `<button type="button" class="${c._id===cid?'on':''}" data-dmc="${esc(c._id)}">${uAv(Object.assign({uid:oid},op||{}),40)}<span><b>${esc((op&&op.username)||'member')}</b><small class="sub">${c.by===u?'You: ':''}${esc((c.last||'').slice(0,40))} · ${c.at?agoTxt(c.at):''}</small></span></button>`}).join('')||'<p class="m">No conversations yet. Open someone\'s profile and press Message (you can message people who follow you).</p>'}</div><div class="dmmain">${body||'<div class="cmempty"><b>Your messages</b><p class="m">Pick a conversation, or start one from a profile.</p></div>'}</div></div>`);
 const l=g('dm_list');if(l)l.scrollTop=l.scrollHeight;
 if(cid)DMT=setInterval(()=>{if(CM.kind!=='dm'||!g('dm_list')||document.body.dataset.tab!=='community'){clearInterval(DMT);return}if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#dm_form')&&document.activeElement.value)return;dmView(el,cid)},15000)}
// Profile: header, counts, the grid, replies, saved
async function meView(){if(!me()||!PROF.me){paint(g('cm_feed'),'me','<div class="cmempty"><b>Sign in and pick a username to have a profile.</b></div>');return}const h=await profileHtml(me(),PROF.me.username,true);paint(g('cm_feed'),'me',h)}
async function profileHtml(uid,name,inline){await socCheck();const [pr,L,fl,fg]=await Promise.all([sget('profiles/'+uid),posts(eq('uid',uid),150),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',uid),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',uid),limit:1000}):[]]);
 byNew(L);await Promise.all([myLikes(L),quotes(L),myFollows()]);const mine=uid===me(),fol=(SOC.following||new Set()).has(uid),followsMe=fg.some(f=>f.target===me());
 const P=L.filter(x=>x.kind!=='repost'&&!x.reply),R=L.filter(x=>x.reply),RP=L.filter(x=>x.kind==='repost');
 const sp={};P.forEach(p=>{if(p.sport)sp[p.sport]=(sp[p.sport]||0)+1});const tops=Object.entries(sp).sort((a,b)=>b[1]-a[1]).slice(0,3);
 const likes=L.reduce((a,p)=>a+(p.likes||0),0);const tab=SOC.ptab&&SOC.ptab.uid===uid?SOC.ptab.t:'posts';
 const nm=(pr&&pr.username)||name;SOC.pctx={uid,name:nm,inline};
 return `<div class="cmprof"><div class="cmph">${uAv(Object.assign({uid},pr||{}),86,mine)}<div class="cmphm"><h2>${esc(nm)}</h2><small class="sub">@${esc(String(nm).toLowerCase())}${followsMe&&!mine?' · <b>follows you</b>':''}${pr&&pr.created?` · joined ${esc(new Date(pr.created).toLocaleDateString(undefined,{month:'short',year:'numeric'}))}`:''}</small>
  <div class="cmpcnt"><span><b>${P.length}</b> posts</span><button type="button" data-plist="followers" data-puid="${esc(uid)}"><b>${fl.length}</b> followers</button><button type="button" data-plist="following" data-puid="${esc(uid)}"><b>${fg.length}</b> following</button><span><b>${likes}</b> likes</span></div>
  ${tops.length?`<div class="cmpsp">${tops.map(([s,n])=>`<span style="--sc:${SPC[s]||'var(--acc)'}">${esc(SPN[s]||s)} · ${n}</span>`).join('')}</div>`:''}
  <div class="cmpact">${mine?`<button type="button" class="ghost" data-openacc="main">Edit profile & picture</button><a class="ghost" href="#s/play/me">My Player</a>`:me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(uid)}">${fol?'Following':'Follow'}</button>${followsMe?` <button type="button" class="ghost" data-dmto="${esc(uid)}" data-dmname="${esc(nm)}">Message</button>`:''} <button type="button" class="ghost" data-mute="${esc(uid)}">${SOC.muted.has(uid)?'Unmute':'Mute'}</button>`:''}</div></div></div>
  ${window.BFSPLAY&&BFSPLAY.live()?await BFSPLAY.trophyHtml(uid,mine).catch(()=>''):''}
  <div class="cmptabs" data-puid="${esc(uid)}">${[['posts','▦ Posts'],['replies','↩ Replies'],['reposts','🔁 Reposts'],...(mine?[['saved','☆ Saved']]:[])].map(([v,n])=>`<button type="button" data-ptab="${v}" class="${tab===v?'on':''}">${n}</button>`).join('')}</div>
  <div class="cmpbody">${tab==='posts'?(P.length?grid(P):'<p class="m cmempty">No posts yet.</p>'):tab==='replies'?(R.map(x=>cmPost(x)).join('')||'<p class="m cmempty">No replies yet.</p>'):tab==='reposts'?(RP.map(x=>cmPost(x)).join('')||'<p class="m cmempty">No reposts yet.</p>'):await savedHtml()}</div></div>`}
async function savedHtml(){const ids=[...SOC.saved].slice(-60).reverse();if(!ids.length)return '<div class="cmempty"><b>Nothing saved yet.</b><p class="m">Press ☆ on any post to keep it here. Saved posts are private: they live in this browser only.</p></div>';
 const L=(await Promise.all(ids.map(id=>sget('posts/'+id).catch(()=>null)))).filter(Boolean);await Promise.all([myLikes(L),quotes(L)]);return L.map(x=>cmPost(x)).join('')||'<p class="m">Those posts were deleted.</p>'}
window.openProfile=async function(name){BFS.ov('<div class="bload">Loading…</div>','team');try{await socCheck();const un=await sget('usernames/'+String(name).toLowerCase());if(!un){BFS.ov('<div class="panel">No member with that username.</div>','team');return}
 BFS.ov(await profileHtml(un.uid,name,false),'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}};
async function peopleList(kind,uid){BFS.ov('<div class="bload">Loading…</div>','team');try{const F=await sq({from:[{collectionId:'follows'}],where:eq(kind==='followers'?'target':'uid',uid),limit:300});await myFollows();
 const ids=F.map(f=>kind==='followers'?f.uid:f.target);const P=await Promise.all(ids.map(prof));
 BFS.ov(`<h2>${kind==='followers'?'Followers':'Following'}</h2>${P.map((p,i)=>p?`<div class="cmwho"><a href="#u/${esc(p.username)}">${uAv(Object.assign({uid:ids[i]},p),40)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>${me()&&ids[i]!==me()&&SOC.v2?`<button type="button" class="ghost" data-follow="${esc(ids[i])}">${SOC.following.has(ids[i])?'Following':'Follow'}</button>`:''}</div>`:'').join('')||'<p class="m">Nobody yet.</p>'}`,'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}}
// ---- clicks
document.addEventListener('click',async e=>{const t=e.target;
 const s=t.closest('[data-save]');if(s){e.preventDefault();const id=s.dataset.save,on=SOC.saved.has(id);on?SOC.saved.delete(id):SOC.saved.add(id);lsW('bfs_saved',[...SOC.saved]);s.classList.toggle('on',!on);s.textContent=on?'☆':'★';s.setAttribute('aria-pressed',String(!on));toast(on?'Removed from Saved':'Saved to your profile (only you can see it)','ok');return}
 const m=t.closest('[data-pmenu]');if(m){e.preventDefault();const id=m.dataset.pmenu,uid=m.dataset.puid,un=m.dataset.puser,own=uid===me();
  const ch=await new Promise(res=>{const b=document.createElement('div');b.className='cmmenu';b.innerHTML=`<button type="button" data-v="link">🔗 Copy link</button><button type="button" data-v="prof">👤 View @${esc(un)}</button>${!own&&me()?`<button type="button" data-v="mute">🔇 ${SOC.muted.has(uid)?'Unmute':'Mute'} @${esc(un)}</button><button type="button" data-v="rep">⚑ Report post</button>`:''}${own||isAdmin()?'<button type="button" data-v="del">🗑 Delete post</button>':''}<button type="button" data-v="x">Cancel</button>`;document.body.appendChild(b);b.onclick=ev=>{const v=ev.target.closest('[data-v]');if(!v)return;b.remove();res(v.dataset.v)}});
  if(ch==='link'){const u=location.origin+location.pathname+'#post/'+id;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>toast('Link copied','ok')).catch(()=>prompt('Copy this link',u))}
  else if(ch==='prof')location.hash='u/'+un;else if(ch==='mute')muteToggle(uid,un);
  else if(ch==='rep'||ch==='del'){const b=document.querySelector(`[data-${ch==='rep'?'cmrep':'cmdel'}="${CSS.escape(id)}"]`);if(b)b.click()}return}
 const mu=t.closest('[data-mute]');if(mu){muteToggle(mu.dataset.mute,'');mu.textContent=SOC.muted.has(mu.dataset.mute)?'Unmute':'Mute';return}
 const pl=t.closest('[data-plist]');if(pl){peopleList(pl.dataset.plist,pl.dataset.puid);return}
 const pt=t.closest('[data-ptab]');if(pt){const box=pt.closest('.cmprof'),c=SOC.pctx;if(!c)return;SOC.ptab={uid:c.uid,t:pt.dataset.ptab};box.style.opacity=.6;const h=await profileHtml(c.uid,c.name,c.inline);box.outerHTML=h;return}
 const nf=t.closest('[data-nf]');if(nf){CM.nf=nf.dataset.nf;notifs(g('cm_feed'));return}
 const dc=t.closest('[data-dmc]');if(dc&&t.closest('#cm_feed')){SOC.dmCid=dc.dataset.dmc;dmView(g('cm_feed'),dc.dataset.dmc);return}
 const sp=t.closest('.cmspg [data-p]');if(sp){CM.kind=sp.dataset.p;renderCommunity();return}});
function muteToggle(uid,un){const on=SOC.muted.has(uid);on?SOC.muted.delete(uid):SOC.muted.add(uid);lsW('bfs_muted',[...SOC.muted]);toast(on?'Unmuted':`Muted${un?' @'+esc(un):''}: their posts stay out of your feeds (only on this device)`,'ok');if(document.body.dataset.tab==='community'&&FEEDS(CM.kind||'all'))renderCommunity()}
// sending from the in-page chat stays in the page
const ds0=window.dmSend;window.dmSend=async function(f){if(!f.dataset.inline)return ds0(f);const u=me(),cid=f.dataset.cid,text=f.text.value.trim();if(!text)return;const c=modCheck(text);if(!c.ok){toast(c.why,'warn');return}
 const mid=Date.now().toString(36)+Math.random().toString(36).slice(2,6);f.querySelector('button').disabled=true;
 try{await fsCommit([W2('dms/'+cid,{last:text.slice(0,200),by:u},{mask:['last','by'],now:['at']}),W2(`dms/${cid}/msgs/${mid}`,{uid:u,text},{create:true,now:['created']})]);dmView(g('cm_feed'),cid)}
 catch(e2){f.querySelector('button').disabled=false;toast(/PERMISSION/.test(String(e2.message))?'That message was turned down: keep to the community rules, and wait a second between messages.':fsErr(e2),'warn')}};
// #dm with no conversation opens Messages in the page; the header button too
(()=>{const r0=BFS.route;BFS.route=h=>{if(h==='dm'&&MEMBERS()){if(document.body.dataset.tab!=='community'){ROUTING=true;try{showTab('community')}finally{ROUTING=false}}CM.kind='dm';SOC.dmCid='';renderCommunity();return true}return r0(h)}})();
// the unread count on the Alerts tab, checked every two minutes while the page is open
async function poll(){if(!me()||!SOC.v2||document.hidden)return;try{await loadNtf();const kb=g('cm_kind');if(kb&&document.body.dataset.tab==='community')kb.innerHTML=feedTabs();const ab=document.querySelector('#appbar [data-k="comm"],#appbar a[href="#community"]');if(ab)ab.classList.toggle('hasnew',NTF.unread>0)}catch(e){}}
setTimeout(poll,8000);setInterval(poll,120000);
Object.assign(window.BFSSOC||{},{notifs:loadNtf});
// the page was opened straight on Community, before this script was in: draw it now
if(document.body.dataset.tab==='community')renderCommunity();
})();

/* BFS Play arcade: basketball, football, hockey, soccer, boxing and Flappy Dunk. Each game is its
   own file (web3d/*.js, drawn with three.js) and loads only when you open it, so nothing here slows the rest of the site.
   A game that can't start says why and offers another try; it never leaves a blank screen. */
(function(){const MOD={FT:'hoops',PK:'soccer',SO:'hockey',FD:'flappy',DR:'football',BX:'boxing'};
 const gl2=()=>{try{const c=document.createElement('canvas'),x=c.getContext('webgl2');if(x){const e=x.getExtension('WEBGL_lose_context');if(e)e.loseContext()}return !!x}catch(e){return false}};
 const msg=(el,title,text,again)=>{el.innerHTML=`<div class="a3load"><b>${title}</b><small>${text}</small>${again?'<button type="button" class="btn">Try again</button>':''}</div>`;
  const b=el.querySelector('button');if(b)b.onclick=again};
 const A={};
 // starts web3d/<mod>.js in el (cfg: what the baseball club passes on)
 const open3d=window.BFS3D=function(mod,el,done,hud,cfg){let stopped=false;
  const run=()=>{if(mod!=='flappy'&&!gl2()){msg(el,'This game needs 3D graphics','Your browser has WebGL2 turned off or doesn\'t support it. Update the browser, or play it on another device.');return}
   el.innerHTML='<div class="a3load"><i class="a3spin"></i><b>Loading the arena</b><small>A few seconds the first time</small></div>';
   import('./web3d/'+mod+'.js').then(m=>stopped?0:m.start(el,(s,l,x)=>{if(!stopped)done(s,l,x)},hud,cfg))
    .catch(err=>{console.warn('BFS arcade',mod,err);if(stopped)return;if(window.__bfs3dCur)window.__bfs3dCur.stop();msg(el,'The game didn\'t load','Check your connection and give it another try.',run)})};
  run();return {stop(){stopped=true;if(window.__bfs3dCur)window.__bfs3dCur.stop()}}};
 for(const k in MOD)A[k]=(el,done,hud)=>open3d(MOD[k],el,(s,l)=>done(s,l),hud);
 window.BFSARC=A})();

/* BFS Baseball. Single games between two even sides (front(), single()), and the club: your own team in a made-up league. Play its games in 3D (web3d/baseball.js), earn coins, make your
   players better, build the ballpark's training rooms, sign free agents, win the title and move up a league. Everything here is
   invented (teams and players). You are in the lineup yourself, with the look, name and number from My Player. Every season ends
   with a draft: prospects wait in your farm system and grow there until you call them up. */
(function(){
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),R=(a,b)=>a+Math.random()*(b-a),pickOf=a=>a[Math.floor(Math.random()*a.length)],cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const KEY='bfs_ball',load=()=>{try{const d=JSON.parse(localStorage.getItem(KEY));return d&&d.v===1&&d.team&&d.team.hit?d:null}catch(e){return null}};
let C=null;const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(C))}catch(e){}};
const LG=[['Sandlot League',38],['Coast League',47],['Summit League',56],['The Big Show',65]];
const TN=[['Harbor City','Gulls','HCG','#0e7490'],['Riverside','Foxes','RIV','#c2410c'],['Stonebridge','Bulls','STB','#991b1b'],['Lakewood','Owls','LKW','#6d28d9'],['Copper Hill','Miners','CPH','#92400e'],['Northgate','Wolves','NGW','#334155'],['Palm Bay','Marlets','PBM','#0f766e'],['Iron Valley','Hammers','IVH','#1f2937'],['Sunfield','Suns','SUN','#b45309'],['Pine Ridge','Bears','PRB','#166534'],['Bayfront','Rays','BAY','#1d4ed8'],['Maple Falls','Moose','MFM','#7f1d1d']];
const LAST='Abbott Acosta Alvarez Amari Bailey Barros Becker Bishop Boone Brandt Briggs Cabral Calloway Castillo Chavez Chen Cole Conway Cruz Dalton Delgado Dixon Drake Duarte Ellis Espinoza Farrow Ferris Flores Frost Fuentes Gallo Garner Grady Griffin Hale Hanley Hart Hayashi Herrera Holt Hughes Ibarra Ito Jarvis Jensen Keller Kimura Knox Lambert Lane Leon Lowe Mack Marsh Medina Mercer Monroe Mori Nash Navarro Nolan Novak Oakley Okafor Olsen Ortega Osei Park Pena Pruitt Quintero Ramos Reyes Rhodes Rivas Rowe Salas Santos Sato Shaw Sloan Sorensen Soto Stokes Tanaka Tate Torres Vance Vargas Vega Walsh Weber Whitlock Yates York Zamora'.split(' ');
const POS=['CF','SS','1B','LF','3B','RF','DH','2B','C'];
const hitter=(pos,a)=>({n:pickOf('ABCDEGHJKLMNRST'.split(''))+'. '+pickOf(LAST),pos,no:Math.floor(R(1,60)),con:Math.round(cl(a+R(-11,11),12,97)),pow:Math.round(cl(a+R(-12,12)+({'1B':6,LF:4,RF:5,DH:7,'3B':4,SS:-5,'2B':-5,C:-2,CF:-2}[pos]||0),12,97)),spd:Math.round(cl(a+R(-12,12)+({CF:10,SS:7,'2B':5,'1B':-8,DH:-8,C:-10}[pos]||0),10,97)),glv:Math.round(cl(a+R(-10,10)+({SS:6,CF:6,C:5,'1B':-4,DH:-10}[pos]||0),10,97)),hot:[+R(-.7,.7).toFixed(2),+R(-.6,.6).toFixed(2)]});
const MIX=[['FB','SL','CH','CB'],['FB','CB','CH','CT'],['SI','SL','CH','FB'],['FB','CT','CB','CH'],['SI','CB','CT','CH']];
const pitcher=(role,a)=>({n:pickOf('ABCDEGHJKLMNRST'.split(''))+'. '+pickOf(LAST),pos:'P',role,no:Math.floor(R(10,70)),vel:Math.round(cl(a+R(-11,11)+(role==='SP'?2:7),12,98)),ctl:Math.round(cl(a+R(-11,11),12,97)),mov:Math.round(cl(a+R(-11,11),12,97)),sta:Math.round(cl((role==='SP'?a+14:22)+R(-7,7),12,97)),mix:pickOf(MIX).slice()});
// the lineup is set the way a manager would: the best on-base bats and legs first, power in the middle
const order=h=>{const L=h.slice(),take=f=>L.splice(L.reduce((b,x,i)=>f(x)>f(L[b])?i:b,0),1)[0];const a=take(x=>x.con+x.spd*.6),b=take(x=>x.con*1.2+x.pow*.4),c=take(x=>x.con+x.pow),d=take(x=>x.pow*1.4+x.con*.6);return [a,b,c,d,...L.sort((x,y)=>y.con+y.pow-x.con-x.pow)]};
// you: the hitter with me set. Your name and number come from My Player
const myLook=()=>{let m=null;try{m=JSON.parse(localStorage.getItem('bfsme_baseball'))}catch(e){}return {n:String(m&&m.n||'').replace(/[^\p{L}\p{N} .'-]/gu,'').slice(0,14)||'You',no:m&&Number.isInteger(m.num)&&m.num>=0&&m.num<100?m.num:24}};
const meIn=(t,pos)=>{let p=t.hit.find(x=>x.me);if(!p){p=t.hit.find(x=>x.pos===(pos||'DH'))||t.hit[0];p.me=true;p.age=Math.min(p.age||22,22);p.dv=Math.max(2,p.dv||0)}Object.assign(p,myLook());return p};
const squad=(t,a)=>{const t_={n:t[0]+' '+t[1],ab:t[2],c1:t[3],c2:'#f8fafc',hit:order(POS.map(p=>hitter(p,a))),sp:[0,1,2].map(()=>pitcher('SP',a)),rp:[0,1].map(()=>pitcher('RP',a))};[...t_.hit,...t_.sp,...t_.rp].forEach(grow1);return t_};
const ovH=p=>Math.round(p.con*.36+p.pow*.3+p.spd*.14+p.glv*.2),ovP=p=>Math.round(p.vel*.32+p.ctl*.32+p.mov*.28+p.sta*.08),ov=p=>p.pos==='P'?ovP(p):ovH(p);
const ovT=t=>{const h=t.hit.reduce((a,p)=>a+ovH(p),0)/9,s=t.sp.reduce((a,p)=>a+ovP(p),0)/t.sp.length,r=t.rp.reduce((a,p)=>a+ovP(p),0)/t.rp.length;return Math.round(h*.6+s*.3+r*.1)};
// age and development, the way The Football Franchise does it: young players grow every off-season, veterans slip, and the trait says how
// fast. None of it is a dice roll once a player exists; a big year (.330 over 25 at-bats or more) moves a player up a trait
const DEV=['Normal','Impact','Star','Elite'],AGING=[1,.85,.7,.55];
const grow1=p=>{const q=Math.random();p.age=Math.round(cl(R(19,34),19,34));p.dv=q<.04?3:q<.14?2:q<.38?1:0;return p};
const aged=p=>p.age?p:grow1(p);
const winter=()=>{const L=[...C.team.hit,...C.team.sp,...C.team.rp,...C.farm],out=[];for(const p of L){aged(p);const o=ov(p),ks=p.pos==='P'?['ctl','mov','vel','sta']:['con','pow','glv','spd'],s=p.st;let up=0;if(p.pos!=='P'&&s&&s.ab>=25&&s.h/s.ab>=.33&&p.dv<3&&p.age<=31){p.dv++;up=1}p.age++;if(p.me&&p.age>30)p.age=30;const a=p.age;
  if(a<=27){const g=(a<=21?3:a<=24?2:1)+p.dv;ks.forEach((k,i)=>p[k]=Math.min(99,p[k]+(i<2?g:Math.max(1,g-1)-(a>25?1:0))))}
  else if(a<=30){if(p.dv>1)p[ks[0]]=Math.min(99,p[ks[0]]+1)}
  else{const d=Math.round((a-29)*.9*AGING[p.dv]);p[ks[3]]=Math.max(10,p[ks[3]]-d);p[ks[1]]=Math.max(10,p[ks[1]]-Math.round(d*.6));p[ks[2]]=Math.max(10,p[ks[2]]-Math.round(d*.6))}
  const n=ov(p)-o;if(n||up)out.push([p.n,p.age,n,up?DEV[p.dv]:''])}
 return out.sort((a,b)=>b[2]-a[2])};
// where a young player gets to by 27 if he keeps growing at his trait (the same sums as winter(), so what the draft board says is what happens)
const peak=p=>{const q={...p},ks=p.pos==='P'?['ctl','mov','vel','sta']:['con','pow','glv','spd'];for(let a=q.age+1;a<=27;a++){const g=(a<=21?3:a<=24?2:1)+q.dv;ks.forEach((k,i)=>q[k]=Math.min(99,q[k]+(i<2?g:Math.max(1,g-1)-(a>25?1:0))))}return ov(q)};
// a veteran calls it a day: 39, or 37 and no longer good enough for this league. The best kid at his position takes the place, or a signing does
const retire=()=>{const out=[];for(const L of [C.team.hit,C.team.sp,C.team.rp])L.forEach((p,i)=>{if(p.me||p.age<37||(p.age<39&&ov(p)>=LG[C.tier][1]-4))return;const f=C.farm.filter(x=>p.pos==='P'?x.pos==='P'&&x.role===p.role:x.pos===p.pos).sort((a,b)=>ov(b)-ov(a))[0];let q=f;if(f)C.farm.splice(C.farm.indexOf(f),1);else{q=p.pos==='P'?pitcher(p.role,LG[C.tier][1]-3):hitter(p.pos,LG[C.tier][1]-3);grow1(q);q.age=Math.min(q.age,29)}L[i]=q;out.push([p.n,p.age,q.n])});
 C.farm=C.farm.filter(p=>p.age<=26);return out};
// the draft: eight clubs, two rounds, last place picks first. The other clubs take the best player on their board
const FARM=6,ROUNDS=2;
const draftStart=()=>{const T=table().map(x=>x.i),champ=C.sea.champ?0:null,ord=T.slice().reverse();if(champ!=null){ord.splice(ord.indexOf(0),1);ord.push(0)}const a=LG[C.tier][1];
 const kid=()=>{const p=Math.random()<.62?hitter(pickOf(POS),a-9):pitcher(Math.random()<.6?'SP':'RP',a-9),q=Math.random();p.age=Math.random()<.5?18+Math.floor(R(0,2)):20+Math.floor(R(0,3));p.dv=q<.10?3:q<.30?2:q<.62?1:0;return p};
 C.dr={ord,k:0,cls:Array.from({length:20},kid).sort((x,y)=>peak(y)*.6+ov(y)*.4-peak(x)*.6-ov(x)*.4),got:[],log:[]};draftOn()};
const draftOn=()=>{const d=C.dr,n=d.ord.length*ROUNDS;while(d.k<n&&d.ord[d.k%d.ord.length]!==0){const who=d.ord[d.k%d.ord.length],best=d.cls.reduce((m,p,i)=>{const s=peak(p)*.6+ov(p)*.4+(p.pos==='P'?1.5*((who+d.k)%3-1):0);return s>m[0]?[s,i]:m},[-1,0])[1],p=d.cls.splice(best,1)[0];d.log.push([who,p.n,p.pos]);d.k++}if(d.k>=n)d.done=true};
const takeKid=i=>{const d=C.dr,p=d.cls.splice(i,1)[0];if(!p||d.done)return;if(C.farm.length>=FARM){const w=C.farm.reduce((m,x,j)=>peak(x)<peak(C.farm[m])?j:m,0);C.farm.splice(w,1)}C.farm.push(p);d.got.push(p.n);d.log.push([0,p.n,p.pos]);d.k++;draftOn()};
// a season goes in the book once, the moment it is over
const keep=()=>{const s=C.sea;if(s.st!=='over'||s.kept)return;s.kept=true;const T=table(),pl=T.findIndex(x=>x.i===0)+1,r=s.rec[0],m=C.team.hit.find(x=>x.me),st=m&&m.st||{ab:0,h:0,hr:0,rbi:0,bb:0};
 C.hist.push({no:s.no,t:C.tier,w:r.w,l:r.l,pl,fin:s.champ?'Champions':pl<=4?(/Runner/.test(s.msg)?'Runner-up':'Semifinal'):ORD(pl),pos:m?m.pos:'',ov:m?ov(m):0,...st});if(C.hist.length>60)C.hist.shift()};
const ORD=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th'),avg=x=>x.ab?(x.h/x.ab).toFixed(3).replace(/^0/,''):'.000';
const histT=()=>{const H=C.hist;if(!H.length)return '';const s=H.reduce((a,h)=>{for(const k of ['w','l','ab','h','hr','rbi','bb'])a[k]+=h[k]||0;return a},{w:0,l:0,ab:0,h:0,hr:0,rbi:0,bb:0});
 return `<div class="mptw"><table class="mpt"><thead><tr><th>Year</th><th>League</th><th>Record</th><th>AVG</th><th>HR</th><th>RBI</th><th>BB</th><th>Finish</th></tr></thead><tbody>${H.map(h=>`<tr${h.fin==='Champions'?' class="ch"':''}><td>${h.no}</td><td>${E(LG[h.t][0])}</td><td>${h.w}-${h.l}</td><td>${avg(h)}</td><td>${h.hr}</td><td>${h.rbi}</td><td>${h.bb}</td><td>${E(h.fin)}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>Career</td><td>${s.w}-${s.l}</td><td>${avg(s)}</td><td>${s.hr}</td><td>${s.rbi}</td><td>${s.bb}</td><td></td></tr></tfoot></table></div>`};
const adopt=()=>{C.farm=C.farm||[];C.hist=C.hist||[];[...C.team.hit,...C.team.sp,...C.team.rp,...C.fa,...C.farm].forEach(aged);meIn(C.team);save()};
// the training rooms lift everyone at once
const ROOM={cage:['Batting cage','con','+1 contact for every hitter'],weight:['Weight room','pow','+1 power for every hitter'],track:['Track','spd','+1 speed for every hitter'],glove:['Fielding school','glv','+1 glove for every hitter'],lab:['Pitching lab','mov','+1 movement for every pitcher'],pen:['Bullpen','ctl','+1 control for every pitcher']};
const roomCost=l=>Math.round(160*Math.pow(1.22,l)/10)*10,upCost=r=>Math.round(9*Math.pow(1.042,r-30)),price=p=>Math.max(60,Math.round((70+Math.pow(Math.max(0,ov(p)-28),2)*.62)/10)*10);
const market=()=>{const a=LG[C.tier][1]+4;return Array.from({length:6},(_,i)=>{const p=i<4?hitter(pickOf(POS),a+R(-2,11)):pitcher(i===4?'SP':'RP',a+R(-2,11));grow1(p);p.cost=Math.round(price(p)*(p.age<=24?1.12:p.age>=31?.8:1)*(1+p.dv*.08)/10)*10;return p})};
const season=()=>{const mine=C.team.ab,L=TN.filter(t=>t[2]!==mine&&t[3]!==C.team.c1).sort(()=>Math.random()-.5).slice(0,7).map((t,i)=>squad(t,LG[C.tier][1]+[7,4,2,0,-2,-4,-6][i]+R(-1,1)));
 // everyone plays everyone twice (the circle method), home and away
 const ids=[0,1,2,3,4,5,6,7],days=[];for(let r=0;r<7;r++){const d=[];for(let i=0;i<4;i++){const a=ids[i],b=ids[7-i];d.push(r%2?[a,b]:[b,a])}days.push(d);ids.splice(1,0,ids.pop())}const all=days.concat(days.map(d=>d.map(([a,b])=>[b,a])));
 C.sea={no:(C.sea?C.sea.no:0)+1,day:0,teams:L,days:all,rec:Array.from({length:8},()=>({w:0,l:0,rf:0,ra:0})),st:'reg',res:[]};C.fa=market();C.stats={}};
const tm=i=>i===0?C.team:C.sea.teams[i-1];
const START=['#1d4ed8','#b91c1c','#166534','#7c3aed','#c2410c','#0f766e','#111827','#be185d'];
const fresh=(name,ab,c1,pos)=>{C={v:1,tier:0,coins:300,rooms:{},titles:[],set:{inn:3,lv:1,play:'both'},played:0,team:null,farm:[],hist:[]};const t=squad([name,'',ab,c1],LG[0][1]);t.n=name;const m=meIn(t,pos);for(let k=0;ovH(m)<LG[0][1]+6&&k<30;k++)m[['con','pow','spd','glv'][k%4]]++;C.team=t;season();save()};
// other clubs' games are decided by how good they are (the same edge the full game gives the better side), with a believable score
const quick=(a,b)=>{const d=ovT(tm(a))-ovT(tm(b))-1,p=1/(1+Math.exp(-d*.137)),w=Math.random()<p,lo=Math.floor(Math.abs(R(0,1)+R(0,1)+R(0,1)-.2)*2),hi=lo+1+Math.floor(Math.pow(Math.random(),1.6)*6);return w?[hi,lo]:[lo,hi]};
const book=(a,b,s)=>{const r=C.sea.rec;for(const [i,f,g] of [[a,s[0],s[1]],[b,s[1],s[0]]]){r[i].rf+=f;r[i].ra+=g;f>g?r[i].w++:r[i].l++}};
const table=()=>C.sea.rec.map((r,i)=>({i,...r})).sort((a,b)=>b.w-a.w||(b.rf-b.ra)-(a.rf-a.ra));
// who is next: a league game, then best-of-three semifinals and a best-of-three final for the top four
const next=()=>{const s=C.sea;if(s.st==='reg'){const g=s.days[s.day].find(x=>x.includes(0));return {away:g[0],home:g[1],label:`Game ${s.day+1} of ${s.days.length}`}}
 // the better seed is at home for games one and three
 if(s.po&&s.st!=='over'){const k=s.po,g=k.w+k.l,home=k.seed?g!==1:g===1;return {away:home?k.op:0,home:home?0:k.op,label:`${s.st==='semi'?'Semifinal':'Championship'}, game ${g+1} (series ${k.w}-${k.l})`}}return null};
const after=(n,sA,sH)=>{const s=C.sea,won=(n.home===0?sH>sA:sA>sH),out=[];
 if(s.st==='reg'){for(const [a,b] of s.days[s.day]){const x=a===n.away&&b===n.home?[sA,sH]:quick(a,b);book(a,b,x);out.push([a,b,x])}s.res=out;s.day++;if(s.day>=s.days.length){const T=table(),me=T.findIndex(x=>x.i===0);if(me<4){s.st='semi';s.seeds=T.slice(0,4).map(x=>x.i);s.po={op:s.seeds[3-me],w:0,l:0,seed:me<2};s.other=[1,2].includes(me)?[s.seeds[0],s.seeds[3]]:[s.seeds[1],s.seeds[2]]}else{s.st='over';s.msg=`You finished ${me+1}th. The top four make the playoffs.`}}}
 else{won?s.po.w++:s.po.l++;if(s.po.w===2||s.po.l===2){if(s.po.l===2){s.msg=s.st==='final'?'Runner-up: one series short of the title.':'Out in the semifinal.';s.st='over'}
   else if(s.st==='semi'){const [a,b]=s.other,x=quick(a,b);const op=x[0]>x[1]?a:b;s.st='final';s.po={op,w:0,l:0,seed:s.seeds.indexOf(0)<s.seeds.indexOf(op)}}
   else{s.st='over';s.champ=true;s.msg=`Champions of the ${LG[C.tier][0]}!`;C.titles.push([C.tier,s.no]);C.coins+=600+C.tier*300}}}
 if(s.day%2===0||s.st!=='reg')C.fa=market();return won};
const box=(g,me)=>{const B=g.box[me];let H=0,HR=0;for(const i in B){const p=C.team.hit[i];if(!p)continue;const x=B[i],s=p.st||(p.st={ab:0,h:0,hr:0,rbi:0,bb:0});for(const k in s)s[k]+=x[k]||0;H+=x.h;HR+=x.hr;
  // playing makes a player better: a big day is worth a point in what he did well
  if(x.h>=2&&p.con<97)p.con++;if(x.hr&&p.pow<97)p.pow++}return {H,HR}};

// who makes room for a new man: the same position (never you), or the weakest hitter when it is yours; the weakest arm for a pitcher
const spot=p=>{const L=p.pos==='P'?(p.role==='SP'?C.team.sp:C.team.rp):C.team.hit,worst=()=>L.reduce((m,x,j)=>x.me?m:m<0||ov(x)<ov(L[m])?j:m,-1);if(p.pos==='P')return [L,worst()];const i=L.findIndex(x=>x.pos===p.pos&&!x.me);return [L,i<0?worst():i]};
function start(el,done,hud){let sub=null,tab='club',msg='';C=load();if(C)adopt();let mypos='CF';
 const css=c=>`style="--c:${c}"`;
 const setup=()=>{hud('Start a club');let c1=START[0];el.innerHTML=`<div class="bcl"><h3 class="spt">Start your club</h3><p class="bmut">You run a ball club at the bottom of a made-up league. Win games, earn coins, make your players better, win the title and move up. You bat in the lineup yourself: make your player on the <a href="#s/play/me">My Player</a> page.</p>
  <label class="bcf">Club name<input id="bcn" maxlength="22" value="BFS Sprays" autocomplete="off"></label><label class="bcf">Scoreboard letters<input id="bca" maxlength="3" value="BFS" autocomplete="off"></label>
  <div class="bcc" role="group" aria-label="Team color">${START.map((c,i)=>`<button type="button" ${css(c)} data-bcol="${c}" class="${i?'':'on'}" aria-label="Color ${i+1}"></button>`).join('')}</div><div class="bcf">Your position<div class="bcs" style="margin-top:6px"><div>${['CF','LF','RF','1B','2B','3B','SS','C','DH'].map(p=>`<button type="button" data-bpos="${p}" class="${p===mypos?'btn':'ghost'}">${p}</button>`).join('')}</div></div></div><div class="pgbtns"><button type="button" class="btn" id="bcgo">Meet the team</button><button type="button" class="ghost" data-q="front">Back</button></div></div>`;
  el.querySelectorAll('[data-bcol]').forEach(b=>b.onclick=()=>{c1=b.dataset.bcol;el.querySelectorAll('[data-bcol]').forEach(x=>x.classList.toggle('on',x===b))});
  el.querySelectorAll('[data-bpos]').forEach(b=>b.onclick=()=>{mypos=b.dataset.bpos;el.querySelectorAll('[data-bpos]').forEach(x=>x.className=x===b?'btn':'ghost')});
  el.querySelector('#bcgo').onclick=()=>{const n=el.querySelector('#bcn').value.trim()||'BFS Sprays',a=(el.querySelector('#bca').value.trim()||n.slice(0,3)).toUpperCase();fresh(n,a,c1,mypos);paint()}};
 // the first page: one game against the computer with two even sides, or your club and its seasons
 const QK='bfs_ballq',Q=(()=>{let q=null;try{q=JSON.parse(localStorage.getItem(QK))}catch(e){}q=q&&typeof q==='object'?q:{};const n=(v,d,m)=>Number.isInteger(v)&&v>=0&&v<m?v:d;const o={a:n(q.a,0,12),b:n(q.b,5,12),inn:[3,5,9].includes(q.inn)?q.inn:3,lv:n(q.lv,2,6)||2,play:['both','bat','pitch'].includes(q.play)?q.play:'both',seen:q.seen?1:0};if(o.a===o.b)o.b=(o.a+1)%12;return o})(),qs=()=>{try{localStorage.setItem(QK,JSON.stringify(Q))}catch(e){}};
 const opts=(s,a)=>`<div class="bcs"><div><small>Innings</small>${[3,5,9].map(k=>`<button type="button" data-${a}="inn:${k}" class="${s.inn===k?'btn':'ghost'}">${k}</button>`).join('')}</div><div><small>Difficulty</small>${['Rookie','Pro','All-Star','MVP','Legend'].map((k,i)=>`<button type="button" data-${a}="lv:${i+1}" class="${s.lv===i+1?'btn':'ghost'}">${k}</button>`).join('')}</div><div><small>You play</small>${[['both','Bat and pitch'],['bat','Just bat'],['pitch','Just pitch']].map(([k,t])=>`<button type="button" data-${a}="play:${k}" class="${s.play===k?'btn':'ghost'}">${t}</button>`).join('')}</div></div>`;
 const front=()=>{hud('BFS Baseball');const pick=(k,t)=>`<div><small>${t}</small><b>${E(TN[Q[k]].slice(0,2).join(' '))}</b><p role="radiogroup" aria-label="${t}">${TN.map((x,i)=>`<button type="button" role="radio" aria-checked="${Q[k]===i}" aria-label="${E(x[0]+' '+x[1])}" ${css(x[3])} data-q="${k}:${i}" class="${Q[k]===i?'on':''}"${k==='b'&&i===Q.a?' disabled':''}>${x[2]}</button>`).join('')}</p></div>`;
  el.innerHTML=`<div class="bcl"><div class="bcx"><small>One game against the computer</small><h3>Play a game</h3><div class="bcq">${pick('a','You')}${pick('b','Against')}</div>${opts(Q,'q')}<div class="pgbtns"><button type="button" class="btn" data-q="go">Play ball</button></div><p class="bmut">The two sides are the same strength. You bat in the lineup yourself.</p></div>
   <div class="bcx"><small>${C?`${E(LG[C.tier][0])} · season ${C.sea.no} · ${C.sea.rec[0].w}-${C.sea.rec[0].l}`:'Seasons, a draft, free agents and four leagues'}</small><h3>${C?E(C.team.n):'Run your own club'}</h3><p>${C?'Your season is waiting: play the next game, sign players and train them.':'Start at the bottom, win games, make your players better and move up.'}</p><div class="pgbtns"><button type="button" class="${C?'btn':'ghost'}" data-q="club">${C?'Go to your club':'Start a club'}</button></div></div></div>`};
 const single=()=>{const mk=i=>squad(TN[i],58),A=mk(Q.a);let B=mk(Q.b);for(let k=0;k<200&&ovT(B)!==ovT(A);k++)B=mk(Q.b);const m=A.hit.find(x=>x.pos==='DH');m.me=true;Object.assign(m,myLook());if(A.c1===B.c1)B.c1='#475569';const first=!Q.seen;Q.seen=1;qs();el.onclick=null;
  const s=(t,i)=>({n:t.n,ab:t.ab,c1:t.c1,c2:t.c2,hit:t.hit,pit:[t.sp[i],...t.rp]});sub=window.BFS3D('baseball',el,(sc,line)=>done(sc,line),hud,{away:s(B,0),home:s(A,0),user:1,inn:Q.inn,level:Q.lv,play:Q.play,first})};
 const bar=v=>`<i class="bcb"><i style="width:${v}%"></i></i>`;
 const KN={con:'Contact',pow:'Power',spd:'Speed',glv:'Glove',vel:'Velocity',ctl:'Control',mov:'Movement',sta:'Stamina'};
 const KT={con:'Bigger timing window and barrel',pow:'Harder off the bat',spd:'Beats throws, steals bases',glv:'Range, reaction and arm',vel:'A faster fastball',ctl:'A bigger green zone',mov:'More break on every pitch',sta:'Lasts deeper into the game'};
 const row=(p,g,i)=>{const ks=p.pos==='P'?['vel','ctl','mov','sta']:['con','pow','spd','glv'],s=p.st;return `<details class="bcp" data-p="${g}${i}"${open_===g+i?' open':''}><summary><b class="bco">${ov(p)}</b><span><b>${E(p.n)}${p.me?' <i class="bcyou">You</i>':''}</b><small>${p.pos==='P'?(p.role==='SP'?'Starter':'Bullpen'):p.pos}${p.me?'':`, ${p.age}`}${p.dv?` · ${DEV[p.dv]}`:''}${s&&s.ab?` · ${(s.h/s.ab).toFixed(3).replace(/^0/,'')}, ${s.hr} HR, ${s.rbi} RBI`:''}</small></span><em>${ks.map(k=>`${p[k]}`).join(' / ')}</em></summary>
  <div class="bcu">${ks.map(k=>`<div><span><b>${KN[k]}</b><small>${KT[k]}</small></span>${bar(p[k])}<b>${p[k]}</b><button type="button" class="ghost" data-bup="${g}:${i}:${k}"${p[k]>=99||C.coins<upCost(p[k])?' disabled':''}>${p[k]>=99?'Max':`+1 · ${upCost(p[k])}`}</button></div>`).join('')}${p.mix?`<p class="bmut">Throws: ${p.mix.map(m=>({FB:'fastball',CH:'changeup',CB:'curveball',SL:'slider',CT:'cutter',SI:'sinker'}[m])).join(', ')}</p>`:''}</div></details>`};
 let open_='';const G_=()=>({h:C.team.hit,s:C.team.sp,r:C.team.rp});
 const line=p=>p.pos==='P'?`velocity ${p.vel}, control ${p.ctl}, movement ${p.mov}`:`contact ${p.con}, power ${p.pow}, speed ${p.spd}, glove ${p.glv}`,role=p=>p.pos==='P'?(p.role==='SP'?'Starter':'Bullpen'):p.pos;
 const board=()=>{const d=C.dr,n=d.ord.length,mineNext=d.done?0:d.k%n+1,last=d.log.slice(-n);return `<div class="bcx"><small>The draft</small><h4>${d.done?`You drafted ${E(d.got.join(' and '))}`:`Round ${Math.floor(d.k/n)+1}, pick ${mineNext}: you are on the clock`}</h4><p>${d.done?'They are in your farm system (Players tab). They grow every winter; call one up when he is ready.':'Last place picks first. The number is how good he is today; "by 27" is where his development trait takes him.'}</p>${last.length?`<p class="bmut">${last.map(([w,nm,pos])=>`${E(tm(w).ab)}: ${E(nm)} (${pos})`).join(' · ')}</p>`:''}</div>${d.done?'':d.cls.map((p,i)=>`<div class="bcm"><b class="bco">${ov(p)}</b><span><b>${E(p.n)}</b><small>${role(p)}, ${p.age} · ${DEV[p.dv]} development · by 27: ${peak(p)}</small><small>${line(p)}</small></span><button type="button" class="btn" data-pick="${i}">Draft</button></div>`).join('')}`};
 const paint=()=>{if(!C){setup();return}const s=C.sea,n=next(),me=s.rec[0];hud(`${C.coins.toLocaleString()} coins`);
  const tabs=[['club','Club'],['players','Players'],['rooms','Training'],['market','Free agents'],['league','League']];let h='';
  if(tab==='club'){const op=n&&tm(n.home===0?n.away:n.home);
   h=`${msg?`<div class="pnote">${msg}</div>`:''}${s.st==='over'?`<div class="bcx"><small>Season ${s.no}</small><h3>${E(s.msg)}</h3><p>${s.champ?(C.tier<3?`You earned promotion to the ${LG[C.tier+1][0]}. The teams there are better: upgrade before you go.`:'You are on top of the baseball world. Defend it.'):'Your players and coins carry over to next season.'}</p>${s.kept&&C.hist.length?`<p><b>Your season:</b> ${avg(C.hist[C.hist.length-1])}, ${C.hist[C.hist.length-1].hr} HR, ${C.hist[C.hist.length-1].rbi} RBI</p>`:''}${C.dr&&!C.dr.done?'':`<div class="pgbtns"><button type="button" class="btn" data-bact="${C.dr?'season':'draft'}">${C.dr?(s.champ&&C.tier<3?'Move up':'Start next season'):'Go to the draft'}</button></div>`}</div>${C.dr?board():''}`
   :`<div class="bcx"><small>${E(LG[C.tier][0])} · season ${s.no} · ${n.label}</small><div class="bcv"><span ${css(tm(n.away).c1)}><b>${E(tm(n.away).n)}</b><small>${ovT(tm(n.away))} rating</small></span><i>at</i><span ${css(tm(n.home).c1)}><b>${E(tm(n.home).n)}</b><small>${ovT(tm(n.home))} rating</small></span></div>
    ${opts(C.set,'bset')}
    <div class="pgbtns"><button type="button" class="btn" data-bact="play">${C.save?`Resume (${C.save.g.half?'bottom':'top'} ${C.save.g.inn}, ${C.save.g.score.join('-')})`:'Play ball'}</button><button type="button" class="ghost" data-bact="sim">${C.save?'Finish it for me':'Simulate it'}</button></div><p class="bmut">Starting for you: ${E(C.team.sp[C.played%3].n)} (${ovP(C.team.sp[C.played%3])}). Longer games and higher levels bring in more coins.</p></div>`}
    <div class="bck"><div><small>Record</small><b>${me.w}-${me.l}</b></div><div><small>Place</small><b>${table().findIndex(x=>x.i===0)+1} of 8</b></div><div><small>Club rating</small><b>${ovT(C.team)}</b></div><div><small>Coins</small><b>${C.coins.toLocaleString()}</b></div><div><small>Titles</small><b>${C.titles.length}</b></div></div>
    <details class="bch"><summary>How it works</summary><p>At bat, tap on the ball as it reaches the plate (or press Space with the marker on it). On time and square means hard contact; early pulls it, late pushes it the other way. Four balls is a walk, so make the pitcher throw strikes.</p><p>On the mound, pick a pitch, drag the target and hold the button until the bar is in the green. Hitters sit on what they have just seen: change speeds, work the edges, and watch your pitch count, because a tired arm loses speed and control.</p><p>What happens after contact is worked out from the speed and angle of the ball and how fast your players run, throw and react. A better glove really does get to more balls, and a faster runner really does beat the throw.</p></details>`}
  else if(tab==='players')h=`<p class="bmut">Tap a player to train him. Getting two hits in a game earns him a point of contact, and a homer a point of power, for free. Players under 28 also grow every off-season, faster with an Impact, Star or Elite development trait; after 30 they start to slip. Hit .330 over a season and a trait goes up.</p>${(p=>`<p class="bcsel"><label>Your position <select data-mypos${C.save?' disabled':''}>${POS.slice().sort().map(x=>`<option${x===p.pos?' selected':''}>${x}</option>`).join('')}</select></label> <a href="#s/play/me">Change your look</a></p>`)(C.team.hit.find(x=>x.me))}<h4>Lineup</h4>${C.team.hit.map((p,i)=>row(p,'h',i)).join('')}<h4>Starting pitchers</h4>${C.team.sp.map((p,i)=>row(p,'s',i)).join('')}<h4>Bullpen</h4>${C.team.rp.map((p,i)=>row(p,'r',i)).join('')}<h4>Farm system</h4>${C.farm.length?C.farm.map((p,i)=>`<div class="bcm"><b class="bco">${ov(p)}</b><span><b>${E(p.n)}</b><small>${role(p)}, ${p.age} · ${DEV[p.dv]} development${p.age<27?` · by 27: ${peak(p)}`:''}</small><small>${C.save?'Finish the game under way first':`For ${E(spot(p)[0][spot(p)[1]].n)} (${ov(spot(p)[0][spot(p)[1]])})`}</small></span><button type="button" class="ghost" data-up="${i}"${C.save?' disabled':''}>Call up</button></div>`).join(''):'<p class="bmut">Nobody yet. The draft comes at the end of every season.</p>'}`;
  else if(tab==='rooms')h=`<p class="bmut">Rooms make everybody better at once. Each level costs a little more.</p><div class="bcg">${Object.entries(ROOM).map(([k,[t,,d]])=>{const l=C.rooms[k]||0,c=roomCost(l);return `<div class="bcx"><small>Level ${l}</small><h4>${t}</h4><p>${d}</p><button type="button" class="btn" data-room="${k}"${C.coins<c?' disabled':''}>Build · ${c}</button></div>`}).join('')}</div>`;
  else if(tab==='market')h=`<p class="bmut">A signing takes the place of your player at that position. New names every two games.</p>${C.fa.map((p,i)=>{const old=p.pos==='P'?(p.role==='SP'?C.team.sp:C.team.rp).slice().sort((a,b)=>ovP(a)-ovP(b))[0]:spot(p)[0][spot(p)[1]];return `<div class="bcm"><b class="bco">${ov(p)}</b><span><b>${E(p.n)}</b><small>${p.pos==='P'?(p.role==='SP'?'Starter':'Bullpen')+` · velocity ${p.vel}, control ${p.ctl}, movement ${p.mov}`:`${p.pos} · contact ${p.con}, power ${p.pow}, speed ${p.spd}, glove ${p.glv}`}</small><small>Age ${p.age}, ${DEV[p.dv]} development · for ${E(old.n)} (${ov(old)}, age ${old.age})</small></span><button type="button" class="${ov(p)>ov(old)?'btn':'ghost'}" data-sign="${i}"${C.coins<p.cost?' disabled':''}>${p.cost}</button></div>`}).join('')}`;
  else h=`<div class="tblw"><table><thead><tr><th>${E(LG[C.tier][0])}</th><th>W</th><th>L</th><th>Diff</th><th>Rating</th></tr></thead><tbody>${table().map((r,k)=>`<tr class="${r.i===0?'me':''}"><td>${k+1}. ${E(tm(r.i).n)}</td><td>${r.w}</td><td>${r.l}</td><td>${r.rf-r.ra>0?'+':''}${r.rf-r.ra}</td><td>${ovT(tm(r.i))}</td></tr>`).join('')}</tbody></table></div>${s.res.length?`<h4>Last round</h4><p class="bmut">${s.res.map(([a,b,x])=>`${E(tm(a).ab)} ${x[0]}, ${E(tm(b).ab)} ${x[1]}`).join(' · ')}</p>`:''}<p class="bmut">Top four make the playoffs: best-of-three semifinals, then a best-of-three final. Win it and you move up.</p>${C.hist.length?`<h4>Your seasons</h4>${histT()}`:''}${C.titles.length?`<h4>Trophy case</h4><p>${C.titles.map(([t,n_])=>`🏆 ${E(LG[t][0])}, season ${n_}`).join('<br>')}</p>`:''}<p><button type="button" class="ghost" data-bact="reset">Start over with a new club</button></p>`;
  el.innerHTML=`<div class="bcl"><button type="button" class="ghost bcback" data-q="front">Single game</button><header ${css(C.team.c1)}><b>${E(C.team.n)}</b><span>${C.coins.toLocaleString()} coins</span></header><nav class="pills btog">${tabs.map(([k,t])=>`<button type="button" data-btab="${k}" class="${tab===k?'on':''}">${t}</button>`).join('')}</nav>${h}</div>`;msg='';const nv=el.querySelector('.btog'),on=nv&&nv.querySelector('.on');if(on)nv.scrollLeft=on.offsetLeft-nv.offsetLeft-(nv.clientWidth-on.offsetWidth)/2};
 el.onchange=e=>{const s=e.target.closest('[data-mypos]');if(!s||!C||C.save)return;const me=C.team.hit.find(x=>x.me),o=C.team.hit.find(x=>x.pos===s.value);if(o&&o!==me){o.pos=me.pos;me.pos=s.value;save();paint()}};
 el.onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.q&&!b.disabled){const [k,v]=b.dataset.q.split(':');if(k==='go')single();else if(k==='club'){paint();el.scrollTop=0}else if(k==='front')front();else{Q[k]=k==='play'?v:+v;if(Q.a===Q.b)Q.b=(Q.a+1)%12;qs();const y=el.scrollTop;front();el.scrollTop=y}return}if(!b||!C||!el.querySelector('.bcl'))return;const d=b.dataset;
  if(d.btab){tab=d.btab;paint();el.scrollTop=0}
  else if(d.bset){const [k,v]=d.bset.split(':');C.set[k]=k==='play'?v:+v;save();paint()}
  else if(d.bup){const [g,i,k]=d.bup.split(':'),p=G_()[g][i],c=upCost(p[k]);if(C.coins>=c&&p[k]<99){C.coins-=c;p[k]++;open_=g+i;save();const y=el.scrollTop;paint();el.scrollTop=y}}
  else if(d.room){const k=d.room,l=C.rooms[k]||0,c=roomCost(l),f=ROOM[k][1];if(C.coins>=c){C.coins-=c;C.rooms[k]=l+1;(k==='lab'||k==='pen'?[...C.team.sp,...C.team.rp]:C.team.hit).forEach(p=>p[f]=Math.min(99,p[f]+1));save();const y=el.scrollTop;paint();el.scrollTop=y}}
  else if(d.sign){const p=C.fa[d.sign];if(p&&C.coins>=p.cost){C.coins-=p.cost;const [L,i]=spot(p);if(p.pos!=='P')p.pos=L[i].pos;delete p.cost;L[i]=p;if(p.pos!=='P')C.team.hit=order(C.team.hit);C.fa.splice(d.sign,1);C.save=null;save();paint()}}
  else if(d.pick){takeKid(+d.pick);save();paint();el.scrollTop=0}
  else if(d.up){const p=C.farm[d.up];if(p&&!C.save){const [L,i]=spot(p),o=L[i];if(p.pos!=='P')p.pos=o.pos;L[i]=p;C.farm.splice(d.up,1);if(o.age<=26)C.farm.push(o);if(p.pos!=='P')C.team.hit=order(C.team.hit);save();const y=el.scrollTop;paint();el.scrollTop=y}}
  else if(d.bact==='draft'){if(C.sea.st==='over'&&!C.dr){draftStart();save();paint();el.scrollTop=0}}
  else if(d.bact==='season'){if(!C.dr||!C.dr.done)return;C.dr=null;if(C.sea.champ&&C.tier<3)C.tier++;const w=winter(),rt=retire();C.team.hit.forEach(p=>delete p.st);C.team.hit=order(C.team.hit);season();const g=w.filter(x=>x[2]>0).slice(0,4),b_=w.filter(x=>x[2]<0).slice(-3).reverse(),t_=w.filter(x=>x[3]);msg=`<b>Over the winter.</b> ${g.length?`Better: ${g.map(x=>`${E(x[0])} (${x[1]}) +${x[2]}`).join(', ')}. `:''}${b_.length?`Slipping: ${b_.map(x=>`${E(x[0])} (${x[1]}) ${x[2]}`).join(', ')}. `:''}${t_.length?`After a big year: ${t_.map(x=>`${E(x[0])} now develops as ${x[3]}`).join(', ')}. `:''}${rt.length?`Retired: ${rt.map(x=>`${E(x[0])} at ${x[1]}, ${E(x[2])} takes the place`).join(', ')}.`:''}`;save();tab='club';paint()}
  else if(d.bact==='reset'){if(b.dataset.sure){localStorage.removeItem(KEY);C=null;tab='club';paint()}else{b.dataset.sure=1;b.textContent='Tap again to delete this club'}}
  else if(d.bact==='play')play();else if(d.bact==='sim')sim()};
 const side=(i,t)=>({n:t.n,ab:t.ab,c1:t.c1,c2:t.c2,hit:t.hit,pit:[t.sp[(i===0?C.played:C.sea.day+i)%3],...t.rp]});
 // coins: a win, runs, hits and homers, worth more over nine innings, on a higher level and in a better league
 const settle=(n,g,played)=>{const me=n.home===0?1:0,b=box(g,me),won=after(n,g.score[0],g.score[1]),k=(played?1:.5)*(g.len>=9?1.6:g.len>=5?1.2:1)*(1+(C.set.lv-1)*.15)*(1+C.tier*.35);const c=Math.round(((won?120:45)+Math.min(12,g.score[me])*8+b.H*4+b.HR*12)*k);C.coins+=c;C.played++;C.save=null;keep();save();return {won,c}};
 const mod=()=>import('./web3d/ballgame.js');
 const sim=async()=>{const n=next(),M=await mod(),T=[side(n.away,tm(n.away)),side(n.home,tm(n.home))],g=C.save?C.save.g:M.newGame(C.set.inn);let q=0;while(!g.over&&q++<80){if(g.outs>=3)M.endHalf(g);else M.simHalf(g,T[g.half],T[1-g.half])}const r=settle(n,g,false);msg=`<b>${r.won?'Won':'Lost'} ${Math.max(...g.score)}-${Math.min(...g.score)}.</b> +${r.c} coins (playing it yourself pays double).`;paint()};
 const play=()=>{const n=next(),T=[side(n.away,tm(n.away)),side(n.home,tm(n.home))],U=n.home===0?1:0;if(T[0].c1===T[1].c1)T[1-U].c1='#475569';const first=!C.seen;C.seen=1;save();el.onclick=null;
  const cfg={away:T[0],home:T[1],user:U,inn:C.set.inn,level:C.set.lv,play:C.set.play,first,g:C.save&&C.save.g,save(g){C.save=g.over?null:{g};save()}};
  sub=window.BFS3D('baseball',el,(score,line,g)=>{const r=settle(n,g,true);done(score,line,`<p><b>+${r.c} coins</b> for the club. ${C.sea.st==='over'?E(C.sea.msg):`Record ${C.sea.rec[0].w}-${C.sea.rec[0].l}.`}</p>`)},hud,cfg)};
 front();return {stop(){if(sub&&sub.stop)sub.stop();el.onclick=null}}}
window.BFSARC=window.BFSARC||{};window.BFSARC.BB=start;// your baseball club on the My Player page
const page=()=>{const was=C;C=load();if(!C){C=was;return '<p class="mpnone">No club yet. Start one in BFS Baseball: you bat in the lineup yourself.</p>'}C.farm=C.farm||[];C.hist=C.hist||[];const m=meIn(C.team),s=C.sea,r=s.rec[0],h=`<section class="mpg"><h4>${E(C.team.n)} <em>${E(LG[C.tier][0])}</em></h4><div class="mpsum"><div><b>${ov(m)}</b><small>your rating</small></div><div><b>${C.hist.length}</b><small>seasons</small></div><div><b>${C.titles.length}</b><small>titles</small></div><div><b>${r.w}-${r.l}</b><small>this season</small></div></div><p class="mpl">${m.pos} · contact ${m.con}, power ${m.pow}, speed ${m.spd}, glove ${m.glv}${m.st&&m.st.ab?` · ${avg(m.st)}, ${m.st.hr} HR, ${m.st.rbi} RBI this season`:''}</p>${histT()}<p class="m3n">Coins from games make you better: open the club, then Players.</p></section>`;C=was;return h};
window.BFSBALL={ovT,quick,LG,page};
})();

/* BFS Play: games for every sport, My Player (your own player in each sport, his upgrades and his seasons) and the records.
   There are no points to earn and nothing is for sale: a game is a game, and training points only make your own player better.
   The quiz games and Flappy Dunk keep a best score, on this device and in Firestore (best/{game}/s/{uid}); sports games keep wins and losses.
   Loaded after bfs_social.js: it uses the page's account and Firestore helpers (ACC, PROF, FSB, fsName, fsFetch...). */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id);
// ------------------------------------------------------------------ the games (max: the highest score there is, for games that keep a record;
// the database rules, firestore.rules, list the same games)
const G={
 dr:{n:'BFS Football',sp:'nfl',c:"Pick the plays, throw it, run it. Then call the defense.",w:'Game or season',k:'arcade',np:1,d:'3D. Eleven against eleven with real routes and coverages. Call the play, read the defense, throw it as he comes open or hand it off and run, then stop them on the other side. Play one game against the computer or run a club through a whole season.'},
 ft:{n:'BFS Basketball',sp:'nba',c:"Three on three, or one on one. Shake him and shoot.",w:'Game, one on one or season',k:'arcade',d:'3D. Three on three to the arc: dribble moves, screens, passes, dunks and jump shots you time yourself. Play one game against the computer, go one on one, or run a club through a whole season.'},
 bb:{n:'BFS Baseball',sp:'mlb',c:"Hit, pitch and run the bases in a full game.",w:'Game or season',k:'arcade',np:1,d:'3D. Read the pitch, pick your spot, run the bases. Play one game of 3, 5 or 9 innings against the computer, or run your own club: train your players, draft, sign free agents and climb four leagues.'},
 so:{n:'BFS Hockey',sp:'nhl',c:"Three on three on a full sheet of ice.",w:'Game or season',k:'arcade',d:'3D. Three on three: pass, deke, check and pick your corner. Play one game against the computer or run a club through a whole season.'},
 pk:{n:'BFS Soccer',sp:'soccer',c:"Five a side: pass it round them, pick your corner.",w:'Game or season',k:'arcade',np:1,d:'3D. Five a side with corners, free kicks and penalties. Play one game against the computer, run a club through a whole season, or face somebody real from the penalty spot.'},
 bx:{n:'BFS Boxing',sp:'box',c:"Jab, slip, counter. One fight, or the road to the title.",w:'Fight or career',k:'arcade',np:1,d:'3D boxing. Find your range, throw in combinations, block, slip and counter, and mind your breath. Body shots slow him down, a clean counter can drop him. One fight against the computer, a career from unranked to champion, or a live fight against somebody real.'},
 fd:{n:'Flappy Dunk',sp:'nba',c:"Tap to bounce the ball through every hoop.",k:'arcade',max:500,d:'Tap to bounce the ball through each hoop. Swishes count double; three in a row and you are on fire.'},
 hl:{n:'Higher or Lower',sp:'all',c:"Two real numbers. Is the next one higher or lower?",k:'know',max:150,d:'Pick a sport. Two real numbers at a time, from this season and from great single seasons back to 2004: higher or lower? See how long you can keep it going, up to 15 in a row.'},
 gp:{n:'Guess the Player',sp:'all',c:"Find the player in eight guesses.",w:'Daily puzzle',k:'know',max:100,d:'Like Weddle: guess a player, and each guess shows how close you are (team, conference, division, position, age, number). Current players, all-time player-seasons, or the daily puzzle. Eight guesses.'},
 tr:{n:'Trivia Blitz',sp:'all',c:"Ten questions in 90 seconds.",k:'know',max:100,d:'Pick a sport. 10 questions from thousands: champions and MVPs back to 1980, World Cups back to 1930, Heisman winners, stat leaders and awards back to 2004, where players went to college, were born and were drafted, and this season\'s numbers. 90 seconds, and no repeats until you\'ve seen them all.'},
 gr:{n:'Daily Grid',sp:'all',c:"Fill the 3×3 with players who fit both clues.",w:'New every day',k:'know',max:200,d:'Pick a league: a new 3x3 grid every day of teams, awards, league leads, colleges and draft spots. Rarer right answers score more.'},
 pick:{n:"Pick'em",sp:'all',c:"Pick today's winners and keep your record.",k:'predict',srv:1,d:"Pick today's winners. Your picks are checked when the games finish, and your record is kept."},
};
const KINDS=[['arcade','Sports','One game against the computer, a season with your own club, or somebody real.'],['know','Know your stuff','Built from BFS\'s real, current numbers.'],['predict','Predict','Picks on real games, checked when they finish.']];
const SPI=s=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ profile looks. There used to be a shop; what members got there is still
// theirs to wear, so these stay drawn. id = category_name_number
// Tiers go by price; GOAT items take about a thousand perfect games, so very few people will ever own one.
const SHOP=[
 ['av','Avatars','Animated BFS avatars for your profile and posts',[['spraycan',500,'Spray can'],['sneaker',700,'Kicks'],['boombox',900,'Boombox'],['hoop',1200,'Swish'],['puck',1200,'Snipe'],['cap',1500,'Ball cap'],['headphones',2000,'Pregame'],['flame',2500,'Heat check'],['bolt',3000,'Lightning'],['shades',4000,'Too cool'],['rocket',6000,'Liftoff'],['trophy',8000,'Hardware'],['crown',12000,'Crown'],['comet',15000,'Comet'],['wings',20000,'Wings'],['diamond',30000,'Diamond'],['phoenix',45000,'Phoenix'],['goat',100000,'GOAT']]],
 ['fr','Frames','A ring around your avatar everywhere it shows',[['tape',500,'Caution tape'],['neon',900,'Neon'],['spray',1500,'Spray ring'],['ice',2500,'Frostbite'],['glitch',4000,'Misprint'],['fire',7000,'On fire'],['gold',12000,'Gold chain'],['rainbow',25000,'Prism'],['diamond',40000,'Ice out'],['goat',75000,'GOAT ring']]],
 ['ne','Name effects','How your username looks in Community',[['neon',800,'Neon sign'],['spray',1200,'Spray tag'],['ice',2000,'Ice cold'],['glitch',3000,'Misprint'],['chrome',6000,'Chrome'],['gold',12000,'Gold'],['rainbow',20000,'Prism'],['fire',30000,'Flames'],['goat',90000,'GOAT']]],
 ['tt','Titles','A word after your name',[['rookie',300,'Rookie'],['starter',500,'Starter'],['gymrat',700,'Gym Rat'],['scout',900,'Scout'],['sixth',1200,'Sixth Man'],['coach',2000,'Coach'],['sharp',3500,'Sharp'],['closer',5000,'Closer'],['allstar',8000,'All-Star'],['oracle',12000,'Oracle'],['mvp',20000,'MVP'],['hof',35000,'Hall of Famer'],['legend',45000,'Legend'],['goat',150000,'The GOAT']]],
 ['bd','Badges','Up to three show on your profile',[['hooper',500,'Hooper'],['gridiron',500,'Gridiron'],['puck',500,'Puckhead'],['slugger',500,'Slugger'],['futbol',500,'Fútbol'],['octagon',600,'Fight night'],['campus',600,'Campus'],['brain',1500,'Big brain'],['clutch',2500,'Clutch'],['ice',4000,'Ice veins'],['sharp',6000,'Sharp'],['champ',15000,'Champ'],['goat',100000,'GOAT']]],
 ['th','Themes','Repaint the whole site (only you see it)',[['lime',600,'Classic lime'],['concrete',900,'Concrete'],['ice',1500,'Ice'],['vice',2500,'Vice'],['blood',3500,'Blood orange'],['midnight',5000,'Midnight'],['matrix',8000,'Matrix'],['sunset',12000,'Sunset strip'],['gold',30000,'Black and gold'],['goat',120000,'GOAT']]],
 ['fl','Post flair','A sticker on your posts',[['bolt',300,'Bolt'],['ice',300,'Ice cold'],['fire',400,'Fire'],['hundred',500,'Hundred'],['target',800,'Bullseye'],['rocket',1200,'Rocket'],['brain',1500,'Big brain'],['crown',3000,'Crown'],['gem',6000,'Gem'],['goat',50000,'GOAT']]],
 ['bn','Banners','The top of your profile',[['wall',500,'Brick wall'],['court',800,'Hardwood'],['pitch',800,'The pitch'],['rink',800,'The rink'],['diamond',800,'The diamond'],['gridiron',900,'The gridiron'],['city',2500,'Night city'],['aurora',6000,'Aurora'],['stadium',10000,'Under the lights'],['goat',80000,'GOAT']]],
 ['ce','Celebrations','What happens when you set a new best',[['confetti',400,'Confetti'],['stars',700,'Stars'],['spray',1200,'Paint splats'],['lightning',3000,'Lightning'],['fireworks',6000,'Fireworks'],['goat',60000,'GOAT parade']]]];
const TIERS=[[50000,'goat','GOAT'],[15000,'legend','Legendary'],[5000,'epic','Epic'],[1000,'rare','Rare'],[0,'common','Common']];
const tierOf=p=>TIERS.find(t=>p>=t[0]);
const ITEM={};SHOP.forEach(([c,cn,,L])=>L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}}));
const price=id=>+String(id).split('_').pop();

// ------------------------------------------------------------------ Firestore values (maps and lists too)
const fv=v=>v===null||v===undefined?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(fv)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fv(x)]))}}:fsV(v);
const un=v=>!v?null:'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,un(x)])):'arrayValue' in v?(v.arrayValue.values||[]).map(un):'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'stringValue' in v?v.stringValue:'booleanValue' in v?v.booleanValue:'timestampValue' in v?v.timestampValue:null;
const dj=j=>j&&j.fields?Object.assign(Object.fromEntries(Object.entries(j.fields).map(([k,v])=>[k,un(v)])),{_id:j.name.split('/').pop()}):null;
const upd=(p,o,mask,now)=>Object.assign({update:{name:fsName(p),fields:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,fv(v)]))}},mask?{updateMask:{fieldPaths:mask}}:{},now&&now.length?{updateTransforms:now.map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'}))}:{});
const KEY=()=>encodeURIComponent(FBC.apiKey);
async function getDoc(p){try{return dj(await fsFetch(`${FSB()}/${p}?key=${KEY()}`,{method:'GET'}))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
async function query(parent,sq){const j=await fsFetch(`${FSB()}${parent?'/'+parent:''}:runQuery?key=${KEY()}`,{method:'POST',body:JSON.stringify({structuredQuery:sq})});return (j||[]).filter(x=>x.document).map(x=>dj(x.document))}
const top=(parent,coll,field,n=25)=>query(parent,{from:[{collectionId:coll}],orderBy:[{field:{fieldPath:field},direction:'DESCENDING'}],limit:n});

// ------------------------------------------------------------------ what a member wears (wallets/{uid}: only the looks they already own)

const W={doc:null,live:null,busy:false,cache:new Map()};
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
const uid=()=>ACC.user&&ACC.user.uid;
const signedIn=()=>!!(MEMBERS()&&uid()&&PROF.me&&PROF.me.username);
async function rulesLive(){if(W.live!==null)return W.live;if(!MEMBERS()){W.live=false;return false}
 try{await query('',{from:[{collectionId:'wallets'}],limit:1});W.live=true}catch(e){W.live=/PERMISSION|403/.test(String(e.message))?false:null}return !!W.live}
async function wallet(force){
 if(!signedIn()||!(await rulesLive())){W.doc=null;return null}
 if(W.doc&&!force&&W.doc._uid===uid())return W.doc;
 let d=await getDoc('wallets/'+uid());
 if(!d)d={items:[],eq:{}};
 d._uid=uid();d.items=d.items||[];d.eq=d.eq||{};if(ADMW(uid()))d.__adm=true;W.doc=d;W.cache.set(uid(),d);applyMine();return d}
// a best score: kept on this device, and in the member's account when it beats the last one
async function keepBest(g,score){const def=G[g],v=Math.max(0,Math.min(def.max||0,Math.round(score||0)));if(!v)return false;const best=LS('bfs_best')||{},is=v>(best[g]||0);if(is){best[g]=v;LS('bfs_best',best)}
 if(signedIn()&&await rulesLive().catch(()=>false)){await myBests().catch(()=>{});if(v>((W.best||{})[g]||0))try{await fsCommit([upd(`best/${g}/s/${uid()}`,{score:v,uname:PROF.me.username},null,['at'])]);W.best=Object.assign(W.best||{},{[g]:v});LB.clear()}catch(e){console.warn('best score',e)}}
 return is}
async function myBests(){if(!signedIn()||!W.live)return;if(W.best)return;W.best={};
 await Promise.all(Object.keys(G).filter(g=>G[g].max).map(async g=>{const d=await getDoc(`best/${g}/s/${uid()}`).catch(()=>null);if(d)W.best[g]=d.score}))}
async function equip(slot,id){const w=await wallet(true);if(!w)return;const eq=Object.assign({},w.eq);
 if(slot==='bd'){const cur=(eq.bd||'').split(',').filter(Boolean);const i=cur.indexOf(id);if(i>=0)cur.splice(i,1);else{cur.push(id);while(cur.length>3)cur.shift()}if(cur.length)eq.bd=cur.join(',');else delete eq.bd}
 else if(eq[slot]===id)delete eq[slot];else eq[slot]=id;
 await fsCommit([upd('wallets/'+uid(),{eq},['eq'],['updated'])]);
 if(slot==='av'){}
 return wallet(true)}
async function wearAvatar(id){await fsCommit([wUp('profiles/'+uid(),{av:id},{mask:['av']})]);PROF.me=Object.assign({},PROF.me,{av:id});PROF.cache.set(uid(),PROF.me)}
// someone else's wallet (public), for their frame, name effect, title and flair
async function walletOf(u){if(!u||!W.live)return null;if(W.cache.has(u))return W.cache.get(u);const p=getDoc('wallets/'+u).catch(()=>null);W.cache.set(u,p);const d=await p;if(d&&ADMW(u))d.__adm=true;W.cache.set(u,d);return d}
// the site owner's account (accounts.json "admins") owns every item: the database rules let it equip anything without buying
const ADMW=u=>typeof ADMINS!=='undefined'&&ADMINS.has(String(u||''));

// ------------------------------------------------------------------ avatars, frames and the rest, drawn (no images)
const AVS={spraycan:['#ff4fd8','#22d3ee','<rect x="24" y="22" width="16" height="28" rx="4" fill="#fff"/><rect x="27" y="15" width="10" height="8" rx="2" fill="#fff" opacity=".85"/><circle class="pz1" cx="44" cy="16" r="2.5" fill="#fff"/><circle class="pz2" cx="49" cy="12" r="1.8" fill="#fff"/><circle class="pz3" cx="47" cy="20" r="1.5" fill="#fff"/><path d="M24 33h16" stroke="#ff4fd8" stroke-width="3"/>'],
 boombox:['#7c3aed','#22d3ee','<rect x="13" y="23" width="38" height="22" rx="4" fill="#fff"/><circle class="pbeat" cx="23" cy="35" r="6" fill="#7c3aed"/><circle class="pbeat" cx="41" cy="35" r="6" fill="#7c3aed"/><path d="M22 23v-5h20v5" stroke="#fff" stroke-width="3" fill="none"/>'],
 sneaker:['#0ea5e9','#ff4fd8','<path d="M12 42c0-6 2-12 6-14l8 4c4 2 10 1 14 4l10 4c2 1 3 3 3 6H12z" fill="#fff"/><path d="M12 44h41" stroke="#ff4fd8" stroke-width="4"/><path d="M28 34l3-3M33 36l3-3" stroke="#0ea5e9" stroke-width="2"/>'],
 flame:['#f97316','#ff4fd8','<path class="pflk" d="M32 12c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 7 4 7-2-6 0-13 2-19z" fill="#fff"/>'],
 bolt:['#facc15','#22d3ee','<path class="pflk" d="M35 10L17 36h12l-3 18 19-28H33z" fill="#fff"/>'],
 rocket:['#22d3ee','#7c3aed','<g class="prise"><path d="M32 12c7 6 9 15 7 26H25c-2-11 0-20 7-26z" fill="#fff"/><circle cx="32" cy="26" r="3.5" fill="#22d3ee"/><path d="M27 40l5 8 5-8z" fill="#ff4fd8"/></g>'],
 crown:['#eab308','#ff4fd8','<path class="pbob" d="M15 42l3-20 9 9 5-13 5 13 9-9 3 20z" fill="#fff"/><rect x="15" y="44" width="34" height="5" rx="1.5" fill="#fff"/>'],
 wings:['#e2e8f0','#22d3ee','<g class="pflap"><path d="M31 30C22 18 12 20 8 24c6 0 10 3 12 6-5-1-9 1-11 4 6-1 10 0 13 3z" fill="#fff"/><path d="M33 30c9-12 19-10 23-6-6 0-10 3-12 6 5-1 9 1 11 4-6-1-10 0-13 3z" fill="#fff"/></g><circle cx="32" cy="34" r="5" fill="#fff"/>'],
 diamond:['#22d3ee','#ff4fd8','<path class="pshine" d="M20 22h24l8 10-20 20-20-20z" fill="#fff"/><path d="M20 22l12 30 12-30M12 32h40" stroke="#22d3ee" stroke-width="1.8" fill="none"/>'],
 goat:['#ff4fd8','#facc15','<path d="M22 20c-3-6-8-7-11-6 4 1 6 4 6 8M42 20c3-6 8-7 11-6-4 1-6 4-6 8" stroke="#fff" stroke-width="3" fill="none"/><path d="M20 22h24l-3 16-9 10-9-10z" fill="#fff"/><path d="M28 48l4 6 4-6" fill="#fff"/><circle cx="27" cy="31" r="2" fill="#ff4fd8"/><circle cx="37" cy="31" r="2" fill="#ff4fd8"/><text x="32" y="16" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" class="pbob">G.O.A.T.</text>']};
Object.assign(AVS,{ hoop:['#f97316','#7c3aed','<rect x="16" y="12" width="32" height="20" rx="2" fill="#fff" opacity=".9"/><rect x="26" y="18" width="12" height="9" fill="none" stroke="#f97316" stroke-width="2"/><path d="M24 32h16" stroke="#ff4fd8" stroke-width="3"/><path d="M26 33l2 9h8l2-9M30 33v9M34 33v9" stroke="#fff" stroke-width="1.5" fill="none"/><circle class="prise" cx="32" cy="50" r="6" fill="#fff"/>'],
 puck:['#0ea5e9','#e2e8f0','<path d="M18 12l14 30h16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse class="pz1" cx="44" cy="50" rx="7" ry="3" fill="#0b1120"/>'],
 cap:['#ef4444','#1d4ed8','<path d="M16 38c0-12 7-20 16-20s16 8 16 20z" fill="#fff"/><path d="M14 38h40c0 3-3 5-8 5H14z" fill="#fff" opacity=".85"/><path d="M32 18v20" stroke="#ef4444" stroke-width="1.5"/><circle cx="32" cy="18" r="2" fill="#ef4444"/>'],
 headphones:['#7c3aed','#ff4fd8','<path d="M16 38v-6a16 16 0 0 1 32 0v6" stroke="#fff" stroke-width="4" fill="none"/><rect class="pbeat" x="12" y="34" width="9" height="14" rx="3" fill="#fff"/><rect class="pbeat" x="43" y="34" width="9" height="14" rx="3" fill="#fff"/>'],
 shades:['#facc15','#f97316','<circle cx="32" cy="34" r="16" fill="#fff"/><path d="M17 30h30v3c0 4-3 6-7 6s-6-2-7-5h-2c-1 3-3 5-7 5s-7-2-7-6z" fill="#0b1120"/><path class="pshine" d="M21 31l4 0M38 31l4 0" stroke="#fff" stroke-width="1.5"/><path d="M26 43c3 2 9 2 12 0" stroke="#0b1120" stroke-width="2" fill="none"/>'],
 trophy:['#eab308','#7c3aed','<g class="pbob"><path d="M22 14h20v10a10 10 0 0 1-20 0z" fill="#fff"/><path d="M22 17h-6c0 6 3 9 7 9M42 17h6c0 6-3 9-7 9" stroke="#fff" stroke-width="2.5" fill="none"/><rect x="29" y="34" width="6" height="7" fill="#fff"/><rect x="23" y="41" width="18" height="6" rx="1.5" fill="#fff"/></g><path class="pshine" d="M26 16v8" stroke="#eab308" stroke-width="2"/>'],
 comet:['#1e1b4b','#22d3ee','<path class="pshine" d="M10 54L36 28" stroke="#22d3ee" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M14 52L36 30" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/><circle class="pbob" cx="40" cy="24" r="9" fill="#fff"/>'],
 phoenix:['#f97316','#ff4fd8','<g class="pflap"><path d="M32 36C24 24 12 22 6 26c8 1 12 5 14 9-6-1-10 1-12 5 7-2 12-1 16 2z" fill="#fff"/><path d="M32 36c8-12 20-14 26-10-8 1-12 5-14 9 6-1 10 1 12 5-7-2-12-1-16 2z" fill="#fff"/></g><path class="pflk" d="M32 30c3 3 4 7 0 16-4-9-3-13 0-16z" fill="#facc15"/><circle cx="32" cy="26" r="4" fill="#fff"/>'],
});
function avShop(id,size){const k=String(id).split('_')[1],a=AVS[k];if(!a)return null;
 return `<svg class="uav uavx" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="sg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#sg${k})"/><path d="M6 46c8-3 14 2 22-1s14-5 30 1v6H6z" fill="#000" opacity=".18"/>${a[2]}</svg>`}
// the page's avatar function learns the shop avatars
window.BFSAVX=avShop;
const FLAIR={bolt:'⚡',ice:'🧊',fire:'🔥',hundred:'💯',target:'🎯',rocket:'🚀',brain:'🧠',crown:'👑',gem:'💎',goat:'🐐'};
const BADGE={hooper:['🏀','Hooper'],gridiron:['🏈','Gridiron'],puck:['🏒','Puckhead'],slugger:['⚾','Slugger'],futbol:['⚽','Fútbol'],octagon:['🥊','Fight night'],campus:['🎓','Campus'],brain:['🧠','Big brain'],clutch:['⏱️','Clutch'],ice:['🧊','Ice veins'],sharp:['🎯','Sharp'],champ:['🏆','Champ'],goat:['🐐','GOAT']};
const kOf=id=>String(id||'').split('_')[1]||'';
// ------------------------------------------------------------------ Moments: collectible cards of the greatest moments in sports (they fill the trophy case on your profile)
// [key, price, title, sport emoji, date, the story in a sentence]
const MOMENTS=[
 ['robinson',2500,'Jackie Robinson debuts','⚾','April 15, 1947','Jackie Robinson plays first base for the Brooklyn Dodgers and breaks Major League Baseball\'s color line.'],
 ['wilt100',3000,'Wilt scores 100','🏀','March 2, 1962','Wilt Chamberlain scores 100 points for the Philadelphia Warriors against the Knicks in Hershey, Pennsylvania, still the NBA record.'],
 ['guarantee',3000,'Namath\'s guarantee','🏈','January 12, 1969','Joe Namath guarantees a win, and the AFL\'s Jets beat the NFL\'s Colts 16-7 in Super Bowl III.'],
 ['orr',3000,'Bobby Orr flies','🏒','May 10, 1970','Bobby Orr scores in overtime against St. Louis and flies through the air as the Bruins win the Stanley Cup.'],
 ['immaculate',3500,'The Immaculate Reception','🏈','December 23, 1972','Franco Harris scoops a deflected pass off his shoelaces and scores: Steelers 13, Raiders 7 in the playoffs.'],
 ['hank715',3500,'Hank Aaron\'s 715th','⚾','April 8, 1974','Hank Aaron homers off Al Downing for No. 715 and passes Babe Ruth as baseball\'s home run king.'],
 ['rumble',4000,'The Rumble in the Jungle','🥊','October 30, 1974','Muhammad Ali leans on the ropes, lets George Foreman punch himself out, and knocks him out in the eighth round in Kinshasa.'],
 ['miracle',5000,'The Miracle on Ice','🏒','February 22, 1980','A team of American college players beats the Soviet Union 4-3 at the Lake Placid Olympics.'],
 ['thecatch',4000,'The Catch','🏈','January 10, 1982','Joe Montana throws, Dwight Clark leaps in the back of the end zone, and the 49ers beat Dallas 28-27 to reach the Super Bowl.'],
 ['great92',4000,'Gretzky\'s 92','🏒','1981-82 season','Wayne Gretzky scores 92 goals in one season, an NHL record nobody has come close to since.'],
 ['flutie',3000,'Flutie\'s Hail Mary','🏈','November 23, 1984','Doug Flutie\'s last-second heave finds Gerard Phelan: Boston College 47, Miami 45.'],
 ['handofgod',5000,'The Hand of God and the Goal of the Century','⚽','June 22, 1986','Diego Maradona scores twice in four minutes against England at the World Cup: one with his hand, one past five defenders.'],
 ['gibson',4000,'Gibson\'s home run','⚾','October 15, 1988','A hobbling Kirk Gibson pinch-hits and homers off Dennis Eckersley to win Game 1 of the World Series for the Dodgers.'],
 ['theshot',5000,'The Shot','🏀','May 7, 1989','Michael Jordan hangs in the air over Craig Ehlo and hits at the buzzer: Bulls 101, Cavaliers 100.'],
 ['douglas',4000,'Douglas shocks Tyson','🥊','February 11, 1990','Buster Douglas, a 42-to-1 underdog, knocks out the unbeaten Mike Tyson in the tenth round in Tokyo.'],
 ['laettner',4000,'Laettner\'s shot','🏀','March 28, 1992','Grant Hill throws the length of the floor, Christian Laettner turns and scores: Duke 104, Kentucky 103 in overtime.'],
 ['leslie',3000,'The first WNBA dunk','🏀','July 30, 2002','Lisa Leslie of the Los Angeles Sparks dunks on a breakaway against the Miami Sol, the first dunk in WNBA history.'],
 ['reverse',5000,'The Reverse of the Curse','⚾','October 2004','Down 3-0 to the Yankees, the Red Sox win four straight, the first team in baseball history to come back from 0-3, and go on to win the World Series.'],
 ['kobe81',4000,'Kobe\'s 81','🏀','January 22, 2006','Kobe Bryant scores 81 points against the Toronto Raptors, the second-most in NBA history.'],
 ['helmet',5000,'The Helmet Catch','🏈','February 3, 2008','David Tyree pins Eli Manning\'s pass to his helmet, and the Giants end the Patriots\' perfect season in Super Bowl XLII.'],
 ['aguero',6000,'Agüerooooo','⚽','May 13, 2012','At 93:20 Sergio Agüero scores to beat QPR 3-2 and win Manchester City the Premier League on goal difference.'],
 ['rayallen',6000,'Ray Allen\'s corner three','🏀','June 18, 2013','Down three with seconds left in Game 6 of the Finals, Ray Allen backpedals to the corner and ties it; the Heat go on to win the title.'],
 ['kicksix',6000,'The Kick Six','🏈','November 30, 2013','Alabama tries a 57-yard field goal on the last play; Chris Davis catches it short and runs it back 109 yards: Auburn 34, Alabama 28.'],
 ['butler',6000,'Butler\'s goal-line pick','🏈','February 1, 2015','Malcolm Butler jumps the route at the 1-yard line and seals the Patriots\' win in Super Bowl XLIX.'],
 ['holm',6000,'Holm\'s head kick','🥊','November 2015','Holly Holm knocks out the unbeaten Ronda Rousey with a head kick in the second round at UFC 193 in Melbourne.'],
 ['theblock',10000,'The Block','🏀','June 19, 2016','LeBron James chases down Andre Iguodala in Game 7 of the Finals; the Cavaliers finish the comeback from 3-1 down.'],
 ['283',10000,'28-3','🏈','February 5, 2017','Down 28-3 in Super Bowl LI, the Patriots score 31 straight points and beat Atlanta 34-28 in the first Super Bowl overtime.'],
 ['messi22',25000,'Messi\'s World Cup','⚽','December 18, 2022','Argentina and France draw 3-3 in maybe the greatest final ever; Argentina win on penalties and Lionel Messi finally lifts the World Cup.']];
const MOI={};MOMENTS.forEach(m=>{MOI[m[0]]=m});
SHOP.push(['mo','Moments','Collect the greatest moments in sports. Each card tells its story; owned cards fill the trophy case on your profile, and you can wear up to three as badges.',MOMENTS.map(m=>[m[0],m[1],m[2]])]);
SHOP.forEach(([c,cn,,L])=>{if(c==='mo')L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}})});
// team pennants: rep your team, for every NFL, NBA, NHL and MLB team (worn in a badge slot)
const TPL=['nfl','nba','nhl','mlb'],TPN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB'};let TPD=null;
async function teamItems(){if(TPD)return TPD;TPD=(async()=>{const out=[];const Ds=await Promise.all(TPL.map(s=>B.data(s).catch(()=>null)));
 Ds.forEach((D,i)=>{const s=TPL[i];Object.entries((D&&D.teams)||{}).sort((a,b)=>String(a[1].n).localeCompare(String(b[1].n))).forEach(([tid,t])=>{const k=(s+String(t.ab||tid)).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,16);
  const id=`tp_${k}_1000`;ITEM[id]={id,c:'tp',k,p:1000,n:t.n,cn:'Team pennants',sp:s,ab:t.ab,col:t.c,col2:t.c2,tid};out.push(id)})});return out})();return TPD}
const pennant=it=>`<span class="pnx" style="--p1:#${E(it.col||'334155')};--p2:#${E(it.col2||'94a3b8')}"><b>${E(it.ab||'')}</b><small>${E(TPN[it.sp]||'')}</small></span>`;
// a worn badge, whatever kind it is
function badgeHtml(id){const it=ITEM[id];if(!it)return '';if(it.c==='bd'){const b=BADGE[it.k];return b?`<span class="bdx" title="${E(b[1])}">${b[0]} ${E(b[1])}</span>`:''}
 if(it.c==='tp')return `<span class="bdx bdtp" title="${E(it.n)}">${pennant(it)}</span>`;if(it.c==='mo'){const m=MOI[it.k];return m?`<span class="bdx bdmo" title="${E(m[2])} · ${E(m[4])}">${m[3]} ${E(m[2])}</span>`:''}return ''}
function momentCard(id,small){const it=ITEM[id],m=it&&MOI[it.k];if(!m)return '';return `<div class="mocard${small?' sm':''} t-${tierOf(m[1])[1]}"><span class="moyr">${E(m[4])}</span><span class="moic">${m[3]}</span><b>${E(m[2])}</b>${small?'':`<p>${E(m[5])}</p>`}</div>`}
// trophy case for a member's profile (Community), from their public wallet
async function trophyHtml(u,mine){const w=await walletOf(u);if(!w)return '';await teamItems();const items=w.items||[];const mo=items.filter(i=>i.startsWith('mo_')&&ITEM[i]),bd=String((w.eq||{}).bd||'').split(',').filter(i=>i&&ITEM[i]&&(items.includes(i)||w.__adm));
 return `${bd.length?`<div class="tpbd">${bd.map(badgeHtml).join('')}</div>`:''}${mo.length?`<details class="panel tcase"${mine?' open':''}><summary><b>Trophy case</b> <small class="bmut">${mo.length} moment${mo.length===1?'':'s'}</small></summary><div class="mogrid">${mo.map(i=>momentCard(i,true)).join('')}</div></details>`:''}`}

// how someone's name, avatar and extras look with what they have equipped (only items they own)
function cos(w){const eq=(w&&w.eq)||{},own=new Set((w&&w.items)||[]);const ok=id=>id&&ITEM[id]&&(own.has(id)||!!(w&&w.__adm));
 return {fr:ok(eq.fr)?kOf(eq.fr):'',ne:ok(eq.ne)?kOf(eq.ne):'',tt:ok(eq.tt)?ITEM[eq.tt].n:'',fl:ok(eq.fl)?FLAIR[kOf(eq.fl)]||'':'',bn:ok(eq.bn)?kOf(eq.bn):'',ce:ok(eq.ce)?kOf(eq.ce):'',
  th:ok(eq.th)?kOf(eq.th):'',bd:(eq.bd||'').split(',').filter(ok).map(kOf)}}
function nameHtml(name,c){return `<span class="nmx${c.ne?' ne-'+c.ne:''}" data-t="${E(name)}">${E(name)}</span>${c.tt?` <span class="ttx">${E(c.tt)}</span>`:''}`}
function framed(html,c){return c.fr?`<span class="frx fr-${c.fr}">${html}</span>`:html}
// my theme and frame on my own screen
function applyMine(){const c=cos(W.doc);document.documentElement.dataset.bfsth=c.th||'';document.body.dataset.myfr=c.fr||''}


// ------------------------------------------------------------------ Community: frames, name effects, titles and flair on posts
function decorate(root){if(!W.live)return;(root||document).querySelectorAll('.cmpost[data-uid]:not([data-cx])').forEach(async el=>{el.dataset.cx='1';const w=await walletOf(el.dataset.uid);if(!w)return;const c=cos(w);
 const un=el.querySelector('.cmun b');if(un&&(c.ne||c.tt)){un.outerHTML=`<b>${nameHtml(un.textContent,c)}</b>`}
 const av=el.querySelector('header a:first-child');if(av&&c.fr&&!av.querySelector('.frx'))av.innerHTML=framed(av.innerHTML,c);
 if(c.fl){const h=el.querySelector('header');if(h&&!h.querySelector('.flx'))h.insertAdjacentHTML('beforeend',`<span class="flx" title="Post flair">${c.fl}</span>`)}
 const bids=String((w.eq||{}).bd||'').split(',').filter(i=>i&&(w.items||[]).includes(i)||w.__adm&&i);if(bids.length){if(bids.some(i=>i.startsWith('tp_')))await teamItems();const nm=el.querySelector('.cmun');if(nm&&!el.querySelector('.pbds'))nm.insertAdjacentHTML('afterend',`<span class="pbds">${bids.map(badgeHtml).join('')}</span>`)}})}
if(typeof cmPost==='function'){const c0=cmPost;window.cmPost=cmPost=function(x,o){const h=c0(x,o);return x&&x.uid?h.replace('<article class="cmpost"',`<article class="cmpost" data-uid="${E(x.uid)}"`):h}}
new MutationObserver(m=>{if(m.some(r=>r.addedNodes.length))decorate()}).observe(document.body,{childList:true,subtree:true});

// ------------------------------------------------------------------ the Play hub pages
const COVER={bb:'baseball',ft:'hoops',pk:'soccer',dr:'football',so:'hockey',bx:'boxing',fd:'flappy'};      // real frames of the 3D games (tests/covers.py takes them)
// the other games' cards: a drawing of the game and a color of its own
const PART={fd:['#f97316','<ellipse cx="12" cy="15" rx="6" ry="1.8"/><path d="M6.4 15.6l1.6 5M17.6 15.6l-1.6 5M9.6 16.6l.8 4M14.4 16.6l-.8 4"/><circle cx="12" cy="6.5" r="3.6"/><path d="M8.4 6.5h7.2M12 2.9v7.2M3.4 7.5c1.6-1 2.8-1 4 0M20.6 7.5c-1.6-1-2.8-1-4 0"/>'],
 hl:['#22c55e','<path d="M7 20V5M3.4 8.6L7 5l3.6 3.6M17 4v15M13.4 15.4L17 19l3.6-3.6"/>'],gp:['#3b82f6','<circle cx="12" cy="8" r="3.8"/><path d="M4.6 20.5c.9-4.3 3.8-6.4 7.4-6.4s6.5 2.1 7.4 6.4"/><path d="M10.9 7a1.2 1.2 0 1 1 1.5 1.2c-.3.1-.4.3-.4.7M12 10.4v.1"/>'],
 tr:['#eab308','<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'],gr:['#ec4899','<path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/><path d="M5.6 6.6l.9.9 1.6-1.8M10.9 12l.9.9 1.6-1.8"/>'],pick:['#14b8a6','<path d="M7 4h10v4a5 5 0 0 1-10 0zM7 5.5H4c0 3 1.2 4.5 3.4 4.8M17 5.5h3c0 3-1.2 4.5-3.4 4.8M12 13v4M8.5 20.5c0-2.2 1.5-3.5 3.5-3.5s3.5 1.3 3.5 3.5z"/>']};
function gate(){if(!MEMBERS()||signedIn())return '';
 return `<div class="pnote pn1"><span><b>You can try every game without an account.</b> Sign in and your players, seasons and best scores follow you to any device, and you can play other members online.</span><button class="btn" type="button" onclick="openAcc()">Sign in or join</button></div>`}
// what a game remembers about you: a best score, or wins and losses
const bestOf=(g,v)=>g==='hl'?`${Math.round(v/10)} in a row`:String(v);
const wlLine=(g,ls)=>{const w=[0,0,0];try{const c=JSON.parse(localStorage.getItem('bfs3d_'+g)||'null');for(const l of Object.values(c&&c.wl||{}))if(Array.isArray(l))l.forEach((x,i)=>{if(i<3)w[i]+=+x||0})}catch(e){}return w[0]+w[1]+w[2]?`${w[0]}-${w[1]}${w[2]?'-'+w[2]:''}`:''};
B.render.games=async()=>{await wallet().catch(()=>null);await myBests().catch(()=>{});const best=Object.assign({},LS('bfs_best')||{},W.best||{});
 return `${gate()}<a class="onban" href="#s/play/online"><span><b>Play somebody real</b><small>Challenge a friend, share a code, or take a Quick Match against any member. Every sport, one online rating.</small></span><i>Play online</i></a>${KINDS.map(([k,n,sub])=>`<section class="psec"><div class="bsech"><h3>${E(n)}</h3><span class="bmut">${E(sub)}</span></div><div class="plgrid">${Object.entries(G).filter(([,g])=>g.k===k).map(([id,g])=>`<button class="plcard pc-${id}" type="button" data-play="${id}">${COVER[id]?`<span class="pcart"><img src="img/games/${COVER[id]}.webp" alt="" loading="lazy" width="640" height="360" onerror="if(!this._r){this._r=1;const s=this.src;setTimeout(()=>{this.src=s+'?r=1'},900)}else this.style.visibility='hidden'"><span class="pci">${SPI(g.sp)}</span></span>`:`<span class="pcart no" style="--sp:${(PART[id]||['#a855f7'])[0]}"><svg class="big" viewBox="0 0 24 24" aria-hidden="true">${(PART[id]||[])[1]||B.ICON.play}</svg></span>`}<b>${E(g.n)}</b><small>${E(g.c||g.d)}</small><span class="pcf">${g.w?`<i class="pcw">${E(g.w)}</i>`:''}${g.srv&&pickRec()?`<i>${pickRec()}</i>`:''}${g.max?(best[id]?`<i>Best ${bestOf(id,best[id])}</i>`:''):wlLine(id)?`<i>${wlLine(id)}</i>`:g.np?'<i>New</i>':''}</span></button>`).join('')}</div></section>`).join('')}`};
// ------------------------------------------------------------------ My Player: one player a sport, yours to dress and to train, with every season
// he has played. The player himself lives in web3d/me.js (the games read the same thing), his record in web3d/book.js
const M3=()=>Promise.all(['me','book'].map(f=>import('./web3d/'+f+'.js')));
const jersey=(c1,c2,num,box)=>box?`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M20 26h60v10H20z" fill="${c2}"/><path d="M20 36h60l7 44H57l-7-26-7 26H13z" fill="${c1}"/><path d="M20 36l-7 44h7l6-44zM80 36l7 44h-7l-6-44z" fill="${c2}"/></svg>`
 :`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M34 12c4 8 28 8 32 0l22 11-8 23-11-4v46H31V42l-11 4-8-23z" fill="${c1}" stroke="${c2}" stroke-width="2.6" stroke-linejoin="round"/><path d="M34 12c4 8 28 8 32 0" fill="none" stroke="${c2}" stroke-width="5"/><text x="50" y="69" text-anchor="middle" font-size="34" font-weight="900" fill="${c2}" font-family="Barlow Condensed,Inter,sans-serif">${num}</text></svg>`;
B.render.me=async()=>{let w,ME,BK;try{[w,[ME,BK]]=await Promise.all([wallet().catch(()=>null),M3()])}catch(e){return '<div class="pnote">Your player did not load. Check your connection and try again.</div>'}
 const S=ME.SPORTS,sp=S[st.mesp]?st.mesp:S[LS('bfs_mesp')]?LS('bfs_mesp'):'basketball',X=S[sp],m=ME.read(sp),c=ME.colors(sp,m),gs=sp==='baseball'?['bb']:X.games;
 const facts=[ME.feet(m.h),ME.BUILD[m.build][0],c[2]].join(' · '),club=sp==='baseball'&&window.BFSBALL&&BFSBALL.page?BFSBALL.page():'';
 return `<div class="mypl"><div class="pills btog mpsp">${Object.entries(S).map(([k,x])=>`<button type="button" data-mesp="${k}" class="${k===sp?'on':''}">${E(x.n)}</button>`).join('')}</div>
 <section class="mphero" style="--c1:${c[0]};--c2:${c[1]};--hall:url(assets3d/ob/hall_${sp==='basketball'?'hoops':sp}.webp)"><div class="mpj hob" data-ob="me:${sp}" aria-hidden="true">${jersey(c[0],c[1],m.num,sp==='boxing')}</div><div class="mpwho"><small>${E(X.role)}</small><h2>${E(m.n||'Your '+X.role.toLowerCase())}</h2><p>${E(facts)}</p><div class="mpbtns"><button class="btn" type="button" data-lock="${sp}">${ME.made(sp)?'Change your look':'Create your player'}</button>${gs.map(g=>`<button class="ghost" type="button" data-play="${g}">Play ${E(G[g].n)}</button>`).join('')}</div></div></section>
 <div class="mp2"><section class="panel mpup"><h3>Upgrades</h3>${BK.skills(sp)}</section><section class="panel mpcar"><h3>Career</h3>${club}${BK.sheet(sp)}</section></div>
 ${gate()}${w?await kept(w):''}</div>`};
// profile frames, badges and the rest that members already own from before: still theirs to wear
async function kept(w){const has=(w.items||[]).length;if(!has&&!w.__adm)return '';await teamItems();const L=(w.__adm?Object.keys(ITEM):w.items).filter(i=>ITEM[i]),eq=w.eq||{},me=PROF.me||{};if(!L.length)return '';
 const isOn=id=>{const it=ITEM[id];return it.c==='av'?me.av===id:['bd','mo','tp'].includes(it.c)?(eq.bd||'').split(',').includes(id):eq[it.c]===id};
 const prev=id=>{const it=ITEM[id],k=it.k;switch(it.c){case 'av':return avShop(id,64);case 'fr':return framed(uAv(Object.assign({},me,{uid:uid()}),56,true),{fr:k});case 'ne':return `<span class="plnm">${nameHtml(me.username||'yourname',{ne:k})}</span>`;case 'tt':return `<span class="plnm"><span class="ttx">${E(it.n)}</span></span>`;case 'bd':return `<span class="bdx">${BADGE[k][0]} ${E(BADGE[k][1])}</span>`;case 'th':return `<span class="thsw th-${k}"><i></i><i></i><i></i></span>`;case 'fl':return `<span class="flbig">${FLAIR[k]}</span>`;case 'bn':return `<span class="bnx bn-${k}"></span>`;case 'ce':return `<button class="ghost ceprev" type="button" data-ce="${k}">Preview</button>`;case 'mo':return momentCard(id,true);case 'tp':return pennant(it)}return ''};
 return `<details class="panel mpkept"><summary><b>Profile looks you own</b> <small class="bmut">${L.length}</small></summary><p class="bmut">These show on your profile and next to your posts.</p><div class="sgrid">${L.map(id=>{const on=isOn(id);return `<div class="sitem own${on?' on':''}"><div class="sprev${ITEM[id].c==='mo'?' sprmo':''}">${prev(id)}</div><b>${E(ITEM[id].n)}</b><button class="ghost" type="button" data-eq="${id}">${on?'Take off':'Wear'}</button></div>`}).join('')}</div></details>`}
document.addEventListener('click',async e=>{const b=e.target.closest('.mypl [data-mesp],.mypl [data-lock],.mypl [data-train]');if(!b)return;const D=b.dataset;
 if(D.mesp){st.mesp=D.mesp;LS('bfs_mesp',D.mesp);B.refresh();return}
 if(D.lock){openLocker(D.lock);return}
 const [ME]=await M3(),[g,k]=D.train.split(':');if(ME.train(g,k)){toast('Upgraded.','good');B.refresh()}});
function openLocker(sport){closeGame();const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML='<div class="pgbar"><b>My Player</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Close">×</button></div><div class="pgstage" id="pgstage"></div>';
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;AFTER=()=>{if(st.sport==='play'&&st.view==='me')B.refresh()};RUN=BFS3D('locker',$('pgstage'),closeGame,()=>{},{sport,tab:'look'})}
let AFTER=null;
// the games write their own saves. When any of them has changed, note the time and let the account copy follow (a few seconds later, or as
// the page is put away)
const GK=()=>typeof GAME_KEYS==='undefined'?[]:GAME_KEYS,gall=()=>GK().filter(k=>k!=='bfs_gsv').map(k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}}).join('|');let GS0=gall();
const gsync=now=>{const s=gall();if(s===GS0)return;GS0=s;try{localStorage.setItem('bfs_gsv',String(Date.now()))}catch(e){}if(now&&typeof accPush==='function')accPush();else if(window.__accDirty)window.__accDirty('bfs_gsv')};
setInterval(gsync,12000);document.addEventListener('visibilitychange',()=>{if(document.hidden)gsync(true)});
// each board is kept for a minute, so flipping tabs is instant and costs no extra reads; a failed read says so (it never looks like an empty board)
const LB=new Map();
async function board(k,f){const h=LB.get(k);if(h&&Date.now()-h.t<60000)return h.r;const r=await Promise.race([f(),new Promise((_,x)=>setTimeout(()=>x(Error('slow')),9000))]);LB.set(k,{t:Date.now(),r});return r}
B.render.lboard=async()=>{const live=MEMBERS()&&await rulesLive();
 const g=G[st.lbg]&&G[st.lbg].max?st.lbg:'',GS=Object.entries(G).filter(([,x])=>x.max),mine=Object.assign({},LS('bfs_best')||{});let rows=[],err=false;
 const on=`<a class="onban lbon" href="#s/play/online"><span><b>Online ranking</b>Beat other members head to head in any sport and your rating goes up.</span><i class="btn">See it</i></a>`;
 if(!live)return `${on}<div class="pnote">${MEMBERS()&&W.live===null?'The records did not load. Check your connection. <button class="ghost" type="button" onclick="BFS.refresh()">Try again</button>':'Records need BFS accounts, which are not switched on here.'}</div>`;
 try{rows=g?(await board('g'+g,()=>top(`best/${g}`,'s','score',20))).filter(r=>r.score>0):await board('rec',async()=>(await Promise.all(GS.map(([k])=>top(`best/${k}`,'s','score',1).then(r=>({k,r:r[0]}))))))}catch(e){err=true}
 setTimeout(()=>{const s=$('lbg');if(s)s.onchange=()=>{st.lbg=s.value;B.refresh()};const r=$('lbretry');if(r)r.onclick=()=>B.refresh()},0);
 const me=g&&signedIn()?rows.findIndex(r=>r._id===uid()):-1,who=r=>`<a href="#u/${E(r.uname||'')}">${E(r.uname||'member')}</a>`;
 const body=err?'<div class="pnote">The records did not load. Check your connection. <button class="ghost" type="button" id="lbretry">Try again</button></div>'
  :!g?`<div class="scroll"><table class="lbrec"><thead><tr><th>Game</th><th>Record</th><th>Held by</th><th>Your best</th><th></th></tr></thead><tbody>${rows.map(({k,r})=>`<tr><td>${E(G[k].n)}</td><td><b>${r?bestOf(k,r.score):'–'}</b></td><td>${r?who(r):'<span class="bmut">Open</span>'}</td><td>${mine[k]?bestOf(k,mine[k]):'–'}</td><td><button class="ghost" type="button" data-play="${k}">Play</button></td></tr>`).join('')}</tbody></table></div>`
  :`<ol class="lbx">${rows.map((r,i)=>`<li class="${r._id===uid()?'me':''}"><i>${i+1}</i>${who(r)}<b>${bestOf(g,r.score)}</b></li>`).join('')||'<li class="bmut">No scores here yet. The top spot is open.</li>'}</ol>`;
 return `${on}<div class="bsech"><h3>Records</h3><span class="bmut">The best single play by a member in the quiz games and Flappy Dunk.</span></div><select id="lbg" class="lbsel" aria-label="Game"><option value="">Every game</option>${GS.map(([k,x])=>`<option value="${k}"${k===g?' selected':''}>${E(x.n)}</option>`).join('')}</select>
 ${me===0?'<p class="lbyou">You are in first.</p>':me>0?`<p class="lbyou">You are <b>${ordi(me+1)}</b>.</p>`:''}${body}`};
const ordi=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
document.addEventListener('click',async e=>{const b=e.target.closest('[data-play],[data-eq],[data-ce]');if(!b)return;
 if(b.dataset.play){const g=G[b.dataset.play];if(g.link){location.hash=g.link;return}openGame(b.dataset.play);return}
 if(b.dataset.ce){celebrate(b.dataset.ce);return}
 if(W.busy)return;W.busy=true;b.disabled=true;
 try{{const id=b.dataset.eq,it=ITEM[id];if(it.c==='av'){await wearAvatar(PROF.me.av===id?(AVP[0]||{}).id:id)}else await equip(['mo','tp'].includes(it.c)?'bd':it.c,id);applyMine()}
  B.refresh()}catch(err){toast(E(err.message||'That did not go through. Try again.'),'bad')}finally{W.busy=false;b.disabled=false}});

// ------------------------------------------------------------------ the game screen
let RUN=null,PLAY=0;
function openGame(g){const def=G[g];if(!def)return;closeGame();const my=++PLAY;
 const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML=`<div class="pgbar"><b>${E(def.n)}</b><span id="pghud"></span>${/^(bb|dr|ft|pk|so|bx|fd)$/.test(g)?'<button type="button" class="pgrot" aria-label="Turn the game sideways">⟲ Sideways</button>':''}<button type="button" class="bfsx" aria-label="Close game">×</button></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;
 // sideways: turning the phone is enough; this button also fills the screen and turns it for you where the phone allows it (iPhones don't)
 const rot=o.querySelector('.pgrot');if(rot)rot.onclick=async()=>{const so=screen.orientation;try{if(document.fullscreenElement){so&&so.unlock&&so.unlock();await document.exitFullscreen();return}
   if(!o.requestFullscreen||!so||!so.lock)throw 0;await o.requestFullscreen({navigationUI:'hide'});await so.lock('landscape')}catch(e){if(document.fullscreenElement&&innerWidth>innerHeight)return;toast('Turn your phone sideways to play wide. If nothing happens, switch off rotation lock.')}};
  const done=async(score,line,keep)=>{const r0=RUN;RUN=null;if(r0&&r0.stop)setTimeout(()=>r0.stop(),0);
  if(my!==PLAY)return;if(score&&typeof score==='object'){result(g,score,line,keep);if(score.w>0)celebrate(cos(W.doc).ce||'confetti');return}
  const prev=(LS('bfs_best')||{})[g]||0,is=Math.round(score)>prev;result(g,{sc:bestOf(g,Math.round(score)),t:g==='hl'?'':'Score',rec:is?'':prev?`Your best: ${bestOf(g,prev)}`:'',is},line,keep);if(is)celebrate(cos(W.doc).ce||'confetti');keepBest(g,score)};
 const fn=(window.BFSARC||{})[g.toUpperCase()]||GAMES[g];
 RUN=(fn||(()=>({})))($('pgstage'),done,t=>{const h=$('pghud');if(h)h.innerHTML=t})}
addEventListener('hashchange',()=>{if($('pgame'))closeGame()});      // going anywhere else (or Back) leaves the game
function closeGame(){try{if(document.fullscreenElement&&$('pgame')&&document.fullscreenElement===$('pgame')){screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock();document.exitFullscreen()}}catch(e){}
 if(RUN&&RUN.stop)RUN.stop();RUN=null;const o=$('pgame');if(o)o.remove();if(!$('bfsov')||$('bfsov').hidden)document.body.classList.remove('noscroll');const f=AFTER;AFTER=null;if(f&&o)f()}
// the end of a game. r: {t: 'You won', sc: the score, ot, rec: your record, tp: training points, sp: the sport, w, is: a new best}
function result(g,r,line,keep){const def=G[g],el=$('pgstage');if(!el)return;
 el.innerHTML=`<div class="pgend">${r.t?`<p class="pgt${r.w>0?' won':r.w<0?' lost':''}">${E(r.t)}</p>`:''}${r.sc?`<div class="pgsc">${E(r.sc)}</div>`:''}${r.ot?`<p class="bmut">${E(r.ot)}</p>`:''}${line?`<p>${line}</p>`:''}${r.is?'<p class="pgnew">New personal best!</p>':''}${r.rec?`<p class="bmut">${E(r.rec)}</p>`:''}${r.tp?`<p class="pgtp">+${r.tp} training point for your player</p>`:''}
 <div class="pgbtns"><button class="btn" type="button" id="pgagain">Play again</button>${r.sp?`<button class="ghost" type="button" id="pgme">${r.sp==='baseball'?'Your player':'Upgrade your player'}</button>`:''}<button class="ghost" type="button" id="pgshare">Share in Community</button>${def.max?'<a class="ghost" href="#s/play/lboard">Records</a>':''}</div>${keep?`<div class="pgkeep">${keep}</div>`:''}</div>`;
 $('pgagain').onclick=()=>openGame(g);if($('pgme'))$('pgme').onclick=()=>{closeGame();st.mesp=r.sp;LS('bfs_mesp',r.sp);if(location.hash==='#s/play/me')B.refresh();else location.hash='s/play/me'};
 $('pgshare').onclick=()=>{closeGame();location.hash='community';setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t){t.value=`${r.w!=null?`${r.w>0?'Won':r.w<0?'Lost':'Drew'}${r.sc?' '+r.sc:''} in ${def.n}.`:`${r.sc} in ${def.n}. Beat that.`} #bfsplay`;t.focus();t.dispatchEvent(new Event('input',{bubbles:true}))}},900)}}
function celebrate(kind){const c=document.createElement('div');c.className='celx ce-'+kind;const n=kind==='fireworks'?5:kind==='lightning'?4:kind==='goat'?18:46;
 for(let i=0;i<n;i++){const s=document.createElement('i');s.style.left=(Math.random()*100)+'%';s.style.animationDelay=(Math.random()*.5)+'s';s.style.setProperty('--h',Math.floor(Math.random()*360));s.style.setProperty('--x',(Math.random()*2-1).toFixed(2));c.appendChild(s)}
 document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ---------------------------------------------------------------- the knowledge games (BFS's own data files)
// the sports a knowledge game can use: teams come from each sport's data, players from the fantasy data (NFL: the NFL tools)
const KSP=[['all','All sports'],['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['college','College']];
const PLAYS=['nfl','nba','nhl','mlb'];
const tsOf1=sp=>sp==='all'?B.TEAMS:sp==='soccer'?B.SOC.filter(x=>x!=='ucl'):sp==='college'?['ncaaf','ncaam']:[sp];
const tsOf=sp=>[...new Set(String(sp).split(',').flatMap(tsOf1))];
async function pool(sp='all'){const T=tsOf(sp),SS=String(sp).split(','),PS=SS.includes('all')?PLAYS:PLAYS.filter(k=>SS.includes(k));
 const [Ds,Fs]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(PS.filter(s=>s!=='nfl').map(s=>B.data(s+'_fantasy')))]);
 const teams=[];T.forEach((s,i)=>{const D=Ds[i];if(!D||!D.order)return;const coll=B.SP[s].coll;D.order.slice(0,coll?40:99).forEach(t=>{const m=D.teams[t];if(m&&m.n)teams.push({s,id:t,n:m.n,logo:m.logo,m,D})})});
 const players=[];PS.filter(s=>s!=='nfl').forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.slice(0,200).forEach(p=>players.push(Object.assign({s},p)))});
 if(PS.includes('nfl')&&typeof P!=='undefined')P.filter(p=>p.fpg!=null&&p.g>=3&&['QB','RB','WR','TE'].includes(p.p)).sort((a,b)=>b.fpg-a.fpg).slice(0,200).forEach(p=>players.push({s:'nfl',id:p.id,n:p.n,tm:p.t,pos:p.p,fp:p.fpg,season:{GP:p.g}}));
 return {teams,players,Ds,T,sp}}
// before a knowledge game: which sport (remembered)
// the sport picker for the knowledge games: one sport, several (tap to add or remove) or all of them
function withSport(fn,needPlayers){return (el,done,hud)=>{let inner=null;const L=KSP.filter(([k])=>!needPlayers||k==='all'||PLAYS.includes(k));
 let sel=new Set(String(LS('bfs_ksp')||'all').split(',').filter(k=>L.some(([x])=>x===k)));if(!sel.size)sel.add('all');
 const paint=()=>{hud('Pick your sports');el.innerHTML=`<div class="pq"><h3 class="spt">Pick your sports</h3><p class="bmut">One, a few, or all of them: tap to add or remove.</p><div class="kspk">${L.map(([k,n])=>`<button type="button" class="${sel.has(k)?'btn':'ghost'}" aria-pressed="${sel.has(k)}" data-ks="${k}">${k==='all'||k==='college'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]||''}</svg>`}${E(n)}</button>`).join('')}</div><div class="pgbtns"><button type="button" class="btn kspgo">Play${sel.has('all')?' · all sports':` · ${[...sel].map(k=>(KSP.find(x=>x[0]===k)||[,k])[1]).join(', ')}`}</button></div></div>`;
  el.querySelectorAll('[data-ks]').forEach(b=>b.onclick=()=>{const k=b.dataset.ks;if(k==='all'){sel=new Set(['all'])}else{sel.delete('all');sel.has(k)?sel.delete(k):sel.add(k);if(!sel.size)sel.add('all')}paint()});
  el.querySelector('.kspgo').onclick=()=>{const sp=[...sel].join(',');LS('bfs_ksp',sp);inner=fn(el,done,hud,sp)}};
 paint();return {stop(){if(inner&&inner.stop)inner.stop()}}}}
// one league at a time (the player games: Guess the Player and the Daily Grid)
function oneLeague(fn,title){return (el,done,hud)=>{let inner=null;const cur=LS('bfs_pg_sp')||'nfl';hud('Pick a league');
 el.innerHTML=`<div class="pq"><h3 class="spt">${E(title||'Pick a league')}</h3><div class="kspk">${PLAYS.map(k=>`<button type="button" class="${k===cur?'btn':'ghost'}" data-ks="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]||''}</svg>${E(LGN[k])}</button>`).join('')}</div></div>`;
 el.querySelectorAll('[data-ks]').forEach(b=>b.onclick=()=>{LS('bfs_pg_sp',b.dataset.ks);inner=fn(el,done,hud,b.dataset.ks)});return {stop(){if(inner&&inner.stop)inner.stop()}}}}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function card(el,html){el.innerHTML=`<div class="pq">${html}</div>`}

// ---- Higher or Lower
// ---- Guess the Player

// ---- the knowledge-game question bank: real, current numbers from BFS (leaders, award races, team ratings, advanced stats) and
// the history in Moments, in many question types, with easy, medium and hard versions (closer choices, deeper players)
const LGN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'college football',ncaam:'college basketball',epl:'Premier League',laliga:'La Liga',bund:'Bundesliga',seriea:'Serie A',ligue1:'Ligue 1',mls:'MLS'};
const lsOf1=sp=>sp==='all'?['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl','laliga','bund','seriea','ligue1','mls']:sp==='soccer'?['epl','laliga','bund','seriea','ligue1','mls']:sp==='college'?['ncaaf','ncaam']:[sp];
const lsOf=sp=>[...new Set(String(sp).split(',').flatMap(lsOf1))];   // several sports: 'nfl,nba'
const inLg=s=>['nfl','nba','nhl','wnba','epl','bund'].includes(s)?'the '+LGN[s]:s==='mlb'?'the majors':LGN[s];     // in the NBA, in college football
const catName=c=>String(c.n||'').replace(/^Average /,'').replace(/^3 points field goal percentage$/,'3-point percentage').replace(/Free Throws Percentage/,'free-throw percentage').toLowerCase();
const low=c=>/goals against|earned run|walks plus hits|personal fouls/i.test(c.n||'');     // categories where lower leads
const R_=w=>(w.rows||[]).slice(0,7).map(x=>x.n);
const pick3=(L,a,n=3)=>shuffle(L.filter(x=>x!==a)).slice(0,n);
const uniq=a=>[...new Set(a)];
async function qbank(sp){const LS_=lsOf(sp);const [L,Ds,ADV]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null))),Promise.all(['nba','nfl','nhl'].filter(s=>LS_.includes(s)).map(s=>B.data('adv_'+s).then(a=>[s,a]).catch(()=>[s,null])))]);
 const Q=[];let TY='';const add=(d,q,a,o,ex,s)=>{o=uniq(o);if(o.length<2||!o.includes(a))return;Q.push({d,q,a,o:shuffle(o),ex,s,ty:TY})};
 LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s],D=Ds[i],lg=LGN[s];
  // leaders: who leads, who ranks Nth, how much, who has more, which team
  (X&&X.cats||[]).filter(c=>(c.rows||[]).length>=6&&!/kickoff|punt|personal fouls|efficiency|quarterback rating|^points$|double double|total points|interception yards/i.test(c.n||'')).forEach(c=>{const R=c.rows,only=k=>R[k]&&R.filter(x=>x.dv===R[k].dv).length===1,cn=catName(c),nm=R.map(r=>r.n),rate=/percent|average|per game|rating|per inning|era$/i.test(c.n||'');
   TY='lead';if(only(0))add(1,`Who leads ${inLg(s)} in ${cn}?`,R[0].n,[R[0].n,...pick3(nm.slice(1,6))],`${R[0].n} (${R[0].tm||''}): ${R[0].dv}`,s);
   const k=2+Math.floor(Math.random()*3);TY='rank';if(only(k))add(3,`Who ranks ${qord(k+1)} in ${inLg(s)} in ${cn}?`,R[k].n,[R[k].n,...pick3(nm.slice(0,Math.min(9,R.length)),R[k].n)],`${R[k].n}: ${R[k].dv} (${qord(k+1)})`,s);
   const j=Math.floor(Math.random()*Math.min(8,R.length)),r=R[j],vals=uniq(R.map(x=>x.dv)).filter(v=>v!==r.dv);
   TY='value';if(vals.length>=3)add(2,`${r.n}${r.tm?` (${r.tm})`:''}: which is the right number in ${cn}?`,r.dv,[r.dv,...shuffle(vals.slice(Math.max(0,j-3),j+4)).slice(0,3)],`${r.n}: ${r.dv}${only(j)?', '+qord(j+1)+' in '+inLg(s):''}`,s);
   const a=Math.floor(Math.random()*(R.length-1)),b=Math.min(R.length-1,a+1+Math.floor(Math.random()*2));if(R[a].dv!==R[b].dv){const hi=low(c)?(R[a].v<R[b].v?R[a]:R[b]):(R[a].v>R[b].v?R[a]:R[b]);
    TY='pair';add(b-a<=1?3:2,rate?`${low(c)?'Lower':'Higher'} ${cn}: ${R[a].n} or ${R[b].n}?`:`More ${cn}: ${R[a].n} or ${R[b].n}?`,hi.n,[R[a].n,R[b].n],`${R[a].n} ${R[a].dv} · ${R[b].n} ${R[b].dv}`,s)}
   const t=R[Math.min(R.length-1,3+Math.floor(Math.random()*Math.max(1,R.length-3)))];if(t&&t.tm&&D&&D.teams){const tn=ab=>{const m=Object.values(D.teams).find(x=>x.ab===ab);return m?m.n:''};
    const others=shuffle(Object.values(D.teams).map(x=>x.n).filter(n=>n!==tn(t.tm))).slice(0,3);TY='team';if(tn(t.tm))add(2,`Which team does ${t.n} play for?`,tn(t.tm),[tn(t.tm),...others],`${t.n} plays for the ${tn(t.tm)}`,s)}});
  // award races and winners
  TY='award';(X&&X.awards||[]).forEach(w=>{const nm=String(w.n||'').replace(/ (ladder|race)$/,'');
   if((w.rows||[]).length>=5&&!w.final&&!w.won){const R=w.rows;add(2,`Who is No. 1 in BFS's ${lg} ${nm} race right now?`,R[0].n,[R[0].n,...pick3(R.slice(1,6).map(x=>x.n))],`${R[0].n} leads: ${R[0].line||''}`,s);
    if(R[2])add(3,`Who is No. 3 in BFS's ${lg} ${nm} race?`,R[2].n,[R[2].n,...pick3(R.slice(0,7).map(x=>x.n),R[2].n)],`No. 3: ${R[2].n}`,s)}
   if(w.won&&w.won.w&&R_(w).length>=3)add(2,`Who won the ${w.season||''} ${s==='wnba'?'WNBA ':''}${w.won.n||nm}?`.replace('  ',' '),w.won.w,[w.won.w,...pick3(R_(w).filter(n=>n!==w.won.w))],`${w.won.w}${w.won.tm?' ('+w.won.tm+')':''}`,s);
    (w.winners||[]).forEach(x=>{const co=/coach|manager/i.test(x.n||''),pool_=(w.winners||[]).filter(y=>/coach|manager/i.test(y.n||'')===co).map(y=>y.w).concat(x.also||[]).map(z=>String(z).replace(/ \(.*$/,''));if(uniq(pool_).length>=3)add(2,`Who won the ${w.season||''} ${x.n}?`.replace('  ',' '),x.w,[x.w,...pick3(uniq(pool_),x.w)],`${x.w}${x.tm?' ('+x.tm+')':''}`,s)})});
  // teams: ratings, records, luck, schedule
  TY='teams';if(D&&D.order&&D.order.length>=8){const T=D.order.map(t=>Object.assign({id:t},D.teams[t])),nm=T.map(t=>t.n);
   add(1,`Who is No. 1 in BFS ${lg} Power right now?`,T[0].n,[T[0].n,...pick3(nm.slice(1,8))],`${T[0].n}: ${sgn(T[0].P)} BFS Power`,s);
   const by=(k,dir)=>T.filter(t=>t[k]!=null).sort((a,b)=>dir*(b[k]-a[k]));
   const off=by('off',1),def=by('def',1),lk=by('luck',1),so=by('sos',1);
   if(off.length>5)add(2,`Which ${lg} team has the best offense by BFS's ratings (scoring vs average, schedule removed)?`,off[0].n,[off[0].n,...pick3(off.slice(1,7).map(t=>t.n))],`${off[0].n}: ${sgn(off[0].off)} a game`,s);
   if(def.length>5)add(2,`Which ${lg} team has the best defense by BFS's ratings?`,def[0].n,[def[0].n,...pick3(def.slice(1,7).map(t=>t.n))],`${def[0].n}: ${sgn(def[0].def)} a game`,s);
   if(lk.length>5)add(3,`Which ${lg} team has won the most games beyond what its scoring margin predicts (the "luckiest")?`,lk[0].n,[lk[0].n,...pick3(lk.slice(1,8).map(t=>t.n))],`${lk[0].n}: ${sgn(lk[0].luck)} wins vs expected`,s);
   if(so.length>5)add(3,`Which ${lg} team has faced the toughest schedule so far by BFS Power?`,so[0].n,[so[0].n,...pick3(so.slice(1,8).map(t=>t.n))],`${so[0].n}: opponents average ${sgn(so[0].sos)}`,s);
   const r=T[Math.floor(Math.random()*Math.min(T.length,20))];if(r.rec){const recs=uniq(T.map(t=>t.rec).filter(x=>x&&x!==r.rec));if(recs.length>=3)add(2,`${r.n}: what is their record?`,r.rec,[r.rec,...shuffle(recs.filter(x=>Math.abs(+String(x).split('-')[0]-+String(r.rec).split('-')[0])<=3)).slice(0,3)],`${r.n}: ${r.rec}`,s)}
   const a=T[Math.floor(Math.random()*Math.min(T.length,16))],b=T[Math.floor(Math.random()*Math.min(T.length,16))];if(a!==b&&a.P!=null&&b.P!=null)add(Math.abs(a.P-b.P)<2?3:2,`Who is better by BFS Power: ${a.n} or ${b.n}?`,a.P>b.P?a.n:b.n,[a.n,b.n],`${a.n} ${sgn(a.P)} · ${b.n} ${sgn(b.P)}`,s)}});
 // advanced stats
 TY='adv';ADV.forEach(([s,A])=>{if(!A||!A.players)return;const P_=Object.values(A.players).filter(p=>p.q);const lg=LGN[s];
  const top=(k,f)=>P_.filter(p=>p.s&&p.s[k]&&(!f||f(p))).sort((a,b)=>b.s[k][0]-a.s[k][0]);
  const ask=(k,label,f,fmtv)=>{const L_=top(k,f);if(L_.length<8)return;add(3,`Who leads ${inLg(s)} in ${label} this season (among regulars)?`,L_[0].n,[L_[0].n,...pick3(L_.slice(1,7).map(p=>p.n))],`${L_[0].n}: ${fmtv(L_[0].s[k][0])}`,s)};
  if(s==='nba'){ask('vorp','VORP (value over a replacement player)',null,v=>v.toFixed(1));ask('bpm','Box Plus/Minus',null,v=>(v>0?'+':'')+v.toFixed(1));ask('ts','true shooting %',null,v=>(100*v).toFixed(1)+'%')}
  if(s==='nfl'){ask('epa_db','EPA per dropback (QBs)',p=>p.pos==='QB',v=>v.toFixed(2));ask('wopr','WOPR (receiver opportunity)',p=>p.pos==='WR'||p.pos==='TE',v=>v.toFixed(2));ask('havoc','BFS havoc plays',p=>['DL','LB','DB'].includes(p.pos),v=>String(v))}
  if(s==='nhl'){ask('p60','points per 60 minutes',p=>p.pos==='F',v=>v.toFixed(2));ask('gsaa','goals saved above average (goalies)',p=>p.pos==='G',v=>v.toFixed(1))}});
 // history: the Moments, by year
 const SPL=String(sp).split(',');if(SPL.includes('all')||SPL.some(x=>['nfl','nba','nhl','mlb','soccer','wnba','college','mma','boxing'].includes(x))){const SPOF={'🏈':['nfl','college'],'🏀':['nba','wnba','college'],'🏒':['nhl'],'⚾':['mlb'],'⚽':['soccer'],'🥊':['mma','boxing']};
  TY='hist';MOMENTS.forEach(m=>{const y=+(String(m[4]).match(/(\d{4})$/)||[])[1];if(!y||(!SPL.includes('all')&&!(SPOF[m[3]]||[]).some(x=>SPL.includes(x))))return;
   const o=uniq([y,...shuffle([y-8,y-5,y-3,y-2,y-1,y+1,y+2,y+3,y+5,y+8]).slice(0,3)]).map(String);add(m[1]>=5000?3:2,`${m[2]}: what year? ${m[5]}`,String(y),o,`${m[2]}: ${m[4]}`,'hist')})}
 return Q}
// ten questions: 3 warm-ups, 4 pros, 3 experts, never more than two of one kind and never the same question twice
// Trivia Blitz mixes this season's numbers with the history bank (data/trivia.json: champions since 1980, World Cups since 1930,
// season leaders and awards since 2004). Questions you've seen are remembered on this device and skipped until you've seen them all.
const SEENK='bfs_trseen';
const qhash=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return (h>>>0).toString(36)};
function histMix(Q,H,sp){let seen;try{seen=new Set(JSON.parse(localStorage.getItem(SEENK)||'[]'))}catch(e){seen=new Set()}
 const want=String(sp).split(',').includes('all')?null:new Set(String(sp).split(','));const hist=(H&&H.q||[]).filter(q=>!want||want.has(q.sp)).map(q=>({id:'h'+q.id,q:q.q,o:q.o,a:q.o[q.a],ex:q.x,d:q.d,ty:'h'+q.t}));
 const cur=Q.map(q=>Object.assign({id:'c'+qhash(q.q)},q));
 const pool=hist.concat(cur);let fresh=pool.filter(q=>!seen.has(q.id));
 if(fresh.length<10){pool.forEach(q=>seen.delete(q.id));fresh=pool}               // seen them all: start the cycle again
 // six from history and four from this season (or all ten from whichever has questions), warm-ups first
 const H6=quizSet(fresh.filter(q=>q.id[0]==='h'),hist.length?(cur.length?6:10):0);
 let qs=H6.concat(quizSet(fresh.filter(q=>q.id[0]==='c'),10-H6.length));
 if(qs.length<10)qs=qs.concat(quizSet(fresh.filter(q=>!qs.includes(q)),10-qs.length));
 qs=qs.slice(0,10).sort((a,b)=>a.d-b.d);qs.forEach(q=>seen.add(q.id));
 try{localStorage.setItem(SEENK,JSON.stringify([...seen].slice(-8000)))}catch(e){}
 return qs}
function quizSet(Q,n=10){const out=[],used=new Set(),per={};const ok=q=>!used.has(q.q)&&(per[q.ty]||0)<2;
 const take=(L,k)=>{for(const q of shuffle(L.slice())){if(k<=0||out.length>=n)break;if(!ok(q))continue;used.add(q.q);per[q.ty]=(per[q.ty]||0)+1;out.push(q);k--}};
 take(Q.filter(q=>q.d===1),3);take(Q.filter(q=>q.d===2),4);take(Q.filter(q=>q.d===3),3);if(out.length<n){Object.keys(per).forEach(k=>per[k]=0);take(Q,n-out.length)}
 return out.sort((a,b)=>a.d-b.d)}
const sgn=v=>(v>0?'+':'')+(+v).toFixed(1);
const qord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const DL=['','Warm-up','Pro','Expert'];
// an online match: ten questions both players get, chosen by the match's seed. Every question has its own place in the draw, so the two
// get the same ten even if one of them has a slightly newer question file
function matchQs(Q,H,seed){const h=s=>{let x=2166136261;for(const c of s){x^=c.charCodeAt(0);x=Math.imul(x,16777619)}x^=x>>>15;x=Math.imul(x,2246822507);return (x^x>>>13)>>>0},L=(H&&H.q&&H.q.length>50?H.q.map(q=>({id:q.id,q:q.q,o:q.o,a:q.o[q.a],ex:q.x,d:q.d,ty:q.t})):Q.map(q=>({id:q.q,...q}))).filter(q=>q.o&&q.o.length>2).map(q=>[h(seed+'|'+q.id),q]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),used=new Set(),ty={},out=[];
 for(const [d,k] of [[1,3],[2,4],[3,3]]){let n=0;for(const q of L){if(n>=k)break;if(q.d!==d||used.has(q.q)||(ty[q.ty]||0)>=2)continue;used.add(q.q);ty[q.ty]=(ty[q.ty]||0)+1;out.push(q);n++}}return out}
// ---- Trivia Blitz: 10 questions, warm-ups first, experts last, 90 seconds
function TR(el,done,hud,sp,on){let alive=true,score=0,i=0,end=0,timer=0,streak=0;
 (async()=>{const [Q,H]=await Promise.all([qbank(sp),B.data('trivia').catch(()=>null)]);const qs=on?matchQs(Q,H,on.seed):histMix(Q,H,sp);if(!alive)return;if(qs.length<5){card(el,'<p>Not enough questions for this sport right now. Try All sports.</p>');return}
  end=performance.now()+90000;
  const clock=()=>{if(!alive)return;const left=Math.max(0,Math.ceil((end-performance.now())/1000));hud(`${left}s · ${i}/${qs.length} · score ${score}`);const b=el.querySelector('.trbar i');if(b)b.style.width=(100*left/90)+'%';if(left<=0){alive=false;done(score,`${score/10} right before the clock ran out.`);return}timer=setTimeout(clock,250)};clock();
  const ask=()=>{if(!alive)return;if(i>=qs.length){alive=false;clearTimeout(timer);done(score,`${score/10} of ${qs.length} right.`);return}const q=qs[i];
   card(el,`<div class="trbar"><i></i></div><div class="trhd"><span class="trd d${q.d}">${DL[q.d]}</span><span class="bmut">Question ${i+1} of ${qs.length}${streak>1?` · ${streak} in a row 🔥`:''}</span></div><div class="trq">${E(q.q)}</div><div class="tro">${q.o.map(o=>`<button class="ghost" type="button" data-o="${E(o)}">${E(o)}</button>`).join('')}</div><div class="trex" aria-live="polite"></div>`);
   el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const ok=b.dataset.o===q.a;b.classList.add(ok?'good':'bad');if(ok){score+=10;streak++;if(on)on.live(score)}else{streak=0;const r=[...el.querySelectorAll('[data-o]')].find(x=>x.dataset.o===q.a);if(r)r.classList.add('good')}
    el.querySelectorAll('[data-o]').forEach(x=>x.disabled=true);const ex=el.querySelector('.trex');if(ex&&q.ex)ex.innerHTML=`<b>${ok?'Right.':'Not quite.'}</b> ${E(q.ex)}`;i++;setTimeout(ask,ok?1100:1900)})};
  ask()})();return {stop(){alive=false;clearTimeout(timer)}}}

// ---- Higher or Lower: real stat lines from the league leaders; the pairs get closer as your streak grows
function HL(el,done,hud,sp){let streak=0,alive=true;
 (async()=>{const LS_=lsOf(sp);const [L,Ds]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null)))]);
  const sets=[];LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s];(X&&X.cats||[]).filter(c=>(c.rows||[]).length>=10&&!/kickoff/i.test(c.n||'')).forEach(c=>sets.push({lab:`${LGN[s]} · ${c.n} this season`,items:c.rows.map((r,k)=>({n:r.n,sub:`${r.tm||''} · ${qord(k+1)} in the ${LGN[s]}`,v:r.v,dv:r.dv,img:r.id&&['nba','nhl','mlb','nfl','wnba'].includes(s)?`https://a.espncdn.com/i/headshots/${s}/players/full/${r.id}.png`:null}))}));
   const D=Ds[i];if(D&&D.order&&D.order.length>=10){const T=D.order.map(t=>D.teams[t]);sets.push({lab:`${LGN[s]} · BFS Power`,items:T.map((t,k)=>({n:t.n,sub:`${t.rec||''} · No. ${k+1}`,v:t.P,dv:sgn(t.P),img:t.logo}))});
    const off=T.filter(t=>t.off!=null).sort((a,b)=>b.off-a.off);if(off.length>=10)sets.push({lab:`${LGN[s]} · BFS offense rating`,items:off.map((t,k)=>({n:t.n,sub:`No. ${k+1} offense`,v:t.off,dv:sgn(t.off),img:t.logo}))})}});
  // all time: single seasons since 2004 (top-five finishes on ESPN's leaderboards), half of the rounds
  const PP=await B.data('people').catch(()=>null);const AT=(PP&&PP.hl||[]).filter(x=>LS_.includes(x.sp));
  if(!sets.length&&!AT.length){card(el,'<p>Not enough live numbers for this sport right now.</p>');return}
  const draw=()=>{if(!alive)return;const S=AT.length&&(!sets.length||Math.random()<.55)?rnd(AT):rnd(sets),N=S.items.length,gap=streak<3?5+Math.floor(Math.random()*6):streak<7?2+Math.floor(Math.random()*3):1;
   let i=Math.floor(Math.random()*Math.max(1,N-gap)),a=S.items[i],b=S.items[Math.min(N-1,i+gap)];if(Math.random()<.5)[a,b]=[b,a];if(a.v===b.v){setTimeout(draw,0);return}
   const img=o=>o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.remove()">`:'';
   hud(`${streak} in a row`);
   card(el,`<div class="hlstat">${E(S.lab)}</div><div class="hltier">${streak<3?'Warm-up: far apart':streak<7?'Pro: getting close':'Expert: neighbors in the rankings'}</div><div class="hlrow"><div class="hlc">${img(a)}<b>${E(a.n)}</b><small>${E(a.sub)}</small><span class="hlv">${E(String(a.dv))}</span></div><div class="hlvs">vs</div><div class="hlc">${img(b)}<b>${E(b.n)}</b><small>${E(/ · /.test(b.sub)?b.sub.replace(/ · .*$/,''):b.sub)}</small><span class="hlv">?</span></div></div>
   <div class="pgbtns"><button class="btn" data-hl="1" type="button">Higher</button><button class="btn" data-hl="-1" type="button">Lower</button></div>`);
   el.querySelectorAll('[data-hl]').forEach(x=>x.onclick=()=>{const up=+x.dataset.hl>0,ok=up?b.v>a.v:b.v<a.v;const hv=el.querySelectorAll('.hlv')[1];{const dec=(String(b.dv).split('.')[1]||'').replace(/[^0-9]/g,'').length,suf=String(b.dv).replace(/^[−+\-]?[\d,.]+/,''),t0=performance.now();const run=()=>{const k=Math.min(1,(performance.now()-t0)/650),v=b.v*(1-Math.pow(1-k,3));hv.textContent=k<1?v.toFixed(dec)+suf:String(b.dv);if(k<1)requestAnimationFrame(run)};run()}el.querySelectorAll('.hlc small')[1].textContent=b.sub;el.querySelectorAll('[data-hl]').forEach(y=>y.disabled=true);
    el.querySelector('.hlrow').classList.add(ok?'good':'bad');if(ok){streak++;if(streak>=15){setTimeout(()=>done(150,'A perfect 15 in a row.'),800);return}setTimeout(draw,1000)}else setTimeout(()=>done(streak*10,`${streak} in a row.`),1300)})};
  draw()})();return {stop(){alive=false}}}

// ---- Guess the Player, Weddle-style: guess a player, and every guess shows how close you are (team, conference, division,
// position, age, number, season), green for a match, yellow for close, arrows for higher or lower. Three modes:
// Current players (this season's rosters), All-time (any player-season since 2004: the season counts, green if exact, yellow
// within 2), and Daily (one season, the same puzzle for everyone today). Answers are players people know (fantasy-relevant
// today; a top-five finish or an award for the all-time seasons). Eight guesses.
const PGD={};const pgData=async sp=>PGD[sp]||(PGD[sp]=await fetch(`data/pg_${sp}.json?v=${Math.floor(Date.now()/36e5)}`).then(r=>r.ok?r.json():null).catch(()=>null));
const daySeed=(s)=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return ()=>((h=Math.imul(h^(h>>>15),2246822507)>>>0)/4294967296)};
function GPW(el,done,hud,sp){let alive=true;
 (async()=>{const D=await pgData(sp);if(!alive)return;if(!D||!D.cur||!D.cur.length){card(el,'<p>The player list for this league is still loading. Try again in a few minutes.</p>');return}
  const T=D.teams,PG=D.posg||{},lg=LGN[sp],day=B.etDay();
  const years=Object.keys(D.lab).map(Number).sort((a,b)=>a-b),yLab=y=>D.lab[y]||String(y);
  const pick=mode=>{
   if(mode==='cur'){const A=D.cur.filter(r=>r[5]);const r=rnd(A);return {mode,ans:{n:r[0],tm:r[1],pos:r[2],age:r[3],jer:r[4],id:r[6]}}}
   if(mode==='all'){const A=D.all.filter(r=>r[6]&&r[3]);const r=rnd(A);return {mode,ans:row(r)}}
   const R=daySeed(day+'|'+sp);const yr=years.filter(y=>D.all.some(r=>r[1]===y&&r[6]&&r[3]));const Y=yr[Math.floor(R()*yr.length)];const A=D.all.filter(r=>r[1]===Y&&r[6]&&r[3]);
   return {mode,Y,ans:row(A[Math.floor(R()*A.length)])}};
  const row=r=>({n:r[0],y:r[1],tn:D.tn[r[2]],tm:r[3],pos:r[4],age:r[5],two:r[7]});
  let G=null,guesses=[],over=false,mode=LS('bfs_gpw_mode')||'cur';
  const opts=()=>G.mode==='cur'?D.cur.map(r=>({k:r[0]+'|'+r[1],lab:r[0],sub:`${T[r[1]]?T[r[1]][1]||r[1]:r[1]} · ${r[2]}`,v:{n:r[0],tm:r[1],pos:r[2],age:r[3],jer:r[4],id:r[6]}}))
   :(G.mode==='all'?D.all:D.all.filter(r=>r[1]===G.Y)).filter(r=>r[3]).map(r=>({k:r[0]+'|'+r[1],lab:r[0],sub:`${yLab(r[1])} · ${D.tn[r[2]]}`,v:row(r)}));
  let OPT=[];
  const cell=(cls,txt,tip)=>`<span class="wd ${cls}"${tip?` title="${E(tip)}"`:''}>${txt}</span>`;
  const num=(g,a,near)=>g==null||a==null?cell('','–'):g===a?cell('g',g):cell(Math.abs(g-a)<=near?'y':'',`${g} ${a>g?'↑':'↓'}`);
  const cmp=g=>{const a=G.ans,tg=T[g.tm]||[],ta=T[a.tm]||[];const c=[];
   c.push(g.tm===a.tm?cell('g',E(g.tm||'–'),tg[0]):cell(tg[3]&&tg[3]===ta[3]?'y':'',E(g.tm||'–'),(tg[0]||'')+(tg[3]&&tg[3]===ta[3]?' (same division)':'')));
   c.push(cell(tg[2]&&tg[2]===ta[2]?'g':'',E(tg[2]||'–')));c.push(cell(tg[3]&&tg[3]===ta[3]?'g':'',E((tg[3]||'–').replace(/^(AFC|NFC|AL|NL) /,''))));
   c.push(g.pos===a.pos?cell('g',E(g.pos)):cell(PG[g.pos]&&PG[g.pos]===PG[a.pos]?'y':'',E(g.pos||'–'),PG[g.pos]&&PG[g.pos]===PG[a.pos]?'Same position group':''));
   if(G.mode==='all')c.push(g.y===a.y?cell('g',E(yLab(g.y))):cell(Math.abs(g.y-a.y)<=2?'y':'',`${E(yLab(g.y))} ${a.y>g.y?'↑':'↓'}`));
   c.push(num(g.age,a.age,2));if(G.mode==='cur')c.push(num(g.jer!=null?+g.jer:null,a.jer!=null?+a.jer:null,2));return c.join('')};
  const head=()=>`<div class="wdh"><span>Team</span><span>${sp==='mlb'?'League':'Conf'}</span><span>Div</span><span>Pos</span>${G.mode==='all'?'<span>Season</span>':''}<span>Age</span>${G.mode==='cur'?'<span>#</span>':''}</div>`;
  const reveal=()=>{const a=G.ans;return `<div class="wdans">${G.mode==='cur'&&a.id?`<img src="https://a.espncdn.com/i/headshots/${sp}/players/full/${E(a.id)}.png" alt="" onerror="this.remove()">`:''}<div><b>${E(a.n)}</b><small>${E(G.mode==='cur'?(T[a.tm]||[a.tm])[0]:`${yLab(a.y)} ${a.tn}`)} · ${E(a.pos||'')}${a.age?` · age ${a.age}`:''}${a.jer?` · #${E(a.jer)}`:''}</small></div></div>`};
  const paint=msg=>{if(!alive)return;const left=8-guesses.length;hud(`${lg} · ${G.mode==='cur'?'Current players':G.mode==='all'?'All-time':`Daily · ${yLab(G.Y)}`} · ${left} guess${left===1?'':'es'} left`);
   el.innerHTML=`<div class="pq wdl"><div class="wdmodes">${[['cur','Current players'],['all','All-time'],['day','Daily']].map(([k,n])=>`<button type="button" class="${G.mode===k?'btn':'ghost'}" data-wm="${k}">${n}</button>`).join('')}</div>
    <p class="bmut">${G.mode==='cur'?`Any player on a ${lg} roster right now.`:G.mode==='all'?`A ${lg} player-season (the answer is a season since 2004 with a top-five finish or an award): guess the player and the season. Season is green if exact, yellow within 2.`:`Today's puzzle, the same for everyone: a player from the ${yLab(G.Y)} ${lg} season.`} Green: match. Yellow: close (same division, same position group, within 2). Arrows: the answer is higher or lower.</p>
    ${over?reveal():`<div class="gpin"><input id="wdq" placeholder="Guess a player (${8-guesses.length} left)" autocomplete="off"><div id="wdac" class="gpac"></div></div>`}
    ${msg?`<p class="bmut">${msg}</p>`:''}
    <div class="wdwrap">${guesses.length?head():''}${guesses.slice().reverse().map(g=>`<div class="wdg"><div class="wdn">${E(g.n)}${G.mode!=='cur'?` <small>${E(yLab(g.y))} · ${E(g.tn||'')}</small>`:''}</div><div class="wdr">${cmp(g)}</div></div>`).join('')}</div>
    <div class="pgbtns">${over?'':'<button class="ghost" id="wdgive" type="button">Give up</button>'}</div></div>`;
   el.querySelectorAll('[data-wm]').forEach(b=>b.onclick=()=>{if(b.dataset.wm===G.mode)return;LS('bfs_gpw_mode',b.dataset.wm);start(b.dataset.wm)});
   const g=$('wdgive');if(g)g.onclick=()=>end(0,`It was ${G.ans.n}.`);
   const q=$('wdq');if(!q)return;q.focus();
   q.oninput=()=>{const v=q.value.toLowerCase().trim();const ac=$('wdac');const used=new Set(guesses.map(x=>x.n+'|'+(x.y||x.tm)));
    ac.innerHTML=v.length<2?'':OPT.filter(o=>o.lab.toLowerCase().includes(v)&&!used.has(o.v.n+'|'+(o.v.y||o.v.tm))).slice(0,8).map((o,i)=>`<button type="button" data-o="${i}" data-k="${E(o.k)}">${E(o.lab)} <small>${E(o.sub)}</small></button>`).join('');
    ac.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const o=OPT.find(x=>x.k===b.dataset.k);if(!o)return;guesses.push(o.v);
     const a=G.ans,ok=o.v.n===a.n&&(G.mode==='cur'||o.v.y===a.y);
     if(ok){end(Math.max(16,100-12*(guesses.length-1)),`${a.n} in ${guesses.length} guess${guesses.length>1?'es':''}.`);return}
     if(o.v.n===a.n&&G.mode==='all'){paint(`Right player, wrong season.`)}
     else if(guesses.length>=8)end(0,`Out of guesses. It was ${a.n}.`);else paint()})}};
  const board=()=>`<div class="pq wdl"><div class="wdhd">Your run: ${guesses.length} guess${guesses.length===1?'':'es'}</div>${reveal()}<div class="wdwrap">${head()}${guesses.map((g,i)=>`<div class="wdg"><div class="wdn"><span class="wdi">${i+1}</span> ${E(g.n)}${G.mode!=='cur'?` <small>${E(yLab(g.y))} · ${E(g.tn||'')}</small>`:''}</div><div class="wdr">${cmp(g)}</div></div>`).join('')}</div></div>`;
  const end=(pts,line)=>{over=true;paint(line);setTimeout(()=>{if(alive)done(pts,line,board())},900)};
  const start=m=>{G=pick(m);guesses=[];over=false;OPT=opts();paint()};start(mode)})();
 return {stop(){alive=false}}}

// ---- Daily Grid: a 3x3 board per league, different every day. Each square is a row category and a column category (teams,
// awards, league leads, colleges, the draft...); name a player who fits both. Nine guesses, each player once. Rarer correct
// answers score more: the rarity is BFS's estimate of how many people would think of that player (from how decorated and
// how long-serving each player who fits is), shown as a ball-knowledge percentage.
function GRD(el,done,hud,sp){let alive=true;
 (async()=>{const D=await pgData(sp);if(!alive)return;if(!D||!D.grid||D.grid.length<80){card(el,'<p>The Daily Grid for this league is still loading. Try again in a few minutes.</p>');return}
  const P=D.grid,T=D.teams,day=B.etDay(),R=daySeed('grid|'+day+'|'+sp);const r=()=>R();const pk=a=>a[Math.floor(r()*a.length)];
  const cnt={};const bump=(k,lab,fn)=>{(cnt[k]=cnt[k]||{k,lab,fn,n:0}).n++};
  P.forEach(p=>{p.t.forEach(t=>T[t]&&bump('t:'+t,T[t][0],x=>x.t.includes(t)));(p.aw||[]).forEach(a=>bump('aw:'+a,a.replace(/^(AP |NBA |NHL |MLB )/,''),x=>(x.aw||[]).includes(a)));
   (p.led||[]).forEach(a=>bump('led:'+a,`Led the ${LGN[sp]} in ${a}`,x=>(x.led||[]).includes(a)));(p.t5||[]).forEach(a=>bump('t5:'+a,`Top 5 in ${a} in a season`,x=>(x.t5||[]).includes(a)));
   if(p.col)bump('col:'+p.col,`Played college at ${p.col}`,x=>x.col===p.col);if(p.dr&&p.dr[1]===1)bump('r1','First-round pick',x=>x.dr&&x.dr[1]===1);
   if(p.dr&&p.dr[2]<=10&&p.dr[1]===1)bump('top10','Top-10 draft pick',x=>x.dr&&x.dr[1]===1&&x.dr[2]<=10);if(p.dr&&p.dr[1]>=3)bump('late','Drafted in round 3 or later',x=>x.dr&&x.dr[1]>=3);
   if(p.ctry&&p.ctry!=='USA')bump('intl','Born outside the USA',x=>x.ctry&&x.ctry!=='USA');if(p.heis)bump('heis','Won the Heisman',x=>!!x.heis)});
  const C=Object.values(cnt);const teams=C.filter(c=>c.k[0]==='t'&&c.k[1]===':'&&c.n>=12),feats=C.filter(c=>c.k[0]!=='t'||c.k[1]!==':').filter(c=>c.n>=6);
  const fits=(a,b)=>P.filter(p=>a.fn(p)&&b.fn(p));
  let rows,cols,tries=0;
  do{tries++;const tt=[...teams].sort(()=>r()-.5);const ff=[...feats].sort(()=>r()-.5);const nf=r()<.5?1:2;
   rows=tt.slice(0,3);cols=tt.slice(3,3+(3-nf)).concat(ff.slice(0,nf));cols.sort(()=>r()-.5)}
  while(tries<600&&!rows.every(a=>cols.every(b=>fits(a,b).length>=2)));
  if(!rows.every(a=>cols.every(b=>fits(a,b).length>=1))){card(el,'<p>Today\'s grid could not be built for this league. Try another league.</p>');return}
  const key='bfs_grd_'+sp+'_'+day;let S0;try{S0=JSON.parse(localStorage.getItem(key)||'null')}catch(e){}
  const st=S0||{cells:{},left:9,used:[]};let active=null;const save=()=>{try{localStorage.setItem(key,JSON.stringify(st))}catch(e){}};
  const share=(cat,p)=>{const F=fits(cat[0],cat[1]);const tot=F.reduce((s,x)=>s+x.f,0)||1;return p.f/tot};
  const lab=c=>c.k.startsWith('t:')?`<img src="${E(T[c.k.slice(2)][4]||'')}" alt="" onerror="this.remove()"><span>${E(T[c.k.slice(2)][1]||T[c.k.slice(2)][0])}</span>`:`<span>${E(c.lab)}</span>`;
  const finish=()=>{const got=Object.values(st.cells);const pts=got.reduce((s,c)=>s+c.pts,0);const bk=got.length?Math.round(100*got.reduce((s,c)=>s+(1-c.sh),0)/9):0;
   // the finished grid stays on screen: your answers (with how rare each was) and, for squares you missed, the most common answer
   const keep=`<div class="pq grd2"><div class="wdhd">Your grid</div><div class="grdb"><span></span>${cols.map(c=>`<b class="grh">${lab(c)}</b>`).join('')}${rows.map((a,i)=>`<b class="grh">${lab(a)}</b>${cols.map((b,j)=>{const x=st.cells[i+'_'+j];
     if(x)return `<div class="grc2 ok"><b>${E(x.n)}</b><small>${Math.max(1,Math.round(100*x.sh))}% rarity</small></div>`;
     const F=fits(a,b).sort((p,q)=>q.f-p.f);return `<div class="grc2 miss"><small>Most common</small><b>${E(F[0]?F[0].n:'–')}</b><small>${F.length} answer${F.length===1?'':'s'}</small></div>`}).join('')}`).join('')}</div></div>`;
   done(Math.min(200,pts),`${got.length}/9 squares · ball knowledge ${bk}% (rarer answers score more).`,keep)};
  const paint=msg=>{if(!alive)return;const got=Object.values(st.cells),pts=got.reduce((s,c)=>s+c.pts,0);hud(`${LGN[sp]} grid · ${got.length}/9 · score ${pts} · ${st.left} guesses left`);
   el.innerHTML=`<div class="pq grd2"><p class="bmut">${LGN[sp]} · ${E(B.niceDay(day))} · a new grid every day. Name a player who fits the row and the column. Every player since 2004 who led a leaderboard or won an award counts.</p>
    <div class="grdb"><span></span>${cols.map(c=>`<b class="grh">${lab(c)}</b>`).join('')}${rows.map((a,i)=>`<b class="grh">${lab(a)}</b>${cols.map((b,j)=>{const x=st.cells[i+'_'+j];return `<button type="button" class="grc2${x?' ok':''}${active===i+'_'+j?' on':''}" data-c="${i}_${j}"${x?' disabled':''}>${x?`<b>${E(x.n)}</b><small>${Math.max(1,Math.round(x.sh*100))}% rarity</small>`:'?'}</button>`}).join('')}`).join('')}</div>
    ${active?`<div class="gpin"><input id="grq2" placeholder="${E(rows[+active[0]].lab)} + ${E(cols[+active[2]].lab)}" autocomplete="off"><div id="grac2" class="gpac"></div></div>`:`<p class="bmut">Tap a square.</p>`}
    ${msg?`<p class="bmut">${msg}</p>`:''}<div class="pgbtns"><button class="ghost" id="grfin" type="button">${st.left<=0||got.length===9?'See score':'Finish'}</button></div></div>`;
   el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{active=b.dataset.c;paint()});$('grfin').onclick=finish;
   const q=$('grq2');if(q){q.focus();q.oninput=()=>{const v=q.value.toLowerCase().trim();$('grac2').innerHTML=v.length<2?'':P.filter(p=>p.n.toLowerCase().includes(v)).slice(0,8).map(p=>`<button type="button" data-p="${E(p.n)}">${E(p.n)}</button>`).join('');
    $('grac2').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const p=P.find(x=>x.n===b.dataset.p),[i,j]=active.split('_').map(Number);st.left--;
     if(st.used.includes(p.n)){paint('Already used.');save();return}
     if(rows[i].fn(p)&&cols[j].fn(p)){const sh=share([rows[i],cols[j]],p);const pts=10+Math.round(12*(1-sh));st.cells[active]={n:p.n,sh,pts};st.used.push(p.n);active=null;save();
      if(Object.keys(st.cells).length===9||st.left<=0){paint(`${p.n} fits.`);setTimeout(finish,900)}else paint(`${p.n} fits: ${Math.max(1,Math.round(sh*100))}% rarity.`)}
     else{active=null;save();if(st.left<=0){paint(`${p.n} doesn't fit. Out of guesses.`);setTimeout(finish,900)}else paint(`${p.n} doesn't fit that square.`)}})}}};
  paint()})();return {stop(){alive=false}}}

// ---- Pick'em: today's games across sports, saved on this device and in your account; checked once the games finish. The record is right-wrong
const PK_='bfs_pickrec',pickRec=()=>{const r=LS(PK_)||{};return (r.w||0)+(r.l||0)?`${r.w||0}-${r.l||0}`:''};
async function gradePicks(){const R=Object.assign({w:0,l:0,seen:{}},LS(PK_)||{}),seen=R.seen||{};let days=[];try{days=Object.keys(localStorage).filter(k=>/^bfs_picks_\d{8}$/.test(k)).map(k=>k.slice(10)).filter(d=>d<=B.etDay()).sort().slice(-10)}catch(e){}
 const last=[];for(const d of days){const P=LS('bfs_picks_'+d)||{},by={};for(const k in P)if(!seen[d+k]){const i=k.indexOf(':');(by[k.slice(0,i)]=by[k.slice(0,i)]||[]).push(k)}
  for(const s in by){const gs=await B.scoreboard(s,d).catch(()=>null);if(!gs)continue;for(const k of by[s]){const g=gs.find(x=>String(x.id)===k.slice(k.indexOf(':')+1));if(!g||!g.done||!g.h||!g.a)continue;const hs=+g.h.score,as=+g.a.score;if(!Number.isFinite(hs+as))continue;const w=g.h.win?'h':g.a.win?'a':hs>as?'h':as>hs?'a':'d',ok=P[k]===w;if(w==='d'&&!B.isSoc(s)){seen[d+k]=1;continue}seen[d+k]=1;R[ok?'w':'l']++;last.push([ok,`${g.a.ab||g.a.n} ${as}, ${g.h.ab||g.h.n} ${hs}`])}}}
 R.seen=Object.fromEntries(Object.entries(seen).slice(-400));LS(PK_,R);return {...R,last}}
function PICK(el,done,hud){let alive=true;
 (async()=>{let miss=0;const day=B.etDay(),L=['nba','nhl','nfl','ncaaf','ncaam','mlb','wnba','epl','laliga','bund','seriea','ligue1','mls'];
  const boards=await Promise.all(L.map(async s=>{const [G,D]=await Promise.all([B.scoreboard(s,day).catch(()=>{miss++;return []}),B.data(s).catch(()=>null)]);return G.filter(g=>g.h&&g.a&&g.state==='pre').slice(0,8).map(g=>({s,g,D}))}));
  const games=boards.flat().slice(0,30);const key='bfs_picks_'+day,mine=LS(key)||{};
  const odds=x=>{if(B.isSoc(x.s)){const o=B.bfsOdds3(x.s,x.g,x.D);return o?{h:o.h,a:o.a,d:o.d}:null}const p=B.bfsOdds(x.s,x.g,x.D);return p==null?null:{h:p,a:1-p}};
  let GR=null;gradePicks().then(r=>{GR=r;paint()}).catch(()=>{});
  const paint=()=>{if(!alive)return;hud(`${Object.keys(mine).length} picks today${pickRec()?' · '+pickRec():''}`);
   card(el,`<p class="bmut">Pick the winner of each game before it starts. Your picks are checked when the games finish.${pickRec()?` Your record: <b>${pickRec()}</b>.`:''}</p>${GR&&GR.last.length?`<p class="bmut">Since last time: ${GR.last.slice(-8).map(([ok,t])=>`${ok?'✓':'✗'} ${E(t)}`).join(' · ')}</p>`:''}<p hidden></p>
   <div class="pklist">${games.map(x=>{const o=odds(x),g=x.g,k=x.s+':'+g.id,cur=mine[k];const side=(t,p,w)=>`<button type="button" class="pkb${cur===w?' on':''}" data-k="${k}" data-w="${w}"><img src="${E(t.logo||'')}" alt="" onerror="this.remove()"><b>${E(t.ab||t.n)}</b><small>${p!=null?Math.round(p*100)+'%':''}</small></button>`;
    return `<div class="pkg"><small>${E(B.SP[x.s].s||B.SP[x.s].n)} · ${new Date(g.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small><div class="pkrow">${side(g.a,o&&o.a,'a')}${o&&o.d!=null?`<button type="button" class="pkb pkd${cur==='d'?' on':''}" data-k="${k}" data-w="d"><b>Draw</b><small>${Math.round(o.d*100)}%</small></button>`:''}${side(g.h,o&&o.h,'h')}</div></div>`}).join('')||(miss?'<p>The schedules did not load. Check your connection, close this and open it again.</p>':'<p>No games left to pick today. Come back tomorrow.</p>')}</div>
   <div class="pgbtns"><button class="btn" id="pkdone" type="button">Save picks</button></div>`);
   el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const g_=games.find(x=>x.s+':'+x.g.id===b.dataset.k);if(g_&&new Date(g_.g.date)<=new Date()){toast('That game has started, so its pick is locked.','bad');return}mine[b.dataset.k]=b.dataset.w;LS(key,mine);paint()});
   $('pkdone').onclick=async()=>{await savePicks(day,mine,games,odds).catch(()=>{});closeGame();toast(`Saved ${Object.keys(mine).length} picks. They are checked when the games finish.`,'good')}};
  paint()})();return {stop(){alive=false}}}
async function savePicks(day,mine,games,odds){if(!signedIn()||!(await rulesLive()))return;const W2=[];
 for(const [k,w] of Object.entries(mine)){const x=games.find(y=>y.s+':'+y.g.id===k);if(!x)continue;const o=odds(x);W2.push(upd(`picks/${uid()}/p/${k.replace(':','_')}`,{s:x.s,g:String(x.g.id),w,p:o?(w==='h'?o.h:w==='a'?o.a:o.d):null,day},null,['at']))}
 if(W2.length)await fsCommit(W2)}
const GAMES={hl:withSport(HL),gp:oneLeague(GPW,'Guess the Player: pick a league'),tr:withSport(TR),gr:oneLeague(GRD,'Daily Grid: pick a league'),pick:PICK};

// ------------------------------------------------------------------ signing in or out
let lastU=null;setInterval(()=>{const u=signedIn()?uid():null;if(u!==lastU){lastU=u;W.doc=null;W.best=null;if(u)wallet().catch(()=>{});else applyMine()}},1500);
window.BFSPLAY={upd,un,trivia:(el,done,hud,on)=>TR(el,done,hud,'all',on),celebrate:()=>celebrate(cos(W.doc).ce||'confetti'),qbank,trophyHtml,teamItems,G,ITEM,SHOP,wallet,cos,nameHtml,framed,walletOf,openGame,live:()=>W.live===true};
rulesLive().catch(()=>{});
// this file loads after the first page is drawn: if that page was a Play page, draw it again now that its views exist
if(st.sport==='play'&&document.body.dataset.tab==='hub')B.refresh();
})();

/* BFS Play online: friends, Quick Match, game codes, challenges and the online rating.
   A game between two members is one database record (matches/{code}): who plays, both sides' scores and moves, and nothing anybody
   typed (reactions are numbers), so there is no way to talk to a stranger. Each player writes only their own side; the result and
   both ratings are written in one step that the database rules check against the scores (firestore.rules, tests/rules.py).
   Three kinds of game: races (both play the very same opponent, drawn from the match's seed, and see each other's score), a duel you
   set up for each other (the defense they have to beat), and live games: baseball and penalties move by move through the record,
   boxing over a direct line. Loaded after bfs_play.js. Until the owner publishes the rules, the page says so and nothing breaks. */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id),P=window.BFSPLAY;if(!P)return;
const {G,upd,un}=P,uid=()=>ACC.user&&ACC.user.uid,me=()=>PROF.me&&PROF.me.username,ready=()=>!!(MEMBERS()&&uid()&&me());
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
// what each online game is, in a line (kind: race, duel = you set something up for each other, live = both must be there)
const ON={
 ft:{kind:'race',t:'Same opponent',d:'You each play the same club, three on three, with their score ticking next to yours. The bigger win takes it.'},
 dr:{kind:'duel',t:'Call the defense',d:'Choose the coverages they have to beat on three drives, then beat theirs.',set:'calls'},
 bb:{kind:'live',t:'Head to head',d:'You pitch to them, they pitch to you. Two innings, live, then one more if it is level.',max:99},
 so:{kind:'race',t:'Same opponent',d:'You each play the same club, three on three. The bigger win takes it.'},
 pk:{kind:'live',t:'Penalty shootout',d:'You both kick, then you both keep goal against each other\'s shot. Five rounds, then sudden death.',max:12},
 bx:{kind:'live',t:'Head to head',d:'Three rounds against each other, live. If your two devices can\'t be joined directly, you both fight the same man and the better fight wins.',max:200},
 tr:{kind:'race',t:'Race',d:'The same ten questions, 90 seconds.'}};
const MOD={bx:'boxing',pk:'penalty',dr:'football',ft:'hoops',so:'hockey',bb:'baseball'};
const EMO=['Good luck','Nice one','Wow','So close','Oops','Good game'],EMI=['🤝','👏','🤯','😬','🙈','🏆'];
const IC={bx:'box',pk:'soccer',bb:'mlb',dr:'nfl',ft:'nba',so:'nhl',tr:'all'};
const ico=g=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[IC[g]]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ the database
const val=v=>({stringValue:String(v)}),q1=(coll,f,op,v,n=30)=>rq({from:[{collectionId:coll}],where:{fieldFilter:{field:{fieldPath:f},op,value:val(v)}},limit:n});
const dj=j=>j&&j.fields?Object.assign(Object.fromEntries(Object.entries(j.fields).map(([k,v])=>[k,un(v)])),{_id:j.name.split('/').pop()}):null;
const key=()=>encodeURIComponent(FBC.apiKey);
async function rq(sq){const j=await fsFetch(`${FSB()}:runQuery?key=${key()}`,{method:'POST',body:JSON.stringify({structuredQuery:sq})},true);return (j||[]).filter(x=>x.document).map(x=>dj(x.document))}
async function rd(p){try{return dj(await fsFetch(`${FSB()}/${p}?key=${key()}`,{method:'GET'},true))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
const mk=(p,o,now)=>Object.assign(upd(p,o,null,now),{currentDocument:{exists:false}});
const pairId=(a,b)=>a<b?a+'_'+b:b+'_'+a,T=v=>v?new Date(v).getTime():0;
const O={live:null,rec:null,fr:[],mt:[],open:[],top:[],t:0,skew:0};
// are the online rules published? (a read they allow for everybody)
async function live(){if(O.live!==null)return O.live;if(!MEMBERS())return O.live=false;
 try{const j=await fsFetch(`${FSB()}:runQuery?key=${key()}`,{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'online'}],limit:1}})});if(j&&j[0]&&j[0].readTime)O.skew=T(j[0].readTime)-Date.now();O.live=true}catch(e){if(/PERMISSION|403/.test(String(e.message)))O.live=false;else return false}return O.live}
const now=()=>Date.now()+O.skew;       // the database's clock, which is the one the rules go by
async function record(force){if(!ready())return null;if(O.rec&&!force&&O.rec._id===uid())return O.rec;let d=await rd('online/'+uid());
 if(!d){await fsCommit([mk('online/'+uid(),{n:me(),r:1000,w:0,l:0,t:0,m:''},['at'])]);d=await rd('online/'+uid())}return O.rec=d}
const prof=new Map();async function who(u){if(prof.has(u))return prof.get(u);const c=PROF.cache.get(u);if(c){prof.set(u,c);return c}const p=fsGet('profiles/'+u).catch(()=>null).then(d=>{d=d||{username:'member'};d.uid=u;prof.set(u,d);return d});prof.set(u,p);return p}
const elo=(a,b,s)=>Math.round(a+32*(s-1/(1+10**((b-a)/400))));
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',code=()=>{const r=crypto.getRandomValues(new Uint32Array(6));return [...r].map(x=>ABC[x%32]).join('')};
const side=(r,m='')=>({n:me(),r,s:0,d:false,m,k:'',e:0});

async function create(g,{to='',open=false,live:lv=true,m=''}={}){const r=await record(true),c=code(),seed=crypto.getRandomValues(new Uint32Array(1))[0]%1e9;
 await fsCommit([mk('matches/'+c,{game:g,seed,live:lv,open:open?g:'',to,host:uid(),guest:'',pl:to?[uid(),to]:[uid()],h:side(r.r,m),g:{},f:false,w:''},['h.p','at','st'])]);return c}
async function join(M){const r=await record(true);await fsCommit([upd('matches/'+M._id,{guest:uid(),open:'',pl:[M.host,uid()],g:side(r.r)},['guest','open','pl','g'],['g.p','st'])])}
// the result, with both ratings, in one step; the other player's device may get there first, which is just as good
async function settle(M){const w=winner(M);if(!w||M.f)return M;const [a,b]=await Promise.all([rd('online/'+M.host),rd('online/'+M.guest)]);if(!a||!b)return M;
 const s=w==='t'?.5:w==='h'?1:0,L=(o,p,x,u)=>upd('online/'+u,{r:elo(o.r,p.r,x),w:o.w+(x===1?1:0),l:o.l+(x===0?1:0),t:o.t+(x===.5?1:0),m:M._id},['r','w','l','t','m'],['at']);
 try{await fsCommit([upd('matches/'+M._id,{f:true,w},['f','w']),L(a,b,s,M.host),L(b,a,1-s,M.guest)]);const mine=M.host===uid();M.move=mine?elo(a.r,b.r,s)-a.r:elo(b.r,a.r,1-s)-b.r;M.f=true;M.w=w;O.rec=null;return M}
 catch(e){const f=await rd('matches/'+M._id).catch(()=>null);return f||M}}
const gone=(M,s)=>!s.d&&(M.live?now()>T(s.p)+102e3:now()>T(M.st)+48*36e5+2000);
const winner=M=>!M.guest?'':M.h.d&&M.g.d?(M.h.s>M.g.s?'h':M.g.s>M.h.s?'g':'t'):M.h.d&&M.h.s>=0&&gone(M,M.g)?'h':M.g.d&&M.g.s>=0&&gone(M,M.h)?'g':'';
const mineK=M=>M.host===uid()?'h':'g',foeK=M=>M.host===uid()?'g':'h';

// ------------------------------------------------------------------ one match on this device: keeps the record fresh and sends our side
class Net{constructor(M){this.M=M;this.k=mineK(M);this.o=foeK(M);this.my={...M[this.k]};this.stopd=false;this.dirty={};this.sent=0;this.cb=[];this.loop()}
 get foe(){return this.M[this.o]&&this.M[this.o].n?this.M[this.o]:null}
 on(f){this.cb.push(f);return this}
 // reading: quick while a move is awaited, slower while both are busy, and hardly at all on a hidden tab
 async loop(){while(!this.stopd){await new Promise(r=>{this.wake=r;setTimeout(r,document.hidden?9000:this.fast?1500:this.idle?8000:3200)});if(this.stopd)return;
   try{await this.flush();const d=await rd('matches/'+this.M._id);if(!d){this.lost=1;this.emit();continue}this.M=d;this.err=0;this.emit()}catch(e){this.err=(this.err||0)+1;this.emit()}}}
 emit(){for(const f of this.cb)try{f(this)}catch(e){console.warn('online',e)}}
 put(x){Object.assign(this.my,x);Object.assign(this.dirty,x);return this}
 // our side goes out with the next read, or as a "still here" every 25 seconds
 async flush(force){this.hid=document.hidden?this.hid||Date.now():0;const x=this.dirty,ks=Object.keys(x);if(!ks.length&&!force&&this.hid&&Date.now()-this.hid>6e4&&this.M.live&&this.M.guest)return;if(!ks.length&&!force&&(this.my.d||Date.now()-this.sent<25000))return;this.dirty={};this.sent=Date.now();
  try{await fsCommit([upd('matches/'+this.M._id,{[this.k]:Object.fromEntries(ks.map(k=>[k,x[k]]))},ks.map(k=>this.k+'.'+k),[this.k+'.p'])])}catch(e){this.dirty={...x,...this.dirty};throw e}}
 async send(x){this.put(x);for(let i=0;i<4;i++)try{await this.flush();return true}catch(e){if(/PERMISSION|403/.test(String(e.message)))return false;await new Promise(r=>setTimeout(r,700*2**i))}return false}
 stop(){this.stopd=true;if(this.wake)this.wake()}}

// ------------------------------------------------------------------ the match screen (over the page, like every game)
let CUR=null;
function close(){if(!CUR)return;const c=CUR;CUR=null;c.dead=1;if(c.run&&c.run.stop)c.run.stop();const o=$('pgame');if(o)o.remove();document.body.classList.remove('noscroll');
 const N=c.net;if(!N)return;const M=N.M;
 // leaving: an open game is taken down; a live game you were playing is given up; a slow challenge just waits for you
 if(!M.guest){if(!M.to)fsCommit([wDel('matches/'+M._id)]).catch(()=>{});N.stop()}
 else if(!N.my.d&&M.live&&!M.f){N.send({s:-1,d:true}).then(()=>N.stop())}else N.flush().catch(()=>{}).then(()=>N.stop());
 setTimeout(()=>{if(st.view==='online')B.refresh()},300)}
addEventListener('hashchange',()=>{if(CUR)close()});
function shell(g){if($('pgame'))close();const o=document.createElement('div');o.id='pgame';o.className='pgame pgon';
 o.innerHTML=`<div class="pgbar"><b>${E(G[g].n)}</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Leave the game">×</button></div><div class="onbar" id="onbar" hidden></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');const c=CUR={g,el:o};
 o.querySelector('.bfsx').onclick=()=>{const N=c.net;if(N&&N.M.guest&&!N.my.d&&N.M.live&&!c.ask){c.ask=1;toast('Leaving now counts as a loss. Press × again to leave.','bad');setTimeout(()=>c.ask=0,4000);return}close()};return c}
const av=(p,s=58)=>uAv(Object.assign({},p),s);
const face=(n,r,p,x='')=>`<div class="onface"><span class="onav">${p?av(p,64):'<i class="onq">?</i>'}</span><b>${E(n)}</b><small>${r!=null?`Rating ${r}`:'&nbsp;'}</small>${x}</div>`;
const card=(h,cls='')=>{const s=$('pgstage');if(s)s.innerHTML=`<div class="oncard ${cls}">${h}</div>`};

// a side's score as the game itself keeps it (football's three drives are kept as 100 for three touchdowns): against the computer that is the score of the match, and in a fight nobody shows the cards
const tx=(g,a)=>!a||a.s<0?'Left':g==='bx'?'':g==='dr'?String(Math.round((a.s||0)*21/100)):/^\d{1,3}-\d{1,3}$/.test(a.k||'')&&/^(ft|so)$/.test(g)?a.k:String(a.s||0);
// the bar over the game: both names, both scores, the reactions
function bar(c){const el=$('onbar');if(!el||!c.net)return;const N=c.net,f=N.foe;el.hidden=!f;if(!f)return;const a=N.my.s,b=f.s,mx=Math.max(1,a,b);
 const h=`<div class="onp me"><b>${E(N.my.n)}</b><i style="--v:${a/mx}"></i><em>${E(tx(N.M.game,N.my))}</em></div><button type="button" class="onemo" aria-label="Send a reaction">☺</button><div class="onp"><em>${E(tx(N.M.game,f))}</em><i style="--v:${Math.max(0,b)/mx}"></i><b>${E(f.n)}${f.d&&f.s>=0?' ✓':''}</b></div>`;
 if(el._h!==h){const was=el.querySelectorAll('em')[1];const old=was&&was.textContent;el._h=h;const menu=el.querySelector('.onem');el.innerHTML=h;if(menu)el.append(menu);const nu=el.querySelectorAll('em')[1];if(old!=null&&old!==nu.textContent&&nu.animate)nu.animate([{transform:'scale(1.7)',color:'#facc15'},{transform:'scale(1)'}],{duration:500,easing:'ease-out'})
  el.querySelector('.onemo').onclick=e=>{e.stopPropagation();const o=el.querySelector('.onem');if(o){o.remove();return}const m=document.createElement('div');m.className='onem';m.innerHTML=EMO.map((t,i)=>`<button type="button" data-i="${i}">${EMI[i]} ${t}</button>`).join('');m.onclick=x=>{const b=x.target.closest('[data-i]');if(!b)return;x.stopPropagation();m.remove();react(c,+b.dataset.i)};el.append(m)}}
 const fe=f.e||0;if(c.fe==null)c.fe=fe;if(fe>c.fe){c.fe=fe;bubble(EMI[fe%10]+' '+EMO[fe%10],0)}}
function react(c,i){const N=c.net;if(Date.now()-(c.et||0)<2500)return;c.et=Date.now();const n=Math.floor((N.my.e||0)/10)+1;N.put({e:n*10+i});N.flush().catch(()=>{});bubble(EMI[i]+' '+EMO[i],1)}
function bubble(t,mine){const o=$('pgame');if(!o)return;const b=document.createElement('div');b.className='onbub'+(mine?' me':'');b.textContent=t;o.append(b);setTimeout(()=>b.remove(),2600)}

// waiting for somebody to join
function lobby(c,M,kind){c.net=new Net(M);c.net.fast=1;const link=`https://bengasparian.github.io/bfs/#s/play/online/${M._id}`;let t0=Date.now(),n=0;
 card(`<span class="onring"></span><h3>${kind==='quick'?'Looking for a player':kind==='friend'?`Waiting for ${E(c.to||'your friend')}`:'Share this code'}</h3>${kind==='code'?`<div class="oncode" aria-label="Game code">${M._id.split('').map(x=>`<i>${x}</i>`).join('')}</div><div class="onbt"><button type="button" class="btn" id="oncopy">Copy the invite link</button></div>`:''}
  <p id="onmsg">${kind==='quick'?'Anybody who picks Quick Match for this game joins you.':kind==='friend'?'They see the challenge on their Play page. Keep this open: this game needs you both.':'Your friend types it on the Play page, under Online, or opens the link.'}</p><p class="bmut" id="onwt"></p>`,'wait');
 const cp=$('oncopy');if(cp)cp.onclick=()=>{const txt=link;if(navigator.share&&matchMedia('(pointer:coarse)').matches)navigator.share({text:`Play me in ${G[M.game].n} on BFS`,url:txt}).catch(()=>{});else navigator.clipboard.writeText(txt).then(()=>{cp.textContent='Copied'}).catch(()=>{cp.textContent=txt})};
 const tm=setInterval(()=>{if(c.dead||c.on_){clearInterval(tm);return}const s=Math.round((Date.now()-t0)/1000),w=$('onwt');if(w)w.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  if(kind==='quick'&&s===45&&$('onmsg'))$('onmsg').innerHTML='Nobody is waiting right now. Stay a little longer, or close this and send a friend a challenge they can play any time.'},1000);
 c.net.on(async N=>{if(c.dead||c.on_)return;if(N.lost){close();return}
  if(N.M.guest){c.on_=1;clearInterval(tm);meet(c);return}
  // two people can start waiting in the same second: the later one joins the earlier one
  if(kind==='quick'&&++n%4===0&&!c.sw){const o=(await q1('matches','open','EQUAL',M.game,10).catch(()=>[])).filter(x=>x._id!==M._id&&fresh(x)&&(T(x.at)<T(N.M.at)||T(x.at)===T(N.M.at)&&x._id<M._id))[0];if(o&&!c.dead&&!c.on_&&!N.M.guest){c.sw=1;try{await fsCommit([wDel('matches/'+M._id)]);await join(o);const f=await rd('matches/'+o._id);N.stop();c.net=new Net(f);c.net.fast=1;c.on_=1;meet(c)}catch(e){close();toast('That did not work. Try again.','bad')}}}})}
const fresh=x=>x.host!==uid()&&!x.guest&&now()-T(x.h&&x.h.p)<70e3;

// both are here: the names, then the game (or first the part you set up for each other)
async function meet(c){const N=c.net,M=N.M;N.fast=0;const f=N.foe,[a,b]=await Promise.all([who(uid()),f?who(M[N.o==='h'?'host':'guest']):null]);if(c.dead)return;
 card(`<small class="onk">${E(ON[M.game].t)}</small><div class="onvs">${face(N.my.n,N.my.r,a)}<span class="onv">V</span>${f?face(f.n,f.r,b):face('Waiting to join')}</div><p>${E(ON[M.game].d)}</p>`,'vs');
 N.on(()=>bar(c));bar(c);await new Promise(r=>setTimeout(r,2600));if(c.dead)return;if(ON[M.game].set&&!N.my.m)setup(c);else begin(c)}
function setup(c){const N=c.net,g=N.M.game,f=N.foe?N.foe.n:'your opponent';callSheet($('pgstage'),f,async m=>{card('<span class="onring"></span><h3>Sending it</h3>','wait');if(!(await N.send({m}))){toast('That did not send. Check your connection.','bad')}if(!c.dead)begin(c)})}
// the defense's call sheet: two calls for each spot, mixed by the match's seed
const DEFN={c1:['Man','One safety deep'],c2:['Two deep','Zone, hard on long outside throws'],c3:['Three deep','Zone, safe against the bomb'],c4:['Four deep','Gives up the short stuff'],c0:['All-out blitz','No help behind it'],zb:['Zone blitz','Rushes a linebacker']};
const SPOT=[['First down','a'],['Second and short, or third and short','s'],['Long to go','l'],['Near your end zone','r']];
const spotOf=d=>d.yl>=80?3:d.down===1?0:d.dist<=4?1:2;
function callSheet(el,name,ok){const C=[['c3','c1'],['c1','zb'],['c4','c2'],['c1','c0']];const draw=()=>{el.innerHTML=`<div class="oncard set"><small class="onk">Your defense</small><h3>Stop ${E(name)}</h3><p>Two calls for every spot. They will see each of them about half the time, so make the pair hard to read.</p>${SPOT.map(([n],i)=>`<div class="oncall"><b>${n}</b><div>${Object.entries(DEFN).map(([k,[t,d]])=>`<button type="button" data-s="${i}" data-k="${k}" class="${C[i].includes(k)?'on':''}" title="${d}">${t}</button>`).join('')}</div></div>`).join('')}<p class="bmut" id="ondh">Tap a call to use it; it replaces your older pick for that spot.</p><div class="onbt"><button type="button" class="btn" data-x="go">Send the game plan</button></div></div>`};
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k){const L=C[+b.dataset.s];if(!L.includes(b.dataset.k)){L.shift();L.push(b.dataset.k)}draw();const h=$('ondh');if(h)h.textContent=`${DEFN[b.dataset.k][0]}: ${DEFN[b.dataset.k][1].toLowerCase()}.`}else if(b.dataset.x==='go'){el.onclick=null;ok(C.map(x=>x.join(',')).join(';'))}};draw()}
const readCalls=m=>{const L=String(m||'').split(';').map(x=>x.split(',').filter(k=>DEFN[k]));return SPOT.map((_,i)=>L[i]&&L[i].length?L[i]:['c3','c1'])};

// boxing is too quick for a database, so the two devices are joined directly, if both players say yes. That lets each device see the other's
// internet address, so it is asked every time, in plain words. A no, no answer, or a line that can't be made: both fight the same man instead
async function direct(c){const N=c.net,f=N.foe.n;let yes=null;N.fast=1;const their=()=>String(N.foe&&N.foe.k||'')[0];
 card(`<small class="onk">Before the bell</small><h3>Fight ${E(f)} directly?</h3><p>A live fight joins your two devices to each other, with nothing in between to slow it down. That means ${E(f)}'s device can see your internet (IP) address, which can give away roughly where you are, and yours can see theirs.</p><p class="bmut">Say no and you both fight the same computer opponent instead. The better fight wins.</p><div class="onbt"><button type="button" class="btn" id="onyes">Join us up</button><button type="button" class="ghost" id="onno">Same opponent instead</button></div>`,'set');
 await new Promise(r=>{const t0=Date.now(),t=setInterval(()=>{if(c.dead||their()==='n'||Date.now()-t0>40000){clearInterval(t);r()}},300);$('onyes').onclick=()=>{yes=true;clearInterval(t);r()};$('onno').onclick=()=>{yes=false;clearInterval(t);r()}});if(c.dead)return null;
 N.put({k:yes?'y':'n'});N.wake();if(!yes){N.fast=0;return null}
 card(`<span class="onring"></span><h3>Joining you and ${E(f)}</h3><p>This takes a few seconds.</p>`,'wait');const t0=Date.now();while(!c.dead&&!their()&&Date.now()-t0<45000)await new Promise(r=>setTimeout(r,200));
 let L=null;if(!c.dead&&their()==='y')try{const m=await import('./web3d/link.js');L=await m.link({host:N.k==='h',put:t=>{N.put({m:t});N.wake()},get:()=>N.foe&&N.foe.m,dead:()=>c.dead})}catch(e){console.warn('online link',e)}
 // both have to have it, or neither: a last word each way
 if(!c.dead){N.put({k:L?'yl':'yx',m:''});N.wake();const t1=Date.now();while(!c.dead&&String(N.foe&&N.foe.k||'').length<2&&their()==='y'&&Date.now()-t1<30000)await new Promise(r=>setTimeout(r,200));if(L&&N.foe.k!=='yl'){L.close();L=null}}
 N.fast=0;if(!L&&!c.dead){card(`<h3>Same opponent for both of you</h3><p>${their()==='n'?`${E(f)} would rather not be joined directly.`:'Your two devices could not reach each other.'} You both fight the same man. The better fight wins.</p>`,'wait');await new Promise(r=>setTimeout(r,2400))}return L}
async function begin(c){const N=c.net,g=N.M.game,o=ON[g];
 // a duel waits for the other half of the setup
 if(o.set&&!(N.foe&&N.foe.m)){if(!N.M.live){late(c,N.foe?`${N.foe.n} has not sent theirs yet.`:'Nobody has taken it yet.');return}
  N.fast=1;card(`<span class="onring"></span><h3>${E(N.foe?N.foe.n:'They')} is drawing up the defense</h3><p>This starts by itself.</p>`,'wait');
  await new Promise(r=>{const f=()=>{if(c.dead||N.foe&&(N.foe.m||N.foe.d||gone(N.M,N.foe)))r()};N.on(f);f()});if(c.dead)return;N.fast=0;if(!N.foe.m){N.put({s:0,d:true});await N.flush().catch(()=>{});wait(c);return}}
 let lk=null;if(g==='bx'){lk=await direct(c);if(c.dead){if(lk)lk.close();return}}
 for(const s of ['3','2','1']){card(`<div class="oncount">${s}</div>`,'cnt');await new Promise(r=>setTimeout(r,620));if(c.dead)return}
 const on={seed:N.M.seed,live(v,t){v=Math.max(0,Math.min(200,Math.round(v)));if((v!==N.my.s||t&&t!==N.my.k)&&!N.my.d){N.put(t?{s:v,k:t}:{s:v});bar(c)}},finish(sc,line,t){end(c,sc,line,t)}};
 if(g==='bx'){on.name=N.foe.n;on.link=lk;on.host=N.k==='h'}
 if(g==='dr'){const L=readCalls(N.foe.m);on.defence=(d,r)=>{const x=L[spotOf(d)];return x[Math.floor(r()*x.length)]}}
 if(g==='bb'){const now=(k,n)=>{const s=String(N.foe&&N.foe[k]||''),i=s.indexOf('|');return i>0&&+s.slice(0,i)===n?s.slice(i+1):null};N.fast=1;on.ball={name:N.foe.n,me:N.my.n,host:N.k==='h',send(n,v){N.put({m:n+'|'+v});N.wake()},answer(n,v){N.put({k:n+'|'+v});N.wake()},got:n=>now('m',n),reply:n=>now('k',n),left:()=>!!(N.foe&&(N.foe.s<0||gone(N.M,N.foe)))}}
 if(g==='pk'){const S=[],A=[],get=(k,i)=>{const L=String(N.foe&&N.foe[k]||'').split(';').filter(Boolean);return L[i]||null};
  on.duel={name:N.foe.n,shoot(i,v){S[i]=v;N.put({m:S.join(';')});N.fast=1;N.wake()},answer(i,v){A[i]=v;N.put({k:A.join(';')});N.fast=1;N.wake()},mine:i=>S[i],shot:i=>get('m',i),reply:i=>get('k',i),left:()=>!!(N.foe&&(N.foe.s<0||gone(N.M,N.foe)))}}
 const hud=t=>{const h=$('pghud');if(h)h.innerHTML=t};$('pgstage').innerHTML='';$('pgstage').onclick=null;
 if(g==='tr')c.run=P.trivia($('pgstage'),(s,l)=>end(c,s,l),hud,on);else c.run=window.BFS3D(MOD[g],$('pgstage'),()=>{},hud,{k:'online',on})}
async function end(c,sc,line,t){const N=c.net;c.line=line;c.run=null;sc=Math.max(0,Math.min(200,Math.round(sc)));card('<span class="onring"></span><h3>Sending your score</h3>','wait');N.fast=1;
 if(!(await N.send({s:sc,d:true,...(t?{k:t}:{})})))toast('Your score did not send. Check your connection.','bad');if(!c.dead)wait(c)}
// a slow challenge: your part is done, theirs comes later
function late(c,why){card(`<h3>${c.net.my.d?(tx(c.net.M.game,c.net.my)?`You: ${E(tx(c.net.M.game,c.net.my))}`:'Your half is done'):'Your half is in'}</h3><p>${E(why)} They have 48 hours. The result shows up under Your games on the Online page.</p><div class="onbt"><button type="button" class="btn" id="onok">Done</button></div>`,'wait');$('onok').onclick=close}
function wait(c){const N=c.net;const step=async()=>{if(c.dead||c.over)return;const M=N.M;
  if(M.f||winner(M)){c.over=1;const R=M.f?M:await settle(M);if(!c.dead)final(c,R);return}
  if(!M.live){if(!c.lt){c.lt=1;late(c,N.foe?`${N.foe.n} has not played yet.`:'Nobody has taken it yet.')}return}
  if(!c.wt){c.wt=1;card(`<span class="onring"></span><h3>${tx(N.M.game,N.my)?`You: ${E(tx(N.M.game,N.my))}`:'You are done'}</h3><p>${E(c.line||'')}</p><p>${E(N.foe?N.foe.n:'They')} ${N.foe&&N.foe.s>N.my.s?'is ahead and':'is'} still playing.</p>`,'wait')}};N.on(step);step()}
async function final(c,M){const N=c.net,k=N.k,o=N.o,w=M.w||winner(M),won=w===k,tie=w==='t',a=M[k],b=M[o],mv=M.move!=null?M.move:null;N.idle=1;N.fast=0;
 const [x,y]=await Promise.all([who(uid()),who(M[o==='h'?'host':'guest'])]);if(c.dead)return;const r=await record(true).catch(()=>null),fr=O.fr.some(f=>f.ok&&f.members.includes(y.uid));if(c.dead)return;const d=r?r.r-a.r:mv;
 card(`<div class="onres ${tie?'tie':won?'won':'lost'}">${tie?'Tie game':won?'You win':'You lose'}</div><div class="onvs">${face(a.n,null,x,`<em>${E(tx(M.game,a))}</em>`)}<span class="onv">–</span>${face(b.n,null,y,`<em>${b.d?E(tx(M.game,b)):'Left'}</em>`)}</div>
  ${r?`<div class="onrt"><small>Online rating</small><b id="onrn">${a.r}</b><span class="${d>0?'up':d<0?'dn':''}">${d>0?'+':''}${d}</span></div>`:''}<p>${E(c.line||'')}</p>
  <div class="onbt"><button type="button" class="btn" id="onagain">Quick Match again</button>${fr?`<button type="button" class="ghost" id="onre">Challenge ${E(b.n)}</button>`:`<button type="button" class="ghost" id="onadd">Add ${E(b.n)} as a friend</button>`}<button type="button" class="ghost" id="onok">Done</button></div>`,'fini');
 const n=$('onrn');if(n&&d){const t0=performance.now();const tick=t=>{const u=Math.min(1,(t-t0)/900);if(!n.isConnected)return;n.textContent=Math.round(a.r+d*(1-(1-u)**3));if(u<1)requestAnimationFrame(tick)};requestAnimationFrame(tick)}
 if(won&&P.celebrate)P.celebrate();const g=M.game;$('onok').onclick=close;$('onagain').onclick=()=>{close();quick(g)};if($('onre'))$('onre').onclick=()=>{close();challenge(g,y.uid,b.n)};
 if($('onadd'))$('onadd').onclick=async e=>{const bt=e.currentTarget;bt.disabled=true;bt.textContent=await ask(y.uid)}}

// ------------------------------------------------------------------ starting a game
async function guard(){if(!MEMBERS()||!uid()){openAcc();return false}if(!me()){openAcc();toast('Pick a username first.');return false}if(!(await live())){toast('Online play is not switched on yet.','bad');return false}return true}
const fail=e=>{console.warn('online',e);const m=String(e&&e.message||e);if(CUR)close();toast(/NET/.test(m)?'No connection. Try again in a moment.':/PERMISSION|403/.test(m)?'That game is no longer open.':'That did not work. Try again.','bad')};
async function quick(g){if(!(await guard()))return;if(g==='any'){const L=(await rq({from:[{collectionId:'matches'}],where:{fieldFilter:{field:{fieldPath:'open'},op:'GREATER_THAN',value:val('')}},limit:20}).catch(()=>[])).filter(fresh);g=L.length?L[0].game:LS('bfs_ong')||'pk'}
 LS('bfs_ong',g);const c=shell(g);card('<span class="onring"></span><h3>Looking for a player</h3>','wait');
 try{const r=await record(true),L=(await q1('matches','open','EQUAL',g,15)),ok=L.filter(fresh).sort((a,b)=>Math.abs(a.h.r-r.r)-Math.abs(b.h.r-r.r));
  L.filter(x=>now()-T(x.h&&x.h.p)>11*6e4).slice(0,5).forEach(x=>fsCommit([wDel('matches/'+x._id)]).catch(()=>{}));       // games whose host left long ago
  for(const x of ok){try{await join(x);const M=await rd('matches/'+x._id);if(c.dead)return;c.net=new Net(M);meet(c);return}catch(e){}}
  if(c.dead)return;const id=await create(g,{open:true}),M=await rd('matches/'+id);if(c.dead){fsCommit([wDel('matches/'+id)]).catch(()=>{});return}lobby(c,M,'quick')}catch(e){fail(e)}}
async function withCode(g){if(!(await guard()))return;const c=shell(g);card('<span class="onring"></span>','wait');try{const M=await rd('matches/'+await create(g,{live:true}));if(!c.dead)lobby(c,M,'code')}catch(e){fail(e)}}
async function challenge(g,to,name){if(!(await guard()))return;const c=shell(g);c.to=name;card('<span class="onring"></span>','wait');
 try{const lv=ON[g].kind==='live',M=await rd('matches/'+await create(g,{to,live:lv}));if(c.dead)return;if(lv){lobby(c,M,'friend');return}c.net=new Net(M);c.on_=1;c.net.on(()=>bar(c));if(ON[g].set){callSheet($('pgstage'),name,async m=>{await c.net.send({m});late(c,`${name} gets the challenge now.`)})}else begin(c)}catch(e){fail(e)}}
async function enter(id){if(!(await guard()))return;id=String(id||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(id.length!==6){toast('A game code has six letters and numbers.','bad');return}
 try{let M=await rd('matches/'+id);if(!M){toast('No game with that code. It may have been taken down.','bad');return}const mine=(M.pl||[]).includes(uid())&&(M.host===uid()||M.guest===uid());
  if(M.guest&&!mine){toast('That game already has two players.','bad');return}if(M.host===uid()&&!M.guest&&M.live){toast('That is your own game. Send the code to a friend.','bad');return}
  if(M.live&&!M.guest&&now()-T(M.h.p)>70e3){toast(`${M.h.n} is not waiting any more.`,'bad');return}
  const c=shell(M.game);card('<span class="onring"></span>','wait');if(!mine){await join(M);M=await rd('matches/'+id)}if(c.dead)return;c.net=new Net(M);c.on_=1;const my=M[mineK(M)];if(M.f||my.d){c.net.on(()=>bar(c));bar(c);wait(c)}else meet(c)}catch(e){fail(e)}}

// ------------------------------------------------------------------ friends
async function ask(u){try{const f=await rd('friends/'+pairId(uid(),u)).catch(()=>null);if(f){if(f.ok)return 'Already friends';if(f.from!==uid()){await answer(f._id,true);return 'You are friends now'}return 'Request sent'}
  await fsCommit([mk('friends/'+pairId(uid(),u),{members:[uid(),u].sort(),from:uid(),ok:false,no:false},['at'])]);O.t=0;return 'Request sent'}catch(e){return /PERMISSION|403/.test(String(e.message))?'Verify your email first':'Did not send'}}
const answer=(id,ok)=>fsCommit([upd('friends/'+id,{ok,no:!ok},['ok','no'])]);
async function add(name){if(!(await guard()))return;name=String(name||'').trim().replace(/^@/,'').toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(name)){toast('Type a username.','bad');return}const p=await fsGet('usernames/'+name).catch(()=>null);if(!p||!p.uid){toast('No member with that username.','bad');return}if(p.uid===uid()){toast('That is you.');return}const r=await ask(p.uid);toast(E(r),/friends|sent/i.test(r)?'good':'bad');O.t=0;B.refresh()}

// ------------------------------------------------------------------ the Online page
async function load(force){if(!force&&Date.now()-O.t<8000)return;O.t=Date.now();
 const [r,f,m,o]=await Promise.all([record(),q1('friends','members','ARRAY_CONTAINS',uid(),100).catch(()=>[]),q1('matches','pl','ARRAY_CONTAINS',uid(),60).catch(()=>[]),rq({from:[{collectionId:'matches'}],where:{fieldFilter:{field:{fieldPath:'open'},op:'GREATER_THAN',value:val('')}},limit:20}).catch(()=>[])]);
 O.fr=f;O.open=o.filter(fresh);O.mt=m.sort((a,b)=>T(b.st)-T(a.st));
 // anything decided while you were away gets its result now; old finished games are cleared
 for(const x of O.mt)if(!x.f&&winner(x))settle(x).then(()=>{O.t=0});
 const old=O.mt.filter(x=>x.f&&now()-T(x.st)>14*864e5||!x.f&&x.host===uid()&&!x.guest&&now()-T(x.at)>72*36e5);if(old.length)fsCommit(old.slice(0,20).map(x=>wDel('matches/'+x._id))).catch(()=>{});
 return r}
const topR=()=>fsQuery('',{from:[{collectionId:'online'}],orderBy:[{field:{fieldPath:'r'},direction:'DESCENDING'}],limit:60}).then(L=>L.filter(x=>x.w+x.l+x.t>0).slice(0,25)).catch(()=>[]);
const rw=x=>`${x.w}-${x.l}${x.t?`-${x.t}`:''}`;
const RANK=[[1500,'Hall of Famer'],[1350,'MVP'],[1200,'All-Star'],[1080,'Pro'],[950,'Starter'],[0,'Rookie']],rank=r=>RANK.find(x=>r>=x[0]);
const nm=u=>{const p=prof.get(u);return p&&p.username||'member'};
B.render.online=async()=>{const hash=/^[A-Za-z0-9]{6}$/.test(st.arg||'')?st.arg:'';
 const games=`<div class="ongl">${Object.entries(ON).map(([k,o])=>`<div class="ong" style="--i:${Object.keys(ON).indexOf(k)}"><span class="oni">${ico(k)}</span><div><b>${E(G[k].n)}</b><small>${E(o.t)}</small><p>${E(o.d)}</p></div><div class="ongb"><button type="button" class="btn" data-onq="${k}">Quick Match</button><button type="button" class="ghost" data-onc="${k}">Get a code</button></div></div>`).join('')}</div>`;
 if(!MEMBERS()||!uid()||!me())return `<section class="onhero"><h3>Play somebody real</h3><p>Pitch to a friend and hit what they throw back, go one on one from the penalty spot, draw up the defense they have to beat, or box them. Wins move your online rating.</p>${MEMBERS()?'<button type="button" class="btn" onclick="openAcc()">Sign in or join to play</button>':'<p class="bmut">Online play needs BFS accounts, which are not set up on this copy of the site.</p>'}</section>${games.replace(/<div class="ongb">.*?<\/div>/g,'')}`;
 if(!(await live()))return `<section class="onhero"><h3>Online play is almost here</h3><p>${typeof isAdmin==='function'&&isAdmin()?'It opens the moment the new database rules are published: Firebase console, Firestore Database, Rules, paste <code>firestore.rules</code> from the repository, Publish.':'It is being switched on. Every game plays on your own until then.'}</p><a class="btn" href="#s/play/games">All games</a></section>${games.replace(/<div class="ongb">.*?<\/div>/g,'')}`;
 await load().catch(()=>{});const top=await topR();const r=O.rec||{r:1000,w:0,l:0,t:0};await Promise.all([...new Set(O.fr.flatMap(f=>f.members).concat(O.mt.flatMap(m=>m.pl)))].filter(u=>u&&u!==uid()).slice(0,60).map(who));
 if(hash){st.arg='';setTimeout(()=>enter(hash),50)}
 const k=rank(r.r),nx=RANK[RANK.indexOf(k)-1],pos=top.findIndex(x=>x._id===uid()),fr=O.fr.filter(f=>f.ok),inn=O.fr.filter(f=>!f.ok&&!f.no&&f.from!==uid()),out=O.fr.filter(f=>!f.ok&&f.from===uid()),oth=f=>f.members.find(u=>u!==uid());
 const act=O.mt.filter(m=>!m.f),done=O.mt.filter(m=>m.f).slice(0,8),ago=t=>{const s=(now()-t)/1000;return s<90?'just now':s<5400?Math.round(s/60)+' min ago':s<129600?Math.round(s/3600)+' h ago':(d=>d+(d===1?' day ago':' days ago'))(Math.round(s/86400))};
 const row=m=>{const k_=mineK(m),o=foeK(m),a=m[k_],b=m[o]||{},u=m.pl.find(x=>x!==uid()),n=b.n||(u?nm(u):'Open'),to=m.to===uid()&&!m.guest,left=Math.max(0,48-(now()-T(m.st))/36e5);
  if(m.f){const w=m.w==='t'?'T':m.w===k_?'W':'L';return `<li><i class="onw ${w}">${w}</i><span class="oni s">${ico(m.game)}</span><div><b>${E(n)}</b><small>${E(G[m.game].n)} · ${ago(T(m.st))}</small></div><em>${m.game==='bx'?'':/^(ft|so|dr)$/.test(m.game)?`${E(tx(m.game,a))} / ${E(tx(m.game,b))}`:`${Math.max(0,a.s)}–${b.s<0?'left':b.s}`}</em></li>`}
  if(to&&m.live&&now()-T(m.h.p)>70e3)return '';
  const st_=to?'wants to play you':a.d?`${tx(m.game,a)?`You: ${E(tx(m.game,a))}. `:''}Waiting for them`:ON[m.game].set&&!(b.m)?'Waiting for their half':'Your turn',go=to||m.guest&&!a.d&&(!ON[m.game].set||b.m||!a.m);
  return `<li class="${go?'hot':''}"><span class="oni s">${ico(m.game)}</span><div><b>${E(n)}</b><small>${E(G[m.game].n)} · ${st_}${!m.live&&m.guest?` · ${Math.ceil(left)} h left`:''}</small></div>${go?`<button type="button" class="btn" data-one="${m._id}">${to?'Accept':'Play'}</button>`:''}${to?`<button type="button" class="ghost" data-onx="${m._id}">No thanks</button>`:!m.guest&&m.host===uid()?`<button type="button" class="ghost" data-onx="${m._id}">Cancel</button>`:''}</li>`};
 const actH=act.map(row).join('');
 return `<section class="onme"><div class="onmr"><span class="onav">${av(Object.assign({uid:uid()},PROF.me),60)}</span><div><small>${E(k[1])}</small><b data-cnt>${r.r}</b><span>${rw(r)}${pos>=0?` · No. ${pos+1} of all members`:''}</span></div></div><div class="onmp"><i style="width:${nx?Math.max(3,Math.min(100,(r.r-Math.max(k[0],800))/(nx[0]-Math.max(k[0],800))*100)):100}%"></i><small>${nx?`${nx[0]-r.r} to ${nx[1]}`:'Top rank'}</small></div><div class="onbt"><button type="button" class="btn" data-onq="any">Quick Match, any game</button><form id="oncf"><input id="oncode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Game code" aria-label="Game code"><button class="ghost">Join</button></form></div></section>
 ${O.open.length?`<section class="psec"><div class="bsech"><h3>Waiting right now</h3></div><ul class="onl">${O.open.map(m=>`<li class="hot"><span class="oni s">${ico(m.game)}</span><div><b>${E(m.h.n)}</b><small>${E(G[m.game].n)} · rating ${m.h.r}</small></div><button type="button" class="btn" data-one="${m._id}">Play</button></li>`).join('')}</ul></section>`:''}
 ${actH?`<section class="psec"><div class="bsech"><h3>Your games</h3></div><ul class="onl">${actH}</ul></section>`:''}
 <div class="oncols"><section class="psec"><div class="bsech"><h3>Games</h3></div>${games}</section>
 <div><section class="psec"><div class="bsech"><h3>Friends</h3><span class="bmut">${fr.length||''}</span></div><form id="onaf" class="onaf"><input id="onan" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Add by username" aria-label="Add a friend by username"><button class="btn">Add</button></form>
 <ul class="onl">${inn.map(f=>`<li class="hot"><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b>${E(nm(oth(f)))}</b><small>wants to be friends</small></div><button type="button" class="btn" data-ony="${f._id}">Accept</button><button type="button" class="ghost" data-onn="${f._id}">No</button></li>`).join('')}
 ${fr.map(f=>`<li><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b><a href="#u/${E(nm(oth(f)))}">${E(nm(oth(f)))}</a></b></div><button type="button" class="btn" data-onch="${oth(f)}">Challenge</button><button type="button" class="ghost onrm" data-onrm="${f._id}" aria-label="Remove ${E(nm(oth(f)))}">×</button></li>`).join('')}
 ${out.map(f=>`<li class="dim"><span class="onav s">${av(prof.get(oth(f)),34)}</span><div><b>${E(nm(oth(f)))}</b><small>Request sent</small></div>${f.no?'':`<button type="button" class="ghost" data-onrm="${f._id}">Take back</button>`}</li>`).join('')}${O.fr.length?'':'<li class="bmut">No friends here yet. Add one by username, or after any online game.</li>'}</ul></section>
 <section class="psec"><div class="bsech"><h3>Online ranking</h3></div><ol class="lbx onlb">${top.map((x,i)=>`<li class="${x._id===uid()?'me':''}"><i>${i+1}</i><a href="#u/${E(x.n)}">${E(x.n)}</a><small>${rw(x)}</small><b>${x.r}</b></li>`).join('')||'<li class="bmut">Nobody has finished an online game yet. The top spot is open.</li>'}</ol><p class="bmut">Everybody starts at 1000. A win over a higher rating moves you more (the Elo formula chess uses, up to 32 a game).</p></section>
 ${done.length?`<section class="psec"><div class="bsech"><h3>Last results</h3></div><ul class="onl">${done.map(row).join('')}</ul></section>`:''}</div></div>`};
// picking the game for a challenge
function pickGame(u){const o=document.createElement('div');o.className='onpick';o.innerHTML=`<div class="onpb" role="dialog" aria-modal="true" aria-label="Choose a game"><h3>Challenge ${E(nm(u))}</h3>${Object.entries(ON).map(([k,x])=>`<button type="button" data-g="${k}"><span class="oni s">${ico(k)}</span><b>${E(G[k].n)}</b><small>${x.kind==='live'?'Both of you now':'Any time in 48 hours'}</small></button>`).join('')}<button type="button" class="ghost" data-g="">Cancel</button></div>`;
 const off=()=>{o.remove();removeEventListener('keydown',esc_)},esc_=e=>{if(e.key==='Escape')off()};addEventListener('keydown',esc_);o.onclick=e=>{const b=e.target.closest('[data-g]');if(!b&&e.target!==o)return;off();if(b&&b.dataset.g)challenge(b.dataset.g,u,nm(u))};document.body.append(o);o.querySelector('button').focus()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-onq],[data-onc],[data-one],[data-onx],[data-ony],[data-onn],[data-onrm],[data-onch]');if(!b)return;const d=b.dataset;
 if(d.onq)return quick(d.onq);if(d.onc)return withCode(d.onc);if(d.one)return enter(d.one);if(d.onch)return pickGame(d.onch);
 b.disabled=true;try{if(d.onx)await fsCommit([wDel('matches/'+d.onx)]);else if(d.ony){await answer(d.ony,true);toast('You are friends now.','good')}else if(d.onn)await answer(d.onn,false);else if(d.onrm){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Remove?';b.disabled=false;return}await fsCommit([wDel('friends/'+d.onrm)])}}catch(x){toast('That did not go through. Try again.','bad')}O.t=0;B.refresh()});
document.addEventListener('submit',e=>{if(e.target.id==='oncf'){e.preventDefault();enter($('oncode').value)}else if(e.target.id==='onaf'){e.preventDefault();add($('onan').value)}});

// a challenge or a friend request while you are elsewhere on the site: looked for once in a while, only when signed in and looking
const seen=new Set(LS('bfs_onseen')||[]);
async function ping(){if(document.hidden||!ready()||CUR||!(await live()))return;const [m,f]=await Promise.all([q1('matches','to','EQUAL',uid(),10),q1('friends','members','ARRAY_CONTAINS',uid(),100)]).catch(()=>[[],[]]);
 const C=m.filter(x=>!x.guest&&(!x.live||now()-T(x.h.p)<70e3)),R=f.filter(x=>!x.ok&&!x.no&&x.from!==uid()),n=C.length+R.length;badge(n);
 for(const x of C)if(!seen.has(x._id)){seen.add(x._id);toast(`<b>${E(x.h.n)}</b> challenges you in ${E(G[x.game].n)}. <a href="#s/play/online">See it</a>`)}
 for(const x of R)if(!seen.has(x._id)){seen.add(x._id);toast('<b>New friend request.</b> <a href="#s/play/online">See it</a>')}LS('bfs_onseen',[...seen].slice(-60));if(st.view==='online'&&!$('pgame')){O.t=0}}
function badge(n){document.querySelectorAll('a[href="#s/play/online"],a[href="#s/play/games"],a[data-sport="play"]').forEach(a=>{let b=a.querySelector('.onbdg');if(!n){if(b)b.remove();return}if(!b){b=document.createElement('span');b.className='onbdg';a.append(b)}b.textContent=n})}
setTimeout(ping,6000);setInterval(ping,90000);
// the page refreshes itself while you look at it (somebody new waiting, a friend's answer)
setInterval(()=>{if(st.view==='online'&&!CUR&&!document.hidden&&O.live&&ready()&&!(document.activeElement&&document.activeElement.tagName==='INPUT')&&!document.querySelector('.onpick'))B.refresh()},20000);
addEventListener('hashchange',()=>{if(st.view==='online'&&st.arg)B.refresh()});
// signing in or out changes this page
let lastU=ready();setInterval(()=>{const u=ready();if(u!==lastU){lastU=u;O.rec=null;O.t=0;if(st.view==='online'&&!CUR)B.refresh();if(u)ping()}},1500);
if(st.view==='online'&&document.body.dataset.tab==='hub')B.refresh();      // the page was opened before this file was here
window.BFSONLINE={quick,withCode,enter,challenge,games:ON,O,cur:()=>CUR,
 // account deletion: friendships, open and finished games, the rating
 async wipe(u){const L=await q1('friends','members','ARRAY_CONTAINS',u,300).catch(()=>[]),M=await q1('matches','pl','ARRAY_CONTAINS',u,300).catch(()=>[]);return [L.map(x=>wDel('friends/'+x._id)),[wDel('online/'+u),...M.map(x=>wDel('matches/'+x._id))]].filter(x=>x.length)}};
})();
