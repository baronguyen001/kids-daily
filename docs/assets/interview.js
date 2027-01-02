(()=>{'use strict';
const $=s=>document.querySelector(s),C=window.InterviewCore;
function resultInit(){
 const cfg=C.docCauHinh(document);document.querySelectorAll('.pv-mau').forEach(el=>{el.hidden=C.anMau(cfg,C.homNay(),el.dataset.nhom);});
 document.querySelectorAll('.pv-sample-play:not([data-ready])').forEach(b=>{b.dataset.ready='1';b.onclick=async()=>{const a=b.nextElementSibling;try{await window.SpeakingAssets.load(a);await a.play();}catch(e){if(!window.SpeakingSound?.failed(e,b))b.textContent='Chưa nghe được, con thử lại nhé';}};});
 document.querySelectorAll('.pv-result-picture:not([data-ready])').forEach(img=>{img.dataset.ready='1';window.SpeakingAssets.load(img).catch(()=>{});});
 document.querySelectorAll('.pv-clip:not([data-ready])').forEach(button=>{button.dataset.ready='1';button.onclick=async()=>{const video=$('#child-video')||$('#child-audio');if(!video)return;
  // Trang chỉ ghi giờ bắt đầu từng câu: câu này hết khi câu kế bắt đầu; câu cuối nghe tới hết buổi.
  const from=+button.dataset.t,end=Math.min(...[...document.querySelectorAll('.pv-clip')].map(b=>+b.dataset.t).filter(t=>t>from));
  try{await window.SpeakingAssets.load(video);video.hidden=false;video.ontimeupdate=null;video.currentTime=from;video.ontimeupdate=()=>{if(!video.seeking&&video.currentTime>=end){video.ontimeupdate=null;video.pause();}};await video.play();}catch(e){if(!window.SpeakingSound?.failed(e,button))button.textContent='Chưa nghe được, con thử lại nhé';}};});
}
function init(){
 resultInit();
 const home=$('#pv-home');if(!home||home.dataset.ready)return;home.dataset.ready='1';
 const stage=$('#pv-stage'),audio=$('#pv-audio'),start=$('#pv-start'),done=$('#pv-done'),repeat=$('#pv-repeat');
 stage.addEventListener('gesturestart',event=>event.preventDefault(),{passive:false});
 stage.addEventListener('touchmove',event=>{if(event.touches.length>1)event.preventDefault();},{passive:false});
 const params=new URLSearchParams(location.search),scale=params.get('pvtest')==='1'?0.1:1;
 for(const [key,id,allowed] of [['school','pv-school',['ans','nshn']],['lang','pv-lang',['en','vi','mix']]])if(allowed.includes(params.get(key))&&(key!=='school'||!/^(ans|nshn)-/.test(params.get('mission')||''))){$('#'+id).value=params.get(key);$('#'+id).dispatchEvent(new Event('change'));}

 let session=null,wake=null,threshold=.025,activeQuestion,followups=new Set(),follow=false,lastPraise=0;
 let bank,stream,rec,ctx,analyser,frame,started,questions,records,askedHistory=[],index=-1,current,state,playing=false,transition=false,running=false,token=0,completedSession=false;
 const seconds=()=> (performance.now()-started)/1000;
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function error(e){$('#pv-error').textContent=e.message||String(e);}
 async function resource(path,mime){
  const holder=document.createElement('audio');holder.dataset.src=path;holder.dataset.mime=mime;
  await window.SpeakingAssets.load(holder);return holder.src;
 }
 const valid=t=>running&&t===token;
 function bounded(p,ms=15000){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Quá thời gian chờ')),ms);})]).finally(()=>clearTimeout(timer));}
 async function holdWake(){const t=token;try{if(!wake&&running&&navigator.wakeLock){const w=await navigator.wakeLock.request('screen');if(!valid(t)){w.release();return;}wake=w;w.onrelease=()=>{if(wake===w)wake=null;};}}catch{}}
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')holdWake();});
 async function say(path,direct=false){
  const t=token;if(!path||!valid(t))return;
  playing=true;done.disabled=true;repeat.disabled=true;
  try{const src=direct?audio.src:await bounded(resource(path,'audio/mpeg'));if(!valid(t))return;audio.src=src;audio.dataset.path=path;
   audio.playbackRate=(current?.repeats||0)>=2?.85:1;audio.preservesPitch=true;
   await new Promise(resolve=>{let timer,settled=false;const end=()=>{if(settled)return;settled=true;clearTimeout(timer);audio.onended=null;audio.onerror=null;audio.onloadedmetadata=null;resolve();};
    audio.onended=end;audio.onerror=end;audio._finish=end;
    timer=setTimeout(()=>{audio.pause();end();},20000*scale);
    audio.onloadedmetadata=()=>{if(settled)return;clearTimeout(timer);timer=setTimeout(()=>{audio.pause();end();},(Number.isFinite(audio.duration)?audio.duration+3:20)*1000*scale);};
    const p=audio.play();p?.catch(()=>{if(settled)return;if(valid(t))$('#pv-listen').hidden=false;end();});
   });if(!valid(t))return;
  }catch(e){if(valid(t)){$('#pv-listen').hidden=false;error(e);}}
  finally{if(valid(t)){playing=false;if(state){state.quiet=0;state.last=null;}done.disabled=false;repeat.disabled=false;}}
 }
 function cleanup(){wake?.release().catch(()=>{});wake=null;window.SpeakingSession?.setBusy(false);window.SpeakingSession?.lockZoom(false);cancelAnimationFrame(frame);audio.pause();audio._finish?.();stream?.getTracks().forEach(t=>t.stop());ctx?.close();$('#pv-camera').srcObject=null;stage.hidden=true;start.disabled=false;document.documentElement.style.overflow='';if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
 function finish(){if(!running)return;running=false;++token;audio.pause();audio._finish?.();if(rec?.state==='recording')rec.stop();else cleanup();}
 async function advance(reason){
  if(!running||transition)return;transition=true;const myToken=token;
  const completed=current;if(current){current.t_end=+seconds().toFixed(2);current.ended_by=reason;records.push(current);current=null;}
  audio.pause();audio._finish?.();
  if(reason==='stop'){finish();return;}
  try{
      if(completed&&(!followups.has(questions[index].id)||follow)){
    const lang=questions[index].lang;const choices=[1,2,3,4,5,6].filter(n=>n!==lastPraise&&bank.leads[lang+'-praise-'+n]);
    if(choices.length){lastPraise=choices[Math.floor(Math.random()*choices.length)];await say(bank.leads[lang+'-praise-'+lastPraise]);if(!valid(myToken))return;}
    if(index===7&&bank.leads[lang+'-half']){await say(bank.leads[lang+'-half']);if(!valid(myToken))return;for(let n=3;n;n--){$('#pv-clock').textContent='Nghỉ '+n;await delay(1000*scale);if(!valid(myToken))return;}}
   }
   if(index>=questions.length-1&&(follow||!followups.has(questions[index].id))){await say(bank.leads[questions[index].lang+'-end']);if(!valid(myToken))return;completedSession=true;finish();return;}
   await delay(800*scale);if(!running||myToken!==token)return;
   let q;
   if(!follow&&index>=0&&followups.has(questions[index].id)){const main=questions[index];q={...main.followup,id:main.id+'#f',parent:main.id,lang:main.lang};follow=true;}
   else{follow=false;q=questions[++index];}
   activeQuestion=q;state=C.speechState();done.disabled=false;repeat.disabled=false;
   askedHistory=[...askedHistory.filter(id=>id!==q.id),q.id].slice(-600);
   try{localStorage.setItem('pv.asked',JSON.stringify(askedHistory));}catch{}
   current=C.questionRecord(q,seconds());
   $('#pv-question').textContent=q.lang==='en'?'👂 Nghe cô hỏi nhé':q.text;$('#pv-show').hidden=q.lang!=='en';$('#pv-follow').textContent=follow?'Hỏi thêm':'';$('#pv-listen').hidden=true;$('#pv-count').textContent=`Câu ${index+1}/${questions.length}`;$('#pv-hint').textContent='';$('#pv-help-text').textContent='';$('#pv-help').textContent='💡 Gợi ý';
   $('#pv-help').hidden=C.anMau(C.docCauHinh(document),C.homNay(),(follow?questions[index]:q).group);
   const picture=$('#pv-picture');picture.hidden=true;picture.removeAttribute('src');
   if(q.picture){const src=await bounded(resource(q.picture,q.picture.includes('.svg')?'image/svg+xml':'image/png'));if(!valid(myToken))return;picture.src=src;picture.hidden=false;}
   await say(q.audio);if(!valid(myToken))return;current.t_q_end=+seconds().toFixed(2);
  }catch(e){if(!valid(myToken))return;error(e);if(current){current.t_end=+seconds().toFixed(2);current.ended_by='stop';records.push(current);current=null;}finish();}
  finally{if(valid(myToken))transition=false;}
 }
 function meter(){
  if(!running)return;
  if(current&&seconds()-current.t_ask>=C.MAX_SECONDS*scale&&transition){audio.pause();audio._finish?.();}
  if(current&&!transition){const bytes=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(bytes);
   const rms=Math.sqrt(bytes.reduce((s,v)=>s+((v-128)/128)**2,0)/bytes.length),elapsed=seconds()-current.t_ask;
   $('#pv-clock').textContent=Math.floor(elapsed)+' giây';
   const reason=C.sample(state,{time:seconds(),rms,playing,elapsed,threshold,silence:C.silenceFor(activeQuestion)},scale);
   if(state.answer&&current.t_answer_start===undefined)current.t_answer_start=+state.firstVoice.toFixed(2);
   if(!state.answer&&!playing&&elapsed>=20*scale)$('#pv-hint').textContent='Con nghĩ thêm chút nhé, nói to lên nào 🔊';
   if(reason)advance(reason);
  }frame=requestAnimationFrame(meter);
 }
 start.onclick=async()=>{
  if(running||window.SpeakingSession?.isBusy())return;if(window.SpeakingSession?.hasPending()){window.SpeakingSession.askDiscard(()=>start.onclick());return;}running=true;const myToken=++token;session={token:myToken};records=[];current=null;index=-1;completedSession=false;rec=null;stream=null;ctx=null;state=null;playing=false;transition=false;started=performance.now();stage.hidden=false;$('#pv-question').textContent='Chuẩn bị…';$('#pv-picture').hidden=true;$('#pv-picture').removeAttribute('src');$('#pv-help-text').textContent='';$('#pv-hint').textContent='';$('#pv-count').textContent='';$('#pv-stop').textContent='⏹ Dừng';start.disabled=true;holdWake();$('#pv-error').textContent='';window.SpeakingSession?.setBusy(true);
  // Unlock this same audio element synchronously inside the user gesture.
  audio.src='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  const unlocked=audio.play();if(unlocked)unlocked.then(()=>{if(valid(myToken)&&!playing)audio.pause();}).catch(()=>{});
  try{
   const bankURL=await bounded(resource(home.dataset.bank||'pv-bank.json','application/json'));if(!valid(myToken))return;bank=await bounded(fetch(bankURL).then(r=>{if(!r.ok)throw Error('Không tải được ngân hàng câu hỏi.');return r.json();}));if(!valid(myToken))return;
   const school=$('#pv-school').value,mode=$('#pv-lang').value;
   let asked=[];try{asked=JSON.parse(localStorage.getItem('pv.asked')||'[]');if(!Array.isArray(asked))asked=[];}catch{}
   questions=C.selectQuestions(bank.questions,school,mode,asked,Math.random,params.has('retry')?params.get('retry').split(','):null);
   if(!questions.length)throw Error('Không có câu cần luyện lại');
   askedHistory=asked;follow=false;followups=new Set(params.has('retry')?[]:questions.slice(3).filter(q=>q.level>=2&&q.followup).sort(()=>Math.random()-.5).slice(0,4).map(q=>q.id));
   if(questions.some(q=>!q.audio)||!bank.leads[questions[0].lang+'-intro']||!bank.leads[questions[questions.length-1].lang+'-end'])throw Error('Chưa tạo đủ âm thanh phỏng vấn.');
   const acquired=await bounded(navigator.mediaDevices.getUserMedia({audio:true,video:{facingMode:'user',width:{ideal:854},height:{ideal:480}}}).then(s=>{if(!valid(myToken))s.getTracks().forEach(t=>t.stop());return s;}));if(!valid(myToken))return;stream=acquired;
   stage.hidden=false;document.documentElement.style.overflow='hidden';window.SpeakingSession?.lockZoom(true);stage.requestFullscreen?.().catch(()=>{});
   $('#pv-camera').srcObject=stream;await bounded($('#pv-camera').play()).catch(()=>{});if(!valid(myToken))return;
   ctx=new(window.AudioContext||window.webkitAudioContext)();await bounded(ctx.resume());if(!valid(myToken))return;analyser=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(analyser);
   const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:600000,audioBitsPerSecond:32000});const chunks=[];let chunkIndex=0;
   await window.SpeakingSession?.clear();if(!valid(myToken))return;
   rec.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);window.SpeakingSession?.store('put','c'+String(chunkIndex++).padStart(6,'0'),e.data);window.SpeakingSession?.store('put','pvmeta',{kind:'interview',mission_id:null,school,lang_mode:mode,questions:records,retry:params.has('retry'),topic:(params.has('retry')?'Luyện lại phỏng vấn ':'Phỏng vấn ')+(school==='ans'?'ANS':'Ngôi Sao HN')+' · '+({en:'Tiếng Anh',vi:'Tiếng Việt',mix:'Trộn'}[mode])});}};
   rec.onerror=()=>{error(Error('Lỗi ghi hình. Hãy thử lại.'));finish();};
   rec.onstop=async()=>{if(current){current.t_end=+seconds().toFixed(2);current.ended_by='stop';records.push(current);current=null;}running=false;++token;const duration=seconds(),meta={kind:'interview',mission_id:null,school,lang_mode:mode,questions:records,retry:params.has('retry'),topic:(params.has('retry')?'Luyện lại phỏng vấn ':'Phỏng vấn ')+(school==='ans'?'ANS':'Ngôi Sao HN')+' · '+({en:'Tiếng Anh',vi:'Tiếng Việt',mix:'Trộn'}[mode])};
    const file=new File(chunks,'phong-van.'+(rec.mimeType.includes('mp4')?'mp4':'webm'),{type:rec.mimeType});try{await window.SpeakingSession?.accept({file,meta:{...meta,threshold},duration});}finally{cleanup();}if(C.shouldAutoSend(completedSession,records))await window.SpeakingSession?.autoSend();};
   records=[];current=null;index=-1;state=null;transition=false;running=true;started=performance.now();rec.start(1000);
   $('#pv-question').textContent='Con ngồi im 2 giây nhé…';const noise=[];for(let n=0;n<20;n++){const bytes=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(bytes);noise.push(Math.sqrt(bytes.reduce((sum,v)=>sum+((v-128)/128)**2,0)/bytes.length));await delay(100*scale);if(!valid(myToken))return;}threshold=C.noiseThreshold(noise);meter();
   transition=true;await say(bank.leads[questions[0].lang+'-intro']);if(!valid(myToken))return;transition=false;if(running)advance('button');
  }catch(e){if(!valid(myToken))return;if(e.name==='NotAllowedError'){const h=$('#perm-hint');if(h)h.hidden=false;error(Error('Hãy cho phép Camera và Microphone trong cài đặt Safari.'));}else error(e);finish();}
 };
 $('#pv-help').onclick=()=>{if(!current||!state)return;C.cancelDone(state);done.disabled=playing;repeat.disabled=playing;current.hint_level=Math.min(2,current.hint_level+1);const q=activeQuestion;$('#pv-help-text').textContent=current.hint_level===1?q.hint:q.sample;$('#pv-help').textContent=current.hint_level===1?'💡 Xem câu mẫu':'💡 Câu mẫu';C.showHint(state,seconds(),scale);};
 done.onclick=()=>{if(!playing&&!transition&&current&&seconds()-current.t_ask>=1*scale){C.requestDone(state,seconds());done.disabled=true;repeat.disabled=true;}};
 repeat.onclick=async()=>{if(playing||transition||!current)return;const previous=state;state=C.speechState();state.holdUntil=previous.holdUntil;state.voiced=previous.voiced;state.answer=previous.answer;state.firstVoice=previous.firstVoice;current.repeats++;try{await say(activeQuestion.audio);}catch(e){error(e);}};
 let stopAt=0;
 $('#pv-stop').onclick=()=>{if(!running)return;if(performance.now()>stopAt){stopAt=performance.now()+3000;$('#pv-stop').textContent='Bấm lần nữa để dừng';setTimeout(()=>{if(performance.now()>=stopAt)$('#pv-stop').textContent='⏹ Dừng';},3100);return;}stopAt=0;finish();};
 $('#pv-show').onclick=()=>{if(current){current.text_shown=true;$('#pv-question').textContent=activeQuestion.text;$('#pv-show').hidden=true;}};
 $('#pv-listen').onclick=()=>{if(activeQuestion&&!playing){current.repeats++;$('#pv-listen').hidden=true;say(activeQuestion.audio,audio.dataset.path===activeQuestion.audio);}};
 window.addEventListener('pagehide',()=>{if(running)finish();});
}
new MutationObserver(init).observe(document.documentElement,{childList:true,subtree:true});init();
})();
