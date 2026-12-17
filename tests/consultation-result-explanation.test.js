const assert=require('node:assert/strict');
const E=require('../assets/consultation/result-explanation.js');
const keys=['quiet_the_alarm','break_the_pull','restore_self_trust','return_to_you'];
let tally=[0,0,0,0,0],ties=0;
for(let i=0;i<65536;i++){
 const items={};let n=i;for(let q=1;q<=8;q++){items['q'+q]=n%4;n=Math.floor(n/4)}
 const scores=keys.map((k,j)=>items['q'+(2*j+1)]+items['q'+(2*j+2)]);
 const qualify=keys.filter((k,j)=>scores[j]>=3);
 const a=E.model({items,qualifying:qualify});
 assert.equal(a.ok,true);assert.deepEqual(a.qualifying,qualify);
 const expected=qualify.filter(k=>scores[keys.indexOf(k)]===Math.max(...scores));
 assert.deepEqual(a.highest,expected);
 if(a.highest.length>1)ties++;tally[qualify.length]++;
 const text=E.paragraphs({},a,[]);assert.ok(qualify.length===0||text.length>6);assert.ok(text.every(p=>p.text));
}
assert.equal(E.model({items:{q1:null}}).ok,false);
assert.equal(E.model({items:Object.fromEntries(Array.from({length:8},(_,i)=>['q'+(i+1),3])),qualifying:[]}).ok,false);
console.log(JSON.stringify({cases:65536,byQualifyingCount:tally,highestScoreTies:ties,badInputRejected:true,serverMismatchRejected:true}));
