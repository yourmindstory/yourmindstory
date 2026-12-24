/* Run: node tests/consultation-readiness.test.js */
const assert = require('node:assert/strict');
const r = require('../assets/consultation/recommendation.js');
const keys=['quiet_the_alarm','break_the_pull','restore_self_trust','return_to_you'];
let cases=0;
for(let a=0;a<=6;a++)for(let b=0;b<=6;b++)for(let c=0;c<=6;c++)for(let d=0;d<=6;d++){
  const values=[a,b,c,d], scores=Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
  const qualifying=keys.filter(k=>scores[k]>=3), summary={ok:true,scores,qualifying};
  const stage=r.route(qualifying);
  assert.equal(stage.price,[4.99,37,74,117,117][qualifying.length]);
  const first=r.readinessPlan(summary,{});
  if(qualifying.length<3){assert.equal(first,null);cases++;continue;}
  if(values.reduce((x,y)=>x+y,0)<15){assert.equal(first.primary.price,87);cases++;continue;}
  assert.equal(first.gate,'readiness');
  for(let goal=0;goal<4;goal++)for(let commitment=0;commitment<4;commitment++){
    const p=r.readinessPlan(summary,{goal,commitment});
    if(goal===1||goal===2)assert.equal(p.primary.price,4.99);
    else if(goal!==0||commitment>1)assert.equal(p.primary.price,87);
    else{
      assert.equal(p.gate,'support');
      for(const [support,price] of [['private',497],['group',117],['independent',87],['unsure',117]]){
        const result=r.readinessPlan(summary,{goal,commitment,support});
        assert.equal(result.primary.price,price);assert.equal(result.alternatives.length,2);
        assert.equal(new Set([result.primary.price,...result.alternatives.map(x=>x.price)]).size,3);
        for(const offer of [result.primary,...result.alternatives])assert.ok(offer.url.startsWith('https://stan.store/'));
        cases++;
      }
    }
    cases++;
  }
}
assert.equal(r.readinessPlan({ok:true,scores:{a:6,b:6,c:6},qualifying:['a','b','c']},{goal:0,commitment:0,support:'invalid'}).gate,'support');
console.log('PASS: '+cases+' stage-score and readiness scenarios.');
