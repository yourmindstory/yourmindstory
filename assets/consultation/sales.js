/* Behaviour for every product page. Settings the owner may change are at the top. */
var PAGE = {
  video: '',                                        // address of the approved talking-head video. Empty = the whole section stays hidden
  poster: '/assets/consultation/onye-portrait.jpg',
  captions: '',                                     // optional .vtt captions file for the video
  audio: ''                                         // set to '/assets/consultation/excerpt-2.mp3' once the owner gives professional approval. Empty = the section stays hidden
};
(function(){
'use strict';
var V = window.YMS_PREVIEW || {}, T = window.YMSV5 || {track:function(){}, trackOnce:function(){}, visitType:function(){return ''}}, S = window.SALES, $ = function(i){ return document.getElementById(i); };
for (var o in V.page || {}) PAGE[o] = V.page[o];
/* Which way she came. The consultation leaves a note for this tab; anything else is a direct visit. No ids go in the address. */
var from = null; try { from = JSON.parse(sessionStorage.getItem('yms_from_consultation')); } catch (e) {} if (V.from) from = V.from;
if (from && from.product !== S.product) from = null;
if (!from && /[?&]from=results/.test(location.search)) from = {};      // product button in her results email
var route = from ? 'consultation' : 'direct';
var props = {product: S.product, value_gbp: S.price, route: route, detail: 'build=simple_v1;route=' + route + (from && from.top ? ';top=' + from.top : '') + ';visit=' + T.visitType()}; if (from && from.submission_id) props.submission_id = from.submission_id;
function once(name, extra){ var p = Object.assign({}, props, extra || {}); T.trackOnce([name, route, p.product, p.cta_placement || '', from ? from.submission_id || '' : ''].join(':'), name, p); }
/* counted only after one continuous second at least half visible */
function seen(node, fn){ if (!node || !('IntersectionObserver' in window)) return; var t = null, io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting && e.intersectionRatio >= .5) t = t || setTimeout(function(){ io.disconnect(); fn(); }, 1000); else { clearTimeout(t); t = null; } }); }, {threshold: [0, .5]}); io.observe(node); }
once('recommendation_render'); seen(document.querySelector('.hero h2'), function(){ once('recommendation_view'); });
seen($('pr'), function(){ once('price_view', {cta_placement: 'inline_top'}); });
if (from && $('alts')) $('alts').hidden = false;
/* video: the section exists only when there is a video, so nothing broken can ever show */
var v = null; if (PAGE.video || V.placeholder) { $('message').hidden = false;
  if (PAGE.video) { v = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'none'; v.poster = PAGE.poster; v.src = PAGE.video; v.setAttribute('aria-label', 'A message from Onye'); if (PAGE.captions) { var tr = document.createElement('track'); tr.kind = 'captions'; tr.srclang = 'en-GB'; tr.label = 'English'; tr.src = PAGE.captions; tr.default = true; v.appendChild(tr); } $('v').appendChild(v); v.onplay = function(){ a.pause(); once('video_play'); }; v.onended = function(){ once('video_complete'); }; seen($('v'), function(){ once('video_view'); }); }
  else $('v').innerHTML = '<img src="' + PAGE.poster + '" alt="Onye"><span class="ph">' + V.placeholder + '</span>'; }
/* audio: optional, never plays by itself */
var a = new Audio(), pb = $('pb'), heard = {}; a.preload = 'none'; if (PAGE.audio) a.src = PAGE.audio; else $('hear').hidden = true;   // no approved excerpt = the section stays hidden
seen($('hear'), function(){ once('audio_view'); });
pb.onclick = function(){ if (a.paused) { if (v) v.pause(); a.play().catch(function(){}); } else a.pause(); };
a.onplay = function(){ pb.classList.add('on'); pb.setAttribute('aria-label', 'Pause the excerpt'); once('audio_play'); };
a.onpause = function(){ pb.classList.remove('on'); pb.setAttribute('aria-label', 'Play the excerpt'); };
a.onended = function(){ once('audio_complete'); };
a.ontimeupdate = function(){ var f = a.duration ? a.currentTime / a.duration : 0; $('fl').style.width = 100 * f + '%'; [25, 50, 75].forEach(function(q){ if (f * 100 >= q && !heard[q]) { heard[q] = 1; T.track('audio_listen', Object.assign({}, props, {detail: props.detail + ';percent=' + q})); } }); };
document.querySelectorAll('[data-buy]').forEach(function(b){
  var x = {cta_placement: b.dataset.buy}; if (b.dataset.key) { x.product = b.dataset.key; x.value_gbp = Number(b.dataset.price); }
  b.addEventListener('click', function(e){ T.track('cta_click', Object.assign({}, props, x)); if (T.flush) T.flush(); if (V.buy) { e.preventDefault(); V.buy(b.href); } });
  seen(b, function(){ once('purchase_button_view', x); });
});
})();
