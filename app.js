import { MediaInputs } from './media-inputs.mjs';

'use strict';
const $ = id => document.getElementById(id);
const operations = {
 generate:['image','Genera immagine','p-image','Descrivi il soggetto, l’ambiente e lo stile che desideri.'],
 ideogram:['image','Testo e grafica','p-image-ideogram','Per poster, titoli e scritte nelle immagini. Inserisci il testo desiderato tra virgolette.'],
 edit:['image','Modifica e composizione','p-image-edit','Combina da 1 a 5 immagini con istruzioni testuali. Le immagini sono riferimenti, non maschere di inpainting.'],
 upscale:['image','Migliora risoluzione','p-image-upscale','Scegli la risoluzione di destinazione, fino a 128 megapixel.'],
 tryon:['image','Camerino virtuale','p-image-try-on','Carica una foto della persona e da 1 a 11 immagini di capi, idealmente fino a 6.'],
 txt2vid:['video','Video da testo',null,'Descrivi la scena, il movimento della camera e, se desideri, dialoghi e suoni.'],
 img2vid:['video','Video da immagine',null,'Anima un’immagine. Le proporzioni derivano dal riferimento, quando presente.'],
 vid_upscale:['video','Migliora video','p-video-upscale','Aumenta la risoluzione di una clip mantenendo proporzioni e audio.'],
 vid_edit:['video','Modifica video','p-video-edit','Modifica un video di massimo 15 secondi. Puoi aggiungere fino a 4 immagini di riferimento.'],
 vid_animate:['video','Trasferisci movimento','p-video-animate','Anima il soggetto di un’immagine usando movimento e audio del video sorgente.'],
 vid_replace:['video','Sostituisci personaggi','p-video-replace','Inserisci un video e da 1 a 3 immagini dei personaggi sostitutivi.'],
 dub:['video','Doppia un video','p-video-2-pro-lipsync','Carica un video con il viso di chi parla ben visibile e una traccia con il nuovo parlato, già registrata nella lingua desiderata.'],
 lipsync:['video','Avatar parlante','p-video-avatar','Carica un ritratto e una traccia audio. La durata segue la traccia audio.']
};
const guides = {
  "generate": "Scegli le proporzioni in base alla destinazione. Per un ritratto, indica anche inquadratura e direzione della luce.",
  "ideogram": "Specifica dove deve apparire la scritta, il colore e il carattere desiderato. Controlla la grafia nell’immagine finale.",
  "edit": "Richiama le immagini nel prompt nello stesso ordine del caricamento. Indica cosa cambiare e quali elementi conservare.",
  "upscale": "Imposta la dimensione finale in megapixel. Attiva il miglioramento dei dettagli o del realismo se desideri intervenire anche sulla resa.",
  "tryon": "Usa una foto in cui la persona sia ben visibile. Inserisci i capi nel secondo campo, con un articolo ben distinguibile per immagine.",
  "txt2vid": "Descrivi una singola azione e il movimento della camera. Per guidare la composizione puoi aggiungere un primo e un ultimo fotogramma.",
  "img2vid": "Carica il fotogramma iniziale e descrivi cosa si muove. Un fotogramma finale facoltativo aiuta a definire come termina la scena.",
  "vid_edit": "Descrivi la modifica e ciò che vuoi conservare. Se alleghi riferimenti, indica nel testo quale elemento prendere da ciascuno.",
  "vid_animate": "Scegli un video in cui il gesto sia ben visibile e una foto con un’inquadratura simile. La foto fornisce il soggetto, la clip guida il movimento.",
  "vid_replace": "Con Standard puoi usare da una a tre immagini. Ordinale e descrivi la posizione dei personaggi nel video.",
  "lipsync": "Scegli un viso ben visibile e una registrazione con parlato chiaro. Usa le istruzioni facoltative per descrivere espressione e movimento.",
  "dub": "Otterrai un MP4 a 24 fps, fino a 1080p. La durata segue il file più corto, fino a 60 secondi. Prepara la nuova battuta con un ritmo simile a quello del video.",
  "vid_upscale": "Scegli Standard per la qualità o Turbo per ridurre tempi e costo con un lieve compromesso sui dettagli. Mantieni i fotogrammi originali oppure scegli fino a 60 fps."
};
let replacePro = false;
let category='image', videoModel='p-video-2', busy=false, controller=null, mediaObject=null, resultUrl=null, resultIsVideo=false, resultType='', retainedResult=null;
const upscaleRates = { '720p': .01, '1080p': .02, '2k': .04, '4k': .08 };
const frameCaps = { '720p': 2400, '1080p': 1200, '2k': 600, '4k': 300 };
let resultVideoBlob = null;
const drafts = new Map();
const media = new MediaInputs(() => cost());
const ratios=['16:9','9:16','1:1','4:3','3:4','3:2','2:3'];
function hide(id, value){$(id).classList.toggle('hidden',value);}
function field(id,label,{type='text',hint='',options=null,value='',min,max}={}){
 const wrap=document.createElement('div');wrap.className='field';const lab=document.createElement('label');lab.htmlFor=id;lab.textContent=label;wrap.append(lab);
 const input=document.createElement(options?'select':type==='textarea'?'textarea':'input');input.id=id;
 if(options)for(const item of options){const opt=document.createElement('option');opt.value=Array.isArray(item)?item[0]:item;opt.textContent=Array.isArray(item)?item[1]:item;input.append(opt);}else if(type!=='textarea')input.type=type;
 input.value=value;if(min!==undefined)input.min=min;if(max!==undefined)input.max=max;if(type==='number')input.step=1;
 if(type==='url'||id==='images'){input.placeholder='https://…';input.spellcheck=false;}
 wrap.append(input);if(hint){const p=document.createElement('p');p.className='hint';p.textContent=hint;wrap.append(p);}return wrap;
}
function check(id,label,checked){const div=document.createElement('div');div.className='check';const input=document.createElement('input');input.type='checkbox';input.id=id;input.checked=checked;const lab=document.createElement('label');lab.htmlFor=id;lab.textContent=label;div.append(input,lab);return div;}
function mode(){return $('mode').value;}function model(){if(mode()==='vid_replace' && replacePro)return 'p-video-2-pro-replace';return operations[mode()][2]||videoModel;}function generation(){return ['txt2vid','img2vid'].includes(mode());}
function saveDraft(){for(const el of document.querySelectorAll('#dynamicFields input,#dynamicFields textarea,#settings input,#settings select')){if(el.closest('.media-field'))continue;drafts.set(el.id,el.type==='checkbox'?el.checked:el.value);}}
function setCategory(next){if(busy)return;saveDraft();category=next;document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b.dataset.category===category);b.setAttribute('aria-pressed',b.dataset.category===category);});$('mode').replaceChildren();for(const [id,op] of Object.entries(operations))if(op[0]===category){const opt=document.createElement('option');opt.value=id;opt.textContent=op[1];$('mode').append(opt);}update();}
function update(){
 const m=mode(),pro=model()==='p-video-2-pro',gen=generation();media.beginRender();$('dynamicFields').replaceChildren();$('settings').replaceChildren();hide('videoModels',!gen);
 document.querySelectorAll('[data-model]').forEach(b=>{b.classList.toggle('active',b.dataset.model===videoModel);b.setAttribute('aria-pressed',b.dataset.model===videoModel);});
 const replacingPro=m==='vid_replace' && replacePro;
 hide('replaceChoice',m!=='vid_replace');
 $('replaceVariant').value=replacePro?'pro':'standard';
 $('guideTip').textContent=replacingPro?'Usa una foto per persona. Con due foto indica, ad esempio, «La persona a sinistra diventa quella della foto 1». Audio e movimento seguono la clip originale. Da 1080p in su il video viene ingrandito da 768p.':guides[m];
 $('modelDocs').href='https://docs.api.pruna.ai/guides/models/'+model();
 $('guide').textContent=replacingPro?'Carica un video da 1 a 120 secondi e una o due foto sostitutive. Il risultato mantiene durata e proporzioni a 24 fps.':operations[m][3]+(gen&&pro?' Pro genera audio, senza importazione; offre le modalità Cost, Speed e Quality.':'');
 const add=(id,label,opts)=>$('dynamicFields').append(field(id,label,opts));const addMedia=(id,label,opts)=>$('dynamicFields').append(media.render(id,label,opts));const setting=(id,label,opts)=>$('settings').append(field(id,label,opts));
 if(['generate','ideogram','edit','txt2vid','img2vid','vid_edit'].includes(m))add('prompt','Descrivi la tua idea',{type:'textarea',hint:'Sii specifico: soggetto, azione, scena, luce e stile.'});
 if(['edit','vid_replace','vid_edit'].includes(m))addMedia('images','Immagini di riferimento',{max:m==='edit'?5:m==='vid_edit'?4:replacingPro?2:3,optional:m==='vid_edit'});
 if(m==='tryon'){addMedia('person','Foto della persona');addMedia('garments','Capi da provare',{max:11,hint:'Per risultati migliori, usa fino a 6 capi'});}
 if(['upscale','img2vid','vid_animate','lipsync'].includes(m))addMedia('image',m==='img2vid'?'Fotogramma iniziale':'Immagine di riferimento');
 if(gen&&m==='txt2vid')addMedia('image','Fotogramma iniziale',{optional:true});
 if(gen)addMedia('lastFrame','Fotogramma finale',{optional:true});
 if(['vid_edit','vid_animate','vid_replace','dub'].includes(m))addMedia('video','Video sorgente',{kind:'video',maxDuration:m==='vid_edit'?15:replacingPro?120:undefined,hint:m==='vid_edit'?'Durata massima: 15 secondi':''});
 if(m==='dub')addMedia('dubAudio','Nuovo parlato',{kind:'audio'});
 if(m==='vid_upscale'){
   setting('upscaleMode','Modalità',{options:[['standard','Standard'],['turbo','Turbo']],value:'standard'});
   addMedia('upscaleVideo','Video da migliorare',{kind:'video'});
   setting('videoTarget','Risoluzione finale',{options:['720p','1080p',['2k','2K'],['4k','4K']],value:'1080p'});
   setting('outputFps','Fotogrammi al secondo',{options:[['','Mantieni originali'],'24','25','30','48','50','60'],value:''});
 }
 if(m==='lipsync'||(gen&&!pro))addMedia('audio',m==='lipsync'?'Audio da sincronizzare':'Audio di riferimento',{kind:'audio',optional:m!=='lipsync',hint:'La traccia determina la durata del video'});
 if(['vid_animate','vid_replace','lipsync'].includes(m))add('instruction',m==='vid_replace'?'Chi vuoi sostituire? · opzionale':'Istruzioni di movimento · opzionali',{type:'textarea'});
 if(['generate','ideogram','edit'].includes(m)||gen)setting('ratio','Proporzioni',{options:ratios,value:'16:9'});
 if(category==='video'&&!['vid_edit','vid_upscale','dub'].includes(m))setting('resolution','Risoluzione',{options:(pro||replacingPro)?['480p','768p',['1080p','1080p · upscale'],['2k','2K · upscale'],['4k','4K · upscale']]:['720p','1080p'],value:(pro||replacingPro)?'768p':'720p'});
 if(gen){setting('duration','Durata · secondi',{type:'number',min:pro?5:1,max:pro?15:20,value:5});if(pro){setting('recipe','Modalità',{options:[['speed','Speed · veloce'],['cost','Cost · economica'],['quality','Quality · qualità']],value:'speed'});setting('upsampler','Miglioramento del prompt',{options:[['turbo','Turbo'],['off','Disattivato'],['max','Massimo']],value:'turbo'});}else{setting('fps','Fotogrammi al secondo',{options:['24','48'],value:'24'});$('settings').append(check('draft','Bozza rapida (Draft)',false),check('saveAudio','Includi audio',true),check('upsampling','Migliora il prompt',true));}}
 if(m==='vid_edit')$('settings').append(check('draft','Bozza rapida (Draft)',false));
 if(m==='ideogram'){setting('thinking','Thinking',{options:['very low','low','medium','high','very high'],value:'medium'});setting('imageSize','Dimensione',{options:['1K','2K'],value:'2K'});}
 if(m==='upscale'){setting('target','Risoluzione · megapixel',{type:'number',min:1,max:128,value:4});$('settings').append(check('details','Migliora dettagli',false),check('realism','Migliora realismo',false));}
 if(!['vid_upscale','dub'].includes(m))setting('seed','Seed · opzionale',{type:'number',hint:'Un intero per ripetere la generazione.'});
 for(const el of document.querySelectorAll('#dynamicFields input,#dynamicFields textarea,#settings input,#settings select')){if(el.closest('.media-field')||!drafts.has(el.id))continue;const value=drafts.get(el.id);if(el.type==='checkbox')el.checked=value;else if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}else if(el.type==='number'){if(value===''||((!el.min||Number(value)>=Number(el.min))&&(!el.max||Number(value)<=Number(el.max))))el.value=value;}else el.value=value;}
 hide('advanced',!$('settings').children.length);
 $('example').closest('.inspiration').classList.toggle('hidden',!$('prompt'));
 hide('uploadNotice',media.active.size===0);$('modelLabel').textContent=model();$('submit').innerHTML=(m==='vid_upscale'?'Migliora video':m==='dub'?'Doppia video':category==='image'?'Genera immagine':'Genera video')+' <span>↗</span>';cost();
}
function value(id){return $(id)?.value.trim()||'';}function checked(id){return $(id)?.checked||false;}
function localMedia(id){
 const state=media.state(id);
 return state.source==='files'?state.files[0]:null;
}
function dollars(amount){
 return amount.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:4})+' USD';
}
function cost(){const m=model(),res=value('resolution'),draft=checked('draft'),audio=media.has('audio');let amount=null;if(m==='p-image')amount=.005;if(m==='p-image-upscale'){const n=Number(value('target'));amount=n<=4?.005:n<=8?.01:n<=16?.02:n<=32?.04:n<=64?.06:.12;}
 if(generation()&&!audio){let rate;if(m==='p-video-2-pro')rate=({ '480p':{cost:.01,speed:.02,quality:.04},'768p':{cost:.025,speed:.035,quality:.075},'1080p':{cost:.045,speed:.055,quality:.095},'2k':{cost:.065,speed:.075,quality:.115},'4k':{cost:.105,speed:.115,quality:.155}})[res]?.[value('recipe')];else if(m==='p-video-2')rate=res==='1080p'?(draft?.03:.05):(draft?.015:.025);else rate=res==='1080p'?(draft?.01:.04):(draft?.005:.02);amount=rate*Number(value('duration'));}
 $('cost').textContent=amount!==null&&Number.isFinite(amount)?'Stima $'+amount.toFixed(3):'Costo secondo utilizzo';$('costHint').textContent=amount!==null?'Prezzi di listino in USD. Stima indicativa: durata effettiva, promozioni e tariffe possono modificarla.':audio?'Il costo dipende dalla durata effettiva dell’audio.':'Consulta le tariffe Pruna per questo modello.';
 if(mode()==='vid_upscale'){
   const target=value('videoTarget'), fps=Number(value('outputFps'));
   const file=localMedia('upscaleVideo');
   const pixels=(file?.width||0)*(file?.height||0);
   const sizes={'720p':1280*720,'1080p':1920*1080,'2k':2560*1440,'4k':3840*2160};
   const tier=Object.keys(sizes).find(k=>sizes[k]>=Math.max(pixels,sizes[target]))||'4k';
   const turbo=value('upscaleMode')==='turbo';
   const rate=turbo?({'720p':.0035,'1080p':.007,'2k':.014,'4k':.028})[tier]:upscaleRates[tier];
   const seconds=Math.ceil(file?.duration)||0;
   const base=rate*(seconds||1);
   const price=turbo?dollars(base):fps?dollars(base*(fps>30?2:1)):dollars(base)+' – '+dollars(base*2);
   $('cost').textContent=(seconds?'Stima ':'Tariffa ')+price+(seconds?'':'/s');
   $('costHint').textContent=(pixels?'Fascia stimata '+tier+'. ':'Tariffa per la risoluzione scelta. Una sorgente più grande può costare di più. ')+(turbo?'Tariffa unica fino a 60 fps. ':'Tariffa doppia oltre 30 fps. ')+'Limite per il target scelto: '+frameCaps[target]+' fotogrammi elaborati.';
 }
 if(mode()==='dub'||m==='p-video-2-pro-replace'){
   const dubbing=mode()==='dub';
   const video=localMedia('video')?.duration;
   const audioSeconds=localMedia('dubAudio')?.duration;
   const duration=dubbing?Math.min(video,audioSeconds,60):video;
   const rate=dubbing ? 0.025 : ({'480p':.05,'768p':.10,'1080p':.12,'2k':.14,'4k':.18})[res];
   $('cost').textContent=duration>0?'Stima '+dollars(Math.ceil(duration)*rate):dollars(rate)+'/s';
   $('costHint').textContent=(duration>0?'Durata prevista '+duration.toLocaleString('it-IT',{maximumFractionDigits:2})+' s. ':'Durata da verificare sui file sorgente. ')+'Addebito per secondo di uscita, arrotondato per eccesso.';
 }

 if($('duration'))$('duration').disabled=!!audio;if($('ratio'))$('ratio').disabled=generation()&&media.has('image');}
function status(msg,error=false){for(const id of ['status','formStatus']){$(id).textContent=msg;$(id).classList.toggle('error',error);hide(id,false);}}
function validUrl(v,label){let u;try{u=new URL(v);}catch{throw new Error(label+': inserisci un URL completo.');}if(u.protocol!=='https:'||u.username||u.password)throw new Error(label+': usa un URL HTTPS senza credenziali.');return v;}
function requireValue(id,label){if(!value(id)){$(id)?.focus();throw new Error('Compila '+label+'.');}return value(id);}
function number(id,min,max,optional=false){const v=value(id);if(!v&&optional)return null;const n=Number(v);if(!v||!Number.isSafeInteger(n)||n<min||n>max){$(id).focus();throw new Error('Valore non valido per '+$(id).previousElementSibling.textContent+'.');}return n;}
function payload(){const m=mode(),input={};if($('prompt'))input.prompt=requireValue('prompt','la descrizione');
 if(media.active.has('image')){const refs=media.references('image',{min:['upscale','img2vid','vid_animate','lipsync'].includes(m)?1:0});if(refs.length)input.image=refs[0];}
 if(media.active.has('images')){const refs=media.references('images',{min:m==='vid_edit'?0:1});if(refs.length)input.images=refs;}
 if(m==='tryon'){input.person_image=media.references('person',{min:1})[0];input.garment_images=media.references('garments',{min:1});}
 if(m==='vid_upscale'){
   input.video=media.references('upscaleVideo',{min:1})[0];
   input.target=value('videoTarget');
   input.turbo=value('upscaleMode')==='turbo';
   if(value('outputFps'))input.fps=Number(value('outputFps'));
   const state=media.state('upscaleVideo');
   const duration=state.source==='files' ? state.files[0]?.duration : null;
   if(input.fps && duration && Math.round(duration*Math.min(input.fps,30))>frameCaps[input.target])
     throw new Error('La clip supera il limite per questa risoluzione. Riduci i fotogrammi al secondo, scegli una risoluzione inferiore o accorcia il video.');
 }
 if(media.active.has('video'))input.video=media.references('video',{min:1})[0];
 if(m==='dub')input.audio=media.references('dubAudio',{min:1})[0];
 if(model()==='p-video-2-pro-replace' && localMedia('video')?.duration<1)throw new Error('Il video deve durare almeno un secondo.');
 if(media.active.has('audio')){const refs=media.references('audio',{min:m==='lipsync'?1:0});if(refs.length)input.audio=refs[0];}
 if(media.active.has('lastFrame')){const refs=media.references('lastFrame');if(refs.length)input.last_frame_image=refs[0];}
 if(value('instruction'))input[m==='lipsync'?'video_prompt':'instruction_prompt']=value('instruction');
 if($('ratio')&&!$('ratio').disabled)input.aspect_ratio=value('ratio');if($('resolution'))input.resolution=value('resolution');
 if(generation()){const pro=model()==='p-video-2-pro';if(!input.audio)input.duration=number('duration',pro?5:1,pro?15:20);if(pro){input.mode=value('recipe');input.prompt_upsampler=value('upsampler');}else{input.fps=Number(value('fps'));input.draft=checked('draft');input.save_audio=checked('saveAudio');input.prompt_upsampling=checked('upsampling');}}
 if(m==='vid_edit')input.draft=checked('draft');if(m==='ideogram'){input.thinking=value('thinking');input.image_size=value('imageSize');}
 if(m==='upscale'){input.target=number('target',1,128);input.enhance_details=checked('details');input.enhance_realism=checked('realism');}
 const seed=number('seed',-2147483648,2147483647,true);if(seed!==null)input.seed=seed;return {input};}
async function request(key,headers,body,signal){const res=await fetch('/.netlify/functions/pruna',{method:'POST',headers:{'Content-Type':'application/json','x-pruna-key':key,...headers},body:body?JSON.stringify(body):undefined,signal});let data;try{data=await res.json();}catch{throw new Error('Il collegamento API non risponde correttamente. Apri la web app tramite Netlify, non come file locale.');}if(!res.ok||data.error){if(res.status===401||res.status===403)throw new Error('Chiave API non valida o accesso non autorizzato.');if(res.status===429)throw new Error('Limite richieste raggiunto. Attendi prima di riprovare.');throw new Error(typeof data.error==='string'?data.error:data.error?.message||data.message||'Richiesta non riuscita ('+res.status+').');}return data;}
function setBusy(v){busy=v;media.setBusy(v);document.querySelectorAll('.tab,[data-model],#mode,#replaceVariant,#dynamicFields input,#dynamicFields textarea,#settings input,#settings select,#submit,#clearKey').forEach(el=>{if(!el.closest('.media-field'))el.disabled=v;});hide('stop',!v);$('stop').textContent='Interrompi';if(!v)cost();}
async function wait(ms,signal){await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(new DOMException('Interrotto','AbortError'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);signal.addEventListener('abort',abort,{once:true});});}
async function display(url,isVideo,key,signal){const u=new URL(url,'https://api.pruna.ai');if(u.protocol!=='https:'||u.username||u.password)throw new Error('URL del risultato non valido.');let src=u.href;let blob;
 if(u.origin==='https://api.pruna.ai'){const chunks=[];let offset=0,total=Infinity,type='';while(offset<total){const res=await fetch('/.netlify/functions/media',{method:'POST',headers:{'Content-Type':'application/json','x-pruna-key':key},body:JSON.stringify({url:u.href,range:'bytes='+offset+'-'+(offset+7999999)}),signal});if(!res.ok)throw new Error(res.status===413?'File oltre il limite Netlify: scaricalo dalla dashboard Pruna.':'Risultato generato, ma download non riuscito ('+res.status+'). Usa “Riprova anteprima”.');const chunk=await res.blob();type=chunk.type;chunks.push(chunk);if(res.status!==206)break;const match=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('Content-Range')||'');if(!match||Number(match[1])!==offset||Number(match[2])-offset+1!==chunk.size)throw new Error('Download parziale non valido. Riprova anteprima.');total=Number(match[3]);offset=Number(match[2])+1;status('Caricamento del risultato · '+Math.min(100,Math.round(offset/total*100))+'%');}blob=new Blob(chunks,{type});if(!(blob.type.startsWith('image/')||blob.type.startsWith('video/')))throw new Error('Formato del risultato non riconosciuto.');src=URL.createObjectURL(blob);}
 if(mediaObject)URL.revokeObjectURL(mediaObject);mediaObject=blob?src:null;resultVideoBlob=isVideo?blob:null;resultUrl=u.href;resultIsVideo=isVideo;resultType=blob?.type||'';const media=document.createElement(isVideo?'video':'img');media.src=src;if(isVideo){media.controls=true;media.playsInline=true;}else media.alt='Immagine generata con Pruna';$('result').replaceChildren(media);hide('resultActions',false);hide('reuse',false);$('reuse').textContent=isVideo?'Aumenta risoluzione →':'Usa come immagine per un video →';$('resultBadge').textContent='COMPLETATO';status('Il tuo risultato è pronto. Scaricalo: i link Pruna possono scadere.');}
async function run(event){event.preventDefault();if(busy)return;let body,key;try{key=requireValue('key','la chiave API');body=payload();}catch(e){hide('keyPanel',false);status(e.message,true);return;}
 let generationSubmitted=false;const selectedModel=model(),isVideo=category==='video';controller=new AbortController();const signal=controller.signal;setBusy(true);hide('resultActions',true);retainedResult=null;$('resultBadge').textContent='IN CORSO';status('Invio della richiesta a Pruna…');
 try{body=await media.uploadInputs(body,key,signal,(name,index,total,percent)=>{$('resultBadge').textContent='CARICAMENTO';status('Caricamento '+index+' di '+total+' · '+name+' · '+percent+'%');});signal.throwIfAborted();generationSubmitted=true;$('resultBadge').textContent='IN CORSO';status('Invio della richiesta a Pruna…');let data=await request(key,{'x-pruna-model':selectedModel},body,signal);const start=Date.now();const pollUrl=data.get_url;while(!data.generation_url){if(['failed','canceled','cancelled'].includes(data.status))throw new Error('Generazione non riuscita. Verifica prompt e file di riferimento.');if(!pollUrl)throw new Error('Pruna non ha restituito un risultato o un URL di stato.');if(Date.now()-start>15*60*1000)throw new Error('Attesa oltre 15 minuti. La generazione potrebbe continuare su Pruna: controlla la dashboard prima di riprovare.');status('Pruna sta creando il risultato · '+Math.floor((Date.now()-start)/1000)+' secondi. Puoi interrompere l’attesa.');await wait(3500,signal);data=await request(key,{'x-pruna-check-url':pollUrl},null,signal);}
 retainedResult={url:data.generation_url,isVideo};status('Generazione completata. Caricamento del risultato…');await display(data.generation_url,isVideo,key,signal);
 }catch(e){$('resultBadge').textContent=retainedResult?'GENERATO':'IN ATTESA';status(e.name==='AbortError'?(generationSubmitted?'Attesa interrotta. Pruna potrebbe continuare la generazione e addebitarla: controlla la dashboard prima di inviare una nuova richiesta.':'Caricamento interrotto. Nessuna generazione è stata inviata.'):e.message,e.name!=='AbortError');if(retainedResult){const btn=document.createElement('button');btn.className='secondary';btn.textContent='Riprova anteprima';btn.onclick=async()=>{if(busy)return;setBusy(true);controller=new AbortController();try{await display(retainedResult.url,retainedResult.isVideo,requireValue('key','la chiave API'),controller.signal);}catch(err){status(err.message,true);}finally{setBusy(false);}};$('result').replaceChildren(btn);}}
 finally{setBusy(false);controller=null;}}
$('replaceVariant').onchange=()=>{saveDraft();replacePro=value('replaceVariant')==='pro';update();};
$('creationForm').addEventListener('submit',run);$('mode').addEventListener('change',()=>{saveDraft();update();});document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setCategory(b.dataset.category));document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>{if(busy)return;saveDraft();videoModel=b.dataset.model;update();});$('creationForm').addEventListener('input',cost);$('creationForm').addEventListener('change',cost);$('stop').onclick=()=>controller?.abort();$('keyToggle').onclick=()=>{hide('keyPanel',!$('keyPanel').classList.contains('hidden'));if(!$('keyPanel').classList.contains('hidden'))$('key').focus();};$('showKey').onclick=()=>{const show=$('key').type==='password';$('key').type=show?'text':'password';$('showKey').textContent=show?'Nascondi':'Mostra';$('showKey').setAttribute('aria-label',show?'Nascondi chiave API':'Mostra chiave API');};$('key').addEventListener('input',()=>{$('keyToggle').textContent=value('key')?'✓ Chiave inserita':'＋ Chiave API';});$('clearKey').onclick=()=>{$('key').value='';$('key').type='password';$('showKey').textContent='Mostra';$('keyToggle').textContent='＋ Chiave API';};$('example').onclick=()=>{if(busy)return;if(!$('prompt'))setCategory(category);$('prompt').value=category==='video'?'A ceramic coffee cup on a sunlit table. Steam rises slowly. Camera gently pushes in, warm morning light, cinematic close-up. Soft birdsong in the background.':'A sculptural ceramic vase with wildflowers on a warm ivory background, soft morning light, editorial photography, delicate shadows.';$('prompt').focus();};$('download').onclick=()=>{const src=mediaObject||resultUrl;if(!src)return;const a=document.createElement('a');a.href=src;const ext=resultType.includes('webp')?'webp':resultType.includes('png')?'png':resultIsVideo?'mp4':'jpg';a.download='pruna-'+Date.now()+'.'+ext;a.rel='noopener noreferrer';if(!mediaObject)a.target='_blank';a.click();};$('reuse').onclick=()=>{if(!resultUrl||busy)return;if(resultIsVideo){
  try{
    if(resultVideoBlob)media.useVideoFile('upscaleVideo',new File([resultVideoBlob],'clip-pruna.mp4',{type:resultVideoBlob.type}));
    else media.useUrl('upscaleVideo',resultUrl);
    setCategory('video');$('mode').value='vid_upscale';update();$('videoTarget').focus();
    status('Clip inserita. Scegli la risoluzione e premi Migliora video.');
  }catch(error){status(error.message,true);}
  return;
}media.useUrl('image',resultUrl);setCategory('video');$('mode').value='img2vid';update();$('image').focus();status('Immagine inserita come fotogramma iniziale. Descrivi il movimento e genera il video.');};window.addEventListener('pagehide',()=>{controller?.abort();if(mediaObject)URL.revokeObjectURL(mediaObject);media.dispose();$('key').value='';});setCategory('image');
