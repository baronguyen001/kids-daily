/* Pure interview selection and speech endpoint detection; Safari 17 compatible. */
(function(root){'use strict';
const RMS_THRESHOLD=0.025, SPEECH_SECONDS=0.4, SILENCE_SECONDS=3, PICTURE_SILENCE_SECONDS=5, MAX_SECONDS=120, PICTURE_SLOT=4;
function selectQuestions(bank,school,mode,asked=[],random=Math.random){
 const recent=new Map(asked.map((id,i)=>[id,i]));
 const pool=bank.filter(q=>q.school===school&&(mode==='mix'||q.lang===mode)).map(q=>({q,tie:random()}));
 const selected=[], groups=new Map();
 const identity=q=>(q.school==='ans'||q.group==='story')?q.id.replace(/-(en|vi)$/,''):q.id;
 for(let i=0;i<10;i++){
  const lang=mode==='mix'?(i%2?'vi':'en'):mode;
  let candidates=pool.filter(x=>x.q.lang===lang&&!selected.some(q=>identity(q)===identity(x.q)));
  if(i===0){const opener=(pool.find(x=>x.q.lang===lang)||{q:{}}).q.group;const open=candidates.filter(x=>x.q.group===opener&&!x.q.picture);if(open.length)candidates=open;}
  else if(i===PICTURE_SLOT){const pics=candidates.filter(x=>x.q.picture);if(pics.length)candidates=pics;}
  else candidates=candidates.filter(x=>!x.q.picture).length?candidates.filter(x=>!x.q.picture):candidates;
  candidates.sort((a,b)=>{
   const ar=recent.has(a.q.id),br=recent.has(b.q.id);
   return (groups.get(a.q.group)||0)-(groups.get(b.q.group)||0)||Number(ar)-Number(br)||(ar&&br?recent.get(a.q.id)-recent.get(b.q.id):0)||a.tie-b.tie;
  });
  if(!candidates.length)throw Error('Chưa đủ câu hỏi cho buổi phỏng vấn.');
  const q=candidates[0].q;selected.push(q);groups.set(q.group,(groups.get(q.group)||0)+1);
 }
 return selected;
}
function speechState(){return {voiced:0,quiet:0,last:null,firstVoice:null,answer:false};}
function sample(state,{time,rms,playing=false,elapsed,silence=SILENCE_SECONDS},scale=1){
 const dt=state.last===null?0:Math.max(0,Math.min(0.25,time-state.last));state.last=time;
 if(elapsed>=MAX_SECONDS*scale)return 'timeout';
 if(playing){state.quiet=0;return null;}
 if(rms>RMS_THRESHOLD){if(state.firstVoice===null)state.firstVoice=time-dt;state.voiced+=dt;state.quiet=0;if(state.voiced>=SPEECH_SECONDS*scale)state.answer=true;}
 else if(state.answer)state.quiet+=dt;
 return state.answer&&state.quiet>=silence*scale?'silence':null;
}
const api={selectQuestions,speechState,sample,RMS_THRESHOLD,SPEECH_SECONDS,SILENCE_SECONDS,PICTURE_SILENCE_SECONDS,PICTURE_SLOT,MAX_SECONDS};
if(typeof module!=='undefined')module.exports=api;else root.InterviewCore=api;
})(typeof window!=='undefined'?window:globalThis);
