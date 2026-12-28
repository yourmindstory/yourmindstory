/*! Your Mind Story — V5 tracking loader (funnel V5-2026-12). Separate from all V3/V4/September loaders. */
(function (w, d) {
  'use strict';
  if (w.YMSV5) return; // never load twice

  // Results-email buttons arrive as ?from=results?utm_source=... Repair the second question mark before anything reads the address.
  try { var bad = /^\?from=(results|email)\?/; if (bad.test(w.location.search)) w.history.replaceState(null, '', w.location.pathname + w.location.search.replace(bad, '?from=$1&') + w.location.hash); } catch (e) {}

  var C = w.YMS_V5_CONFIG || {};
  // Result pages opt in to this handoff before loading the script. Preserve the
  // access token only in this browser history entry, not in the analytics URL.
  var privateResultToken = '';
  var isPrivateResult = !!w.YMS_PRIVATE_RESULT_PAGE && /^\/consultation\/results?\/?$/.test(w.location.pathname);
  if (isPrivateResult) {
    try {
      var resultUrl = new URL(w.location.href);
      var hs = w.history.state;
      var stateCopy = hs && typeof hs === 'object' ? Object.assign({}, hs) : {};
      var incomingToken = resultUrl.searchParams.get('r');
      privateResultToken = incomingToken === null ? (stateCopy.ymsPrivateResultToken || '') : incomingToken;
      if (incomingToken !== null) {
        // Keep only the valid token in same-entry history state for refresh/back.
        if (/^r_[0-9a-f]{32}$/.test(privateResultToken)) stateCopy.ymsPrivateResultToken = privateResultToken;
        else delete stateCopy.ymsPrivateResultToken;
        resultUrl.searchParams.delete('r');
        w.history.replaceState(stateCopy, '', resultUrl.pathname + resultUrl.search + resultUrl.hash);
      }
    } catch (e) {} // URL remains protected by the unknown-query check if redaction fails.
  }
  var FV = 'V5-2026-12';
  var ENV = C.env === 'production' ? 'production' : 'staging';
  var CONSENT_VERSION = C.consentVersion || 'v5-consent-draft-1';
  var K = { journey: 'yms_v5_journey', consent: 'yms_v5_consent', queue: 'yms_v5_queue', session: 'yms_v5_session',
            touch: 'yms_v5_touch', subq: 'yms_v5_submit_queue' };
  var TOUCH_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'yms_ref'];
  var CLICK_KEYS = ['gclid', 'fbclid', 'ttclid', 'msclkid'];
  // Only these events and parameters may ever reach GA4. No ids, contact details, answers, scores or free text.
  var GA_EVENTS = ['landing_view', 'landing_cta_click', 'quiz_start', 'question_view', 'contact_view', 'submit_success',
                   'result_render', 'reveal_view', 'reveal_click', 'recommendation_render', 'recommendation_view', 'offer_exposure', 'price_view', 'purchase_button_view', 'cta_click', 'sales_arrival', 'checkout_initiated', 'result_return_view'];
  var GA_PARAMS = ['cta_placement', 'question_number', 'product'];
  var MAX_QUEUE = 100, MAX_ATTEMPTS = 8, MAX_PENDING = 50;

  /* ---------------- storage (fails safe to memory, e.g. private mode) */
  var mem = {};
  function store(kind) { try { var s = w[kind]; s.setItem('yms_v5_t', '1'); s.removeItem('yms_v5_t'); return s; } catch (e) { return null; } }
  var LS = store('localStorage'), SS = store('sessionStorage');
  function get(s, k) { try { var v = s ? s.getItem(k) : mem[k]; return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function put(s, k, v) { var j = JSON.stringify(v); try { if (s) s.setItem(k, j); else mem[k] = j; } catch (e) { mem[k] = j; } }
  function del(s, k) { try { if (s) s.removeItem(k); } catch (e) {} delete mem[k]; }

  function rid(prefix) {
    var a = new Uint8Array(10);
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(a); else for (var i = 0; i < a.length; i++) a[i] = Math.random() * 256;
    return prefix + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function nowIso() { return new Date().toISOString(); }
  function clean(v, max) { if (v === undefined || v === null) return ''; var s = String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 150);
    return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(s) ? '' : s; }

  /* ---------------- consent */
  function consentState() { var c = get(LS, K.consent); return c && c.version === CONSENT_VERSION ? (c.analytics ? 'granted' : 'denied') : 'unset'; }
  function saveConsent(granted) { put(LS, K.consent, { analytics: !!granted, version: CONSENT_VERSION, ts: nowIso() }); }

  /* ---------------- owner test mode (8 Dec 2026). Open any consultation page with ?ymstest=on to switch it on for this
   * browser only (?ymstest=off to stop). Full tracking loads without the banner, and everything this browser sends is
   * marked as a test, so it never counts as a real visitor. Real visitors are unaffected and still see the banner. */
  var OWNER_TEST = false;
  (function () {
    var q = null; try { q = new URL(w.location.href).searchParams.get('ymstest'); } catch (e) {}
    var wasOwner = get(LS, 'yms_v5_owner_test') === true;
    // Migrate a browser left in the old shared-key test mode once.
    if (wasOwner && !get(LS, 'yms_v5_owner_namespaced')) {
      del(LS, K.consent); del(LS, K.journey); del(SS, K.journey);
      del(SS, K.session); del(SS, K.touch); del(SS, K.subq);
      put(LS, 'yms_v5_owner_namespaced', true);
    }
    if (q === 'on') { put(LS, 'yms_v5_owner_test', true); put(LS, 'yms_v5_owner_namespaced', true); }
    if (q === 'off') del(LS, 'yms_v5_owner_test');
    OWNER_TEST = get(LS, 'yms_v5_owner_test') === true;
    if (OWNER_TEST) {
      // Test IDs, consent and retry queues must never be shared with real visitors.
      Object.keys(K).forEach(function (k) { K[k] += '_owner_test'; });
      if (consentState() !== 'granted') saveConsent(true);
    }
  })();

  /* ---------------- journey + attribution */
  function readTouch(url) {
    var q, t = {}, any = false;
    try { q = new URL(url || w.location.href).searchParams; } catch (e) { return null; }
    TOUCH_KEYS.forEach(function (k) { if (q.get(k)) { t[k] = clean(q.get(k)); any = true; } });
    CLICK_KEYS.forEach(function (k) { if (q.get(k) && !t.clickSet) { t[k] = clean(q.get(k), 200); t.clickSet = true; any = true; } });
    delete t.clickSet;
    return any ? t : null;
  }
  function externalReferrer() {
    try { var r = d.referrer ? new URL(d.referrer) : null; return r && r.hostname !== w.location.hostname ? r.origin + '/' : ''; } catch (e) { return ''; }
  }
  function deviceClass() { var x = w.innerWidth || 1024; return x < 768 ? 'mobile' : (x < 1100 ? 'tablet' : 'desktop'); }

  var urlTouch = readTouch();
  var hadSession = !!get(SS, K.session), storedJourney = consentState() === 'granted' && get(LS, K.journey);
  // new = first visit; same_session = later page in this visit; returning = stored journey seen again in a new visit (needs consent).
  var visitType = hadSession ? 'same_session' : (storedJourney ? 'returning' : 'new');
  var journey = storedJourney || get(SS, K.journey) || null;
  if (!journey) {
    journey = { journey_id: rid('j_'), created: nowIso(),
      first_touch: Object.assign({ landing_path: w.location.pathname, entry_page: w.location.pathname,
        referrer: externalReferrer(), device_class: deviceClass() }, urlTouch || {}) };
  }
  // Journey id is needed to complete the assessment in this tab (strictly necessary); it persists across visits only with consent.
  put(SS, K.journey, journey);
  if (consentState() === 'granted') put(LS, K.journey, journey);
  var session = get(SS, K.session) || rid('s_'); put(SS, K.session, session);
  // Later touch (e.g. a results-email link): recorded on events, never overwrites first touch.
  var currentTouch = urlTouch || get(SS, K.touch) || null;
  if (urlTouch) put(SS, K.touch, urlTouch);

  /* ---------------- transport with persistent retry queue */
  var pending = []; // events raised before a consent choice (memory only)
  var inFlight = false, retryTimer = null;
  function queue() { return (consentState() === 'granted' ? get(LS, K.queue) : null) || []; }
  function saveQueue(q) { if (consentState() === 'granted') put(LS, K.queue, q.slice(-MAX_QUEUE)); else del(LS, K.queue); }
  function post(body) {
    if (C.stagingKey) body.staging_key = C.stagingKey;
    return w.fetch(C.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body), keepalive: true, credentials: 'omit' }).then(function (r) { return r.json(); });
  }
  var TRANSIENT = { busy: 1, server_error: 1 };
  function bump(q, ids) { // count a failed attempt for the items just tried; give up on an item after MAX_ATTEMPTS
    return q.filter(function (i) { if (ids[i.body.event_id]) i.attempts = (i.attempts || 0) + 1; return (i.attempts || 0) < MAX_ATTEMPTS; });
  }
  // Sends up to 20 queued events per request (one backend lock and write). Items leave the queue only when the backend
  // confirms them (stored or duplicate) or rejects them as invalid; transient failures keep them for retry.
  function flush() {
    if (inFlight || consentState() !== 'granted' || !C.endpoint) return Promise.resolve();
    var q = queue(); if (!q.length) return Promise.resolve();
    inFlight = true;
    var ids = {}; var batch = q.slice(0, 20).map(function (i) { ids[i.body.event_id] = 1; return i.body; });
    return post({ action: 'batch', events: batch }).then(function (res) {
      var q2 = queue(), removed = 0;
      if (res && res.ok && res.results) {
        var done = {};
        res.results.forEach(function (r) {
          if (r.ok || !TRANSIENT[r.error]) { done[r.event_id] = 1; if (r.ok && !r.duplicate) stats.sent++; if (r.duplicate) stats.duplicates++; if (!r.ok) stats.rejected++; }
        });
        q2 = q2.filter(function (i) { if (done[i.body.event_id]) { removed++; return false; } return true; });
      } else { q2 = bump(q2, ids); stats.failures++; }
      saveQueue(q2); inFlight = false;
      if (removed && q2.length) return flush();
      if (q2.length) scheduleRetry();
    }, function () {
      saveQueue(bump(queue(), ids)); inFlight = false; stats.failures++; scheduleRetry();
    });
  }
  function scheduleRetry() { if (retryTimer) return; retryTimer = w.setTimeout(function () { retryTimer = null; flush(); }, 15000); }
  var stats = { sent: 0, duplicates: 0, failures: 0, rejected: 0, dropped_no_consent: 0 };

  function buildEvent(name, props) {
    var p = {};
    ['question_number', 'cta_placement', 'product', 'value_gbp', 'detail'].forEach(function (k) {
      if (props && props[k] !== undefined) p[k] = typeof props[k] === 'number' ? props[k] : clean(props[k], k === 'detail' ? 200 : 60);
    });
    if (w.YMS_JOURNEY === 'simple_v1' && !/journey=simple_v1/.test(p.detail || '')) p.detail = ((p.detail || '') + ';journey=simple_v1').replace(/^;/, '').slice(0, 200);
    p.consent_analytics = consentState() === 'granted';
    var sub = props && /^[A-Za-z0-9_-]{8,80}$/.test(String(props.submission_id || '')) ? String(props.submission_id) : '';
    return { action: 'event', test: OWNER_TEST || undefined, event_name: name, event_id: rid('e_'), journey_id: journey.journey_id, session_id: session, submission_id: sub,
      client_ts_utc: nowIso(), page_path: w.location.pathname, props: p, touch: currentTouch || {}, first_touch: journey.first_touch };
  }
  function enqueue(ev) { var q = queue(); q.push({ body: ev, attempts: 0 }); saveQueue(q); flush(); }

  /** Anonymous step counts (8 Dec 2026): for every visitor, whatever the cookie choice, add one to a daily total for the
   *  step reached. Sends only the step name: no ids, no cookies (credentials omitted), nothing stored on the device. */
  var JOURNEY = w.YMS_JOURNEY === 'simple_v1' ? 'simple_v1' : '';   // set by the simplified pages only
  var countedSteps = {};
  function countStep(name, props) {
    var p = props || {}, step = null;
    if (name === 'landing_view') step = 'landing';
    else if (name === 'quiz_view') step = 'questions_page';
    else if (name === 'quiz_start') step = 'started';
    else if (name === 'question_view' && p.question_number >= 1 && p.question_number <= 13) step = 'q' + Number(p.question_number);
    else if (name === 'contact_view') step = 'contact_screen';
    else if (name === 'submit_success') step = 'submitted';
    else if (name === 'result_render' && !/^error/.test(String(p.detail || ''))) step = 'result_seen';
    else if (name === 'cta_click') step = 'buy_click';
    else if (JOURNEY && name === 'recommendation_render') step = 'offer_seen';
    else if (JOURNEY && name === 'price_view') step = 'price_seen';
    else if (JOURNEY && (name === 'video_play' || name === 'audio_play')) step = name;

    if (!step || OWNER_TEST || countedSteps[step] || !C.endpoint || C.env !== 'production') return;
    countedSteps[step] = 1;
    try { w.fetch(C.endpoint, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
      headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'step', step: step, journey_version: JOURNEY || undefined, route: p.route === 'direct' ? 'direct' : undefined }) }); } catch (e) {}
  }

  /** Optional first-party funnel event: sent only with analytics consent; held in memory until a choice is made. */
  function track(name, props) {
    countStep(name, props);
    var state = consentState(), ev = buildEvent(name, props);
    if (state === 'denied') { stats.dropped_no_consent++; return null; }
    if (state === 'unset') { if (pending.length < MAX_PENDING) pending.push(ev); gaEvent(name, props); return ev.event_id; }
    enqueue(ev); gaEvent(name, props); return ev.event_id;
  }
  /** Fire at most once per key in this tab (guards double clicks / repeated renders). */
  function trackOnce(key, name, props) {
    var k = (OWNER_TEST ? 'yms_v5_once_test:' : 'yms_v5_once:') + key; if (get(SS, k)) return null; var id = track(name, props); if (id) put(SS, k, 1); return id;
  }

  /** Assessment submission: strictly necessary, sent whatever the consent state, retried with the same submission_id. */
  function submitAssessment(data) {
    var sub = data.submission_id || get(SS, K.subq) && get(SS, K.subq).submission_id || rid('sub_');
    var body = { action: 'submit', test: OWNER_TEST || undefined, submission_id: sub, journey_id: journey.journey_id, session_id: session,
      first_name: data.first_name, email: data.email, consent_marketing: data.consent_marketing === true,
      consent_version: data.consent_version || '', journey_version: data.journey_version || undefined, answers: data.answers || {},
      first_touch: consentState() === 'granted' ? journey.first_touch : {} };
    put(SS, K.subq, { submission_id: sub });
    var attempt = 0;
    function go() {
      attempt++;
      return post(JSON.parse(JSON.stringify(body))).then(function (res) {
        if (res && (res.ok || !TRANSIENT[res.error])) { del(SS, K.subq); return res; }
        throw new Error(res && res.error || 'transient');
      }).catch(function (e) {
        if (attempt >= 4) throw e;
        return new Promise(function (r) { w.setTimeout(r, 400 * attempt); }).then(go);
      });
    }
    return go();
  }

  /* ---------------- GA4 + Clarity: automatic cookieless funnel measurement if enabled.
   * Never manufacture a consent grant. Explicit rejections and owner tests remain protected; mask private DOM and result URLs. */
  var analyticsLoaded = false, gaLoaded = false, clarityLoaded = false;
  var gaLimitedEvents = {};
  var log = w.__ymsV5Analytics = { scripts: [], calls: [] }; // stub-mode record for staging tests
  function inject(src) {
    log.scripts.push(src);
    if (C.analyticsMode === 'stub') return;
    var s = d.createElement('script'); s.async = true; s.src = src; d.head.appendChild(s);
  }
  function limitedAllowed() {
    if (!C.cookielessAnalytics || consentState() !== 'unset') return false;
    var nav = w.navigator || {};
    if (nav.globalPrivacyControl === true || nav.doNotTrack === '1' || w.doNotTrack === '1') return false;
    try { if (LS && LS.getItem('yms_analytics_consent') === 'no') return false; } catch (e) {}
    // All V5 consultation pages and sales pages, including questions and results.
    if (!/^\/(?:consultation\/?|consultation\/(?:about|questions|result|results)\/?|sessions\/[a-z0-9-]+\/?|return-to-yourself-programme\/?)$/.test(w.location.pathname)) return false;
    // Avoid sending unknown or person-specific query parameters or a private referring URL.
    try {
      var allowed = /^(utm_source|utm_medium|utm_campaign|utm_content|utm_term|utm_id|yms_ref|gclid|fbclid|ttclid|msclkid|from|yms_entry)$/;
      var u = new URL(w.location.href);
      if (u.hash) return false;
      var unsafe = function (value, key) { return !allowed.test(key) || value.length > 200 || /[^\s@]+@[^\s@]+\.[^\s@]+/.test(value); };
      var bad = false; u.searchParams.forEach(function (value, key) { if (unsafe(value,key)) bad = true; });
      if (bad) return false;
      if (d.referrer) {
        var ref = new URL(d.referrer);
        if (ref.hash) return false;
        ref.searchParams.forEach(function (value, key) { if (unsafe(value,key)) bad = true; });
        if (bad) return false;
      }
    } catch (e) { return false; }
    return true;
  }
  function loadAnalytics() {
    var state = consentState(), granted = state === 'granted', limited = limitedAllowed();
    if (OWNER_TEST || (!granted && !limited)) return;
    // Old cached result HTML without the handoff (or failed history redaction)
    // must not send its private access token even for a consented visit.
    if (/^\/consultation\/results?\/?$/.test(w.location.pathname)) {
      try { if (new URL(w.location.href).searchParams.has('r')) return; } catch (e) { return; }
    }
    // Apply masking before the third-party script is fetched; the pages also
    // maintain their own masking after rendering.
    if (/^\/consultation\/(?:questions|result|results)\/?$/.test(w.location.pathname)) {
      var privateRoot = d.querySelector && d.querySelector('#quiz, #m, #mount, main');
      if (!privateRoot) return;
      markPrivate(privateRoot);
    }
    var storage = granted ? 'granted' : 'denied', stub = C.analyticsMode === 'stub';
    if (C.ga4Id) {
      if (typeof w.gtag === 'function' && !w.__ymsV5OwnGtag) {
        log.calls.push(['note', 'existing gtag found; not loading a second copy']);
        // Never dispatch restricted-mode events to an independently configured tag.
        if (granted) gaLoaded = true;
      } else if (!gaLoaded) {
        w.dataLayer = w.dataLayer || [];
        w.gtag = stub ? function () { log.calls.push(['gtag'].concat([].slice.call(arguments))); } : function () { w.dataLayer.push(arguments); };
        w.__ymsV5OwnGtag = true;
        w.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
        if (granted) w.gtag('consent', 'update', { analytics_storage: 'granted' });
        w.gtag('js', new Date());
        var cfg = { funnel_version: FV, debug_mode: ENV !== 'production', allow_google_signals: false, allow_ad_personalization_signals: false };
        if (limited || isPrivateResult) {
          cfg.page_location = w.location.origin + w.location.pathname;
          cfg.page_referrer = '';
          cfg.page_title = 'Your Mind Story';
        }
        w.gtag('config', C.ga4Id, cfg);
        inject('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(C.ga4Id));
        gaLoaded = true;
      } else if (granted && w.__ymsV5OwnGtag) {
        w['ga-disable-' + C.ga4Id] = false;
        w.gtag('consent', 'update', { analytics_storage: 'granted' });
      }
    }
    if (C.clarityId) {
      if (!clarityLoaded) {
        w.clarity = w.clarity || (stub ? function () { log.calls.push(['clarity'].concat([].slice.call(arguments))); }
          : function () { (w.clarity.q = w.clarity.q || []).push(arguments); });
        w.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: storage });
        w.clarity('set', 'funnel_version', FV);
        inject('https://www.clarity.ms/tag/' + encodeURIComponent(C.clarityId));
        clarityLoaded = true;
      } else if (granted) {
        w.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
      }
    }
    analyticsLoaded = gaLoaded || clarityLoaded;
  }
  function gaEvent(name, props) {
    var state = consentState();
    if (OWNER_TEST || !gaLoaded || state === 'denied' || (state === 'unset' && !limitedAllowed()) || GA_EVENTS.indexOf(name) === -1 || typeof w.gtag !== 'function') return;
    // Events sent in cookieless mode are not replayed when consent is later granted.
    if (state === 'unset') gaLimitedEvents[name] = (gaLimitedEvents[name] || 0) + 1;
    var p = { funnel_version: FV };
    GA_PARAMS.forEach(function (k) { if (props && props[k] !== undefined) { var v = typeof props[k] === 'number' ? props[k] : clean(props[k], 60); if (k === 'product' && typeof v === 'string') v = /^single_/.test(v) ? 'single_stage' : /^pair_/.test(v) ? 'two_stage' : v; if (v !== '') p[k] = v; } });
    if (state === 'unset' || isPrivateResult) { p.page_location = w.location.origin + w.location.pathname; p.page_referrer = ''; p.page_title = 'Your Mind Story'; }
    w.gtag('event', name, p);
  }
  function expireCookies() {
    var host = w.location.hostname, parts = host.split('.'), domains = ['', host, '.' + host];
    if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
    d.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^(_ga|_gid|_gat|_clck|_clsk|CLID|MUID|ANONCHK|SM)/.test(n)) domains.forEach(function (dm) {
        d.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (dm ? '; domain=' + dm : '');
      });
    });
  }

  /* ---------------- consent API */
  function accept() {
    saveConsent(true);
    put(LS, K.journey, journey);
    var held = pending.splice(0); held.forEach(function (ev) { ev.props.consent_analytics = true; var q = queue(); q.push({ body: ev, attempts: 0 }); saveQueue(q); });
    loadAnalytics();
    track('consent_update', { detail: 'analytics_granted' });
    held.forEach(function (ev) { if (gaLimitedEvents[ev.event_name]) gaLimitedEvents[ev.event_name]--; else gaEvent(ev.event_name, ev.props); });
    hideBanner(); return flush();
  }
  function reject() {
    saveConsent(false); pending.length = 0; del(LS, K.journey); del(LS, K.queue); hideBanner();
    if (gaLoaded && C.ga4Id) { w['ga-disable-' + C.ga4Id] = true; if (typeof w.gtag === 'function') w.gtag('consent', 'update', { analytics_storage: 'denied' }); }
    if (clarityLoaded && typeof w.clarity === 'function') w.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' });
  }
  function withdraw() {
    reject();
    expireCookies(); analyticsLoaded = false;
  }

  /* ---------------- minimal consent banner (DRAFT wording: owner approval required before any live use) */
  var banner = null;
  function showBanner() {
    if (banner || !d.body) return;
    var t = C.consentText || {}, sales = !!w.SALES;
    // Product pages: a slim notice, shown once she starts scrolling, so it never covers the price and button on the first screen.
    // Nothing is stored or loaded before she chooses, exactly as elsewhere.
    if (sales && (w.pageYOffset || 0) < 80) { w.addEventListener('scroll', function f() { if (w.pageYOffset >= 80) { w.removeEventListener('scroll', f); if (consentState() === 'unset') showBanner(); } }, { passive: true }); return; }
    if (sales) t = { body: 'Analytics help me improve this site.', privacyUrl: t.privacyUrl, privacyLabel: t.privacyLabel, accept: t.accept, reject: t.reject };
    banner = d.createElement('div');
    banner.setAttribute('role', 'region'); banner.setAttribute('aria-label', 'Cookie choices'); banner.setAttribute('data-yms-v5-consent', '');
    banner.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#fff;border-top:1px solid #dce4d8;padding:16px;font:16px/1.48 "DM Sans",system-ui,sans-serif;color:#111827';
    var p = d.createElement('p'); p.style.margin = '0 0 12px';
    if (t.heading) { var hd = d.createElement('strong'); hd.textContent = t.heading; p.appendChild(hd); p.appendChild(d.createElement('br')); }
    p.appendChild(d.createTextNode(t.body || '[DRAFT — needs owner wording] Analytics choice text.'));
    if (t.privacyUrl) { var pl = d.createElement('a'); pl.href = t.privacyUrl; pl.textContent = t.privacyLabel || 'Privacy'; pl.style.color = 'inherit'; p.appendChild(d.createTextNode(' ')); p.appendChild(pl); }
    var a = d.createElement('button'), r = d.createElement('button');
    a.type = r.type = 'button'; a.textContent = t.accept || 'Accept analytics'; r.textContent = t.reject || 'Reject';
    [a, r].forEach(function (b) { b.style.cssText = 'min-height:48px;padding:0 18px;margin-right:8px;border:1px solid #111827;background:#fff;color:#111827;font:inherit;cursor:pointer'; });
    a.setAttribute('data-yms-v5-accept', ''); r.setAttribute('data-yms-v5-reject', '');
    a.onclick = accept; r.onclick = reject;
    if (sales) { banner.style.padding = '8px 12px'; banner.style.fontSize = '14px'; banner.style.display = 'flex'; banner.style.alignItems = 'center'; banner.style.gap = '6px'; p.style.margin = '0'; p.style.flex = '1'; [a, r].forEach(function (b) { b.style.minHeight = '44px'; b.style.padding = '0 12px'; b.style.marginRight = '0'; }); }
    banner.appendChild(p); banner.appendChild(a); banner.appendChild(r); d.body.appendChild(banner);
  }
  function hideBanner() { if (banner && banner.parentNode) banner.parentNode.removeChild(banner); banner = null; }

  /** Mark elements Clarity must never record (forms, results). Inputs are masked by Clarity by default as well. */
  function markPrivate(el) { if (el && el.setAttribute) el.setAttribute('data-clarity-mask', 'true'); }

  /* ---------------- init */
  w.YMSV5 = {
    funnel_version: FV, env: ENV, track: track, trackOnce: trackOnce, submitAssessment: submitAssessment, flush: flush,
    markPrivate: markPrivate,
    resultToken: function () { return privateResultToken; },
    consent: { state: consentState, accept: accept, reject: reject, withdraw: withdraw, show: showBanner },
    journeyId: function () { return journey.journey_id; }, visitType: function () { return visitType; },
    _debug: { journey: function () { return journey; }, queue: queue, pending: function () { return pending.slice(); },
              stats: stats, touch: function () { return currentTouch; }, analyticsLoaded: function () { return analyticsLoaded; } }
  };
  if (OWNER_TEST) { var showBadge = function () { var b = d.createElement('div'); b.textContent = 'TEST MODE: tracking on, counted as a test';
    b.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483001;background:#111827;color:#fff;font:12px/1.4 Arial,sans-serif;padding:6px 10px;border-radius:6px';
    d.body.appendChild(b); }; if (d.body) showBadge(); else d.addEventListener('DOMContentLoaded', showBadge); }
  if (consentState() === 'granted') { loadAnalytics(); flush(); }
  else if (consentState() === 'unset') { loadAnalytics(); if (C.autoBanner !== false) { if (d.body) showBanner(); else d.addEventListener('DOMContentLoaded', showBanner); } }
  w.addEventListener('online', function () { flush(); });
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flush(); });
})(window, document);
