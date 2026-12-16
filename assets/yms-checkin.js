(function(){
'use strict';
var FORM_VERSION='YMS-CHECKIN-2026-V1';
var CHECKIN_ENDPOINT='https://script.google.com/macros/s/AKfycbyTkAFI_7IDWZFWOlR-sR_kiL3fxXwbZWJ2Dw8lIj88pMJn_g46zwkISgNUtY1jwwc9Bg/exec';
var CHECKPOINTS={baseline:'BEFORE YOUR FIRST LISTEN',week1:'WEEK 1 CHECK-IN',week2:'WEEK 2 CHECK-IN',week3:'WEEK 3 CHECK-IN'};
var USAGE=['0','1–2 times','3–4 times','5–7 times','More than 7 times'];
var CHANGE=['Much worse','A little worse','About the same','A little better','Much better'];
function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();return'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0,v=c==='x'?r:(r&3|8);return v.toString(16)})}
function esc(s){return String(s).replace(/[&<>"']/g,function(ch){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[ch]})}
function point(){return new URLSearchParams(location.search).get('point')}
function scale(q,i){var n='rating_'+i,b=[1,2,3,4,5].map(function(x){return'<div class="choice"><input type="radio" id="'+n+'_'+x+'" name="'+n+'" value="'+x+'"><label for="'+n+'_'+x+'">'+x+'</label></div>'}).join('');return'<fieldset class="question" data-field="'+n+'"><legend>'+esc(q.text)+'</legend><div class="scale-options">'+b+'</div><div class="endpoints"><span>'+esc(q.minLabel)+'</span><span>'+esc(q.maxLabel)+'</span></div><div class="error" aria-live="polite"></div></fieldset>'}
function cards(name,opts){return opts.map(function(o,i){var id=name+'_'+i;return'<div class="card-choice"><input type="radio" id="'+id+'" name="'+name+'" value="'+esc(o)+'"><label for="'+id+'">'+esc(o)+'</label></div>'}).join('')}
function consentQuestion(){return '<fieldset class="question" data-field="anonymous_sharing_consent"><legend>Would you be happy for me to share your feedback and progress anonymously to help other people in a similar situation understand how hypnotherapy could support them?</legend><div class="card-options">'+cards('anonymous_sharing_consent',['Yes','No'])+'</div></fieldset>'}
function clear(f){f.querySelectorAll('.has-error').forEach(function(e){e.classList.remove('has-error')});f.querySelectorAll('.error').forEach(function(e){e.textContent=''})}
function err(c,m){c.classList.add('has-error');var e=c.querySelector('.error');if(e)e.textContent=m}
function validEmail(v){return/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)}
function focusErr(c){c.scrollIntoView({behavior:'smooth',block:'center'});var el=c.querySelector('input,textarea,button');if(el)setTimeout(function(){el.focus({preventScroll:true})},250)}
function validate(f,p,c){clear(f);var bad=null,email=f.email.value.trim(),ef=f.querySelector('[data-field="email"]');if(!email){err(ef,'Enter the email address you used when you bought this session.');bad=bad||ef}else if(!validEmail(email)){err(ef,'Check that your email address is entered correctly.');bad=bad||ef}c.questions.forEach(function(_,i){var box=f.querySelector('[data-field="rating_'+i+'"]');if(!f.querySelector('input[name="rating_'+i+'"]:checked')){err(box,'Please answer this question.');bad=bad||box}});if(p!=='baseline'){var u=f.querySelector('[data-field="usage"]');if(!f.querySelector('input[name="usage"]:checked')){err(u,"Tell us how many times you've used the session this week.");bad=bad||u}var g=f.querySelector('[data-field="global_change"]');if(!f.querySelector('input[name="global_change"]:checked')){err(g,'Choose the answer that best describes how things are now.');bad=bad||g}}if(bad){focusErr(bad);return false}return true}
function payload(f,p,c,id){var r=c.questions.map(function(q,i){return{variable:q.variable,score:Number(f.querySelector('input[name="rating_'+i+'"]:checked').value)}});var consent=f.querySelector('input[name="anonymous_sharing_consent"]:checked');return{submissionId:id,formVersion:FORM_VERSION,anonymousSharingConsent:consent?consent.value:'',productCode:c.productCode,productName:c.productName,checkpoint:p,email:f.email.value.trim(),ratings:r,overallDayImpact:r[3].score,usageLast7Days:p==='baseline'?'':f.querySelector('input[name="usage"]:checked').value,globalChange:p==='baseline'?'':f.querySelector('input[name="global_change"]:checked').value,currentExperience:(f.current_experience.value||'').trim(),buyerResearch:p==='baseline'?{purchaseMoment:(f.purchase_moment.value||'').trim(),choiceReason:(f.choice_reason.value||'').trim(),purchaseHesitation:(f.purchase_hesitation.value||'').trim()}:{}}}
function success(card,p,c){if(p==='baseline'){card.innerHTML='<section class="success"><p class="eyebrow">YOUR MIND STORY CHECK-IN</p><h2>Done — your starting point is saved</h2><p>You don’t need to analyse it.</p><p>Now go back to '+esc(c.productName)+' when you’re ready and press play.</p><p class="helper">We’ll use this starting point to help you see what changes over the next three weeks.</p></section>';return}card.innerHTML='<section class="success"><p class="eyebrow">YOUR MIND STORY CHECK-IN</p><h2>Done — your check-in is saved</h2><p>Keep noticing what changes rather than trying to force it.</p><div class="prompt"><p class="kicker">One thing before you go</p><p class="main">'+esc(c.successPrompt)+'</p><p class="helper">You don’t need to send this answer anywhere. Just choose something small you can actually do.</p></div></section>'}
function saveError(f){var h=f.querySelector('#save-error');h.hidden=false;h.innerHTML='<h3>YOUR CHECK-IN HASN’T SAVED YET</h3><p>Something went wrong while saving your answers.</p><p>Your answers are still here. Please try again.</p>';h.scrollIntoView({behavior:'smooth',block:'center'})}
function setupBuyerStep(f,p,btn){
  if(p!=='baseline')return null;
  var saveError=f.querySelector('#save-error');
  var first=document.createElement('section');
  first.id='baseline-stage';
  first.setAttribute('aria-label','Your starting point');
  f.insertBefore(first,btn);
  Array.from(f.children).forEach(function(el){
    if(el!==first&&el!==btn&&el!==saveError)first.appendChild(el);
  });
  var stepLabel=document.createElement('p');
  stepLabel.className='checkin-step';
  stepLabel.textContent='STEP 1 OF 2 · YOUR STARTING POINT';
  first.insertBefore(stepLabel,first.firstChild);
  var next=document.createElement('button');
  next.type='button';
  next.className='submit';
  next.textContent='CONTINUE';
  first.appendChild(next);
  var second=document.createElement('section');
  second.id='research-stage';
  second.hidden=true;
  second.setAttribute('aria-label','About your decision');
  second.innerHTML='<p class="checkin-step">STEP 2 OF 2</p>'+
   '<h2 class="research-heading">Help me understand why you made this decision</h2>'+
   '<p class="research-intro">These questions help me understand how I can better support people going through what you’re going through.</p>'+
   '<div class="field"><label class="label" for="purchase_moment">What was happening when you decided it was time to invest in these Cognitive Behavioural Hypnotherapy audio sessions?</label><textarea class="textarea" id="purchase_moment" name="purchase_moment" maxlength="2000"></textarea></div>'+
   '<div class="field"><label class="label" for="choice_reason">What made you choose these Cognitive Behavioural Hypnotherapy audio sessions instead of another option or continuing with what you were already doing?</label><textarea class="textarea" id="choice_reason" name="choice_reason" maxlength="2000"></textarea></div>'+
   '<div class="field"><label class="label" for="purchase_hesitation">Was there anything that nearly stopped you buying? If so, what was it?</label><textarea class="textarea" id="purchase_hesitation" name="purchase_hesitation" maxlength="2000"></textarea></div>'+
   consentQuestion()+
   '<button class="back-button" type="button" id="research-back">BACK TO MY STARTING POINT</button>';
  f.insertBefore(second,btn);
  btn.hidden=true;
  var intro=document.querySelector('#checkin-app header .intro');
  function showResearch(){
    first.hidden=true;
    second.hidden=false;
    btn.hidden=false;
    if(intro)intro.hidden=true;
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function showBaseline(){
    first.hidden=false;
    second.hidden=true;
    btn.hidden=true;
    if(intro)intro.hidden=false;
    window.scrollTo({top:0,behavior:'smooth'});
  }
  next.addEventListener('click',function(){
    if(!validate(f,p,window.YMS_CHECKIN_CONFIG))return;
    showResearch();
  });
  second.querySelector('#research-back').addEventListener('click',showBaseline);
  return {showBaseline:showBaseline};
}

function init(){var c=window.YMS_CHECKIN_CONFIG,m=document.getElementById('checkin-app');if(!c||!m)return;var p=point();if(!CHECKPOINTS[p]){m.innerHTML='<div class="card"><section class="incomplete"><p class="eyebrow">YOUR MIND STORY CHECK-IN</p><h2>This check-in link looks incomplete.</h2><p>Please use the check-in link you were sent.</p></section></div>';return}var weekly=p!=='baseline';m.innerHTML='<div class="card"><header><p class="eyebrow">YOUR MIND STORY CHECK-IN</p><h1>'+esc(c.productName)+'</h1><div class="checkpoint">'+esc(CHECKPOINTS[p])+'</div><div class="intro"><p><strong>'+(p==='baseline'?'Your starting point':'About 60 seconds.')+'</strong></p><p>Answer based on how things feel right now. There are no right answers.</p><p>These check-ins help you notice what is actually changing as you use the session.</p></div></header><form class="form" id="checkin-form" novalidate><div id="save-error" class="save-error" hidden aria-live="assertive"></div><div class="field" data-field="email"><label class="label" for="email">Email address</label><p class="helper">Use the email address you used when you bought this session.</p><input class="email" type="email" id="email" name="email" autocomplete="email" required><div class="error" aria-live="polite"></div></div><div class="scale-intro">For each question, tap the number that best describes how things feel right now.</div>'+c.questions.map(scale).join('')+(weekly?'<fieldset class="question" data-field="usage"><legend>How many times have you used this session in the last 7 days?</legend><div class="card-options">'+cards('usage',USAGE)+'</div><div class="error"></div></fieldset><fieldset class="question" data-field="global_change"><legend>Overall, compared with before you first used this session, how are you doing with this part of the cycle now?</legend><div class="card-options">'+cards('global_change',CHANGE)+'</div><div class="error"></div></fieldset>':'')+'<div class="field"><label class="label" for="current_experience">What are you experiencing right now?</label><p class="helper">Write as much or as little as you want. Optional.</p><textarea class="textarea" id="current_experience" name="current_experience" maxlength="2000"></textarea></div>'+(weekly?consentQuestion():'')+'<button class="submit" type="submit" id="submit-btn">'+(p==='baseline'?'SAVE MY STARTING POINT':'SAVE MY CHECK-IN')+'</button></form><footer class="footer"><p>Your answers are used to track your experience and improve Your Mind Story.</p><p>This check-in is not monitored for urgent support.</p><p><a href="https://yourmindstory.co.uk/privacy-policy/" target="_blank" rel="noopener">Privacy Policy</a></p></footer></div>';
var f=document.getElementById('checkin-form'),btn=document.getElementById('submit-btn'),sid=uuid(),buyerStep=setupBuyerStep(f,p,btn);f.addEventListener('submit',function(e){e.preventDefault();if(!validate(f,p,c)){if(buyerStep)buyerStep.showBaseline();return;}if(CHECKIN_ENDPOINT.indexOf('PASTE_TEST_')!==-1){saveError(f);console.error('TEST endpoint not configured');return}document.getElementById('save-error').hidden=true;btn.disabled=true;btn.textContent='SAVING...';fetch(CHECKIN_ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload(f,p,c,sid))}).then(function(r){return r.text()}).then(function(t){var x=JSON.parse(t);if(!x||x.status!=='ok')throw new Error((x&&x.message)||'Save failed');success(m.querySelector('.card'),p,c);sid=uuid();scrollTo({top:0,behavior:'smooth'})}).catch(function(e){console.error(e);saveError(f);btn.disabled=false;btn.textContent='TRY AGAIN'})})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
