(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const b64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)};
async function key(salt,iterations=600000){const s=window.__kdSecret;if(!s)throw Error('Hãy mở khoá trang bằng mật khẩu trước khi gửi.');return typeof s==='string'?KD.crypto.keyFor(s,salt,iterations):s}
async function pack(buf,salt){const iv=crypto.getRandomValues(new Uint8Array(12)),k=await key(salt),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,buf)),out=new Uint8Array(37+cipher.length);out.set([75,68,80,70,1]);new DataView(out.buffer).setUint32(5,600000);out.set(Uint8Array.from(atob(salt),c=>c.charCodeAt(0)),9);out.set(iv,25);out.set(cipher,37);return b64(out)}
window.SpeakingAssets={load};
// Một nguồn tiếng bắt đầu thì dừng mọi nguồn khác. Video câm (camera xem trước) và câu hỏi của buổi phỏng vấn đang chạy không bị đụng.
const quiet=keep=>{window.speechSynthesis?.cancel();all('audio,video').forEach(m=>{if(m!==keep&&!m.muted&&!m.paused&&!(m.id==='pv-audio'&&$('#pv-stage')?.hidden===false))m.pause()})};
document.addEventListener('play',e=>{if(e.target.muted)return;quiet(e.target);$('#play-hint')?.remove()},true);
// Lỗi phát tiếng (không phải quyền micro): iPad chặn lần bấm đầu thì báo ngay cạnh nút. Trả false nếu là lỗi khác.
const playFailed=(e,btn)=>{if(e?.name==='AbortError')return true;if(e?.name!=='NotAllowedError')return false;let n=$('#play-hint');if(!n){n=document.createElement('p');n.id='play-hint';n.setAttribute('role','status')}n.textContent='Con bấm lần nữa để nghe nhé';btn.after(n);return true};
window.SpeakingSound={quiet,failed:playFailed};
const urls=[];window.addEventListener('pagehide',()=>urls.forEach(URL.revokeObjectURL));
async function load(a){if(a.src)return;if(!a._loading)a._loading=(async()=>{let url=a.dataset.src;if(url.endsWith('.bin')){const r=await fetch(url);if(!r.ok)throw Error('Không tải được âm thanh');const b=new Uint8Array(await r.arrayBuffer());if(b64(b.subarray(0,4))!=='S0RQRg=='||b[4]!==1)throw Error('Tệp âm thanh không hợp lệ');const k=await key(b64(b.subarray(9,25)),new DataView(b.buffer).getUint32(5));const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(25,37)},k,b.slice(37));url=URL.createObjectURL(new Blob([raw],{type:a.dataset.mime|| (a.id==='teacher-audio'?'audio/mpeg':a.id==='child-video'?'video/mp4':'audio/webm')}));urls.push(url)}a.src=url})();try{await a._loading}catch(e){a._loading=null;throw e}}
function displayDate(value){return String(value).replace(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}).*$/, '$3/$2/$1 $4')}
function initGame(root){
const node=$('#sp-game');if(!node)return {team:()=>null,topicChange:()=>{}};
const data=JSON.parse(node.textContent),state=data.state,missions=data.missions;
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const legacy=read('sp.pet')||(!state.team.members.length?state.pet:null);
let team=read('sp.team')||{members:legacy&&data.species[legacy.species]?[legacy]:state.team.members,active:legacy?0:state.team.active,hall:legacy?[]:state.team.hall};
save('sp.team',team);
// Đội trống mà sảnh còn bạn (lỡ bấm "Vào sảnh" bạn cuối cùng): đưa bạn mới nhất ra đội, nếu không màn chỉ còn ô trứng và bài nộp không cộng XP cho bạn nào.
const duNguoi=t=>{if(!t.members.length&&t.hall?.length){t.members.push(t.hall.pop());t.active=0}return t};duNguoi(team);
let pet=team.members[team.active]||null,species=null,mission=null;
const oldName=legacy?.name||'',chooserHTML='';
const stages=data.config.stages;
const friend=m=>[...state.team.members,...state.team.hall].find(x=>x.species===m.species&&x.name===m.name&&(!m.joined||x.joined===m.joined))?.friendship||{key:'trung',xp:0,into:0,needed:stages[1][0]};
function openSpin(member,f){
const dialog=document.createElement('dialog');dialog.className='spin-view';
dialog.innerHTML='<button class="spin-close" aria-label="Đóng">✕</button><div class="spin-image"></div><p class="spin-lock"></p><div class="spin-controls"><button class="spin-prev">◀</button><button class="spin-next">▶</button><button class="spin-auto">Tự xoay</button></div>';
document.body.append(dialog);const image=document.createElement('img');image.alt=member.name;dialog.querySelector('.spin-image').append(image);
let angle=0,timer=null,start=null;const unlocked=f.key==='huyen-thoai';const src=i=>'../assets/speaking-art/spin/'+member.species+'_spin_'+String((i+8)%8*45).padStart(3,'0')+'.webp';
function show(i){angle=(i+8)%8;image.src=src(angle)}
function close(){clearInterval(timer);dialog.close();dialog.remove()}
dialog.querySelector('.spin-close').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
if(unlocked){for(let i=0;i<8;i++)new Image().src=src(i);show(0);dialog.querySelector('.spin-prev').onclick=()=>show(angle-1);dialog.querySelector('.spin-next').onclick=()=>show(angle+1);dialog.querySelector('.spin-auto').onclick=e=>{if(timer){clearInterval(timer);timer=null;e.target.textContent='Tự xoay'}else{timer=setInterval(()=>show(angle+1),400);e.target.textContent='Dừng'}};image.onpointerdown=e=>{start=e.clientX;image.setPointerCapture(e.pointerId)};image.onpointermove=e=>{if(start===null)return;const steps=Math.trunc((start-e.clientX)/40);if(steps){show(angle+steps);start-=steps*40}};image.onpointerup=image.onpointercancel=()=>start=null;image.ondragstart=()=>false;
}else{dialog.classList.add('spin-locked');dialog.querySelector('.spin-image').innerHTML=data.pets[member.species][f.key];image.src=src(0);image.style.opacity='.25';dialog.querySelector('.spin-image').append(image);dialog.querySelector('.spin-lock').textContent='🔒 Xoay 360° mở khi lên Huyền thoại';dialog.querySelector('.spin-controls').hidden=true}dialog.showModal();
}
const vn=n=>Number(n).toLocaleString('vi-VN');
// Đường lớn lên của bạn đang ra trận: 7 hình thật, nấc nào cần bao nhiêu XP thân thiết.
function duongLon(){if(!pet)return '';const f=friend(pet),nay=stages.findIndex(s=>s[1]===f.key),sau=stages[nay+1];
return '<section class="lon-len"><h3>'+e(pet.name)+' sẽ lớn thế này</h3><p>'+(sau?'Còn '+vn(sau[0]-f.xp)+' XP thân thiết là thành '+e(sau[2])+'. Mỗi bài nói đều có XP.':'Đã là Huyền thoại!')+'</p><div class="lon-dan">'+stages.map((s,i)=>'<button type="button" class="lon-buoc '+(i<nay?'qua':i===nay?'nay':'')+'" data-buoc="'+i+'">'+data.pets[pet.species][s[1]]+'<b>'+e(s[2])+'</b><small>'+(i<nay?'✓ Đã qua':i===nay?'Đang ở đây':vn(s[0])+' XP')+'</small></button>').join('')+'</div></section>'}
function xemBuoc(i){const s=stages[i],f=friend(pet),d=document.createElement('dialog');d.className='spin-view lon-xem';
d.innerHTML='<button class="spin-close" aria-label="Đóng">✕</button><h3>'+e(pet.name)+' · '+e(s[2])+'</h3><div class="spin-image">'+data.pets[pet.species][s[1]]+'</div><p>'+(f.xp>=s[0]?'✓ Con đã đạt nấc này':'Còn '+vn(s[0]-f.xp)+' XP thân thiết nữa')+'</p>';
document.body.append(d);d.addEventListener('close',()=>d.remove());d.onclick=ev=>{if(ev.target===d||ev.target.closest('.spin-close'))d.close()};d.showModal()}
function persist(){save('sp.team',team);pet=team.members[team.active]||null;showPet()}
const outline=m=>{const o=m.outline||{};return '<p>'+e(o.open)+'</p>'+ (o.points||[]).map(p=>'<p><small>'+e(p.idea_vi)+'</small><br>'+e(p.starter)+'</p>').join('')+'<p>'+e(o.close)+'</p>'};
function showPet(){
const box=$('#pet-display');if(!box)return;
pet=team.members[team.active]||null;
const stage=pet?friend(pet).key:'trung';
const title=$('#game-strip .gamehead b');if(title)title.textContent=(pet?.name||'Bạn đồng hành')+' · Lv '+state.level;
const art=pet?data.pets[pet.species][stage]:'';
const ribbon=$('#game-strip .gamehead>.pet-art');if(pet){$('#game-strip .pet-placeholder')?.remove();if(ribbon)ribbon.outerHTML=art;else $('#game-strip .gamehead')?.insertAdjacentHTML('afterbegin',art)}
all('.map-pet').forEach(x=>x.innerHTML=art);
const pending=Math.max(0,1+state.eggs-team.members.length-team.hall.length);
$('#egg-notice')?.remove();if(pending)$('#game-strip summary .gamehead>div')?.insertAdjacentHTML('beforeend','<small id="egg-notice">🥚 Có trứng mới!</small>');
box.classList.toggle('sleepy',state.sleepy);
box.innerHTML='<h2>Đội của con</h2><div class="team-grid">'+data.config.slots.map((lv,i)=>{
if(state.level<lv){const kh=Object.keys(data.species).filter(s=>![...team.members,...team.hall].some(m=>m.species===s)),s=kh[(i-1)%kh.length]||'nova';return '<div class="team-slot locked">'+data.pets[s]['huyen-thoai']+'<b>🔒 Lv'+lv+'</b><small>Còn '+(lv-state.level)+' cấp là có bạn thứ '+(i+1)+'</small></div>'}
const m=team.members[i];if(!m)return '<div class="team-slot">🥚 Ô trống</div>';
const f=friend(m);return '<div class="team-slot">'+data.pets[m.species][f.key]+'<b>'+e(m.name)+'</b><small>'+e(f.key==='huyen-thoai'?'⭐ Huyền thoại':f.xp+' XP thân thiết')+'</small><progress value="'+(f.needed?f.into:1)+'" max="'+(f.needed||1)+'"></progress>'+(team.members.length>1?'<button data-active="'+i+'" '+(i===team.active?'disabled':'')+'>Ra trận</button><button data-hall="'+i+'">Vào sảnh</button>':'')+'</div>'}).join('')+'</div>'+duongLon()+'<details><summary>Sảnh ('+team.hall.length+')</summary>'+team.hall.map((m,i)=>'<div>'+data.pets[m.species][friend(m).key]+e(m.name)+'<button data-join="'+i+'">Vào đội / đổi bạn ra trận</button></div>').join('')+'</details>'+(pending?'<button id="claim-egg">🥚 Có trứng mới!</button><div id="egg-form" '+(pet?'hidden':'')+'><h3>Chọn trứng của con</h3><div class="egg-choices">'+Object.entries(data.species).map(([k,v])=>'<button data-species="'+k+'">'+data.pets[k].trung+e(v)+'</button>').join('')+'</div><input id="pet-name" maxlength="20" aria-label="Tên bạn nhỏ"><button id="pet-choose">Chọn bạn</button><p id="pet-error" role="status"></p></div>':'');
all('[data-buoc]',box).forEach(b=>b.onclick=()=>xemBuoc(+b.dataset.buoc));
{const d=$('.lon-dan',box),n=$('.lon-buoc.nay',box);if(d&&n)d.scrollLeft=n.offsetLeft-d.offsetLeft-8}
all('.team-slot:not(.locked) .pet-art',box).forEach((img,i)=>{img.style.cursor='pointer';img.onclick=()=>openSpin(team.members[i],friend(team.members[i]))});
all('[data-active]',box).forEach(b=>b.onclick=()=>{team.active=+b.dataset.active;persist()});
all('[data-hall]',box).forEach(b=>b.onclick=()=>{team.hall.push(...team.members.splice(+b.dataset.hall,1));team.active=0;persist()});
all('[data-join]',box).forEach(b=>b.onclick=()=>{const m=team.hall.splice(+b.dataset.join,1)[0];if(team.members.length<state.slots)team.members.push(m);else{team.hall.push(team.members[team.active]);team.members[team.active]=m}persist()});
if(!pending)return;
$('#claim-egg').onclick=()=>$('#egg-form').hidden=false;
$('#pet-name').value=oldName;
all('[data-species]',box).forEach(b=>b.onclick=()=>{species=b.dataset.species;all('[data-species]',box).forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
$('#pet-choose').onclick=()=>{const name=$('#pet-name').value.trim();if(!species||!name||[...team.members,...team.hall].some(m=>m.name===name)){$('#pet-error').textContent='Chọn loài và đặt tên riêng cho bạn nhé!';return}const m={species,name,joined:new Date().toISOString()};(team.members.length<state.slots?team.members:team.hall).push(m);persist()};
}
showPet();
document.addEventListener('kd:sync-speaking',()=>{const next=read('sp.team');if(next&&Array.isArray(next.members)){team=duNguoi({hall:[],active:0,...next});showPet()}});
function card(m){return '<div class="mission-content"><div class="mission-art">'+e(m.emoji||'🏆')+'</div><h3>'+e(m.title_en)+'</h3><p>'+e(m.title_vi)+' · '+e(m.minutes||5)+' phút</p><p>'+e(m.task_en||'')+'</p><ul>'+(m.questions||[]).slice(0,5).map(q=>'<li>'+e(q)+'</li>').join('')+'</ul><details class="outline"><summary>Dàn ý · My speaking plan</summary>'+outline(m)+'</details><div class="chips">'+(m.keywords||[]).slice(0,6).map(k=>'<span>'+e(k)+'</span>').join('')+'</div>'+(m.star_phrases||[]).map(p=>'<p class="star-phrase">⭐ '+e(p)+'</p>').join('')+'<button class="primary" data-mission="'+e(m.id)+'">Làm nhiệm vụ này · Let’s go!</button></div>'}
// Dàn ý buổi ANS trong tab Phỏng vấn thử: mặc định theo ngày hôm nay, chọn buổi nào thì hiện buổi đó. Hết lịch thì tự ẩn.
let pvPicked=null;
function pvOutline(m,open){const box=$('#pv-outline');if(!box)return;if(m)pvPicked=missions.some(x=>x.id===m.id&&x.outline)?m:null;
const d=new Date(),today='ans-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0'),item=pvPicked||missions.find(x=>x.id===today);
const C=window.InterviewCore,danY=C?C.locDanY(C.docCauHinh(document),C.homNay(),item?.outline):item?.outline;
box.hidden=!danY||$('#pv-school').value!=='ans'||$('#pv-lang').value==='vi';if(box.hidden)return;
$('summary',box).textContent='📝 Dàn ý '+(item.id===today?'hôm nay':'buổi '+item.id.slice(10,12)+'/'+item.id.slice(8,10));
$('div',box).innerHTML=outline({outline:danY})+'<p><small>Câu hỏi trong buổi phỏng vấn có thể khác dàn ý.</small></p>';
if(open&&pvPicked){box.open=true;$('#pv-home').scrollIntoView({behavior:'instant',block:'start'})}}
all('#pv-school,#pv-lang').forEach(s=>s.addEventListener('change',()=>pvOutline()));
function select(m,scroll){if(m&&/^(ans|nshn)-/.test(m.id)){document.querySelector('[data-speaking-tab=interview]')?.click();$('#pv-school').value=m.id.startsWith('nshn-')?'nshn':'ans';$('#pv-school').dispatchEvent(new Event('change'));pvOutline(m,scroll);return;}if(scroll)document.querySelector('[data-speaking-tab=topic]')?.click();mission=m;root.dataset.missionId=m?.id||'';if(!m)return;
$('#mission-card').innerHTML=card(m);const opt=all('#topic option').find(o=>o.dataset.mission===m.id);$('#topic').value=opt?opt.value:'';$('#custom-topic').value=opt?'':m.title_en;
$('input[name=kind][value="topic"]').checked=true;$('#prompt').textContent=m.title_en;document.dispatchEvent(new Event('sp:mission-selected'));

if(scroll)root.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-mission]');if(!b||b.tagName!=='BUTTON')return;const m=missions.find(m=>m.id===b.dataset.mission);if(m)select(m,true)});
all('[data-island]').forEach(b=>b.onclick=()=>{const status=state.islands.find(i=>i.id===b.dataset.island);if(!status?.unlocked)return;const box=b.parentElement.querySelector('.island-missions');box.hidden=!box.hidden;if(box.childElementCount)return;box.innerHTML=missions.filter(m=>m.island_id===status.id).map(m=>'<button data-mission="'+e(m.id)+'" '+(m.boss&&!status.boss_unlocked?'disabled':'')+'>'+e(m.emoji||'🏆')+' '+e(m.title_en)+'<small>'+e(m.title_vi)+'</small></button>').join('')});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-pick-island]');if(!b)return;ev.preventDefault();ev.stopPropagation();const id=b.dataset.pickIsland,st=state.islands.find(i=>i.id===id);if(id==='ans-invention'){select({id:'ans-'},true);return}const list=missions.filter(m=>m.island_id===id&&!m.boss);const m=list.find(m=>!(st?.completed||[]).includes(m.id))||list[0];if(m)select(m,true)},true);
const celebration=$('#celebration');
if(celebration){
const event=state.events[data.result_id],boss=event.boss,fight=event.battle,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let runId=0;
const fighter=event.team?.members[event.team.active]||pet;
const species=fighter?.species||'lumina';celebration.dataset.species=species;
const before=event.friendship_before?.key||state.evolution.key,after=event.friendship_after?.key||state.evolution.key;
const hp=$('#battle-hp'),trail=$('#battle-trail'),title=$('#reward-title'),xpbar=$('#reward-progress');
function health(value,max){hp.max=trail.max=max;hp.value=value;setTimeout(()=>trail.value=value,250)}
// Lời khen theo đúng điểm đang hiện trên trang (phỏng vấn lấy điểm trung bình các câu).
function praise(){const shown=$('.pv-summary h2')||$('.overall'),s=Number(shown?.textContent.match(/([\d.]+)\/10/)?.[1]);return s>=8?'Nói hay lắm!':s>=6?'Con đang tiến bộ!':'Con đã cố gắng, luyện thêm nhé!'}
function finish(){$('#reward-xp').hidden=false;xpbar.hidden=false;$('#buddy-hp').max=data.config.battle.buddy_hp;$('#buddy-hp').value=data.config.battle.buddy_hp-(fight?.counters||[]).reduce((sum,c)=>sum+(c.miss?0:c.damage),0);celebration.classList.remove('attacking');$('#battle-boss').classList.remove('fallen');$('#battle-boss').innerHTML=data.bosses[boss.key];health(boss.hp_after,boss.max_hp||boss.hp_before||1);$('#battle-pet').innerHTML=data.pets[species][after];$('#reward-xp').textContent='+'+event.xp.total+' XP';xpbar.max=event.xp_after.xp_for_next||1;xpbar.value=event.xp_after.xp_for_next?event.xp_after.xp_into_level:1;title.textContent=event.xp.parts?.daily_factor===0?'Hôm nay đủ XP rồi, mai nói tiếp nhé!':praise();$('#reward-extra').textContent=[event.level_after>event.level_before?'LEVEL UP! Lv '+event.level_after:'',event.evolved_to?'✨ '+event.evolved_to.name_vi:'',event.eggs?'🥚 Có trứng mới!':'',...(event.new_badges||[]).map(b=>b.emoji+' '+b.name_vi)].filter(Boolean).join(' · ');$('#reward-play').hidden=false;$('#reward-skip').hidden=true;save('sp.seen.'+data.result_id,true)}
async function play(){$('#reward-xp').hidden=true;xpbar.hidden=true;const token=++runId;$('#reward-play').hidden=true;$('#reward-skip').hidden=false;$('#reward-extra').textContent='';$('#reward-xp').textContent='+0 XP';$('#damage-number').textContent='';xpbar.max=event.xp_before.xp_for_next||1;xpbar.value=event.xp_before.xp_into_level;$('#buddy-hp').max=data.config.battle.buddy_hp;$('#buddy-hp').value=data.config.battle.buddy_hp;$('#battle-pet').innerHTML=data.pets[species][before];$('#battle-boss').innerHTML=data.bosses[fight?.key||boss.key];$('#battle-boss').classList.remove('fallen');health(fight?.max_hp||100,fight?.max_hp||100);
const pause=async ms=>{await sleep(ms);return token===runId};
if(reduced){finish();return}
if(event.decay?.events?.length){title.textContent=(fighter?.name||'Bạn nhỏ')+' đã tỉnh dậy! Hôm trước con nghỉ '+event.decay.days+' ngày nên mất '+event.decay.xp+' XP';if(!await pause(2000))return}
for(const hit of fight?.hits||[{move:0,damage:100,hp_after:0}]){
const move=data.config.moves[species][hit.move];title.textContent=(hit.move>=2?'CHIÊU ĐẶC BIỆT! ':'')+move[0]+' / '+move[1];$('#move-fx').className='fx-'+move[2];celebration.classList.add('attacking');if(!await pause(400))return;$('#damage-number').textContent='−'+hit.damage;$('#damage-number').animate([{transform:'translateY(0)',opacity:1},{transform:'translateY(-45px)',opacity:0}],{duration:750});health(hit.hp_after,fight?.max_hp||100);if(!await pause(700))return;celebration.classList.remove('attacking');$('#move-fx').className='';}
for(const counter of fight?.counters||[]){title.textContent=counter.miss?'TRƯỢT!':counter.special?data.config.boss_moves[fight.key]+'!' :'Quái phản công!';if(!counter.miss){$('#buddy-hp').value-=counter.damage;$('#battle-pet').animate([{filter:'sepia(1) saturate(8)',transform:'translateX(-10px)'},{filter:'none',transform:'none'}],{duration:450})}if(!await pause(650))return}
$('#battle-boss').classList.add('fallen');title.textContent='Đã hạ quái! ✨ ⭐ ✨';if(!await pause(900))return;
if(event.coins && Object.keys(event.coins.parts).length){title.textContent=event.coins.applied?'💰 +'+Math.min(event.coins.applied,event.coins.parts.bai||0).toLocaleString('vi-VN')+'đ':'Ví tuần này đầy rồi!';title.classList.add('coin-flight');if(!await pause(1000))return;title.classList.remove('coin-flight')}
$('#battle-boss').classList.remove('fallen');$('#battle-boss').innerHTML=data.bosses[boss.key];health(boss.hp_before,boss.max_hp||boss.hp_before||1);title.textContent='Đòn vào quái tuần!';if(!await pause(650))return;health(boss.hp_after,boss.max_hp||boss.hp_before||1);$('#damage-number').textContent='−'+boss.damage;if(!await pause(700))return;
if(boss.defeated){$('#battle-boss').classList.add('fallen');title.textContent='Đã hạ quái tuần! ✨';if(!await pause(700))return;const coins=Math.max(0,(event.coins?.applied||0)-(event.coins?.parts.bai||0));if(coins){title.textContent='💰 +'+coins.toLocaleString('vi-VN')+'đ';title.classList.add('coin-flight');if(!await pause(1000))return;title.classList.remove('coin-flight')}}
$('#reward-xp').hidden=false;xpbar.hidden=false;const labels={submission:'Nộp bài',speaking:'Phút nói',score:'Điểm',improvement:'Tiến bộ',streak:'Chuỗi',mission:'Nhiệm vụ',island_boss:'Trùm đảo'};let total=0;
for(const [key,label] of Object.entries(labels)){const amount=event.xp.parts?.[key]||0;if(!amount)continue;total+=Math.round(amount*(event.xp.parts.daily_factor??1));title.textContent=label+' +'+Math.round(amount*(event.xp.parts.daily_factor??1))+' XP'+((event.xp.parts.daily_factor??1)<1?' ×'+event.xp.parts.daily_factor:'');$('#reward-xp').textContent='+'+Math.min(total,event.xp.total)+' XP';xpbar.value=Math.min(xpbar.max,event.xp_before.xp_into_level+total);if(!await pause(450))return}finish();}
$('#reward-skip').onclick=()=>{++runId;finish()};$('#reward-play').onclick=play;window.addEventListener('pagehide',()=>++runId,{once:true});play();
}

const requested=new URLSearchParams(location.search).get('mission');
const ansMission=missions.find(m=>m.id===requested&&m.island_id==='ans-invention'&&!m.boss);const initial=missions.find(m=>m.id===requested&&!/^(ans|nshn)-/.test(m.id))||state.daily_mission;if(initial&&$('#mission-card'))select(initial,false);pvOutline(ansMission,!!ansMission);
{const C=window.InterviewCore;if(C&&/^ans-/.test(state.daily_mission?.id||'')&&C.trongKhoang(C.docCauHinh(document),C.homNay()))$('#mission-card details.outline')?.remove();}
return {team:()=>team,topicChange:custom=>{const opt=$('#topic').selectedOptions[0];select(custom?null:missions.find(m=>m.id===opt?.dataset.mission),false)}};
}
function init(root){if(root.dataset.ready)return;root.dataset.ready='1';
// Mở bài đã chấm từ mục Luyện hoặc trang bố mẹ thì nút trên cùng trả về đúng mục đó.
{const tu=new URLSearchParams(location.search).get('tu'),a=$('a[href="../../"]',root);if(a&&['luyen','td'].includes(tu)){a.href='../../../#'+tu;a.textContent='← Về'}}
const gameUI=initGame(root);
const teacher=$('#teacher-audio'),child=$('#child-audio');let clipTimer,ctx,an;
const report=e=>{let p=$('#status');if(!p){p=document.createElement('p');p.id='status';root.append(p)}p.textContent=e&&e.name==='NotAllowedError'?'Chưa được cấp quyền micro/camera. Trên iPad: Settings › Apps › Safari › Settings for Websites › Camera và Microphone chọn "Allow", rồi tải lại trang và bấm Bắt đầu.':(e.message||String(e))};
if(teacher){const btn=$('#teacher-play');btn.onclick=async()=>{try{await load(teacher);if(!teacher.paused){teacher.pause();return}if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();an=ctx.createAnalyser();an.fftSize=256;ctx.createMediaElementSource(teacher).connect(an);an.connect(ctx.destination)}await ctx.resume();await teacher.play()}catch(e){if(!playFailed(e,btn))report(e)}};teacher.ontimeupdate=()=>all('.cue').forEach(c=>{const on=teacher.currentTime>=+c.dataset.s&&teacher.currentTime<+c.dataset.e,was=c.classList.contains('active');c.classList.toggle('active',on);if(on&&!was){const box=c.parentElement;if(box)box.scrollTo({top:Math.max(0,box.scrollTop+c.getBoundingClientRect().top-box.getBoundingClientRect().top-(box.clientHeight-c.offsetHeight)/2),behavior:'smooth'})}});all('.cue').forEach(c=>c.onclick=async()=>{try{await load(teacher);teacher.currentTime=+c.dataset.s;if(teacher.paused)await btn.onclick()}catch(e){if(!playFailed(e,c))report(e)}});const tick=()=>{if(an){const b=new Uint8Array(an.fftSize);an.getByteTimeDomainData(b);const rms=Math.sqrt(b.reduce((s,v)=>s+((v-128)/128)**2,0)/b.length);$('.mouth').style.transform=`scaleY(${teacher.paused?1:1+Math.min(5,rms*25)})`}requestAnimationFrame(tick)};tick()}
{const vb=$('#child-video-play'),v=$('#child-video');if(vb&&v)vb.onclick=async()=>{try{vb.disabled=true;vb.textContent='Đang tải video…';await load(v);v.hidden=false;vb.hidden=true;await v.play()}catch(e){vb.disabled=false;vb.hidden=false;vb.textContent='🎬 Xem lại video của con';if(!playFailed(e,vb))report(e)}}}
all('.clip').forEach(b=>b.onclick=async()=>{try{clearTimeout(clipTimer);await load(child);child.ontimeupdate=null;child.currentTime=Math.max(0,+b.dataset.t-1);await child.play();clearTimeout(clipTimer);clipTimer=setTimeout(()=>{if(!child.ontimeupdate)child.pause()},8000)}catch(e){if(!playFailed(e,b))report(e)}});
all('.say').forEach(b=>b.onclick=()=>{if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(b.dataset.word);u.lang='en-US';u.rate=.8;quiet();speechSynthesis.speak(u)});
const metric=$('#progress-metric'),chart=$('#progress-chart');
if(metric&&chart){const series=JSON.parse(chart.dataset.series);metric.onchange=()=>{const ns='http://www.w3.org/2000/svg';chart.replaceChildren();const add=(tag,attrs,text)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;chart.append(el)};chart.setAttribute('aria-label',metric.selectedOptions[0].textContent+' theo thời gian');add('path',{d:'M30 20V190H620',fill:'none',stroke:'#bbc8d5'});const pts=series.map((r,i)=>Number.isFinite(r[metric.value])?[30+i*580/Math.max(1,series.length-1),190-r[metric.value]*16]:null);for(let i=1;i<pts.length;i++)if(pts[i-1]&&pts[i])add('polyline',{points:[pts[i-1],pts[i]].map(p=>p.join(',')).join(' '),fill:'none',stroke:'#387ed0','stroke-width':3});pts.forEach((point,i)=>{if(!point)return;const [x,y]=point;add('circle',{cx:x,cy:y,r:5,fill:'#387ed0'});add('text',{x,y:y-10,'text-anchor':'middle'},series[i][metric.value])})}}
if(!root.dataset.salt)return;
let interviewMeta=null;
let upBusy=false,file,source='file',duration=0,stream,rec,timer,recordCtx,recordAnalyser,recordFrame,busy=false,previewURL;
const status=$('#status'),review=$('#review'),send=$('#send'),pending=$('#pending');
const remoteStatus=JSON.parse($('#sp-status')?.textContent||'{}');
 let deleteUntil=0;
 async function discard(){if(busy)return;await saveClear();file=null;interviewMeta=null;duration=0;review.pause();review.removeAttribute('src');review.hidden=true;send.disabled=true;$('#file').value='';$('#file-info').textContent='';$('#again').hidden=true;if($('#dl'))$('#dl').hidden=true;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;localStorage.removeItem('sp.pending');status.textContent='Đã xoá bản ghi.';$('#delete-recording').textContent='🗑 Xoá bản ghi';}
 $('#delete-recording').onclick=()=>{if(busy||!file)return;if(Date.now()>deleteUntil){deleteUntil=Date.now()+3000;$('#delete-recording').textContent='Bấm lần nữa để xoá';return;}deleteUntil=0;discard();};
 const permissionHint=$('#perm-hint');
 async function permissionStatus(){if(!navigator.permissions?.query)return;let needsHelp=false;for(const name of ['camera','microphone'])try{const p=await navigator.permissions.query({name});needsHelp=needsHelp||p.state!=='granted';p.onchange=permissionStatus;}catch{}permissionHint.hidden=!needsHelp;}
 permissionStatus();

function pendingLabel(value,created){
 if(value?.status==='failed')return value.attempts>=3?'Lỗi chấm – cần bố mẹ kiểm tra':'Lỗi chấm – đang xử lý lại';
 if(value?.status==='processing')return Date.now()-Date.parse(value.updated||value.ts)>3600000?'Lỗi chấm – đang xử lý lại':'Đang chấm';
 if(value?.status==='done')return value.removed?'Bài đã được xoá khỏi danh sách':value.duplicate_of?'Bài trùng – đã gộp':value.publish_pending===false?'Đã có điểm':'Đã chấm – đang cập nhật điểm';
 if(Date.now()-Date.parse(created)>15*60000)return 'Chưa cập nhật kết quả – bố mẹ kiểm tra lại';
 return 'Đã nhận';
}
function sent(){const ids=JSON.parse(pending.dataset.results),seen=new Set();pending.replaceChildren();
 const local=read('sp.sent')||[],rows=[...Object.entries(remoteStatus).filter(([id,v])=>v.status!=='done').map(([id,v])=>({id,topic:v.topic||'Bài nói',created:v.created||v.ts})),...local];
 for(const s of rows){const signature=remoteStatus[s.id]?.duplicate_of||s.content_id||s.id;if(ids.includes(s.id)||seen.has(signature))continue;seen.add(signature);const v=remoteStatus[s.id];if(v?.removed||v?.duplicate_of&&ids.includes(v.duplicate_of))continue;
 const p=document.createElement('p');p.textContent=(s.topic||'Bài nói')+' · '+displayDate(s.created)+' · '+pendingLabel(v,s.created)+' · mã '+s.id;if(v?.status==='done'&&v.publish_pending===false){const a=document.createElement('a');a.href='r/'+(v.duplicate_of||s.id)+'/';a.textContent=' · Xem điểm';p.append(a)}pending.append(p)}pending.parentElement.hidden=!pending.childElementCount}
sent();document.addEventListener('kd:sync-speaking',sent);
let pollingStatus=false;
async function refreshStatuses(){if(pollingStatus||upBusy||!root.dataset.url||document.hidden)return;pollingStatus=true;try{const ids=JSON.parse(pending.dataset.results),rows=(read('sp.sent')||[]).filter(s=>!ids.includes(s.id)).slice(-20);for(const item of rows){try{const v=await post({v:2,a:'status',id:item.id},1);if(v.status&&v.status!=='unknown')remoteStatus[item.id]=v}catch{}}sent()}finally{pollingStatus=false}}
setInterval(refreshStatuses,30000);setTimeout(refreshStatuses,1500);
const idb=(m,k,v)=>new Promise(res=>{try{const o=indexedDB.open('sp-save',1);o.onupgradeneeded=()=>o.result.createObjectStore('s');o.onerror=()=>res();o.onsuccess=()=>{const db=o.result,st=db.transaction('s',m==='get'||m==='all'?'readonly':'readwrite').objectStore('s');let r;if(m==='put')r=st.put(v,k);else if(m==='get')r=st.get(k);else if(m==='del')r=st.delete(k);else if(m==='all'){const out=[];st.openCursor().onsuccess=e=>{const c=e.target.result;if(c){out.push([c.key,c.value]);c.continue()}else res(out)};return}r.onsuccess=()=>res(r.result);r.onerror=()=>res()}}catch{res()}});
async function acceptInterview(detail){interviewMeta=detail.meta;await saveClear();await idb('put','pvmeta',interviewMeta);await idb('put','last',detail.file);await choose(detail.file,'record',detail.duration);if(!await idb('get','last')){const f=detail.file,size=2*1024**2;for(let i=0;i<f.size;i+=size)await idb('put','pvfile-'+String(i/size).padStart(6,'0'),await f.slice(i,i+size).arrayBuffer());await idb('put','pvfile-info',{name:f.name,type:f.type,lastModified:f.lastModified});}status.textContent='Đã ghi xong buổi phỏng vấn. Xem lại rồi bấm "Gửi chấm".';document.dispatchEvent(new CustomEvent('pv:recorded',{detail}));}
 async function saveClear(){for(const [k] of await idb('all')||[])await idb('del',k)}
let autoDialog=null,autoRunning=false,pageLeaving=false;
window.addEventListener('pagehide',()=>{pageLeaving=true});
window.addEventListener('pageshow',e=>{pageLeaving=false;if(e.persisted)idb('get','pv-auto').then(flag=>{if(flag)autoSend();});});
function autoView(mode,percent=0){
 if(!autoDialog){autoDialog=document.createElement('dialog');autoDialog.id='pv-send-dialog';autoDialog.addEventListener('cancel',e=>e.preventDefault());document.body.append(autoDialog);}
 if(!autoDialog.open)autoDialog.showModal();
 if(mode==='sending')autoDialog.innerHTML='<h2>Đang gửi bài</h2><p>Đang gửi bài cho cô chấm, con đừng tắt máy nhé</p><progress max="100" value="'+percent+'"></progress><p class="pv-send-percent">'+Math.round(percent)+'%</p><p class="pv-send-phase"></p>';
 else if(mode==='done'){autoDialog.innerHTML='<h2>Gửi bài thành công</h2><p>Cô đã nhận bài, khoảng 5–8 phút có điểm</p><button>Đóng</button>';autoDialog.querySelector('button').onclick=()=>autoDialog.close();}
 else{autoDialog.innerHTML='<h2>Chưa gửi được bài</h2><p>Con thử lại nhé, bài vẫn còn trên máy.</p><button>Thử lại</button><button>Để sau</button>';const buttons=autoDialog.querySelectorAll('button');buttons[0].onclick=()=>autoSend();buttons[1].onclick=()=>autoDialog.close();}
}
async function autoSend(){if(!file||interviewMeta?.kind!=='interview')return;await idb('put','pv-auto',true);if(!root.dataset.url||document.hidden||pageLeaving||autoRunning||busy)return;autoRunning=true;autoView('sending');try{await send.onclick();autoView(file?'error':'done');}finally{autoRunning=false;}}
window.SpeakingSession={autoSend,isBusy:()=>busy,setBusy:value=>{busy=value;},store:idb,clear:saveClear,accept:acceptInterview,hasPending:()=>!!file,askDiscard:next=>{$('#pv-pending')?.remove();const box=document.createElement('div');box.id='pv-pending';box.innerHTML='<p>Còn bản ghi chưa gửi</p><button>Gửi chấm trước</button><button>Xoá và bắt đầu</button>';document.querySelector('#pv-home').append(box);box.children[1].onclick=()=>{box.remove();document.querySelector('[data-speaking-tab=topic]')?.click();send.scrollIntoView();};box.children[2].onclick=async()=>{await discard();box.remove();next();};}};
// Giữ luồng micro/camera giữa các lần quay để Safari không hỏi quyền lại; tắt sau 5 phút rảnh hoặc khi rời trang.
let idleStop;const stopStream=()=>{clearTimeout(idleStop);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null};
const liveOK=(s,v)=>!!s&&s.getTracks().length>0&&s.getTracks().every(t=>t.readyState==='live')&&(s.getVideoTracks().length>0)===v;
async function getStream(video){clearTimeout(idleStop);if(liveOK(stream,video))return stream;stopStream();return navigator.mediaDevices.getUserMedia({audio:true,video:video?{width:{ideal:854},height:{ideal:480},facingMode:'user'}:false})}
addEventListener('pagehide',stopStream);document.addEventListener('visibilitychange',()=>{if(document.hidden&&!(rec&&rec.state==='recording'))stopStream()});
function release(){clearTimeout(idleStop);idleStop=setTimeout(stopStream,300000);clearInterval(timer);cancelAnimationFrame(recordFrame);if(recordCtx){recordCtx.close();recordCtx=null}$('#live').srcObject=null;$('#live').hidden=true}
window.addEventListener('pagehide',release);(async()=>{const all_=await idb('all')||[];if(!all_.length||file)return;let f=(all_.find(x=>x[0]==='last')||[])[1];if(!f){const info=(all_.find(x=>x[0]==='pvfile-info')||[])[1],parts=all_.filter(x=>String(x[0]).startsWith('pvfile-')&&x[0]!=='pvfile-info').map(x=>x[1]);if(info&&parts.length)f=new File(parts,info.name,{type:info.type,lastModified:info.lastModified});}if(!f){const parts=all_.filter(x=>x[0][0]==='c').map(x=>x[1]);if(!parts.length)return;f=new File(parts,'bai-noi.'+(parts[0].type.includes('mp4')?'mp4':'webm'),{type:parts[0].type})}interviewMeta=(all_.find(x=>x[0]==='pvmeta')||[])[1]||null;await choose(f,'record');status.textContent='Đã khôi phục bản ghi chưa gửi (lưu trên máy). Bấm Gửi chấm hoặc Tải về.';if(all_.some(x=>x[0]==='pv-auto'&&x[1]))autoSend()})();let wakeLock=null;async function holdWake(){try{if(busy&&!wakeLock&&navigator.wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.onrelease=()=>{wakeLock=null}}}catch{}}
window.addEventListener('beforeunload',e=>{if(upBusy){e.preventDefault();e.returnValue=''}});document.addEventListener('visibilitychange',()=>{if(!upBusy)return;if(document.visibilityState==='visible'){holdWake();status.textContent='Đang tải tiếp… giữ màn hình sáng, đừng thoát Safari.'}else status.textContent='⚠ Đừng khoá màn hình hoặc thoát Safari khi đang gửi.'});
all('[data-tab]').forEach(b=>b.onclick=()=>{if(busy||rec&&rec.state==='recording')return;all('[data-tab]').forEach(t=>t.setAttribute('aria-selected',String(t===b)));$('#record-panel').hidden=b.dataset.tab!=='record';$('#file-panel').hidden=b.dataset.tab!=='file'});
const formatTime=s=>String(s/60|0).padStart(2,'0')+':'+String(s%60|0).padStart(2,'0');
const DEFAULT_GOAL_SECONDS=120, QUIET_RMS_THRESHOLD=0.025, QUIET_SECONDS=5;
const topics=JSON.parse($('#sp-topics')?.textContent||'[]'),missions=JSON.parse($('#sp-game')?.textContent||'{}').missions||[];
let goalSeconds=DEFAULT_GOAL_SECONDS,hintOn=String(read('sp.hint')??'0')!=='0';
// Chủ đề gõ tay ("Family", "gia đình") khớp với danh sách chủ đề để có gợi ý (20/12).
const normTopic=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim().replace(/^(my|a|an|the) /,'');
const matchTopic=text=>{const n=normTopic(text);if(n.length<3)return null;return topics.find(t=>normTopic(t.en)===n||normTopic(t.vi)===n)||topics.find(t=>normTopic(t.en).split(' ').includes(n))||null};
const heading=document.createElement('div');heading.className='topic-heading';$('#prompt').before(heading);heading.append($('#prompt'));
const clearTopic=document.createElement('button');clearTopic.id='topic-clear';clearTopic.type='button';clearTopic.textContent='✕ Đổi';heading.append(clearTopic);
const scrollToRecorder=()=>root.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
clearTopic.onclick=()=>{gameUI.topicChange(true);$('#topic').value='';$('#custom-topic').value='';$('input[name=kind][value="free"]').checked=true;updatePrompt();scrollToRecorder()};
$('#topic').parentElement.hidden=false;
function updatePrompt(){
const custom=$('#custom-topic').value.trim(),topic=topics.find(t=>t.en===$('#topic').value),mission=missions.find(m=>m.id===root.dataset.missionId),item=mission||(custom?matchTopic(custom):topic);
const title=mission?.title_en||custom||$('#topic').value,vi=item?.title_vi||item?.vi||'';
const prompt=$('#prompt');prompt.textContent=title?'Chủ đề: '+title+(vi?' · '+vi:''):'Con muốn kể điều gì hôm nay?';clearTopic.hidden=!title;
goalSeconds=Number(mission?.minutes)>0?Number(mission.minutes)*60:DEFAULT_GOAL_SECONDS;
const box=$('#hint-box');box.replaceChildren();
const line=(text,cls)=>{const p=document.createElement('p');p.textContent=text;if(cls)p.className=cls;box.append(p)};
line('💡 Dàn ý','outline-title');
const o=item?.outline||{open:'Hello! Today I want to talk about '+(title||'my day')+'.',points:[{idea_vi:'Ý 1: Con giới thiệu điều muốn kể.',starter:'First, …'},{idea_vi:'Ý 2: Con kể thêm một chi tiết.',starter:'Then, …'},{idea_vi:'Ý 3: Con nói cảm xúc hoặc lý do.',starter:'I like it because …'}],close:'That is my story. Thank you for listening!'};
line(o.open);for(const p of o.points||[]){line(p.idea_vi,'idea');line(p.starter)}line(o.close);
box.hidden=!hintOn;$('#hint-toggle').setAttribute('aria-pressed',String(hintOn));$('#hint-toggle').textContent='💡 '+(hintOn?'BẬT':'TẮT');
}
document.addEventListener('sp:mission-selected',updatePrompt);
$('#hint-toggle').onclick=()=>{hintOn=!hintOn;save('sp.hint',hintOn?'1':'0');updatePrompt()};
document.addEventListener('kd:sync-speaking',()=>{hintOn=String(read('sp.hint')??'0')!=='0';updatePrompt()});
$('#topic').onchange=$('#custom-topic').oninput=ev=>{const custom=ev.target.id==='custom-topic';if(!custom)$('#custom-topic').value='';else $('#topic').value='';gameUI.topicChange(custom);$('input[name=kind][value="'+(ev.target.value.trim()?'topic':'free')+'"]').checked=true;updatePrompt();if(!custom)scrollToRecorder()};
updatePrompt();
async function choose(f,src,measured=0){if(upBusy||!f)return;if(!f.size){send.disabled=true;report(Error('Tệp rỗng. Hãy chọn hoặc ghi lại bài.'));return}if(f.size>500*1024**2){send.disabled=true;report(Error('Tệp vượt quá 500 MB. Hãy chọn đoạn ngắn hơn.'));return}if(!supportedFile(f)){send.disabled=true;report(Error('Định dạng chưa hỗ trợ. Hãy chọn MOV, M4A, WEBM, MP4, MP3, WAV hoặc OGG.'));return}if(src!=='record')interviewMeta=null;file=f;await idb('put','last',f);if(interviewMeta)await idb('put','pvmeta',interviewMeta);else await idb('del','pvmeta');send.textContent='Gửi chấm';source=src;duration=measured;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=URL.createObjectURL(f);review.src=previewURL;review.hidden=false;send.disabled=false;$('#again').hidden=src!=='record';(()=>{let a=$('#dl');if(!a){a=document.createElement('a');a.id='dl';a.className='dl';$('#file-info').after(a)}a.href=previewURL;a.download=f.name;a.textContent='⬇ Tải video về máy (giữ bản sao trước khi gửi)';a.hidden=false})();let probing=false;
const info=()=>{if(file!==f)return;if(!measured&&Number.isFinite(review.duration)&&review.duration>0)duration=review.duration;$('#file-info').textContent=`${f.name} · ${(f.size/1048576).toFixed(1)} MB · ${duration>0?Math.round(duration):'?'} giây · tải khoảng ${Math.ceil(f.size/2097152)} giây`;if(duration>480)status.textContent='Chỉ chấm 8 phút đầu';if(probing&&duration>0){probing=false;review.currentTime=0}};
review.ondurationchange=review.ontimeupdate=info;
review.onloadedmetadata=()=>{info();if(!measured&&!duration){probing=true;try{review.currentTime=1e101}catch{probing=false}}};info();status.textContent=''}
$('#file').onchange=e=>choose(e.target.files[0],'file');$('#again').onclick=async()=>{if(busy)return;const wasInterview=interviewMeta?.kind==='interview';$('#pv-pending')?.remove();await discard();status.textContent='';$('#start').disabled=false;$('#record-panel').hidden=false;if(wasInterview)$('[data-speaking-tab=interview]')?.click()};
// Đang quay: khoá zoom (chụm 2 ngón, chạm đúp) và bôi chọn; chỉ nút Dừng nhận chạm (20/12).
const vp=document.querySelector('meta[name=viewport]'),vp0=vp&&vp.content,block=e=>{if(document.body.classList.contains('rec-full')&&!(e.target&&e.target.closest&&e.target.closest('#stop, #hint-toggle')))e.preventDefault()};
for(const ev of ['gesturestart','gesturechange','dblclick','selectstart','contextmenu'])document.addEventListener(ev,block,{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length===1&&e.target.closest?.('#hint-box'))return;block(e)},{passive:false});document.addEventListener('touchend',e=>{if(document.body.classList.contains('rec-full')&&e.touches.length===0&&!(e.target.closest&&e.target.closest('#stop, #hint-toggle')))e.preventDefault()},{passive:false});
const lockZoom=on=>{if(vp)vp.content=on?'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no':vp0;try{getSelection().removeAllRanges()}catch{}};
window.SpeakingSession.lockZoom=lockZoom;
// Safari vào toàn màn hình thật thì chỉ vẽ #record-panel: đưa dòng đếm ngược/đang ghi vào trong khung (20/12).
let statusHome=null;const statusIn=()=>{const s=$('#status'),p=$('#record-panel');if(s&&p&&s.parentNode!==p){statusHome=[s.parentNode,s.nextSibling];p.append(s)}},statusOut=()=>{const s=$('#status');if(s&&statusHome){statusHome[0].insertBefore(s,statusHome[1]);statusHome=null}};
const enterFull=()=>{lockZoom(true);statusIn();document.body.classList.add('rec-full');const el=$('#record-panel'),f=el.requestFullscreen||el.webkitRequestFullscreen;try{const r=f&&f.call(el);if(r&&r.catch)r.catch(()=>{})}catch{}},exitFull=()=>{document.body.classList.remove('rec-full');lockZoom(false);statusOut();try{const x=document.exitFullscreen||document.webkitExitFullscreen;if((document.fullscreenElement||document.webkitFullscreenElement)&&x){const r=x.call(document);if(r&&r.catch)r.catch(()=>{})}}catch{}};
$('#start').onclick=async()=>{if(busy)return;interviewMeta=null;busy=true;updatePrompt();$('#timer').classList.remove('goal-met');status.classList.remove('goal-met');$('#loud-reminder').hidden=true;$('#start').disabled=true;try{const video=$('#camera').checked;if(!liveOK(stream,video))status.textContent='Đang mở micro'+(video?'/camera':'')+'… Safari hỏi thì bấm "Cho phép".';stream=await getStream(video);if(video)enterFull();if(video){$('#live').hidden=false;$('#live').srcObject=stream;await $('#live').play()}for(let n=3;n;n--){status.textContent=String(n);await sleep(1000)}const types=video?['video/webm;codecs=vp8,opus','video/mp4']:['audio/webm;codecs=opus','audio/mp4'];const mime=types.find(t=>MediaRecorder.isTypeSupported(t));rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:32000,...(video?{videoBitsPerSecond:600000}:{})});const chunks=[];let ci=0;saveClear();rec.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);idb('put','c'+String(ci++).padStart(6,'0'),e.data)}};rec.onstop=()=>{const contestMeta=window.SpeakingContest?.details();if(contestMeta)interviewMeta=contestMeta;window.SpeakingContest?.stop();const elapsed=(Date.now()-started)/1000;release();$('#loud-reminder').hidden=true;const type=rec.mimeType;(async()=>{const f=new File(chunks,'bai-noi.'+(type.includes('mp4')?'mp4':'webm'),{type});await saveClear();await idb('put','last',f);if(contestMeta)await idb('put','pvmeta',contestMeta);return choose(f,'record',elapsed)})();$('#stop').hidden=true;exitFull();$('#start').disabled=false;busy=false};rec.start(1000);window.SpeakingContest?.start();const started=Date.now();status.textContent='● 00:00 / '+formatTime(window.SpeakingContest?.goal?.()||goalSeconds);$('#timer').textContent='00:00 / '+formatTime(window.SpeakingContest?.goal?.()||goalSeconds);$('#stop').hidden=false;recordCtx=new (window.AudioContext||window.webkitAudioContext)();recordAnalyser=recordCtx.createAnalyser();recordCtx.createMediaStreamSource(stream).connect(recordAnalyser);let quietSince=null;const meter=()=>{const a=new Uint8Array(recordAnalyser.fftSize);recordAnalyser.getByteTimeDomainData(a);const rms=Math.sqrt(a.reduce((s,v)=>s+((v-128)/128)**2,0)/a.length),now=Date.now();$('#volume').value=Math.min(1,rms*4);if(rec.state==='recording'&&now-started>=3000&&rms<QUIET_RMS_THRESHOLD){if(quietSince===null)quietSince=now;$('#loud-reminder').hidden=now-quietSince<QUIET_SECONDS*1000}else{quietSince=null;$('#loud-reminder').hidden=true}recordFrame=requestAnimationFrame(meter)};meter();timer=setInterval(()=>{const s=Math.floor((Date.now()-started)/1000);const mmss=String(s/60|0).padStart(2,'0')+':'+String(s%60).padStart(2,'0');$('#timer').textContent=mmss+' / '+formatTime(window.SpeakingContest?.goal?.()||goalSeconds);status.textContent=(s>=420?'Còn 1 phút · ':'● ')+mmss+' / '+formatTime(window.SpeakingContest?.goal?.()||goalSeconds);for(const el of [$('#timer'),status])el.classList.toggle('goal-met',s>=(window.SpeakingContest?.goal?.()||goalSeconds));if((window.SpeakingContest?.tick(s)||s>=480)&&rec.state==='recording')rec.stop()},250)}catch(e){release();stopStream();exitFull();busy=false;$('#start').disabled=false;if(e.name==='NotAllowedError')permissionHint.hidden=false;report(e)}};
$('#stop').onclick=()=>{if(rec&&rec.state==='recording')rec.stop()};
function supportedFile(f){const mime=String(f.type||'').split(';')[0].toLowerCase();return /^(audio|video)\/(webm|mp4|mpeg|mp3|wav|x-wav|ogg|quicktime|x-m4a)$/.test(mime)||(!mime||mime==='application/octet-stream')&&/\.(mov|m4a|webm|mp4|mp3|wav|ogg)$/i.test(f.name||'')}
async function post(body,tries=4){let error;for(let i=0;i<tries;i++){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),120000);try{const r=await fetch(root.dataset.url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),signal:controller.signal});if(!r.ok)throw Error('Máy nhận bài tạm lỗi ('+r.status+').');const data=await r.json();if(!data.ok)throw Error(data.error||data.err||'Máy chủ chưa nhận đủ bài.');return data}catch(e){error=e.name==='AbortError'?Error('Kết nối quá lâu. Bài vẫn được giữ trên máy.'):e;if(i<tries-1)await sleep([2000,5000,10000][i]||10000)}finally{clearTimeout(timeout)}}throw error}
function localISO(){const d=new Date(),offset=-d.getTimezoneOffset(),pad=n=>String(n).padStart(2,'0');return new Date(d.getTime()+offset*60000).toISOString().slice(0,-1)+(offset>=0?'+':'-')+pad(Math.floor(Math.abs(offset)/60))+':'+pad(Math.abs(offset)%60)}
function newId(){const d=new Date(),pad=n=>String(n).padStart(2,'0');let suffix='';const a=crypto.getRandomValues(new Uint8Array(6));for(const v of a)suffix+='abcdefghijklmnopqrstuvwxyz0123456789'[v%36];return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds())+'-'+suffix}
send.onclick=async()=>{
 if(!file||busy)return;
 busy=true;send.disabled=true;send.textContent='Đang gửi…';$('#file').disabled=true;upBusy=true;let accepted=false;
 try{
  if(!root.dataset.url)throw Error('Chưa cấu hình địa chỉ nhận bài.');
  await key(root.dataset.salt);await holdWake();
  const CH=2*1024**2,n=Math.ceil(file.size/CH);if(!n)throw Error('Tệp rỗng');
  let p=read('sp.pending'),have=[];
  if(!(p&&p.name===file.name&&p.size===file.size&&p.lastModified===file.lastModified&&p.n===n)){
   p={id:newId(),name:file.name,size:file.size,lastModified:file.lastModified,n,created:localISO()};save('sp.pending',p);
  }
  have=(await post({v:2,a:'have',id:p.id})).have||[];
  const start=performance.now();let bytes=0,transferred=0,stopped=false;
  const show=()=>{if(autoRunning){const pct=bytes/file.size*100;autoDialog.querySelector('progress').value=pct;autoDialog.querySelector('.pv-send-percent').textContent=Math.round(pct)+'%';}$('#progress').value=bytes/file.size*100;status.textContent=`${Math.round(bytes/file.size*100)}% · ${(bytes/1048576).toFixed(1)} MB. Giữ màn hình sáng khi đang tải.`};
  const todo=[];for(let i=0;i<n;i++){if(have.includes(i))bytes+=Math.min(CH,file.size-i*CH);else todo.push(i)}show();let q=0;
  const work=async()=>{try{while(!stopped&&q<todo.length){const i=todo[q++],chunk=file.slice(i*CH,(i+1)*CH),data=await pack(await chunk.arrayBuffer(),root.dataset.salt);await post({v:2,a:'chunk',id:p.id,i,n,data});transferred+=chunk.size;bytes+=chunk.size;show()}}catch(e){stopped=true;throw e}};
  const workers=await Promise.allSettled([work(),work(),work()]);const failed=workers.find(w=>w.status==='rejected');if(failed)throw failed.reason;
  if(autoRunning)autoDialog.querySelector('.pv-send-phase').textContent='Đang hoàn tất…';
  const meta=p.meta||{team:gameUI.team(),mission_id:root.dataset.missionId||undefined,topic:$('#custom-topic').value.trim()||$('#topic').value||'Tự do',kind:$('input[name=kind]:checked').value,filename:file.name,mime:file.type,size:file.size,source,created:p.created||localISO(),duration_s:duration,...(interviewMeta||{})};
  p.meta=meta;save('sp.pending',p);
  await post({v:2,a:'done',id:p.id,n,meta:await pack(new TextEncoder().encode(JSON.stringify(meta)),root.dataset.salt)});
  accepted=true;remoteStatus[p.id]={status:'received'};
  save('sp.sent',[...(read('sp.sent')||[]).filter(s=>s.id!==p.id),{id:p.id,topic:meta.topic,created:meta.created}]);
  save('sp.pending',null);await saveClear();sent();file=null;interviewMeta=null;
  status.textContent='Đã nhận bài, mã '+p.id+'. Kết quả thường có sau 5–8 phút. Bố mẹ có thể tải bản ghi về máy.';
 }catch(e){status.textContent='Chưa xác nhận nhận bài. '+(e.message||'Mất kết nối với máy nhận bài.')+' Bản ghi vẫn được giữ. Bấm Thử lại để gửi tiếp.';send.textContent='Thử lại'}
 finally{upBusy=false;busy=false;send.disabled=accepted;$('#file').disabled=false;if(accepted)send.textContent='Đã nhận bài';if(wakeLock){try{await wakeLock.release()}catch{}wakeLock=null}}
};
}
function initCompact(){
const main=document.querySelector('.sp-compact');if(!main||main.dataset.compactReady)return;main.dataset.compactReady='1';
const params=new URLSearchParams(location.search),mission=params.get('mission')||'';
const school=/^nshn-/.test(mission)?'nshn':/^ans-/.test(mission)?'ans':params.get('school')||main.dataset.scheduledSchool;
if(['ans','nshn'].includes(school))$('#pv-school').value=school;
const show=(tab,force=false)=>{if(!force&&window.SpeakingSession?.isBusy())return;$('#record-panel').hidden=false;all('[data-speaking-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.speakingTab===tab)));$('#topic-work').hidden=tab!=='topic';$('#interview-work').hidden=tab!=='interview';if($('#contest-work'))$('#contest-work').hidden=tab!=='contest';const recorder=$('#sp-root');if(tab==='contest')$('#contest-recorder').append(recorder);else if(recorder.parentElement.id==='contest-recorder')$('#topic-work').insertBefore(recorder,$('#sp-phrases'));document.dispatchEvent(new CustomEvent('sp:tab',{detail:tab}));try{if(!params.size)localStorage.setItem('sp.lastTab',tab)}catch{}};
let saved;try{saved=localStorage.getItem('sp.lastTab')}catch{}
show(params.get('mode')==='interview'||/^(ans|nshn)-/.test(mission)||(!params.size&&main.dataset.scheduledSchool)?'interview':!params.size&&saved==='interview'?'interview':'topic');
all('[data-speaking-tab]').forEach(b=>b.onclick=()=>show(b.dataset.speakingTab));
all('[data-segment]').forEach(b=>b.onclick=()=>{const select=$('#'+b.dataset.segment);select.value=b.dataset.value;select.dispatchEvent(new Event('change'));sync()});
function sync(){all('[data-segment]').forEach(b=>b.setAttribute('aria-pressed',String($('#'+b.dataset.segment).value===b.dataset.value)))}
all('#pv-school,#pv-lang').forEach(s=>s.addEventListener('change',sync));$('#pv-school').dispatchEvent(new Event('change'));
$('#open-map').onclick=()=>{$('#speaking-more').open=true;};
document.addEventListener('pv:recorded',()=>{show('topic',true);$('#record-panel').hidden=true;$('#review').scrollIntoView({block:'center'})});
}
const scan=()=>{initCompact();const r=$('#sp-root');if(r)init(r)};new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});scan();
})();

(()=>{'use strict';
// Trang mã hoá: nội dung chỉ có sau khi mở khoá, nên chờ #wallet-data xuất hiện rồi mới chạy.
function init(node){const d=JSON.parse(node.textContent),f=document.querySelector('#wallet-form'),status=document.querySelector('#wallet-status'),box=document.querySelector('#wallet-ledger');let entries=d.wallet.ledger,pending=null;const money=x=>x.toLocaleString('vi-VN')+'đ',labels={withdraw:'Rút',bonus:'Thưởng',deduct:'Trừ',cap:'Trần tuần'};f.elements.date.value=new Date().toLocaleDateString('en-CA');
const balance=()=>Math.max(0,d.wallet.earned_total+entries.reduce((n,x)=>n+(x.type==='cap'?0:x.amount*(x.type==='bonus'?1:-1)),0));
function render(){document.querySelector('#wallet-summary').textContent='Số dư '+money(balance())+' · Tổng kiếm '+money(d.wallet.earned_total)+' · Tuần '+money(d.wallet.this_week)+' · Năm '+d.wallet.year+' '+money(d.wallet.this_year);box.replaceChildren();const table=document.createElement('table');table.innerHTML='<thead><tr><th>Ngày</th><th>Loại</th><th>Số tiền</th><th>Ghi chú</th><th></th></tr></thead>';const tbody=document.createElement('tbody');table.append(tbody);box.append(table);[...entries].reverse().forEach(x=>{const row=document.createElement('tr'),b=document.createElement('button');for(const text of [x.date,labels[x.type],money(x.amount),x.note]){const cell=document.createElement('td');cell.textContent=text;row.append(cell)}const action=document.createElement('td');b.textContent='Xoá';b.onclick=()=>{pending=x.id;document.querySelector('#wallet-delete').hidden=false;};action.append(b);row.append(action);tbody.append(row);});}
async function put(payload){const pin=f.elements.pin.value;f.elements.pin.value='';status.textContent='Đang lưu…';try{const r=await fetch(d.url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({a:'wallet_put',pin,...payload})});const v=await r.json();if(!v.ok)throw Error(v.err||'Không lưu được');entries=v.entries;render();status.textContent='Đã lưu, số dư trên trang của con cập nhật ở lần dựng trang tới';}catch(e){status.textContent=e.message;} }
f.onsubmit=e=>{e.preventDefault();if(['withdraw','deduct'].includes(f.elements.type.value)&&Number(f.elements.amount.value)>balance()){status.textContent='Số dư chỉ còn '+money(balance());return;}put({op:'add',entry:{type:f.elements.type.value,amount:Number(f.elements.amount.value),date:f.elements.date.value,note:f.elements.note.value}});};document.querySelector('#wallet-delete-no').onclick=()=>document.querySelector('#wallet-delete').hidden=true;document.querySelector('#wallet-delete-yes').onclick=()=>{document.querySelector('#wallet-delete').hidden=true;put({op:'delete',id:pending});};render();}
const ready=()=>{const n=document.querySelector('#wallet-data');if(n&&!n.dataset.init){n.dataset.init='1';init(n);return true}return false};
if(!ready()){const mo=new MutationObserver(()=>{if(ready())mo.disconnect()});mo.observe(document.documentElement,{childList:true,subtree:true})}
})();

﻿(()=>{
let active=false,running=false,question=null,recordedTopic=null;
const $=s=>document.querySelector(s);
const bank=()=>JSON.parse($('#contest-questions').textContent);
function prompt(){if(!active||running)return;$('#contest-clock').textContent='Nói 2:00 · Trả lời 1:00';$('#contest-question').textContent='';}
document.addEventListener('sp:tab',e=>{active=e.detail==='contest';if(active)prompt()});
document.addEventListener('change',e=>{if(e.target.id==='contest-topic')prompt()});
const format=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
window.SpeakingContest={
goal(){return running?180:0},
start(){running=active;question=null;recordedTopic=$('#contest-topic').value;if(running){$('#contest-topic').disabled=true;$('#contest-question').textContent='';}},
tick(seconds){if(!running)return false;const answering=seconds>=120;
if(answering&&!question){const questions=bank();question=questions[Math.floor(Math.random()*questions.length)];$('#contest-question').textContent=question[0]+' — '+question[1];}
$('#contest-clock').textContent=(answering?'Trả lời ':'Nói ')+format(Math.max(0,(answering?180:120)-seconds));return seconds>=180;},
details(){return running?{topic:'EOV practice: '+recordedTopic+(question?' | Judge: '+question[0]:''),kind:'topic',mission_id:null}:null;},
stop(){if(running){running=false;$('#contest-topic').disabled=false;}}
};
})();
