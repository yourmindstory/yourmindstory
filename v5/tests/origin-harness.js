window.__H = (function(){
  var EP = window.__V5_TEST_ENDPOINT; // staging web app URL (not committed)
  var H = {calls: [], mode: 'ok'};
  var realFetch = window.__realFetch || (window.__realFetch = window.fetch.bind(window));
  window.fetch = function(url, opts){
    H.calls.push({host: new URL(url).host, body: opts && opts.body ? JSON.parse(opts.body) : null});
    if (H.mode === 'offline') return Promise.reject(new TypeError('Failed to fetch (simulated offline)'));
    if (H.mode === 'lost') return realFetch(url, opts).then(function(){ throw new TypeError('response lost (simulated)'); });
    return realFetch(url, opts);
  };
  H.load = function(query){
    if (query !== undefined) history.replaceState(null, '', '/robots.txt' + query);
    delete window.YMSV5; delete window.gtag; delete window.clarity; delete window.__ymsV5OwnGtag; delete window.dataLayer;
    document.querySelectorAll('[data-yms-v5-consent]').forEach(function(n){ n.remove(); });
    window.YMS_V5_CONFIG = { endpoint: EP, env: 'staging', stagingKey: sessionStorage.getItem('__v5test_key') /* staging key, set by tester, never committed */,
      ga4Id: 'G-0MFXQ5ETCD', clarityId: 'xl81ev553e', analyticsMode: 'stub',
      consentText: { body: '[TEST] analytics choice', accept: 'Accept analytics', reject: 'Reject' } };
    (0, eval)(sessionStorage.getItem('__v5test_src'));
    return window.YMSV5;
  };
  H.wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  H.settle = async function(){ for (var i = 0; i < 40; i++) { await H.wait(500); if (!YMSV5._debug.queue().length) return true; } return false; };
  H.thirdParty = function(){ return performance.getEntriesByType('resource').map(function(r){ return r.name; })
    .filter(function(n){ return /googletagmanager|google-analytics|clarity\.ms/.test(n); }); };
  H.gaCalls = function(){ return (window.__ymsV5Analytics || {calls: []}).calls; };
  H.leak = function(){ var s = JSON.stringify(H.gaCalls()); return /@|synthetic|q1|answers|first_name|email/i.test(s); };
  return H;
})();
