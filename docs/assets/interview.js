(()=>{'use strict';
const $=s=>document.querySelector(s),C=window.InterviewCore;
function resultInit(){
 document.querySelectorAll('.pv-result-picture:not([data-ready])').forEach(img=>{img.dataset.ready='1';window.SpeakingAssets.load(img).catch(()=>{});});
 document.querySelectorAll('.pv-clip:not([data-ready])').forEach(button=>{button.dataset.ready='1';button.onclick=async()=>{const video=$('#child-video')||$('#child-audio');if(!video)return;await window.SpeakingAssets.load(video);video.hidden=false;video.currentTime=+button.dataset.t;await video.play();};});
}
function init(){
 resultInit();
 const home=$('#pv-home');if(!home||home.dataset.ready)return;home.dataset.ready='1';
 const stage=$('#pv-stage'),audio=$('#pv-audio'),start=$('#pv-start'),done=$('#pv-done'),repeat=$('#pv-repeat');
 stage.addEventListener('gesturestart',event=>event.preventDefault(),{passive:false});
 stage.addEventListener('touchmove',event=>{if(event.touches.length>1)event.preventDefault();},{passive:false});
 const params=new URLSearchParams(location.search),scale=params.get('pvtest')==='1'?0.1:1;
 for(const [key,id,allowed] of [['school','pv-school',['ans','nshn']],['lang','pv-lang',['en','vi','mix']]])if(allowed.includes(params.get(key)))$('#'+id).value=params.get(key);
 if(params.get('mode')==='interview')home.scrollIntoView();
 let bank,stream,rec,ctx,analyser,frame,started,questions,records,askedHistory=[],index=-1,current,state,playing=false,transition=false,running=false,token=0;
 const seconds=()=> (performance.now()-started)/1000;
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function error(e){$('#pv-error').textContent=e.message||String(e);}
 async function resource(path,mime){
  const holder=document.createElement('audio');holder.dataset.src=path;holder.dataset.mime=mime;
  await window.SpeakingAssets.load(holder);return holder.src;
 }
 async function say(path){
  if(!path)throw Error('Chưa có âm thanh câu hỏi. Hãy tạo đủ âm thanh trước khi luyện.');
  playing=true;done.disabled=true;repeat.disabled=true;
  try{const src=await resource(path,'audio/mpeg');if(!running)return;audio.src=src;
   await new Promise((resolve,reject)=>{audio.onended=resolve;audio.onerror=()=>reject(Error('Không phát được câu hỏi.'));audio._finish=resolve;audio.play().catch(reject);});
  }finally{playing=false;if(state){state.quiet=0;state.last=null;}done.disabled=false;repeat.disabled=false;}
 }
 function cleanup(){window.SpeakingSession?.setBusy(false);window.SpeakingSession?.lockZoom(false);cancelAnimationFrame(frame);audio.pause();audio._finish?.();stream?.getTracks().forEach(t=>t.stop());ctx?.close();$('#pv-camera').srcObject=null;stage.hidden=true;start.disabled=false;document.documentElement.style.overflow='';if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
 function finish(){if(!running)return;running=false;++token;audio.pause();audio._finish?.();if(rec?.state==='recording')rec.stop();else cleanup();}
 async function advance(reason){
  if(!running||transition)return;transition=true;const myToken=token;
  if(current){current.t_end=seconds();current.ended_by=reason;records.push(current);current=null;}
  audio.pause();audio._finish?.();
  if(reason==='stop'){finish();return;}
  try{
   if(index>=questions.length-1){await say(bank.leads[questions[index].lang+'-end']);finish();return;}
   await delay(800*scale);if(!running||myToken!==token)return;
   const q=questions[++index];state=C.speechState();
   askedHistory=[...askedHistory.filter(id=>id!==q.id),q.id].slice(-1000);
   try{localStorage.setItem('pv.asked',JSON.stringify(askedHistory));}catch{}
   current={id:q.id,lang:q.lang,text:q.text,...(q.picture?{picture:q.picture}:{}),t_ask:seconds()};
   $('#pv-question').textContent=q.text;$('#pv-count').textContent=`Câu ${index+1}/10`;$('#pv-hint').textContent='';
   const picture=$('#pv-picture');picture.hidden=true;picture.removeAttribute('src');
   if(q.picture){picture.src=await resource(q.picture,q.picture.includes('.svg')?'image/svg+xml':'image/png');picture.hidden=false;}
   await say(q.audio);
  }catch(e){error(e);if(current){current.t_end=seconds();current.ended_by='stop';records.push(current);current=null;}finish();}
  finally{transition=false;}
 }
 function meter(){
  if(!running)return;
  if(current&&seconds()-current.t_ask>=C.MAX_SECONDS*scale&&transition){audio.pause();audio._finish?.();}
  if(current&&!transition){const bytes=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(bytes);
   const rms=Math.sqrt(bytes.reduce((s,v)=>s+((v-128)/128)**2,0)/bytes.length),elapsed=seconds()-current.t_ask;
   $('#pv-clock').textContent=Math.floor(elapsed)+' giây';
   const reason=C.sample(state,{time:seconds(),rms,playing,elapsed,silence:current.picture?C.PICTURE_SILENCE_SECONDS:C.SILENCE_SECONDS},scale);
   if(state.answer&&current.t_answer_start===undefined)current.t_answer_start=state.firstVoice;
   if(!state.answer&&!playing&&elapsed>=20*scale)$('#pv-hint').textContent='Con nghĩ thêm chút nhé, nói to lên nào 🔊';
   if(reason)advance(reason);
  }frame=requestAnimationFrame(meter);
 }
 start.onclick=async()=>{
  if(running||window.SpeakingSession?.isBusy())return;start.disabled=true;$('#pv-error').textContent='';window.SpeakingSession?.setBusy(true);
  // Unlock this same audio element synchronously inside the user gesture.
  audio.src='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  const unlocked=audio.play();if(unlocked)unlocked.then(()=>audio.pause()).catch(()=>{});
  try{
   bank=await fetch(await resource(home.dataset.bank||'pv-bank.json','application/json')).then(r=>{if(!r.ok)throw Error('Không tải được ngân hàng câu hỏi.');return r.json();});
   const school=$('#pv-school').value,mode=$('#pv-lang').value;
   let asked=[];try{asked=JSON.parse(localStorage.getItem('pv.asked')||'[]');if(!Array.isArray(asked))asked=[];}catch{}
   questions=C.selectQuestions(bank.questions,school,mode,asked);
   askedHistory=asked;
   if(questions.some(q=>!q.audio)||!bank.leads[questions[0].lang+'-intro']||!bank.leads[questions[9].lang+'-end'])throw Error('Chưa tạo đủ âm thanh phỏng vấn.');
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video:{facingMode:'user',width:{ideal:854},height:{ideal:480}}});
   stage.hidden=false;document.documentElement.style.overflow='hidden';window.SpeakingSession?.lockZoom(true);stage.requestFullscreen?.().catch(()=>{});
   $('#pv-camera').srcObject=stream;await $('#pv-camera').play();
   ctx=new(window.AudioContext||window.webkitAudioContext)();await ctx.resume();analyser=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(analyser);
   const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:600000,audioBitsPerSecond:32000});const chunks=[];let chunkIndex=0;
   await window.SpeakingSession?.clear();
   rec.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);window.SpeakingSession?.store('put','c'+String(chunkIndex++).padStart(6,'0'),e.data);window.SpeakingSession?.store('put','pvmeta',{kind:'interview',mission_id:null,school,lang_mode:mode,questions:records,topic:'Phỏng vấn '+(school==='ans'?'ANS':'Ngôi Sao HN')+' · '+({en:'Tiếng Anh',vi:'Tiếng Việt',mix:'Trộn'}[mode])});}};
   rec.onstop=()=>{if(current){current.t_end=seconds();current.ended_by='stop';records.push(current);current=null;}running=false;++token;const duration=seconds(),meta={kind:'interview',mission_id:null,school,lang_mode:mode,questions:records,topic:'Phỏng vấn '+(school==='ans'?'ANS':'Ngôi Sao HN')+' · '+({en:'Tiếng Anh',vi:'Tiếng Việt',mix:'Trộn'}[mode])};
    const file=new File(chunks,'phong-van.'+(rec.mimeType.includes('mp4')?'mp4':'webm'),{type:rec.mimeType});cleanup();document.dispatchEvent(new CustomEvent('pv:recorded',{detail:{file,meta,duration}}));};
   records=[];current=null;index=-1;state=null;transition=false;running=true;++token;started=performance.now();rec.start(1000);meter();
   transition=true;await say(bank.leads[questions[0].lang+'-intro']);transition=false;if(running)advance('button');
  }catch(e){error(e);if(running)finish();else cleanup();}
 };
 done.onclick=()=>{if(!playing&&current&&seconds()-current.t_ask>=1)advance('button');};
 repeat.onclick=async()=>{if(playing||transition||!current)return;state=C.speechState();try{await say(questions[index].audio);}catch(e){error(e);}};
 $('#pv-stop').onclick=()=>{if(transition){if(current){current.t_end=seconds();current.ended_by='stop';records.push(current);current=null;}finish();}else advance('stop');};
 window.addEventListener('pagehide',()=>{if(running)finish();});
}
new MutationObserver(init).observe(document.documentElement,{childList:true,subtree:true});init();
})();
