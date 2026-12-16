const assert=require('node:assert/strict');
const {model}=require('../assets/consultation/result-explanation.js');
const R=require('../assets/consultation/recommendation.js');
let routes=new Set(), pairs=new Set(), singles=new Set();
for(let n=0;n<65536;n++){
  let items={};for(let i=0;i<8;i++)items['q'+(i+1)]=(n>>(2*i))&3;
  let summary=model({items}), route=R.route(summary.qualifying), k=summary.qualifying.length;
  assert.equal(route.price,k===0?4.99:k===1?37:k===2?74:117);
  assert.ok(route.url.startsWith('https://stan.store/Yourmindstory/p/'));
  assert.ok(R.resolve({product:route.key,recommendation_version:R.version},summary));
  assert.equal(R.resolve({product:'wrong',recommendation_version:R.version},summary),null);
  if(k===1||k===2){assert.deepEqual(route.stages.map(s=>s.key),summary.qualifying);(k===1?singles:pairs).add(route.url);}
  assert.equal(R.resolve({product:k===0?'bare_minimum':'return_to_yourself'},summary).price,k===0?4.99:117);
  routes.add(route.key);
}
assert.equal(routes.size,12);assert.equal(singles.size,4);assert.equal(pairs.size,6);
assert.equal(R.route(['quiet_the_alarm','quiet_the_alarm']),null);
assert.equal(R.route(['invented']),null);
assert.equal(R.resolve({product:'return_to_yourself',recommendation_version:'unknown'},{ok:true,qualifying:['quiet_the_alarm']}),null);
console.log('PASS: 65,536 scoring permutations, 12 total product routes; exact 4 single and 6 pair destinations; invalid routes fail closed; legacy compatibility.');
