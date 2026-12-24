/* Stage-matched recovery contract. Draft until the Apps Script result, email and event
 * intake implementations agree. Never choose a paid route from user-provided URL parameters. */
(function(root){
  'use strict';
  var VERSION='stage_matched_v1', BASE='https://stan.store/Yourmindstory/p/';
  var STAGES=[
    {key:'quiet_the_alarm',name:'Quiet the Alarm',slug:'quiet-the-alarm',benefit:'Practise responding more calmly when uncertainty or thoughts of him set off your alarm.'},
    {key:'break_the_pull',name:'Break the Pull',slug:'break-the-pull',benefit:'Practise reducing the urge to check, replay, reach out or look for reassurance.'},
    {key:'restore_self_trust',name:'Restore Self-Trust',slug:'restore-self-trust',benefit:'Practise trusting your judgement, decisions, needs and boundaries.'},
    {key:'return_to_you',name:'Return to You',slug:'return-to-yourself-7jc9h8lg',benefit:'Practise bringing your attention, time and energy back to your own life.'}
  ];
  var PAIRS={
    'quiet_the_alarm|break_the_pull':'quiet-the-alarm--break-the-pull',
    'quiet_the_alarm|restore_self_trust':'quiet-the-alarm--restore-selftrust',
    'quiet_the_alarm|return_to_you':'quiet-the-alarm--return-to-yourself',
    'break_the_pull|restore_self_trust':'break-the-pull--restore-selftrust',
    'break_the_pull|return_to_you':'break-the-pull--return-to-yourself',
    'restore_self_trust|return_to_you':'restore-selftrust--return-to-yourself'
  };
  /* Three-offer choice for the complete four-stage recommendation only (owner decision, 17 December 2026).
   * Switch THREE_OFFERS_LIVE to true only when all three checkouts are on sale and verified. */
  var THREE_OFFERS_LIVE=true;
  var COMPLETE_OFFERS=[
    {key:'return_to_yourself_one_to_one',name:'Return to Yourself with One-to-One Sessions',price:497,url:BASE+'return-to-yourself-one-to-one',community:true,oneToOne:true,guarantee:false,primary:false},
    {key:'return_to_yourself',name:'Return to Yourself with Group Sessions',price:117,url:BASE+'return-to-yourself-eli637kx',community:true,oneToOne:false,guarantee:true,primary:true},
    {key:'return_to_yourself_self_guided',name:'Return to Yourself: Self-Guided Hypnotherapy Sessions',price:87,url:BASE+'return-to-yourself-self-guided',community:false,oneToOne:false,guarantee:true,primary:false}
  ];
  function route(qualified){
    if(!Array.isArray(qualified) || new Set(qualified).size!==qualified.length || qualified.some(function(k){return !STAGES.some(function(s){return s.key===k;});}))return null;
    var stages=STAGES.filter(function(s){return qualified.indexOf(s.key)!==-1;}), keys=stages.map(function(s){return s.key;});
    if(!stages.length)return {key:'bare_minimum',name:'The Bare Minimum',price:4.99,url:BASE+'the-bare-minimum',stages:[],kind:'low'};
    if(stages.length===1)return {key:'single_'+keys[0],name:stages[0].name,price:37,url:BASE+stages[0].slug,stages:stages,kind:'single'};
    if(stages.length===2)return {key:'pair_'+keys.join('__'),name:stages.map(function(s){return s.name;}).join(' → '),price:74,url:BASE+PAIRS[keys.join('|')],stages:stages,kind:'pair'};
    return {key:'return_to_yourself',name:'Return to Yourself',price:117,url:BASE+'return-to-yourself-eli637kx',stages:STAGES.slice(),kind:'complete'};
  }
  function resolve(res,summary){
    if(!summary || !summary.ok)return null;
    var expected=route(summary.qualifying);
    if(!expected)return null;
    if(res.recommendation_version===VERSION)return res.product===expected.key?expected:null;
    // Pre-recovery saved results and their already delivered emails keep the offer assigned at submission.
    if(!res.recommendation_version){
      if(expected.kind==='low')return res.product==='bare_minimum'?expected:null;
      if(res.product==='return_to_yourself')return route(STAGES.map(function(s){return s.key;}));
    }
    return null;
  }
  /* September readiness gate: scope is still stage-matched; support is a
   * second decision, made only after the customer's answers. Never infer
   * private support or affordability from symptom scores or segment alone. */
  function readinessPlan(summary,answers){
    if(!summary||!summary.ok||!Array.isArray(summary.qualifying)||summary.qualifying.length<3)return null;
    var total=Object.keys(summary.scores||{}).reduce(function(n,k){return n+Number(summary.scores[k]||0);},0);
    var independent=COMPLETE_OFFERS[2],group=COMPLETE_OFFERS[1],privateOffer=COMPLETE_OFFERS[0];
    if(total<15)return {primary:independent,reason:'moderate_scope',alternatives:[group,privateOffer]};
    answers=answers||{};
    if([0,1,2,3].indexOf(answers.goal)<0||[0,1,2,3].indexOf(answers.commitment)<0)return {gate:'readiness'};
    if(answers.goal===1||answers.goal===2)return {primary:route([]),reason:'understanding_first',alternatives:[]};
    if(answers.goal!==0||answers.commitment>1)return {primary:independent,reason:'uncertain_readiness',alternatives:[group,privateOffer]};
    if(['private','group','independent','unsure'].indexOf(answers.support)<0)return {gate:'support'};
    if(answers.support==='private')return {primary:privateOffer,reason:'private_requested',alternatives:[group,independent]};
    if(answers.support==='independent')return {primary:independent,reason:'independent_requested',alternatives:[group,privateOffer]};
    return {primary:group,reason:answers.support==='group'?'group_requested':'supported_default',alternatives:[independent,privateOffer]};
  }
  var api={version:VERSION,route:route,resolve:resolve,completeOffers:COMPLETE_OFFERS,threeOffersLive:THREE_OFFERS_LIVE,readinessPlan:readinessPlan};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.YMSRecommendation=api;
})(typeof window!=='undefined'?window:globalThis);
