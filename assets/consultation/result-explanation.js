/* Stage 5: September result-first explanation in the current V5 presentation.
 * It only uses answers, never changes product routing or the submitted answers.
 * Score contract: two 0–3 items per area, qualification at sum >= 3.
 */
(function(root){
  'use strict';
  var AREAS = [
    {key:'quiet_the_alarm', label:'Quiet the Alarm', pair:['q1','q2'], both:'Something happens with him and your body reacts. Once the alarm starts, it can take a long time to properly settle.'},
    {key:'break_the_pull', label:'Break the Pull', pair:['q3','q4'], both:'You get pulled back into checking, replaying, waiting or looking for another answer, and find it hard to come back to your own day.'},
    {key:'restore_self_trust', label:'Restore Self-Trust', pair:['q5','q6'], both:'You start questioning yourself and what you already know. It is difficult to trust your judgement and the decisions you have made.'},
    {key:'return_to_you', label:'Return to You', pair:['q7','q8'], both:'You feel less connected to yourself, and parts of your own life have been pushed into the background.'}
  ];
  var ITEM = {
    q1:'Your body can react strongly to what is happening with him.',
    q2:'Once the alarm starts, it can take a long time to properly settle.',
    q3:'Your attention keeps getting pulled back to him or the situation.',
    q4:'Once you are pulled in, you find it difficult to come back to your own day.',
    q5:'You find yourself questioning your own judgement.',
    q6:'It is difficult to trust the decisions you have made.',
    q7:'You feel less connected to who you are than you did before.',
    q8:'Parts of your own life have been pushed into the background.'
  };
  var CONTEXT = {
    still_in_it:"You said you're still in the relationship or situation with him.",
    ended_still_caught:"You said the relationship has ended, but you still feel caught in it.",
    new_pattern:"You said you're seeing the same pattern starting again with someone new."
  };
  var LINKS = {
    'quiet_the_alarm|break_the_pull':'The more activated you feel, the stronger the pull can become. And getting pulled back in can make it harder for your system to settle.',
    'quiet_the_alarm|restore_self_trust':'When your system is activated, trusting your own judgement can be harder. And second-guessing yourself can make it harder to feel settled.',
    'quiet_the_alarm|return_to_you':'The more activated you feel, the harder it can be to give your attention to your own life. And when your life gets organised around what is happening with him, it can become harder to settle.',
    'break_the_pull|restore_self_trust':'The more you doubt yourself, the easier it can become to get pulled back into looking for an answer. And getting pulled back in can leave you questioning yourself all over again.',
    'break_the_pull|return_to_you':'The more your attention is pulled back towards him, the less attention you have for your own life. And when he occupies more of your attention, the pull can become stronger.',
    'restore_self_trust|return_to_you':'The less you trust yourself, the harder it can be to put your own life and needs first. And the further you move away from yourself, the harder it can become to hear your own judgement.',
    'quiet_the_alarm|break_the_pull|restore_self_trust':'The more activated you feel, the stronger the pull can become. Getting pulled back in can leave you questioning yourself; doubting yourself can make it harder to settle.',
    'quiet_the_alarm|break_the_pull|return_to_you':'The more activated you feel, the stronger the pull can become. And the more of your attention it takes, the less space you may have for your own life.',
    'quiet_the_alarm|restore_self_trust|return_to_you':'The more activated you feel, the harder it can be to trust your own judgement. Second-guessing yourself can take attention away from your life, and it can become harder to feel settled.',
    'break_the_pull|restore_self_trust|return_to_you':'The more you get pulled back in, the more you can start questioning yourself. And the more of your attention goes into that, the less you have for your own life.',
    'quiet_the_alarm|break_the_pull|restore_self_trust|return_to_you':'The alarm can make the pull stronger. The pull can keep you looking for answers. Looking for answers can lead to questioning yourself. And the more of your attention disappears into him, the less of it is left for your own life.'
  };
  function canonical(x){
    x=String(x==null?'':x).trim().toLowerCase().replace(/[- ]+/g,'_');
    if(x==='return_to_yourself') return 'return_to_you';
    return x;
  }
  function itemScore(x){
    if(typeof x==='number' && Number.isInteger(x) && x>=0 && x<=3) return x;
    if(typeof x==='string' && /^[0-3]$/.test(x)) return Number(x);
    return null;
  }
  function model(res){
    if(!res || !res.items || typeof res.items!=='object') return {ok:false,error:'result_items_missing'};
    var scores={}, values={}, bad=false;
    AREAS.forEach(function(a){
      var v=a.pair.map(function(q){var n=itemScore(res.items[q]);if(n===null)bad=true;values[q]=n;return n;});
      scores[a.key]=v[0]+v[1];
    });
    if(bad) return {ok:false,error:'result_items_invalid'};
    var qualifying=AREAS.filter(function(a){return scores[a.key]>=3;});
    if(Array.isArray(res.qualifying)){
      var actual=Array.from(new Set(res.qualifying.map(canonical))).sort();
      var expected=qualifying.map(function(a){return a.key;}).sort();
      if(actual.join('|')!==expected.join('|'))return {ok:false,error:'result_qualification_mismatch'};
    }
    var max=qualifying.length?Math.max.apply(null,qualifying.map(function(a){return scores[a.key];})):null;
    var highest=qualifying.filter(function(a){return scores[a.key]===max;});
    var findings=qualifying.map(function(a){
      var sig=a.pair.filter(function(q){return values[q]>=2;});
      return sig.length===2?a.both:ITEM[sig[0]];
    });
    return {ok:true,scores:scores,qualifying:qualifying.map(function(a){return a.key;}),highest:highest.map(function(a){return a.key;}),
      highestLabels:highest.map(function(a){return a.label;}),findings:findings,
      connection:LINKS[qualifying.map(function(a){return a.key;}).join('|')]||'',context:CONTEXT[res.q9]||''};
  }
  function join(labels){return labels.length<=2?labels.join(' and '):labels.slice(0,-1).join(', ')+' and '+labels[labels.length-1];}
  function paragraphs(res, summary, goal){
    var out=[];
    if(summary.context)out.push({text:summary.context});
    if(summary.qualifying.length){
      out.push({text:(summary.highest.length===1?'The area showing up most strongly in your answers is ':'The areas showing up equally strongly at the top of your results are ')+join(summary.highestLabels)+'.',strong:true});
      if(summary.qualifying.length===1)out.push({text:'Based on your answers, one part of this cycle is showing up strongly for you.'});
      else if(summary.qualifying.length===2)out.push({text:'Based on your answers, two parts of this cycle are showing up strongly for you.'});
      else out.push({text:'Based on your answers, this isn’t sitting in one isolated part of the cycle.'});
      summary.findings.forEach(function(t){out.push({text:t});});
      if(summary.connection){
        out.push({text:'These parts can keep feeding each other.',strong:true});
        out.push({text:summary.connection});
        out.push({text:'You can understand exactly why he behaves the way he does and still feel stuck in the same cycle.'});
        out.push({text:summary.qualifying.length===4?'That’s why I wouldn’t treat this as four separate problems. I’d work on the whole cycle.':'That’s why I wouldn’t treat these as separate problems. I’d work on the parts of the cycle your answers have highlighted.',strong:true});
      }
    }
    (goal||[]).slice(0,1).forEach(function(t){out.push({text:t});});
    return out;
  }
  var api={model:model,paragraphs:paragraphs};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.YMSResultExplanation=api;
})(typeof window!=='undefined'?window:globalThis);
