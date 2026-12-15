(function(root,f){if(typeof module==='object')module.exports=f();else root.ChatImport=f();})(globalThis,()=>{
'use strict';
const maxBytes=48*1024*1024;
const nameOK=n=>/(?:^|\/)conversations(?:[-_]?\d+)?\.json$/i.test(n);
const ids=c=>Object.keys(c.mapping??{});
const real=n=>n?.message?.author&&(n.message.author.role==='user'||n.message.author.role==='assistant')&&!n.message.metadata?.is_visually_hidden_from_conversation;
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
function loadJSON(text){
 let p;try{p=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Not readable JSON. Choose the original conversation export.');}
 const data=Array.isArray(p)?p:Array.isArray(p?.conversations)?p.conversations:p?.mapping?[p]:[];
 const good=data.filter(c=>c&&typeof c==='object'&&c.mapping&&typeof c.mapping==='object'&&!Array.isArray(c.mapping));
 if(!good.length)throw Error('No conversation trees found in this file. Use conversations.json, not account settings or a Continuity Desk backup.');
 return {rows:good,skipped:data.length-good.length};
}
function leaves(c){
 const map=c.mapping,keys=ids(c);
 if(keys.length>50000)throw Error('This chat has too many exported nodes to inspect on this device.');
 const parents=new Set(keys.map(k=>map[k]?.parent).filter(x=>own(map,x)));
 const live=own(map,c.current_node)?c.current_node:null, selected=live?[live]:[];
 for(const id of keys)if(!parents.has(id)&&id!==live&&real(map[id]))selected.push(id);
 return selected;
}
function extract(c,leaf){
 if(!leaf||!own(c.mapping,leaf))throw Error('Select an exported conversation branch.');
 const path=[],seen=new Set();let id=leaf,missingParent=false;
 while(id!=null){
  if(seen.has(id)||path.length>=50000)throw Error('The exported branch has a cycle or is too large.');
  if(!own(c.mapping,id)){missingParent=true;break;}
  seen.add(id);const n=c.mapping[id];if(!n||typeof n!=='object')throw Error('An exported message is malformed.');
  path.push({id,n});id=n.parent;
 }
 const messages=[];let omitted=0,partsOmitted=0;
 for(const {id,n} of path.reverse()){
  if(!n.message)continue;if(!real(n)){omitted++;continue;}
  const m=n.message,raw=m.content;
  const chunks=Array.isArray(raw?.parts)?raw.parts:typeof raw?.text==='string'?[raw.text]:[];
  const parts=[];for(const p of chunks){if(typeof p==='string')parts.push(p);else if(p?.content_type==='text'&&typeof p.text==='string')parts.push(p.text);else partsOmitted++;}
  if(parts.length)messages.push({id:typeof m.id==='string'?m.id:id,role:m.author.role,at:Number.isFinite(m.create_time)?m.create_time:null,parts});
  else if(!chunks.length)partsOmitted++;
 }
 return {messages,omitted,partsOmitted,missingParent};
}
const decode=new TextDecoder('utf-8',{fatal:true});
function crc32(arr){
 let c=0xffffffff;for(const x of arr)c=(c>>>8)^table[(c^x)&255];return(c^0xffffffff)>>>0;
}
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
async function zipJSON(blob){
 const tail=new Uint8Array(await blob.slice(Math.max(0,blob.size-65557)).arrayBuffer()),vr=new DataView(tail.buffer);let end=-1;
 for(let i=tail.length-22;i>=0;i--)if(vr.getUint32(i,true)===0x06054b50&&i+22+vr.getUint16(i+20,true)===tail.length){end=i;break;}
 if(end<0||vr.getUint32(end+4,true)!==0)throw Error('This ZIP is incomplete or split across disks. Use the individual conversation JSON files instead.');
 const count=vr.getUint16(end+10,true),span=vr.getUint32(end+12,true),offset=vr.getUint32(end+16,true);
 if(count===65535||offset===4294967295||span>16*1024*1024||offset+span>blob.size)throw Error('This archive layout is too large or not supported. Extract the conversation JSON files first.');
 const cd=new Uint8Array(await blob.slice(offset,offset+span).arrayBuffer()),d=new DataView(cd.buffer);let p=0,total=0;const files=[];
 for(let i=0;i<count;i++){
  if(p+46>span||d.getUint32(p,true)!==0x02014b50)throw Error('The ZIP directory is damaged.');
  const flag=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),packed=d.getUint32(p+20,true),size=d.getUint32(p+24,true),len=d.getUint16(p+28,true),extra=d.getUint16(p+30,true),comment=d.getUint16(p+32,true),loc=d.getUint32(p+42,true);
  if(p+46+len+extra+comment>span)throw Error('A ZIP directory entry is truncated.');
  const name=new TextDecoder().decode(cd.subarray(p+46,p+46+len));p+=46+len+extra+comment;
  if(!nameOK(name))continue;
  total+=size;if(total>maxBytes||packed>maxBytes)throw Error('Conversation files exceed the 48 MB limit for one import. Extract the ZIP and open its numbered JSON files individually.');
  if((flag&1)||![0,8].includes(method))throw Error('This ZIP uses encryption or an unsupported compression method. Extract conversations.json first.');
  const h=await blob.slice(loc,loc+30).arrayBuffer();if(h.byteLength!==30)throw Error('The ZIP file is incomplete.');
  const l=new DataView(h);if(l.getUint32(0,true)!==0x04034b50||l.getUint16(8,true)!==method)throw Error('The conversation entry is damaged.');
  const start=loc+30+l.getUint16(26,true)+l.getUint16(28,true);
  if(start+packed>offset)throw Error('The conversation entry exceeds the archive boundary.');
  const part=blob.slice(start,start+packed);let data;
  if(method===0)data=new Uint8Array(await part.arrayBuffer());
  else{
   let reader;try{reader=part.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();}catch{throw Error('This browser cannot unpack the ZIP. Extract and add conversations.json instead.');}
   data=new Uint8Array(size);let at=0;
   try{while(true){const r=await reader.read();if(r.done)break;if(at+r.value.length>size)throw Error('Decompressed size does not match the ZIP entry.');data.set(r.value,at);at+=r.value.length;}}
   finally{await reader.cancel().catch(()=>{});}
   if(at!==size)throw Error('The conversation entry decompressed incompletely.');
  }
  if(data.length!==size||crc32(data)!==crc)throw Error('The conversation file failed its ZIP checksum.');
  files.push({name,...loadJSON(decode.decode(data))});
 }
 if(!files.length)throw Error('No conversations.json or numbered conversation JSON files were found in this ZIP.');
 return files;
}
async function open(file){
 if(/\.zip$/i.test(file.name))return zipJSON(file);
 if(file.size>maxBytes)throw Error('This conversation JSON is over the 48 MB browser limit.');
 return [{name:file.name,...loadJSON(await file.text())}];
}
function toUnits(branch){
 const units=[];let size=0;
 for(const [i,m] of branch.messages.entries())for(const [p,part] of m.parts.entries()){
  size+=part.length;if(size>750000)throw Error('This branch exceeds the 750,000-character source limit.');
  const role=m.role==='user'?'You':'ChatGPT';
  for(let j=0;j<part.length;){
   if(units.length>=8000)throw Error('This branch exceeds the 8,000-segment source limit.');
   let end=Math.min(j+12000,part.length);
   if(end<part.length&&/[\uD800-\uDBFF]/.test(part[end-1])&&/[\uDC00-\uDFFF]/.test(part[end]))end--;
   units.push({id:'U'+(units.length+1),quote:part.slice(j,end),anchor:role+' · message '+(i+1)+(p||j?' · part '+(p+1)+(j?' (continued)':''):''),messageID:m.id,role:m.role,created:m.at});
   j=end;
  }
 }
 return units;
}
async function receipt(chat,leaf,branch){
 const encoded=new TextEncoder().encode(JSON.stringify(branch.messages.map(m=>[m.id,m.role,m.at,m.parts])));
 const sha=await globalThis.crypto.subtle.digest('SHA-256',encoded);
 return {format:'continuity-desk/chat-transfer-receipt@1',conversationID:chat.conversation_id??chat.id??null,
  title:typeof chat.title==='string'?chat.title:'Untitled chat',branchID:leaf,branch:chat.current_node===leaf?'exported current':'alternate',
  readableMessages:branch.messages.length,textParts:branch.messages.reduce((n,m)=>n+m.parts.length,0),
  unsupportedContentPartsSkipped:branch.partsOmitted,hiddenToolOrOtherMessagesSkipped:branch.omitted,
  missingParent:branch.missingParent,digestEncoding:'UTF-8 JSON array of [message ID, role, epoch seconds or null, exact text parts]',sha256:Array.from(new Uint8Array(sha),x=>x.toString(16).padStart(2,'0')).join('')};
}
return {loadJSON,leaves,extract,zipJSON,open,toUnits,receipt};
});
