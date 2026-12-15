'use strict';
const $=id=>document.getElementById(id),D=window.Desk,key='continuity-desk-project-v1', mediaURLs=new Map();
const empty=()=>({version:1,sources:[],facts:[],serial:0});
let project=empty(), sourceID=null, reference=null, edit=null, loading=false, results=[], reportDirty=true;
let storageIssue=false;try{const x=localStorage.getItem(key);if(x)project=validate(JSON.parse(x));}catch{storageIssue=true;}
function msg(s){$('notice').textContent=s;}
function save(){try{localStorage.setItem(key,JSON.stringify(project));return true;}catch{msg('Browser storage is full or unavailable. Export your project before closing this tab.');return false;}}
const fields=['subject','property','value','kind','branch','beat','until','approves'];
const enc=v=>String(v??'');
const el=(tag,content,style)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;if(style)e.className=style;return e;};
const btn=(label,fn,style='small quiet')=>{const b=el('button',label,style);b.type='button';b.onclick=fn;return b;};
const source=id=>project.sources.find(s=>s.id===id);
const getUnit=ref=>source(ref?.source)?.units?.find(u=>u.id===ref.unit);
function persist(){reportDirty=true;renderReport(false);renderFacts();save();}
function validate(p){
 if(p?.version!==1||!Array.isArray(p.sources)||!Array.isArray(p.facts)||p.sources.length>200||p.facts.length>10000)throw Error('Not a supported Continuity Desk project.');
 const seen=new Set(),validID=x=>typeof x==='string'&&/^[ES][1-9]\d{0,8}$/.test(x);
 for(const s of p.sources){
  if(!validID(s.id)||seen.has(s.id)||typeof s.name!=='string'||!['text','captions','video','image','chat'].includes(s.type)||!Array.isArray(s.units)||s.units.length>8000)throw Error('Invalid source entry.');
  seen.add(s.id);const units=new Set();
  for(const u of s.units){
   if(typeof u.id!=='string'||units.has(u.id)||typeof u.quote!=='string'||u.quote.length>12000||typeof u.anchor!=='string'||u.at!==undefined&&!Number.isFinite(u.at))throw Error('Invalid evidence source line.');
   units.add(u.id);
  }
 }
 for(const f of p.facts){
  if(!validID(f.id)||seen.has(f.id)||!['draft','fact','rule','belief','explanation','hypothesis'].includes(f.kind)||['subject','field','value','branch','beat','until','approves'].some(k=>f[k]!==undefined&&typeof f[k]!=='string'&&typeof f[k]!=='number')||f.ref&&typeof f.ref.source!=='string')throw Error('Invalid evidence entry.');
  seen.add(f.id);
 }
 p.serial=Math.max(0,...[...seen].map(x=>Number(x.slice(1))));
 return p;
}
const next=x=>x+ ++project.serial;
function noteRef(ref){
 const s=source(ref?.source),u=getUnit(ref);
 return s&&u?s.name+' · '+u.anchor:s?s.name:'No source attached';
}
function setRef(s,u){reference=s&&u?D.cite(s,u,project.sources):null;$('reference').textContent=noteRef(reference);}
function renderPick(){
 $('sourcePick').replaceChildren();
 for(const s of project.sources)$('sourcePick').append(new Option(s.name+' · '+s.type,s.id));
 if(!source(sourceID))sourceID=project.sources[0]?.id??null;
 if(sourceID)$('sourcePick').value=sourceID;
 $('sourceField').hidden=!sourceID;renderViewer();
}
function linkedMedia(s){
 if(s?.type==='video'||s?.type==='image')return s;
 if(s?.type==='captions')return D.linkedVideo(s,project.sources);
 return null;
}
function renderViewer(){
 const s=source(sourceID);$('viewer').hidden=!s;
 const old=$('media').querySelector('video');
 if(old&&Number.isFinite(old.currentTime)&&source(old.dataset.media)){source(old.dataset.media).resume=old.currentTime;save();}
 $('media').replaceChildren();
 $('originalChat').hidden=!(s?.type==='chat'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s.chatID??''));
 if(!$('originalChat').hidden)$('originalChat').href='https://chatgpt.com/c/'+s.chatID;
 $('mark').hidden=true;$('capture').hidden=true;$('reattach').hidden=true;$('captionVideoField').hidden=true;if(!s)return;
 const m=linkedMedia(s),pick=$('captionVideo'),caption=s.type==='captions';
 $('captionVideoField').hidden=!caption;
 if(caption){
  pick.replaceChildren(new Option('Auto: unique matching filename',''),new Option('No video','none'));
  for(const v of project.sources.filter(x=>x.type==='video'))pick.append(new Option(v.name+(mediaURLs.has(v.id)?'':' (file not open)')+' · '+v.id,v.id));
  if(s.link&&s.link!=='none'&&!m)pick.append(new Option('Previously linked video unavailable',s.link));
  pick.value=s.link??'';
  if(!m){$('reattach').hidden=false;$('reattach').textContent=s.link==='none'?'These captions are detached from video.':'Choose the right video above, or add the original video file.';}
 }
 if(m){
  const url=mediaURLs.get(m.id);
  if(!url){$('reattach').hidden=false;$('reattach').textContent='To review the footage, add the same file again: '+m.name;}
  else if(m.type==='image'){const im=el('img');im.alt='Source: '+m.name;im.src=url;$('media').append(im);}
  else{
   const v=el('video');v.src=url;v.controls=true;v.playsInline=true;v.preload='metadata';v.setAttribute('aria-label','Source video '+m.name);v.dataset.media=m.id;
   v.addEventListener('loadedmetadata',()=>{if(Number.isFinite(m.resume)&&m.resume>0&&Number.isFinite(v.duration))v.currentTime=Math.min(m.resume,Math.max(0,v.duration-.02));});
   const remember=()=>{if(Number.isFinite(v.currentTime)){m.resume=v.currentTime;save();}};
   v.addEventListener('pause',remember);v.addEventListener('seeked',remember);
   let checkpoint=m.resume??0;
   v.addEventListener('timeupdate',()=>{if(Math.abs(v.currentTime-checkpoint)>8){checkpoint=v.currentTime;remember();}});

   v.addEventListener('error',()=>msg('This browser could not decode the video. Try H.264 MP4. Captions can still be reviewed.'));
   $('media').append(v);$('mark').hidden=false;$('capture').hidden=false;
  }
 }
 renderUnits();
}
$('captionVideo').onchange=()=>{
 const s=source(sourceID);if(s?.type!=='captions')return;
 const before=s.link,chosen=$('captionVideo').value;
 if(chosen)s.link=chosen;else delete s.link;
 if(!save()){if(before===undefined)delete s.link;else s.link=before;renderViewer();return;}
 renderViewer();msg(chosen==='none'?'Captions detached.':chosen?'Caption video link saved.':'Using a unique matching filename when available.');
};
function select(s){sourceID=s.id;$('find').value='';renderPick();}
function loadRef(ref){
 const s=source(ref?.source),u=getUnit(ref);if(!s||!u){msg('Source unavailable in this project.');return;}
 if(s.id!==sourceID)select(s);
 reference=ref;$('reference').textContent=noteRef(reference);
 if(u.at!==undefined){
  let allowSeek=true;
  if(s.type==='captions'){
   const target=D.captionTarget(ref,linkedMedia(s));
   if(target.status==='original'){
    const original=source(target.id);
    if(original?.type==='video'&&mediaURLs.has(original.id))select(original);
    else{allowSeek=false;msg('This citation belongs to '+(ref.video?.name??'the original clip')+'. Reattach that clip to review its timestamp.');}
   }else if(target.status==='legacy'||target.status==='unlinked'){
    allowSeek=false;
    msg(target.status==='legacy'?'This older citation did not record a video. Open the caption itself to seek in the currently selected clip.':'No video was attached when this caption was cited.');
   }
  }
  if(allowSeek){
   const v=$('media').querySelector('video');
   if(!v&&s.type==='captions')msg('Caption selected. Open the linked video before seeking.');
   if(v){
    const seek=()=>{if(Number.isFinite(v.duration)&&u.at>v.duration){msg('This timecode is past the end of the attached video. Check that the caption file matches.');return;}v.currentTime=u.at;};
    if(v.readyState)seek();else v.addEventListener('loadedmetadata',seek,{once:true});
   }
  }
 }
 $('viewer').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function renderUnits(){
 const s=source(sourceID),o=$('units');o.replaceChildren();if(!s)return;
 const q=$('find').value.trim().toLowerCase(),filtered=s.units.filter(u=>!q||u.quote.toLowerCase().includes(q)||u.anchor.toLowerCase().includes(q));
 $('sourceCount').textContent=filtered.length+' of '+s.units.length+' evidence lines'+(filtered.length>180?' · first 180 shown; use search to narrow':'')+(s.warnings?' · skipped '+s.warnings+' malformed caption blocks':'');
 for(const u of filtered.slice(0,180)){
  const card=el('li',undefined,'unit');const row=el('div',undefined,'row');
  const ref=D.cite(s,u,project.sources);row.append(btn(u.anchor,()=>loadRef(ref),'small jump'));
  row.append(btn('Cite',()=>{setRef(s,u);$('subject').focus();}));
  const suggestions=D.extract(u.quote);
  if(suggestions.length)row.append(btn('Suggest claim',()=>{resetForm();const x=suggestions[0];$('subject').value=x.subject;$('property').value=x.field;$('value').value=x.value;$('kind').value='draft';setRef(s,u);kindChange();$('subject').focus();}));
  card.append(row,el('p',u.quote));o.append(card);
 }
}
function addText(title,txt,as){
 if(!txt.trim())return;
 if(txt.length>700000)throw Error('Split this text into files under 700,000 characters.');
 const isCaptions=as==='captions'||/^\uFEFF?WEBVTT\b/.test(txt)||/^\s*\d+\s*\n\d{2}:\d{2}:\d{2},\d{3} -->/m.test(txt);
 const p=isCaptions?D.captions(txt):null;
 const lines=p?p.out:txt.replace(/\r\n?/g,'\n').split('\n').map((row,i)=>({quote:row.slice(0,12000),anchor:'Line '+(i+1),line:i+1})).filter(x=>x.quote.trim());
 if(lines.length>8000)throw Error('Split this source into files under 8,000 lines.');
 if(!lines.length)throw Error('No readable lines or timed captions found.');
 const s={id:next('S'),name:title.slice(0,140),type:isCaptions?'captions':'text',units:lines.map((x,i)=>({...x,id:'U'+(i+1)})),...(p?{warnings:p.errors.length}: {})};
 project.sources.push(s);select(s);persist();return s;
}
function addMedia(f,type){
 const openSource=source(sourceID);
 const matches=project.sources.filter(x=>D.sameMedia(x,f,type));
 let s=matches.length===1?matches[0]:null;
 if(matches.length>1)throw Error('Several sources already use that filename and size; rename the file before adding a separate source.');
 if(!s){s={id:next('S'),type,name:f.name.slice(0,140),originalName:f.name,size:f.size,units:type==='image'?[{id:'U1',anchor:'Image',quote:'Visual evidence: '+f.name}]:[]};project.sources.push(s);}
 const old=mediaURLs.get(s.id);if(old)URL.revokeObjectURL(old);
 mediaURLs.set(s.id,URL.createObjectURL(f));select(openSource?.type==='captions'&&type==='video'?openSource:s);persist();return s;
}
function frame(capture){
 const v=$('media').querySelector('video'),s=linkedMedia(source(sourceID));if(!v||!s||v.readyState<2){msg('Let the video load before marking a frame.');return;}
 const id='F'+crypto.randomUUID(),at=v.currentTime,anchor=D.stamp(at);
 if(capture){
  const c=document.createElement('canvas');c.width=Math.min(960,v.videoWidth);c.height=Math.round(c.width*v.videoHeight/v.videoWidth);
  try{c.getContext('2d').drawImage(v,0,0,c.width,c.height);c.toBlob(blob=>{if(!blob){msg('Could not capture a frame.');return;}download(blob,s.name.replace(/\.[^.]+$/,'')+'-'+anchor.replaceAll(':','-')+'.png');},'image/png');}catch{msg('Could not capture this frame on this browser.');return;}
 }
 const u={id,at,anchor,quote:'Frame at '+anchor+' in '+s.name+'. Describe what is observable, not what you infer.'};s.units.push(u);select(s);setRef(s,u);persist();$('subject').focus();
}
function kindChange(){$('approvesLabel').hidden=!['explanation','hypothesis'].includes($('kind').value);}
function resetForm(){edit=null;$('fact').reset();$('saveFact').textContent='Save evidence';setRef(null);kindChange();}
function editFact(f){
 edit=f.id;for(const k of fields)$(k).value=enc(f[k==='property'?'field':k]);reference=f.ref??null;$('reference').textContent=noteRef(reference);
 $('saveFact').textContent='Update '+f.id;kindChange();$('fact').scrollIntoView({block:'nearest',behavior:'smooth'});$('subject').focus();
}
function renderFacts(){
 const list=$('facts');list.replaceChildren();$('factCount').textContent=project.facts.length+' entries';
 if(!project.facts.length)list.append(el('p','No claims recorded yet.','muted'));
 for(const f of project.facts.slice().reverse().slice(0,500)){
  const c=el('div',undefined,'factcard'),r=el('div',undefined,'row');
  r.append(el('span',f.id+' · '+f.kind,'badge'),btn('Edit',()=>editFact(f)));
  if(f.ref)r.append(btn('Source',()=>loadRef(f.ref)));
  r.append(btn('Remove',()=>{if(!confirm('Remove '+f.id+' from the evidence ledger?'))return;project.facts=project.facts.filter(x=>x.id!==f.id);if(edit===f.id)resetForm();persist();}));
  c.append(r,el('p',f.subject+' · '+f.field+' → '+f.value),el('span',[f.branch?'Branch '+f.branch:'All branches',f.beat?'Beat '+f.beat+(f.until?'–'+f.until:''):'No story beat',noteRef(f.ref)].join(' · '),'marker'));list.append(c);
 }
}
const names={contradiction:'Contradiction',explain:'Needs explanation',perspective:'Perspective difference',explained:'Explanation attached'};
function renderReport(recompute){
 const list=$('findings');list.replaceChildren();
 if(!recompute){$('summary').textContent='Run a check after adding or changing evidence.';return;}
 results=D.analyze(project.facts);reportDirty=false;
 const stated=project.facts.filter(f=>!['draft','explanation','hypothesis'].includes(f.kind)).length, draft=project.facts.filter(f=>f.kind==='draft').length;
 $('summary').textContent=stated+' recorded claims · '+draft+' drafts excluded · '+results.length+' findings. '+(!results.length?'No conflicts found in the recorded evidence. This is not a certificate of continuity.':'Open the supporting evidence before deciding whether to revise.');
 for(const x of results.slice(0,1000)){
  const c=el('div',undefined,'finding');c.append(el('h3',names[x.level],x.level),el('p',x.text));
  for(const id of x.ids){
   const f=project.facts.find(y=>y.id===id);if(!f)continue;
   c.append(el('p',id+' · '+f.subject+' / '+f.field+': '+f.value+' · '+noteRef(f.ref),'muted'),btn('Open '+id,()=>f.ref?loadRef(f.ref):editFact(f)));
  }
  if(x.explanationId){const f=project.facts.find(y=>y.id===x.explanationId);c.append(el('p','Explanation '+f.id+': '+f.value));}
  for(const id of x.hypothesisIds??[]){const f=project.facts.find(y=>y.id===id);if(f)c.append(el('p','Possible explanation (unverified) '+id+': '+f.value),btn('Review '+id,()=>editFact(f)));}
  c.append(btn('Download cited evidence',()=>{
   const packet=D.reviewPacket(project,x);
   download(new Blob([JSON.stringify(packet,null,2)+'\n'],{type:'application/json'}),'continuity-'+x.code+'-evidence.json');
   msg('Downloaded this finding and its cited excerpts. Nothing was shared.');
  }));
  if(['explain','contradiction'].includes(x.level)&&x.ids.length&& !['branch','range','explanation-reference'].includes(x.code)){
   const makeNote=kind=>{resetForm();$('subject').value='Finding '+x.ids.join(', ');$('property').value='reason';$('kind').value=kind;$('approves').value=x.ids.join(', ');kindChange();$('value').focus();};
   c.append(btn('Add possible explanation',()=>makeNote('hypothesis')));
   if(x.level==='explain')c.append(btn('Add established explanation',()=>makeNote('explanation')));
  }
  list.append(c);
 }
}
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);}
$('fact').onsubmit=e=>{e.preventDefault();const f={id:edit??next('E'),ref:reference};for(const k of fields)f[k==='property'?'field':k]=$(k).value.trim();
 if(!D.fence(f.branch)){msg('Branch tags need a key and one choice, such as ending=stay.');return;}
 if(f.until&&(f.beat===''||Number(f.until)<Number(f.beat))){msg('The end beat needs a starting beat and cannot come before it.');return;}
 if(!f.subject||!f.field||!f.value){msg('Enter a subject, a property, and a value.');return;}
 if(edit){const i=project.facts.findIndex(x=>x.id===edit);project.facts[i]=f;}else project.facts.push(f);
 resetForm();msg('Saved '+f.id+'.');persist();
};
$('cancel').onclick=resetForm;$('kind').onchange=kindChange;
$('sourcePick').onchange=()=>{sourceID=$('sourcePick').value;$('find').value='';renderViewer();};
$('find').oninput=renderUnits;
$('suggest').onclick=()=>{
 const s=source(sourceID);if(!s)return;let count=0;
 for(const u of s.units){
  if(project.facts.some(f=>f.ref?.source===s.id&&f.ref.unit===u.id))continue;
  for(const x of D.extract(u.quote)){project.facts.push({...x,id:next('E'),ref:D.cite(s,u,project.sources),beat:'',until:'',branch:'',approves:''});count++;}
  if(count===500)break;
 }
 if(count){persist();msg('Added '+count+' drafts. Review each claim and mark it as fact, belief, or rule before checking.');}
 else msg('No new explicit claims recognized. Select a source line or video frame and add what it establishes.');
};
$('togglePaste').onclick=()=>{$('paste').hidden=!$('paste').hidden;if(!$('paste').hidden)$('sourceText').focus();};
$('paste').onsubmit=e=>{e.preventDefault();try{const s=addText($('sourceTitle').value||'Pasted source',$('sourceText').value);if(!s)return;$('paste').reset();$('paste').hidden=true;msg('Added '+s.name+'.');}catch(x){msg(x.message);}};
$('files').onchange=async e=>{
 if(loading)return;loading=true;const files=Array.from(e.target.files);let good=0;const bad=[];
 // Subtitles picked alongside footage can attach even if selected first.
 files.sort((a,b)=>Number(/\.(srt|vtt)$/i.test(a.name))-Number(/\.(srt|vtt)$/i.test(b.name)));
 for(const f of files)try{
  if(f.type.startsWith('video/')||/\.(mp4|mov|webm|m4v)$/i.test(f.name))addMedia(f,'video');
  else if(/^image\/(png|jpeg|webp)$/.test(f.type)||/\.(png|jpe?g|webp)$/i.test(f.name))addMedia(f,'image');
  else if(/\.(txt|md|srt|vtt)$/i.test(f.name)){if(f.size>1500000)throw Error('Text file exceeds the source size limit.');addText(f.name,await f.text(),/\.(srt|vtt)$/i.test(f.name)?'captions':'text');}
  else throw Error('Unsupported format.');
  good++;
 }catch(x){bad.push(f.name+': '+x.message);}
 loading=false;e.target.value='';if(save())msg(good+' source(s) opened.'+(bad.length?' '+bad.join(' '):''));
};
$('mark').onclick=()=>frame(false);$('capture').onclick=()=>frame(true);
$('run').onclick=()=>renderReport(true);
$('export').onclick=()=>download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),'continuity-project.json');
$('reportExport').onclick=()=>{
 if(reportDirty)renderReport(true);
 const lines=['# Continuity review','',project.facts.length+' evidence entries. This report does not certify the whole story.',''];
 for(const x of results){lines.push('## '+names[x.level]+' · '+x.code,'',x.text,'');for(const id of x.ids){const f=project.facts.find(y=>y.id===id);if(!f)continue;const u=getUnit(f.ref);lines.push('- '+id+' · '+f.subject+' / '+f.field+': '+f.value+' ('+noteRef(f.ref)+')'+(u?' — '+u.quote.replace(/\n/g,' '):''));}if(x.explanationId)lines.push('- Explanation: '+project.facts.find(f=>f.id===x.explanationId).value);for(const id of x.hypothesisIds??[])lines.push('- Possible explanation (unverified): '+project.facts.find(f=>f.id===id).value);lines.push('');}
 download(new Blob([lines.join('\n')],{type:'text/markdown'}),'continuity-review.md');
};
$('import').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{
 if(f.size>12000000)throw Error('Project file exceeds 12 MB.');
 const p=validate(JSON.parse(await f.text()));
 if(project.sources.length&&!confirm('Replace this browser project with the imported project? Export the current one first if you want to keep it.'))return;
 for(const u of mediaURLs.values())URL.revokeObjectURL(u);mediaURLs.clear();project=p;sourceID=null;resetForm();renderPick();persist();msg('Project imported. Reattach any video or image files to review them.');
}catch(x){msg(x.message);}};
$('demo').onclick=()=>{
 if(project.sources.length&&!confirm('Add the example as new sources and evidence? Existing work stays in place.'))return;
 const s=addText('Example · The West Gate','Ada is alive.\nAda is dead.\nTovan: I saw Ada at the gate.\nAda | location | harbor\nAda | location | archive\nThe ferry departs.\nThe ticket is stamped.\nAda is alive.');
 const data=[
 ['Ada','status','alive','fact','',3],['Ada','status','dead','fact','',3],['Ada','status','alive','belief','',3],
 ['Ada','location','harbor','fact','ending=leave',7],['Ada','location','archive','fact','ending=stay',7],
 ['Ferry','time','2','fact','',2],['Ticket','time','4','fact','',4],['Ada','status','alive','fact','',8]
 ];
 for(let i=0;i<data.length;i++){const [subject,field,value,kind,branch,beat]=data[i];project.facts.push({id:next('E'),subject,field,value,kind,branch,beat,ref:{source:s.id,unit:s.units[i].id}});}
 project.facts.push({id:next('E'),subject:'Ticket',field:'before',value:'Ferry',kind:'rule',branch:'',ref:{source:s.id,unit:s.units[6].id}});
 persist();renderReport(true);msg('Example added. Compare the contradictions with the separate alternate endings.');
};

let chats=[], currentChat=null, currentBranch=null, selectedLeaf=null,chatEpoch=0;
function chatClose(){
 chatEpoch++;chats=[];currentChat=null;currentBranch=null;selectedLeaf=null;
 $('chatPanel').hidden=true;$('chatReview').textContent='';
 $('chatChoice').replaceChildren();$('chatBranch').replaceChildren();
}
function chatName(c){return typeof c.title==='string'&&c.title.trim()?c.title.trim():'Untitled chat';}
function showChatChoices(){
 const term=$('chatSearch').value.trim().toLowerCase(), selector=$('chatChoice');selector.replaceChildren();
 const options=chats.map((c,i)=>({c,i})).filter(({c})=>chatName(c).toLowerCase().includes(term));
 for(const {c,i} of options.slice(0,350))selector.append(new Option(chatName(c),String(i)));
 $('chatSummary').textContent=options.length+' matches of '+chats.length+' chats'+(options.length>350?'; showing 350. Refine title search.':'. Only your selected branch is stored.');
 currentChat=options[0]?.c??null;showLeaves();
}
function showLeaves(){
 const sel=$('chatBranch');sel.replaceChildren();
 if(currentChat)try{
   const leaves=ChatImport.leaves(currentChat);
   for(const [i,k] of leaves.entries()){
    const n=currentChat.mapping[k]?.message;
    let t='';const d=new Date((n?.create_time??0)*1000);if(Number.isFinite(d.getTime())&&d.getTime()>0)t=' · '+d.toISOString().slice(0,16)+' UTC';
    sel.append(new Option(currentChat.current_node===k?'Selected branch in export'+t:'Alternate branch '+(i+(currentChat.current_node?0:1))+t,k));
   }
 }catch(x){msg(x.message);}
 showBranch();
}
function showBranch(){
 selectedLeaf=$('chatBranch').value;currentBranch=null;
 if(currentChat&&selectedLeaf)try{currentBranch=ChatImport.extract(currentChat,selectedLeaf);}catch(x){msg(x.message);}
 const x=currentBranch;$('chatKeep').disabled=!x?.messages.length;$('chatDownload').disabled=!x?.messages.length;$('chatReceipt').disabled=!x?.messages.length;
 if(!x){$('chatBranchInfo').textContent='No readable message branch selected.';$('chatReview').textContent='';return;}
 $('chatBranchInfo').textContent=x.messages.length+' readable messages · '+x.partsOmitted+' unsupported content parts skipped · '+x.omitted+' hidden, tool, or other non-dialogue messages skipped.'+(x.missingParent?' A parent was absent in the export; this branch is incomplete.':'');
 $('chatReview').textContent=x.messages.slice(0,3).map(m=>m.role.toUpperCase()+': '+m.parts.join('\n').slice(0,420)).join('\n\n')+(x.messages.length>3?'\n\nPreview only. The selected branch includes the later messages.':'');
}
$('chatFiles').onchange=async e=>{
 const fs=[...e.target.files];e.target.value='';if(!fs.length)return;
 chatClose();const opened=chatEpoch;$('chatPanel').hidden=false;$('chatSummary').textContent='Opening the export on this device…';
 $('chatKeep').disabled=true;$('chatDownload').disabled=true;$('chatReceipt').disabled=true;
 const failures=[];let skipped=0,overflow=0;
 for(const f of fs)try{
  const items=await ChatImport.open(f);if(opened!==chatEpoch)return;
  for(const item of items){const n=Math.min(item.rows.length,Math.max(0,50000-chats.length));chats.push(...item.rows.slice(0,n));skipped+=item.skipped;overflow+=item.rows.length-n;}
 }catch(x){failures.push(f.name+': '+x.message);}
 if(opened!==chatEpoch)return;
 $('chatSearch').value='';showChatChoices();
 msg([chats.length+' supported chats indexed for selection.',skipped?skipped+' invalid entries skipped.':'',overflow?overflow+' chats not indexed: 50,000-chat limit. Open fewer JSON files at once.':'',failures.join(' ')].filter(Boolean).join(' '));
};
$('chatChoice').onchange=()=>{currentChat=chats[Number($('chatChoice').value)]??null;showLeaves();};
$('chatSearch').oninput=showChatChoices;$('chatBranch').onchange=showBranch;$('chatClose').onclick=chatClose;
$('chatKeep').onclick=()=>{
 if(!currentBranch?.messages.length)return;
 const c=currentChat, tr=currentBranch, leaf=selectedLeaf, root=c.conversation_id??c.id;
 if(typeof root==='string'&&project.sources.some(s=>s.type==='chat'&&s.chatID===root&&s.chatLeaf===leaf)){msg('That exact conversation branch is already in this project.');return;}
 if(project.sources.length>=200){msg('This project has 200 sources. Export it or remove a source before adding this branch. Nothing was saved.');return;}
 let out;try{out=ChatImport.toUnits(tr);}catch(e){msg(e.message+' Download the transcript instead. Nothing was saved.');return;}
 if(!out.length){msg('The chosen branch has no readable text.');return;}
 const s={id:next('S'),type:'chat',name:chatName(c).slice(0,140),units:out,chatID:typeof root==='string'?root:null,chatLeaf:leaf,partial:tr.missingParent};
 project.sources.push(s);
 if(!save()){project.sources.pop();msg('Not enough browser storage to add this chat. Download the selected transcript or export this project first.');return;}
 chatClose();select(s);persist();msg('Added '+s.name+' as a source. Conversation text is not automatically accepted as fact.');
};
$('chatReceipt').onclick=async()=>{
 if(!currentBranch?.messages.length)return;
 try{const evidence=await ChatImport.receipt(currentChat,selectedLeaf,currentBranch);
  download(new Blob([JSON.stringify(evidence,null,2)+'\n'],{type:'application/json'}),'chat-transfer-receipt.json');
  msg('Transfer receipt downloaded. It describes the selected export branch; it does not certify that you saved it to the project.');
 }catch{msg('Could not create the receipt. The transcript download is still available.');}
};
$('chatDownload').onclick=()=>{
 if(!currentBranch?.messages.length)return;
 const chunks=['# '+chatName(currentChat)+'\n\n','Exported branch: '+selectedLeaf+'\n\n'];
 for(const m of currentBranch.messages){
  chunks.push('## '+(m.role==='user'?'You':'ChatGPT')+' · '+m.id+'\n\n');
  for(const part of m.parts)chunks.push(part,'\n\n');
 }
 download(new Blob(chunks,{type:'text/markdown'}),'selected-chat-transcript.md');
};

window.addEventListener('pagehide',()=>{const v=$('media').querySelector('video'),m=source(v?.dataset.media);if(m&&Number.isFinite(v.currentTime)){m.resume=v.currentTime;save();}});
renderPick();renderFacts();renderReport(false);if(storageIssue)msg('Could not restore the prior browser project. Import a saved project if you have one.');
