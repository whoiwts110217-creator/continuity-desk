(function(root,f){if(typeof module==='object')module.exports=f();else root.Desk=f();})(globalThis,()=>{
'use strict';
const trim=x=>String(x??'').trim();
const key=x=>trim(x).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const number=x=>trim(x)&&Number.isFinite(Number(x))?Number(x):null;
const time=x=>{
 const s=trim(x);if(!/^\d{1,3}(?::[0-5]\d){1,2}(?:[.,]\d{1,3})?$/.test(s))return null;
 return s.replace(',','.').split(':').reduce((n,k)=>60*n+Number(k),0);
};
function stamp(t){if(!Number.isFinite(t)||t<0)return'';const n=Math.floor(t);const p=x=>String(x).padStart(2,'0');return (n>=3600?p(Math.floor(n/3600))+':':'')+p(Math.floor(n/60)%60)+':'+p(n%60)+(t>n?'.'+String(Math.floor((t-n)*1000+1e-6)).padStart(3,'0'):'');}
function captions(txt){
 const out=[],errors=[];const src=txt.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const all=src.split('\n');let start=0;
 for(let i=0;i<=all.length;i++){
  if(i<all.length&&all[i].trim())continue;
  if(i===start){start=i+1;continue;}
  const rows=all.slice(start,i),line=start+1,at=rows.findIndex(r=>r.includes('-->'));start=i+1;
  if(at>=0&&!/^(NOTE|STYLE|REGION)\b/.test(rows[0])){
   const pair=rows[at].split(/\s*-->\s*/),a=time(pair[0]),b=time((pair[1]??'').split(/\s+/)[0]),quote=rows.slice(at+1).join('\n');
   if(a===null||b===null||b<=a||!quote.trim())errors.push(line+at);
   else out.push({at:a,end:b,quote,line:line+at+1,anchor:stamp(a)});
  }else if(!/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(rows[0]))errors.push(line);
 }
 return {out,errors};
}
function extract(text){
 const x=trim(text).replace(/<[^>]{1,80}>/g,'');const out=[];
 const row=(subject,field,value)=>out.push({subject:trim(subject),field,value:trim(value).replace(/[.!?]$/,''),kind:'draft'});
 let m;
 if((m=x.match(/^([^:\n|]{1,65})\s*\|\s*([^|\n]{1,40})\s*\|\s*([^|\n]{1,160})$/)))row(m[1],m[2],m[3]);
 else if((m=x.match(/^(?:The\s+)?([\p{Lu}][\p{L}'’ -]{1,38}?)\s+(?:is|was)\s+(alive|dead|missing|unconscious)\.?$/u)))row(m[1],'status',m[2]);
 else if((m=x.match(/^([\p{Lu}][\p{L}'’ -]{1,38}?)\s+(?:is|was|stands|waits)\s+(at|in|inside)\s+([^.!?]{2,50})[.!]?$/u)))row(m[1],'location',m[3]);
 else if((m=x.match(/^([\p{Lu}][\p{L}'’ -]{1,38}?)\s+(?:is|was|wears|wore)\s+(?:wearing\s+)?((?:a |an |the )?[^.!?]{2,80}(?:coat|jacket|shirt|dress|hat|uniform|boots|gloves))[.!]?$/u)))row(m[1],'wardrobe',m[2]);
 return out;
}
function fence(branch){
 const s=trim(branch);if(!s||s==='*')return{};
 const p=Object.create(null);
 for(const t of s.split(/[;,]/)){const m=t.match(/^\s*([\w -]+)\s*=\s*([\w -]+)\s*$/);if(!m)return null;const k=key(m[1]),v=key(m[2]);if(!k||!v||Object.hasOwn(p,k)&&p[k]!==v)return null;p[k]=v;}
 return p;
}
function cross(a,b){if(!a||!b||Object.keys(a).some(k=>Object.hasOwn(b,k)&&a[k]!==b[k]))return null;return {...a,...b};}
const exclusive=['status','location','wardrobe','owner','injury','alive','state','age','possesses','knowledge','time'];
const levels={contradiction:0,explain:1,perspective:2,explained:3};
const noteKind=x=>x==='explanation'||x==='hypothesis';
const targets=x=>trim(x.approves).split(',').map(trim).filter(Boolean);
const validRange=f=>(!trim(f.beat)||f.beatN!==null)&&(!trim(f.until)||f.endN!==null)&&(f.endN===null||f.beatN!==null&&f.endN>=f.beatN);
function analyze(items){
 const results=[],seen=new Set(),normalized=items.map((f,i)=>({...f,i,id:trim(f.id)||String(i+1),scope:fence(f.branch),beatN:number(f.beat),endN:number(f.until)}));const byID=new Map(normalized.map(f=>[f.id,f]));
 function add(level,code,t,ids){
  const set=[...new Set(ids)].sort(),signature=code+':'+set.join(',');
  if(seen.has(signature))return;seen.add(signature);
  const issueScope=set.reduce((q,i)=>cross(q,byID.get(i)?.scope),{});
  const notes=['branch','range','explanation-reference'].includes(code)?[]:normalized.filter(x=>noteKind(x.kind)&&trim(x.value)&&x.scope&&validRange(x)&&targets(x).sort().join(',')===set.join(',')&&issueScope&&Object.entries(x.scope).every(([k,v])=>issueScope[k]===v));
  const reason=notes.find(x=>x.kind==='explanation');
  const hypotheses=notes.filter(x=>x.kind==='hypothesis').map(x=>x.id);
  const metadata=hypotheses.length?{hypothesisIds:hypotheses}:{};
  if(reason&&level==='explain')results.push({level:'explained',code,text:t,ids:set,explanationId:reason.id,...metadata});
  else results.push({level,code,text:t,ids:set,...metadata});
 }
 for(const f of normalized){
  if(!f.scope)add('explain','branch','Use branch tags like ending=stay, ally=mara. A single claim cannot require opposite values.',[f.id]);
  if(!validRange(f))add('explain','range','Story time is invalid. This entry was excluded until its timing is corrected.',[f.id]);
  if(noteKind(f.kind)){const refs=targets(f);if(!trim(f.value)||refs.length<1||new Set(refs).size!==refs.length||refs.some(i=>!byID.has(i)||noteKind(byID.get(i).kind)))add('explain','explanation-reference','This note needs text and distinct IDs of the evidence it addresses.',[f.id]);}
 }
 const active=normalized.filter(f=>f.scope&&validRange(f)&&!noteKind(f.kind)&&f.kind!=='draft');
 const bucket=new Map();
 for(const f of active){const k=key(f.subject)+'\0'+key(f.field);if(!key(f.subject)||!key(f.field)||!key(f.value))continue;if(!bucket.has(k))bucket.set(k,[]);bucket.get(k).push(f);}
 const edge=active.filter(f=>key(f.field)==='before'&&['fact','rule'].includes(f.kind)&&key(f.subject)&&key(f.value));
 const edgesBySubject=new Map();for(const e of edge){const k=key(e.subject);if(!edgesBySubject.has(k))edgesBySubject.set(k,[]);edgesBySubject.get(k).push(e);}
 let budget=25000,truncated=false;
 for(const f of edge){
  if(key(f.subject)===key(f.value))add('contradiction','ordering','An event cannot happen before itself.',[f.id]);
  const walk=(node,scope,path,visited)=>{
   if(path.length>50||--budget<0){truncated=true;return;}
   for(const m of edgesBySubject.get(node)??[]){
    if(path.includes(m.id))continue; if(--budget<0){truncated=true;return;}
    const sc=cross(scope,m.scope);if(!sc)continue;
    if(key(m.value)===key(f.subject)){add('contradiction','ordering','Event order loops in a reachable branch.',[...path,m.id]);continue;}
    if(!visited.has(key(m.value)))walk(key(m.value),sc,[...path,m.id],new Set([...visited,key(m.value)]));
   }
  };
  walk(key(f.value),f.scope,[f.id],new Set([key(f.subject),key(f.value)]));
  const occurs=o=>bucket.get(key(o)+'\0time')??[];
  for(const a of occurs(f.subject))for(const b of occurs(f.value)){
   if(a.kind!=='fact'||b.kind!=='fact'||!cross(cross(f.scope,a.scope),b.scope))continue;
   const x=number(a.value),y=number(b.value);
   if(x!==null&&y!==null&&x>=y)add('contradiction','before-time','The specified prerequisite is scheduled at or after its dependent event.',[f.id,a.id,b.id]);
  }
 }
 let pairs=0;
 groups:for(const rows of bucket.values())for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  if(++pairs>200000){truncated=true;break groups;}
  const a=rows[i],b=rows[j],k=key(a.field);
  if(key(a.value)===key(b.value)||!cross(a.scope,b.scope)||!exclusive.includes(k)&&a.kind!=='rule'&&b.kind!=='rule')continue;
  const overlap=a.beatN!==null&&b.beatN!==null&&a.beatN<=(b.endN??b.beatN)&&b.beatN<=(a.endN??a.beatN);
  const rule=a.kind==='rule'||b.kind==='rule';
  if(a.kind==='belief'||b.kind==='belief'){
   if(overlap||rule||a.beatN===null||b.beatN===null)add('perspective','view','A character account differs. Check what they knew, witnessed, or intended to conceal.',[a.id,b.id]);
  }else if(k==='status'&&[key(a.value),key(b.value)].includes('missing')&&(overlap||rule)){
   add('explain','classification','Missing is a record category, not proof of whether someone is alive. Check what each source establishes.',[a.id,b.id]);
  }else if(overlap||k==='time'&&number(a.value)!==null&&number(b.value)!==null&&number(a.value)!==number(b.value)||(rule&&(a.beatN===null||b.beatN===null)))add('contradiction','conflict','In the same possible storyline, these source-backed states conflict.',[a.id,b.id]);
  else if(a.beatN===null||b.beatN===null)add('explain','undated','These states differ but their story timing is not established.',[a.id,b.id]);
  else if(k==='status'&&[key(a.value),key(b.value)].includes('dead')&&[key(a.value),key(b.value)].includes('alive')){
   const [first,later]=a.beatN<b.beatN?[a,b]:[b,a];
   if(key(first.value)==='dead'&&key(later.value)==='alive')add('explain','return','A confirmed death is followed by a living appearance. Establish a flashback, mistaken record, or in-world mechanism.',[a.id,b.id]);
  }else if(k==='location'&&((a.endN??a.beatN)===b.beatN-1||(b.endN??b.beatN)===a.beatN-1)){
   add('explain','travel','Location changes at the next story beat. Confirm the cut, travel, or an off-screen transition.',[a.id,b.id]);
  }
 }
 if(truncated)results.push({level:'explain',code:'coverage-limit',text:'This project exceeded the review limit. Split the widest timeline or dependency chains and check again.',ids:[]});
 return results.sort((a,b)=>levels[a.level]-levels[b.level]||a.code.localeCompare(b.code));
}
function mediaStem(name){return String(name??'').replace(/\.[^.]+$/,'').trim().toLowerCase();}
function linkedVideo(s,sources){
 if(s.type!=='captions')return null;
 const videos=sources.filter(x=>x.type==='video');
 if(s.link==='none')return null;
 if(typeof s.link==='string'&&s.link)return videos.find(x=>x.id===s.link)??null;
 const name=mediaStem(s.name), matches=videos.filter(x=>mediaStem(x.name)===name);
 return matches.length===1?matches[0]:null;
}
function sameMedia(s,f,type){
 return s.type===type&&(s.originalName??s.name)===f.name&&s.size===f.size;
}
function cite(s,u,sources){
 const ref={source:s.id,unit:u.id};
 if(s.type==='captions'){
  const v=linkedVideo(s,sources);
  ref.video=v?{id:v.id,name:v.name}:null;
 }
 return ref;
}
function captionTarget(ref,current){
 if(!Object.prototype.hasOwnProperty.call(ref,'video'))return {status:'legacy',id:null};
 if(!ref.video)return {status:'unlinked',id:null};
 if(typeof ref.video.id!=='string')return {status:'legacy',id:null};
 return {status:ref.video.id===current?.id?'current':'original',id:ref.video.id};
}
function reviewPacket(project,finding){
 if(!finding||!Array.isArray(finding.ids))throw Error('Choose a finding first.');
 const facts=new Map(project.facts.map(f=>[f.id,f])),sources=new Map(project.sources.map(s=>[s.id,s]));
 function record(id){
  const f=facts.get(id);
  if(!f)return {id,evidenceStatus:'claim not available'};
  const s=sources.get(f.ref?.source),u=s?.units.find(x=>x.id===f.ref?.unit);
  const citation=u?{sourceID:s.id,sourceName:s.name,sourceType:s.type,unitID:u.id,anchor:u.anchor,
   line:u.line??null,timecodeSeconds:u.at??null,quote:u.quote,
   ...(s.type==='chat'?{conversationID:s.chatID??null,branchID:s.chatLeaf??null,messageID:u.messageID??null,role:u.role??null}:{}),
   ...(s.type==='captions'?{linkedVideo:f.ref?.video?.name??null,videoSourceID:f.ref?.video?.id??null,videoProvenance:captionTarget(f.ref,linkedVideo(s,project.sources)).status}:{})}:null;
  return {id,kind:f.kind,subject:f.subject,property:f.field,value:f.value,
   branch:f.branch||null,startBeat:f.beat===''?null:f.beat??null,endBeat:f.until===''?null:f.until??null,
   evidenceStatus:citation?'citation included':f.ref?'citation unavailable':'no citation recorded',citation};
 }
 return {format:'continuity-desk/finding@1',scope:'Selected finding only. A citation is not independent proof.',
  finding:{level:finding.level,code:finding.code,description:finding.text},
  claims:[...new Set(finding.ids)].map(record),
  explanation:finding.explanationId?record(finding.explanationId):null,
  ...(finding.hypothesisIds?.length?{hypotheses:finding.hypothesisIds.map(record)}:{})};
}
return {time,stamp,captions,extract,fence,cross,analyze,linkedVideo,sameMedia,reviewPacket,cite,captionTarget};
});
