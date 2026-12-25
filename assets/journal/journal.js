/* Your Mind Story Journal: attribution, tracking and the TikTok player.
   Tracking goes through the site's existing YMSTracking.track (assets/yms-consent.js), so the visitor's analytics
   choice, GA4 (G-0MFXQ5ETCD) and Clarity all work as they do elsewhere. This file loads no tags of its own. */
(function(){
  'use strict';
  var root=document.documentElement,article=root.getAttribute('data-article')||'',title=root.getAttribute('data-title')||'';
  var UTM=['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id'],
      CLICK=['gclid','fbclid','ttclid','msclkid'],here=new URLSearchParams(location.search);
  function denied(){try{return localStorage.getItem('yms_analytics_consent')==='no'}catch(e){return false}}
  function ss(k){try{return sessionStorage.getItem(k)||''}catch(e){return ''}}
  function save(k,v){try{sessionStorage.setItem(k,v)}catch(e){}}
  function track(name,p){
    p=p||{};p.article_id=article||'journal_home';p.page_path=location.pathname;
    try{if(window.YMSTracking&&window.YMSTracking.track)window.YMSTracking.track(name,p)}catch(e){}
  }

  /* ---- attribution: hand the original campaign on to the next page. Internal links never get UTMs of their own,
     because that would overwrite where she really came from. The article goes in yms_ref, which the consultation
     backend already stores beside the UTMs: "journal:<article>|<outside site>". */
  function campaign(){
    var out={};
    UTM.concat(CLICK).forEach(function(k){if(here.get(k))out[k]=here.get(k)});
    if(!UTM.some(function(k){return out[k]})&&!denied())UTM.forEach(function(k){
      var v=ss('yms_v4_preview_'+k)||ss('yms_quiz_'+k);if(v)out[k]=v; /* saved by yms-consent.js earlier in this visit */
    });
    return out;
  }
  function outside(){
    var given=here.get('yms_ref')||'';if(given)return given.replace(/^journal:[^|]*\|?/,'');
    try{var r=new URL(document.referrer);if(r.hostname.replace(/^www\./,'')!==location.hostname.replace(/^www\./,'')){if(!denied())save('yms_journal_ref',r.hostname);return r.hostname}}catch(e){}
    return denied()?'':ss('yms_journal_ref');
  }
  function carry(a){
    var u;try{u=new URL(a.href,location.href)}catch(e){return}
    if(u.origin!==location.origin)return;
    var c=campaign();Object.keys(c).forEach(function(k){if(!u.searchParams.has(k))u.searchParams.set(k,c[k])});
    if(a.getAttribute('data-j')==='consultation'){var o=outside();u.searchParams.set('yms_ref',('journal:'+(article||'home')+(o?'|'+o:'')).slice(0,150))}
    a.href=u.pathname+u.search+u.hash;
  }

  var EVENTS={related:'journal_related_click',hypnotherapy:'journal_hypnotherapy_click',rty:'journal_rty_click',research:'journal_research_click',article:'journal_article_click',tiktok:'journal_tiktok_link_click'};
  document.querySelectorAll('a[data-j]').forEach(function(a){
    var kind=a.getAttribute('data-j');
    if(kind!=='article')carry(a);
    a.addEventListener('click',function(){
      var u=new URL(a.href,location.href),p={cta_id:a.id||kind,cta_label:a.textContent.trim().replace(/\s+/g,' ').slice(0,80),destination_path:u.origin===location.origin?u.pathname:u.hostname+u.pathname,transport_type:'beacon'};
      /* the homepage already uses assessment_cta_click for consultation links: same event, so nothing is counted twice */
      track(kind==='consultation'?'assessment_cta_click':EVENTS[kind],p);
    });
  });

  /* ---- article view and scroll depth (own names, so GA4's built-in page_view and scroll are not repeated) */
  function start(){
    track(article?'journal_article_view':'journal_home_view',article?{article_title:title}:{});
    var body=document.querySelector('.body');if(!body||!article)return;
    var marks=[25,50,75,90],wait=false;
    function check(){
      wait=false;var r=body.getBoundingClientRect(),read=(window.innerHeight-r.top)/r.height*100;
      while(marks.length&&read>=marks[0])track('journal_scroll_depth',{percent:marks.shift()});
      if(!marks.length){removeEventListener('scroll',on);removeEventListener('resize',on)}
    }
    function on(){if(!wait){wait=true;requestAnimationFrame(check)}}
    addEventListener('scroll',on,{passive:true});addEventListener('resize',on);
  }
  if(document.readyState==='complete')start();else addEventListener('load',start);

  /* ---- newsletter: posts to MailerLite (group "Journal | Newsletter subscribers", double opt-in).
     Only the email address is sent to MailerLite, and it is never sent to analytics. */
  var form=document.getElementById('journal-signup');
  if(form){
    var mail=form.querySelector('[type=email]'),agree=form.querySelector('[type=checkbox]'),msg=form.querySelector('.msg'),go=form.querySelector('button'),begun=false;
    mail.addEventListener('focus',function(){if(!begun){begun=true;track('journal_signup_start');robot()}});
    /* MailerLite's own reCAPTCHA (its site key). Loaded only when she starts filling in the form. */
    function robot(){
      var b=form.querySelector('.robot'),d=document.createElement('div'),s=document.createElement('script');
      d.className='g-recaptcha';d.setAttribute('data-sitekey','6Lf1KHQUAAAAAFNKEX1hdSWCS3mRMv4FlFaNslaD');
      if(b.clientWidth<304)d.setAttribute('data-size','compact');
      b.appendChild(d);s.src='https://www.google.com/recaptcha/api.js';s.async=true;document.head.appendChild(s);
    }
    form.addEventListener('submit',function(e){
      e.preventDefault();
      if(!mail.value.trim()||!mail.checkValidity()){msg.textContent='Please enter your email address.';mail.focus();return}
      if(!agree.checked){msg.textContent='Please tick the box so I can email you.';agree.focus();return}
      var data=new FormData(form);
      if(!data.get('g-recaptcha-response')){msg.textContent='Please tick “I\'m not a robot”.';return}
      go.disabled=true;msg.textContent='';
      fetch(form.action,{method:'POST',body:data}).then(function(r){return r.json()}).then(function(d){
        if(!d||!d.success)throw new Error('refused');
        form.querySelector('.row').hidden=true;form.querySelector('.agree').hidden=true;form.querySelector('.robot').hidden=true;
        msg.textContent='Check your inbox to confirm your subscription.';track('journal_signup_submit');
      }).catch(function(){go.disabled=false;try{window.grecaptcha.reset()}catch(x){}msg.textContent='That didn\'t go through. Please try again.';track('journal_signup_error')});
    });
  }

  /* ---- TikTok's official player, loaded only when she presses play */
  document.querySelectorAll('.tt').forEach(function(box){
    var id=box.getAttribute('data-video'),btn=box.querySelector('.tt-play'),frame=box.querySelector('.tt-frame'),seen={};
    btn.addEventListener('click',function(){
      var f=document.createElement('iframe'),timer;
      f.src='https://www.tiktok.com/player/v1/'+id+'?autoplay=1&music_info=1&description=1&rel=0';
      f.title='TikTok video by Onye';f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture; web-share';f.allowFullscreen=true;
      f.referrerPolicy='strict-origin-when-cross-origin';
      btn.remove();frame.appendChild(f);f.focus();track('journal_tiktok_load',{video_id:id});
      timer=setTimeout(function(){box.classList.add('failed')},9000);
      addEventListener('message',function(e){
        if(e.origin!=='https://www.tiktok.com'||e.source!==f.contentWindow)return;
        var d=e.data;if(typeof d==='string'){try{d=JSON.parse(d)}catch(x){return}}
        if(!d||!d.type)return;
        if(d.type==='onPlayerError'){clearTimeout(timer);box.classList.add('failed');return}
        if(d.type==='onPlayerReady'||d.type==='onStateChange'){clearTimeout(timer);box.classList.remove('failed')}
        if(d.type==='onStateChange'){var n={1:'journal_tiktok_play',0:'journal_tiktok_complete'}[d.value];if(n&&!seen[n]){seen[n]=1;track(n,{video_id:id})}}
      });
    });
  });
})();
