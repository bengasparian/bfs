// A direct line between two players' devices (a WebRTC data channel), for the one game that is too quick for a database: boxing. Both have
// agreed to it first (web/bfs_online.js asks), because a direct line means each device learns the other's internet address. The two addresses
// are swapped through the match's own record, locked with a key only these two devices can work out (ECDH, then AES-GCM), and wiped once the
// line is open. The only outside help is a STUN server, which tells a device what its own address looks like from outside.
//   const L=await link({host,put:text=>...,get:()=>their text,dead:()=>bool}); L is null if no line could be made in time.
//   L.send(obj) arrives, in order; L.fast(array) may be lost (positions, 30 a second); L.on=f gets both; L.quiet() seconds since we heard from them
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))),un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),wait=ms=>new Promise(r=>setTimeout(r,ms));
const ICE=[{urls:'stun:stun.l.google.com:19302'}];
// only what matters of a description: who I am, my key's fingerprint, where to find me
const pack=s=>{const g=r=>(s.match(r)||[])[1]||'',c=[...s.matchAll(/a=candidate:\S+ 1 (udp|UDP) (\d+) (\S+) (\d+) typ (\w+)/g)].map(m=>[+m[2],m[3],+m[4],m[5]]).filter(c=>c[1].length<64).slice(0,8);return JSON.stringify({u:g(/a=ice-ufrag:(\S+)/),p:g(/a=ice-pwd:(\S+)/),f:g(/a=fingerprint:sha-256 (\S+)/i).replace(/:/g,''),c})};
const TOK=/^[A-Za-z0-9+/=_-]{1,256}$/;
const unpack=(t,offer)=>{const d=JSON.parse(t);if(!TOK.test(d.u)||!TOK.test(d.p)||!/^[0-9A-Fa-f]{64}$/.test(d.f)||!Array.isArray(d.c))throw Error('bad description');
 const c=d.c.slice(0,8).filter(c=>Number.isInteger(c[0])&&/^[0-9A-Za-z.:-]{3,64}$/.test(c[1])&&c[2]>0&&c[2]<65536&&/^(host|srflx|prflx|relay)$/.test(c[3])).map((c,i)=>`a=candidate:${i+1} 1 udp ${c[0]} ${c[1]} ${c[2]} typ ${c[3]}${c[3]==='host'?'':' raddr 0.0.0.0 rport 0'}`);
 return ['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','c=IN IP4 0.0.0.0',`a=ice-ufrag:${d.u}`,`a=ice-pwd:${d.p}`,`a=fingerprint:sha-256 ${d.f.toUpperCase().match(/../g).join(':')}`,`a=setup:${offer?'actpass':'active'}`,'a=mid:0','a=sctp-port:5000','a=max-message-size:262144',...c,'a=end-of-candidates',''].join('\r\n')};
export async function link({host,put,get,dead=()=>false,secs=26}){if(!window.RTCPeerConnection||!(window.crypto&&crypto.subtle))return null;const end=Date.now()+secs*1000,over=()=>dead()||Date.now()>end;let pc=null;
 const part=k=>{for(const x of String(get()||'').split('|'))if(x.startsWith(k+':'))return x.slice(2);return null},until=async k=>{while(!over()){const v=part(k);if(v)return v;await wait(250)}return null};
 try{const me=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']),mine='K:'+b64(await crypto.subtle.exportKey('raw',me.publicKey));put(mine);
  const his=await until('K');if(!his)return null;const key=await crypto.subtle.deriveKey({name:'ECDH',public:await crypto.subtle.importKey('raw',un64(his),{name:'ECDH',namedCurve:'P-256'},false,[])},me.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const lock=async t=>{const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(t)))},open=async t=>{const [iv,c]=t.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(iv)},key,un64(c)))};
  pc=new RTCPeerConnection({iceServers:ICE,bundlePolicy:'max-bundle'});const a=pc.createDataChannel('a',{negotiated:true,id:1}),b=pc.createDataChannel('b',{negotiated:true,id:2,ordered:false,maxRetransmits:0});
  const gathered=()=>new Promise(r=>{if(pc.iceGatheringState==='complete')return r();const t=setTimeout(r,2600);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);r()}})});
  if(host){await pc.setLocalDescription(await pc.createOffer());await gathered();put(mine+'|O:'+await lock(pack(pc.localDescription.sdp)));const w=await until('A');if(!w){pc.close();put('');return null}await pc.setRemoteDescription({type:'answer',sdp:unpack(await open(w),false)})}
  else{const o=await until('O');if(!o){pc.close();put('');return null}await pc.setRemoteDescription({type:'offer',sdp:unpack(await open(o),true)});await pc.setLocalDescription(await pc.createAnswer());await gathered();put(mine+'|A:'+await lock(pack(pc.localDescription.sdp)))}
  while(!(a.readyState==='open'&&b.readyState==='open')){if(over()||pc.connectionState==='failed'){pc.close();put('');return null}await wait(60)}
  put('');let heard=Date.now(),shut=false;const L={on:null,rtt:.06,quiet:()=>(Date.now()-heard)/1000,get closed(){return shut||a.readyState!=='open'},send(o){if(a.readyState==='open')a.send(JSON.stringify(o))},fast(o){if(b.readyState==='open'&&b.bufferedAmount<20000)b.send(JSON.stringify(o))},close(){shut=true;clearInterval(pt);try{pc.close()}catch(e){}}};
  const got=e=>{heard=Date.now();if(typeof e.data!=='string'||e.data.length>4000)return;let m;try{m=JSON.parse(e.data)}catch(x){return}if(m&&m.e==='ping'){L.fast({e:'pong',t:m.t});return}if(m&&m.e==='pong'){const r=(performance.now()-m.t)/1000;if(r>0&&r<3)L.rtt+=(r-L.rtt)*.25;return}if(L.on)try{L.on(m)}catch(x){console.warn('online link',x)}};
  a.onmessage=b.onmessage=got;a.onclose=()=>{shut=true};const pt=setInterval(()=>L.fast({e:'ping',t:performance.now()}),700);return L}
 catch(e){console.warn('link',e&&e.message);if(pc)pc.close();put('');return null}}
