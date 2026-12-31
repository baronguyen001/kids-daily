(function(global){
'use strict';
const excluded=k=>k==='kd.pw'||k==='kd:last-tab'||k.startsWith('kd.fold.')||/^kd:.*:pending$/.test(k)||k==='sp.pending'||/file|audio|video/i.test(k)||k.startsWith('kd.key.');
const known=new Set();
// Nhật ký dùng web: chỉ giữ 14 ngày trên máy chủ, bản đầy đủ nằm ở CSV (nhat_ky_dung.py).
const nhatKy=k=>{const m=/^nk:[ds]:(?:tung|bach|bome):(\d{4}-\d\d-\d\d):\w+$/.exec(k);return !!m&&m[1]>=new Date(Date.now()+252e5-14*864e5).toISOString().slice(0,10)};
function allowed(k){return !excluded(k)&&(nhatKy(k)||known.has(k)||/^kd:bach:tu:(vi|en):[0-9a-f]+$/.test(k)||/^gt:(?:lim|add|used|xin|not|mo|som|nhan):(?:tung|bach):\d{4}-\d\d-\d\d(?::\w+)?$/.test(k)||/^gt:(?:nh|hh|xv):(?:tung|bach):\d{4}-\d\d-\d\d(?::\w+)?$/.test(k)||/^gt:(?:s|tim|ghim):(?:tung|bach):[\w-]{11}$/.test(k)||/^gt:bai:[\w-]{11}:[1-5]$/.test(k)||/^gt:an:[vk]:[\w-]{11,24}$/.test(k)||/^kd:\d{4}-\d\d-\d\d:(?:henry:|ben:|stars:|cv:|cs:|diem:|tuan:|in:|day:|ghi_chu$|sao:)/.test(k)||/^kd:ct:[a-z0-9-]+:dk$/.test(k)||/^sai:[A-Z0-9-]{4,8}:\d{1,2}$/.test(k)||/^ans:\d{4}-\d\d-\d\d:logic$/.test(k)||k==='pv.asked'||k==='sp.practice'||k==='sp.cards'||k==='sp.hint'||k==='sp.pet'||k==='sp.team'||k==='sp.sent'||/^sp\.seen\.[\w-]+$/.test(k));}
function mergeState(local,remote){const out=Object.create(null);for(const source of [local,remote])for(const [k,v] of Object.entries(source||{})){if(allowed(k)&&Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&Number.isFinite(v[1])&&v[1]>=0&&(!out[k]||v[1]>out[k][1]||(v[1]===out[k][1]&&v[0]>out[k][0])))out[k]=[v[0],v[1]];}if(local?.['pv.asked']&&remote?.['pv.asked']){try{const entries=[local['pv.asked'],remote['pv.asked']].sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));const ids=entries.flatMap(x=>JSON.parse(x[0]));if(ids.every(x=>typeof x==='string'))out['pv.asked']=[JSON.stringify([...new Set(ids.reverse())].reverse().slice(-600)),Math.max(...entries.map(x=>x[1]))];}catch{}}return out;}
if(typeof module!=='undefined')module.exports={mergeState,allowed};
if(!global.document)return;
let state={},busy=0,timer,applying=false,started=false;
const storage=global.localStorage, native=Storage.prototype.setItem;
function persist(){native.call(storage,'kd.sync.state',JSON.stringify(state));}
function capture(){for(let i=0;i<storage.length;i++){const k=storage.key(i);if(allowed(k)){const v=storage.getItem(k);if(!state[k]||state[k][0]!==v)state[k]=[v,state[k]?Math.max(Date.now(),state[k][1]+1):0];}}persist();}
function schedule(){clearTimeout(timer);timer=setTimeout(sync,2000);}
Storage.prototype.setItem=function(k,v){native.call(this,k,v);if(this===storage&&!applying&&allowed(String(k))){if(!state[k]||state[k][0]!==String(v)){state[k]=[String(v),Math.max(Date.now(),(state[k]?.[1]||0)+1)];persist();schedule();}}};
function status(text){let el=document.getElementById('kd-sync-status');if(!el){el=document.createElement('small');el.id='kd-sync-status';el.setAttribute('role','status');el.style.display='block';document.body.append(el);}el.textContent=text;}
function apply(){applying=true;try{for(const [k,[v]] of Object.entries(state))native.call(storage,k,v);persist();document.querySelectorAll('input[data-key]').forEach(el=>el.checked=storage.getItem(el.dataset.key)==='1');document.querySelectorAll('[data-store]').forEach(el=>{if(el!==document.activeElement)el.value=storage.getItem(el.dataset.store)||'';});document.dispatchEvent(new Event('kd:sync-ui'));document.dispatchEvent(new Event('kd:sync-speaking'));}finally{applying=false;}}
async function sync(){
const url=document.querySelector('[data-send][data-url],#sp-root[data-url]')?.dataset.url;
if(!url||busy&&Date.now()-busy<90000||!global.KD?.crypto)return;
const pw=await KD.crypto.loadPassword();if(!pw)return;
const luot=busy=Date.now();
// Tự hẹn giờ, không chỉ dựa vào abort(): một yêu cầu treo từng có thể khoá đồng bộ tới khi tải lại trang (27/12/2026).
const post=p=>{const ctl=new AbortController();let t;const het=new Promise((_,no)=>{t=setTimeout(()=>{no(Error('het gio'));ctl.abort();},30000);});return Promise.race([goi(p,ctl.signal),het]).finally(()=>clearTimeout(t));};
const goi=async(p,signal)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({v:3,...p}),signal});if(!r.ok)throw Error();return await r.json();};
try{capture();for(let attempt=0;attempt<3;attempt++){
const remote=await post({a:'state_get'});if(!remote.ok)throw Error();
const decoded=remote.blob?await KD.crypto.decryptFeedback(JSON.parse(atob(remote.blob)),pw):{};
state=mergeState(state,decoded);apply();global.kdSyncOk=Date.now();
const snapshot=JSON.stringify(state), encrypted=await KD.crypto.encryptFeedback(state,pw);
const blob=btoa(JSON.stringify(encrypted));if(blob.length>512*1024)throw Error();
const result=await post({a:'state_put',rev:remote.rev,blob});
if(result.ok){status('Đã đồng bộ '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}));if(JSON.stringify(state)!==snapshot)schedule();return true;}
if(!result.conflict)throw Error();
}throw Error();}catch{status('Chưa đồng bộ, sẽ thử lại');return false;}finally{if(busy===luot)busy=0;}}
global.kdSyncNow=sync;
function scan(){document.querySelectorAll('[data-key],[data-store]').forEach(el=>known.add(el.dataset.key||el.dataset.store));if(!started&&document.querySelector('[data-send][data-url],#sp-root[data-url]')){started=true;try{state=mergeState(JSON.parse(storage.getItem('kd.sync.state')||'{}'),{});}catch{}capture();schedule();}}
new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});scan();
global.addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});global.addEventListener('storage',e=>{if(e.key==='kd.sync.state'){try{state=mergeState(state,JSON.parse(e.newValue));apply();schedule();}catch{}}});
})(typeof window==='undefined'?globalThis:window);
