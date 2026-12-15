const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('./dist/engine');
const code=fs.readFileSync('dist/desk.js','utf8');
const nodes=new Map();
const node=(tag,textContent)=>({tag,textContent,value:'',children:[],replaceChildren(...a){this.children=a},append(...a){this.children.push(...a)},focus(){},querySelector(){return null}});
const $=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
const repo={version:1,sources:[],facts:[
{id:'E1',kind:'fact',subject:'Mara',field:'status',value:'dead',beat:2},
{id:'E2',kind:'fact',subject:'Mara',field:'status',value:'alive',beat:3},
],serial:2};
let saved;
const el=(tag,t)=>node(tag,t);
const btn=(label,click)=>({...node('button',label),click});
const ctx=vm.createContext({$,D,project:repo,reportDirty:true,results:[],edit:null,reference:null,el,btn,noteRef:()=>'',msg(){},resetForm(){},next:()=> 'E3',persist(){saved=JSON.parse(JSON.stringify(repo));},fields:['subject','property','value','kind','branch','beat','until','approves']});
const section=(a,b)=>vm.runInContext(code.slice(code.indexOf(a),code.indexOf(b)),ctx);
section('function validate','function noteRef');
section('function kindChange','function resetForm');
section('const names=','function download');
section("$('fact').onsubmit","$('cancel').onclick");
vm.runInContext('renderReport(true)',ctx);
const find=t=>$('findings').children[0].children.find(e=>e.textContent===t);
find('Add possible explanation').click();
assert.equal($('kind').value,'hypothesis');
assert.equal($('approves').value,'E1, E2');
assert.equal($('approvesLabel').hidden,false);
$('value').value='Maybe it was a flashback.';
$('fact').onsubmit({preventDefault(){}});
assert.equal(saved.facts[2].kind,'hypothesis');
ctx.project=vm.runInContext('validate('+JSON.stringify(saved)+')',ctx);
vm.runInContext('renderReport(true)',ctx);
assert.ok(find('Needs explanation'));
assert.ok(find('Possible explanation (unverified) E3: Maybe it was a flashback.'));
assert.ok(!find('Explanation attached'));
console.log('Possible explanation UI saved and restored without closing the finding.');
