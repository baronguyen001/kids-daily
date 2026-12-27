/* Pure interview selection and speech endpoint detection; Safari 17 compatible. */
(function(root){'use strict';
const RMS_THRESHOLD=0.025, SPEECH_SECONDS=0.4, SILENCE_SECONDS=3, PICTURE_SILENCE_SECONDS=5, MAX_SECONDS=120, PICTURE_SLOT=6;
function selectQuestions(bank,school,mode,asked=[],random=Math.random,retry=null){
 if(retry!==null)return retry.map(id=>bank.find(q=>q.id===id)).filter(Boolean);
 const recent=new Map(asked.map((id,i)=>[id,i]));
 const pool=bank.filter(q=>q.school===school&&(mode==='mix'||q.lang===mode)).map(q=>({q,tie:random()}));
 const openingLang=mode==='mix'?(school==='ans'?'en':'vi'):mode;
 const selected=[1,2,3].map(n=>bank.find(q=>q.id===`OPEN-${n}-${openingLang}`)), groups=new Map();
 const duplicate=q=>/what[’']?s your name|how old are you|what[’']?s your school|which school|what class|tell me.*yourself|con tên|con mấy tuổi|con đang học lớp|giới thiệu.*mình/i.test(q.text);
 const identity=q=>(q.school==='ans'||q.group==='story')?q.id.replace(/-(en|vi)$/,''):q.id;
 for(let i=0;i<10;i++){
  const lang=mode==='mix'?(i%2?'vi':'en'):mode;
  let candidates=pool.filter(x=>x.q.lang===lang&&!selected.some(q=>identity(q)===identity(x.q)));
  const level=i<3?1:i<7?2:3, picture=i===PICTURE_SLOT-3;
  candidates=candidates.filter(x=>!duplicate(x.q)&&Boolean(x.q.picture)===picture&&(!picture||x.q.level===2));
  candidates.sort((a,b)=>{
   const ar=recent.has(a.q.id),br=recent.has(b.q.id);
   return Math.abs(a.q.level-level)-Math.abs(b.q.level-level)||Number(ar)-Number(br)||(ar&&br?recent.get(a.q.id)-recent.get(b.q.id):0)||(groups.get(a.q.group)||0)-(groups.get(b.q.group)||0)||a.tie-b.tie;
  });
  if(!candidates.length)throw Error('Chưa đủ câu hỏi cho buổi phỏng vấn.');
  const q=candidates[0].q;selected.push(q);groups.set(q.group,(groups.get(q.group)||0)+1);
 }
 return selected.slice(0,3).concat(selected.slice(3).sort((a,b)=>a.level-b.level));
}
function showHint(state,time){state.quiet=0;state.last=null;state.holdUntil=time+8;}
function noiseThreshold(values){return Math.min(.12,Math.max(.02,(values.reduce((a,b)=>a+b,0)/Math.max(1,values.length))*3));}
function silenceFor(q){return q.parent?3:q.picture?5:({1:3,2:4,3:5}[q.level]||3);}
function questionRecord(q,time){return {id:q.id,lang:q.lang,hint_level:0,text_shown:q.lang!=='en',repeats:0,...(q.parent?{parent:q.parent}:{}),t_ask:+time.toFixed(2)};}
function speechState(){return {voiced:0,quiet:0,last:null,firstVoice:null,answer:false};}
function sample(state,{time,rms,playing=false,elapsed,threshold=RMS_THRESHOLD,silence=SILENCE_SECONDS},scale=1){
 const dt=state.last===null?0:Math.max(0,Math.min(0.25,time-state.last));state.last=time;
 if(time<(state.holdUntil||0)){state.quiet=0;return null;}
 if(elapsed>=MAX_SECONDS*scale)return 'timeout';
 if(playing){state.quiet=0;return null;}
 if(rms>threshold){if(state.firstVoice===null)state.firstVoice=time-dt;state.voiced+=dt;state.quiet=0;if(state.voiced>=SPEECH_SECONDS*scale)state.answer=true;}
 else if(state.answer)state.quiet+=dt;
 return state.answer&&state.quiet>=silence*scale?'silence':null;
}
// Bỏ câu mẫu trong khoảng ngày cấu hình; bật cờ thì giữ mẫu cho 3 chủ đề (bản thân, gia đình, sở thích).
function homNay(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function docCauHinh(doc){const n=doc.querySelector('[data-an-mau]');if(!n)return null;try{return JSON.parse(n.getAttribute('data-an-mau'));}catch{return null;}}
function trongKhoang(cfg,ngay){return !!cfg&&ngay>=cfg.tu&&ngay<=cfg.den;}
function anMau(cfg,ngay,nhom){return trongKhoang(cfg,ngay)&&!(cfg.giu_mau_3_chu_de===true&&cfg.nhom_giu.includes(String(nhom)));}
function locDanY(cfg,ngay,outline){if(!outline||!trongKhoang(cfg,ngay))return outline||null;if(cfg.giu_mau_3_chu_de!==true)return null;return {open:outline.open,points:(outline.points||[]).filter(p=>cfg.y_dan_y_giu.includes(p.idea_vi)),close:''};}
const api={homNay,docCauHinh,trongKhoang,anMau,locDanY,noiseThreshold,silenceFor,selectQuestions,speechState,sample,showHint,questionRecord,RMS_THRESHOLD,SPEECH_SECONDS,SILENCE_SECONDS,PICTURE_SILENCE_SECONDS,PICTURE_SLOT,MAX_SECONDS};
if(typeof module!=='undefined')module.exports=api;else root.InterviewCore=api;
})(typeof window!=='undefined'?window:globalThis);
