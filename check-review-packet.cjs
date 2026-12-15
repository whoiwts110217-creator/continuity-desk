const assert=require('node:assert/strict'),D=require('./dist/engine');
const quote='  Departure 017\nNo confirmed arrival.  ';
const sources=[
 {id:'S1',name:'Selected chat',type:'chat',chatID:'chat-17',chatLeaf:'branch-stay',units:[{id:'U1',quote,anchor:'ChatGPT · message 2',messageID:'M2',role:'assistant'},{id:'U2',quote:'Unrelated private line',anchor:'Later'}]},
 {id:'S2',name:'scene.vtt',type:'captions',link:'S3',units:[{id:'U1',quote:'Reported crossing',at:1.25,anchor:'00:00:01.250'}]},
 {id:'S3',name:'scene.mp4',type:'video',units:[]}
];
const facts=[
 {id:'E1',kind:'fact',subject:'017',field:'location',value:'departure gate',branch:'ending=stay',beat:0,ref:{source:'S1',unit:'U1'}},
 {id:'E2',kind:'belief',subject:'017',field:'location',value:'receiving station',beat:0,branch:'ending=stay',ref:D.cite(sources[1],sources[1].units[0],sources)},
 {id:'E3',kind:'explanation',subject:'017',field:'reason',value:'Testimony alone',ref:{source:'S9',unit:'U9'}},
 {id:'E4',kind:'draft',subject:'Unrelated draft',field:'value',value:'not included'}
];
const finding=D.analyze(facts).find(x=>x.level==='perspective');
assert.ok(finding);
const packet=D.reviewPacket({facts,sources},{...finding,explanationId:'E3'});
assert.deepEqual(packet.claims.map(x=>x.id),['E1','E2']);
assert.equal(packet.claims[0].citation.quote,quote);assert.equal(packet.claims[0].citation.branchID,'branch-stay');
assert.equal(packet.claims[0].startBeat,0);
assert.equal(packet.claims[1].citation.timecodeSeconds,1.25);
assert.equal(packet.claims[1].citation.linkedVideo,'scene.mp4');
assert.equal(packet.explanation.evidenceStatus,'citation unavailable');
assert.ok(!JSON.stringify(packet).includes('Unrelated'));
assert.equal(D.reviewPacket({facts,sources},{...finding,ids:['E4','missing']}).claims[0].evidenceStatus,'no citation recorded');
console.log('Selected-finding packet checked for exact excerpts, chat branch, video timecodes, missing citations and unrelated-data exclusion.');

const recite=()=>{
 const srcs=sources.map(x=>x.id==='S2'?{...x,link:'S4'}:x).concat({id:'S4',name:'alternate.mp4',type:'video',units:[]});
 const saved=JSON.parse(JSON.stringify(facts));
 const frozen=D.reviewPacket({facts:saved,sources:srcs},finding);
 assert.equal(frozen.claims[1].citation.linkedVideo,'scene.mp4');
 assert.equal(frozen.claims[1].citation.videoSourceID,'S3');
 assert.equal(frozen.claims[1].citation.videoProvenance,'original');
 const now=D.cite(srcs[1],srcs[1].units[0],srcs);
 assert.equal(now.video.id,'S4');
 assert.deepEqual(D.captionTarget(saved[1].ref,srcs[3]),{status:'original',id:'S3'});
 delete saved[1].ref.video;
 assert.equal(D.reviewPacket({facts:saved,sources:srcs},finding).claims[1].citation.videoProvenance,'legacy');
 assert.equal(D.reviewPacket({facts:saved,sources:srcs},finding).claims[1].citation.linkedVideo,null);
 assert.equal(D.captionTarget(D.cite({...srcs[1],link:'none'},srcs[1].units[0],srcs),srcs[3]).status,'unlinked');
};
recite();
console.log('Pinned clip survives relink and reload; legacy or detached citations never silently inherit a clip.');
