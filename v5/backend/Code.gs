/**
 * Your Mind Story — V5 funnel backend (standalone project)
 * Internal funnel identifier: V5-2026-12
 *
 * G1 scope: tracking infrastructure only (journeys, events, responses, dedup, attribution).
 * - Writes ONLY to tabs whose names start "V5 Funnel" in the workbook named by script property V5_SHEET_ID.
 * - G1-G3: SpreadsheetApp, LockService, CacheService, PropertiesService, Utilities, ContentService only.
 * - G4 (Email.gs): UrlFetchApp to MailerLite only, GmailApp read-only for Stan seller notifications,
 *   ScriptApp for its two time triggers. No MailApp: this project never sends email itself.
 * - Script properties (set by setupStaging, never committed): V5_SHEET_ID, V5_ENV ('staging' | 'production').
 * - No secrets in this file.
 */

var V5_FUNNEL_VERSION = 'V5-2026-12';
var V5_BUILD_ID = 'v5-g4-20261207';

// Workbooks this project must never write to while in staging (production V4) or ever (V3 history).
var V5_V4_PROD_SHEET_ID_ = '1jO33mGOLAwxDuBxsEsJMsxW5ONa78rgjkMmlAqsZoGM';
var V5_NEVER_SHEET_IDS_ = ['1MRK7_t-_HN8OCHpK8tm1E8QWXexo8ACLMTdsqZjaoXE'];

var V5_TABS = {
  JOURNEYS: 'V5 Funnel Journeys',
  EVENTS: 'V5 Funnel Journey Events',
  RESPONSES: 'V5 Funnel Responses',
  SALES: 'V5 Funnel Sales Events',
  EMAIL: 'V5 Funnel Email Delivery Log',
  ERRORS: 'V5 Funnel Errors',
  TESTS: 'V5 Funnel Test Log',
  ENTRY: 'V5 Funnel Entry Counts',
  STEPS: 'V5 Funnel Step Counts'
};

var V5_HEADERS = {};
V5_HEADERS[V5_TABS.JOURNEYS] = ['journey_id','first_seen_utc','funnel_version','build_id','env','is_test','first_event_id',
  'entry_page','landing_path','referrer_host','utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id',
  'yms_ref','click_id_type','click_id','device_class'];
V5_HEADERS[V5_TABS.EVENTS] = ['event_id','received_utc','client_ts_utc','funnel_version','build_id','env','is_test',
  'journey_id','session_id','submission_id','event_name','page_path','question_number','cta_placement','product',
  'consent_analytics','consent_marketing','touch_source','touch_medium','touch_campaign','touch_content','touch_term',
  'touch_yms_ref','value_gbp','detail'];
V5_HEADERS[V5_TABS.RESPONSES] = ['submission_id','received_utc','funnel_version','build_id','env','is_test','journey_id',
  'session_id','result_token','first_name','email','consent_marketing','consent_version',
  'q1','q2','q3','q4','q5','q6','q7','q8','q9','q10_text','q11','q12','q13','q13_other_text',
  'score_quiet_the_alarm','score_break_the_pull','score_restore_self_trust','score_return_to_you',
  'qualifying_stages','qualifying_count','recommended_product','recommended_price_gbp',
  'first_touch_source','first_touch_medium','first_touch_campaign'];
V5_HEADERS[V5_TABS.SALES] = ['event_id','received_utc','funnel_version','env','is_test','journey_id','submission_id',
  'provider','order_key','product','amount','currency','status','match_method','email_sha256'];
V5_HEADERS[V5_TABS.EMAIL] = ['event_id','received_utc','funnel_version','env','is_test','submission_id','template',
  'status','provider_message_id','attempts'];
V5_HEADERS[V5_TABS.ERRORS] = ['received_utc','env','action','error_code','message'];
V5_HEADERS[V5_TABS.TESTS] = ['run_id','test_utc','test_name','expected','actual','result'];
V5_HEADERS[V5_TABS.ENTRY] = ['date','source','visits','updated_utc'];
V5_HEADERS[V5_TABS.STEPS] = ['date','step','count','updated_utc'];

var V5_EVENT_NAMES = ['landing_view','landing_cta_click','quiz_view','quiz_start','question_view','question_answer',
  'question_back','contact_view','validation_error','submit_success','submit_error','result_render','offer_exposure',
  'cta_click','sales_arrival','checkout_initiated','email_link_click','result_return_view','consent_update',
  'reveal_view','reveal_click','recommendation_render','recommendation_view','price_view','purchase_button_view'];

var V5_STAGES = [
  {key:'quiet_the_alarm', name:'Quiet the Alarm', q:['q1','q2']},
  {key:'break_the_pull', name:'Break the Pull', q:['q3','q4']},
  {key:'restore_self_trust', name:'Restore Self-Trust', q:['q5','q6']},
  {key:'return_to_you', name:'Return to You', q:['q7','q8']}
];
var V5_STAGE_THRESHOLD = 3;

/* ------------------------------------------------ stage-matched recommendation (16 Dec 2026) */

var V5_REC_VERSION = 'stage_matched_v1';   // stored in build_id of each response it applies to; older rows keep their original offer
/** Script property V5_STAGE_MATCHED: 'true' = everyone, 'test' = owner test submissions only, anything else = off. */
function v5StageMatchedOn_(isTest) {
  var f = PropertiesService.getScriptProperties().getProperty('V5_STAGE_MATCHED');
  return f === 'true' || (f === 'test' && isTest === true);
}
var V5_REC_STAN = 'https://stan.store/YourMindStory/p/';
var V5_REC_STAGE = {
  quiet_the_alarm: {name:'Quiet the Alarm', slug:'quiet-the-alarm', copy:'Feel calmer when they pull away, stop responding or become distant, or when even the thought of them gives you anxiety. Reduce the anxiety and overthinking that take over your whole day.'},
  break_the_pull: {name:'Break the Pull', slug:'break-the-pull', copy:'Reduce the urge to check, chase, reach out or look for reassurance. Stop the relationship having so much power over you.'},
  restore_self_trust: {name:'Restore Self-Trust', slug:'restore-self-trust', copy:'Stop second-guessing yourself. Trust your gut, speak up about what you need and stick to your boundaries without feeling guilty. Stop accepting less than you deserve.'},
  return_to_you: {name:'Return to You', slug:'return-to-yourself-7jc9h8lg', copy:'Get your focus, time and energy back for yourself and the things that matter to you. Be more present with your family, focus on your goals and start enjoying your own life again.'}
};
var V5_REC_PAIR = {
  quiet_the_alarm__break_the_pull:'quiet-the-alarm--break-the-pull', quiet_the_alarm__restore_self_trust:'quiet-the-alarm--restore-selftrust',
  quiet_the_alarm__return_to_you:'quiet-the-alarm--return-to-yourself', break_the_pull__restore_self_trust:'break-the-pull--restore-selftrust',
  break_the_pull__return_to_you:'break-the-pull--return-to-yourself', restore_self_trust__return_to_you:'restore-selftrust--return-to-yourself'
};
/** Qualifying stage names (any order) -> product. Stages always in programme order, whatever the score ranking. */
function v5Recommend_(qualifyingNames) {
  var keys = V5_STAGES.filter(function(s) { return qualifyingNames.indexOf(s.name) !== -1; }).map(function(s) { return s.key; });
  if (!keys.length) return {product:'bare_minimum', price:4.99, narrow:false};
  if (keys.length > 2) return {product:'return_to_yourself', price:117, narrow:false};
  var st = keys.map(function(k) { return V5_REC_STAGE[k]; }), one = keys.length === 1;
  return {product:(one ? 'single_' : 'pair_') + keys.join('__'), price:one ? 37 : 74, narrow:true, stages:st,
    name:st.map(function(s) { return s.name; }).join(' & '), first:st[0].name, weeks:one ? 3 : 6,
    url:V5_REC_STAN + (one ? st[0].slug : V5_REC_PAIR[keys.join('__')]),
    practice:one ? '21 guided daily practices.' : '21 guided daily practices per stage.'};
}

/* ------------------------------------------------------------------ HTTP */

function doGet() {
  return v5Json_({ok:true, service:'yms-v5-funnel', funnel_version:V5_FUNNEL_VERSION, build_id:V5_BUILD_ID, env:v5Env_()});
}

function doPost(e) {
  var body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return v5Json_(v5Fail_('parse', 'bad_json', 'Body is not JSON')); }
  // Restricted staging: every web request must carry the staging key (script property, never committed).
  var key = PropertiesService.getScriptProperties().getProperty('V5_STAGING_KEY');
  if (v5Env_() !== 'production' && (!key || String(body.staging_key || '') !== key)) {
    return v5Json_(v5Fail_(String(body.action || ''), 'forbidden', 'Staging key required'));
  }
  return v5Json_(v5Handle_(body));
}

function v5Handle_(body) {
  var action = String((body && body.action) || '');
  try {
    if (action === 'event') return v5RecordEvent_(body);
    if (action === 'batch') return v5RecordBatch_(body);
    if (action === 'submit') return v5RecordSubmission_(body);
    if (action === 'result') return v5GetResult_(body);
    if (action === 'entry') return v5CountEntry_(body);
    if (action === 'step') return v5CountStep_(body);
    return v5Fail_(action, 'unknown_action', 'Unsupported action');
  } catch (err) {
    return v5Fail_(action, err.code || 'server_error', String(err.message || err));
  }
}

/* ---------------------------------------------------------------- events */

function v5EventRow_(b, now) {
  var name = String(b.event_name || '');
  if (V5_EVENT_NAMES.indexOf(name) === -1) throw v5Err_('bad_event_name', 'Unknown event_name');
  var eventId = v5Id_(b.event_id, 'event_id', true);
  var journeyId = v5Id_(b.journey_id, 'journey_id', false) || ('j_' + Utilities.getUuid());
  var sessionId = v5Id_(b.session_id, 'session_id', false);
  var submissionId = v5Id_(b.submission_id, 'submission_id', false);
  var touch = v5Touch_(b.touch || {});
  var p = b.props || {};
  return {eventId:eventId, journeyId:journeyId, jtouch: b.first_touch ? v5Touch_(b.first_touch) : touch, row: {
    event_id:eventId, received_utc:now, client_ts_utc:v5IsoOrBlank_(b.client_ts_utc),
    funnel_version:V5_FUNNEL_VERSION, build_id:V5_BUILD_ID, env:v5Env_(), is_test:v5IsTest_(b),
    journey_id:journeyId, session_id:sessionId, submission_id:submissionId, event_name:name,
    page_path:v5Path_(b.page_path), question_number:v5IntOrBlank_(p.question_number, 1, 13),
    cta_placement:v5NoPii_(p.cta_placement, 40), product:v5NoPii_(p.product, 60),
    consent_analytics:v5BoolOrBlank_(p.consent_analytics), consent_marketing:v5BoolOrBlank_(p.consent_marketing),
    touch_source:touch.utm_source, touch_medium:touch.utm_medium, touch_campaign:touch.utm_campaign,
    touch_content:touch.utm_content, touch_term:touch.utm_term, touch_yms_ref:touch.yms_ref,
    value_gbp:v5NumOrBlank_(p.value_gbp), detail:v5NoPii_(p.detail, 200)
  }};
}

function v5JourneyObj_(journeyId, eventId, touch, now) {
  return {
    journey_id:journeyId, first_seen_utc:now, funnel_version:V5_FUNNEL_VERSION, build_id:V5_BUILD_ID,
    env:v5Env_(), is_test:v5Env_() !== 'production', first_event_id:eventId,
    entry_page:touch.entry_page, landing_path:touch.landing_path, referrer_host:touch.referrer_host,
    utm_source:touch.utm_source, utm_medium:touch.utm_medium, utm_campaign:touch.utm_campaign,
    utm_content:touch.utm_content, utm_term:touch.utm_term, utm_id:touch.utm_id, yms_ref:touch.yms_ref,
    click_id_type:touch.click_id_type, click_id:touch.click_id, device_class:touch.device_class
  };
}

function v5RecordEvent_(b) {
  var now = v5Now_(), x = v5EventRow_(b, now);
  return v5WithLock_(function() {
    var ss = v5Book_();
    var events = v5Tab_(ss, V5_TABS.EVENTS);
    if (v5Exists_(events, x.eventId)) return {ok:true, duplicate:true, event_id:x.eventId, journey_id:x.journeyId, funnel_version:V5_FUNNEL_VERSION};
    v5EnsureJourney_(ss, x.journeyId, x.eventId, x.jtouch, now);
    v5Append_(events, x.row);
    v5Remember_(x.eventId);
    return {ok:true, duplicate:false, event_id:x.eventId, journey_id:x.journeyId, funnel_version:V5_FUNNEL_VERSION};
  });
}

/** Up to 25 events in one request, one lock and one write per tab. Each event is deduplicated by event_id. */
function v5RecordBatch_(b) {
  if (!Array.isArray(b.events) || !b.events.length) throw v5Err_('bad_batch', 'events array required');
  var now = v5Now_();
  var prepared = b.events.slice(0, 25).map(function(ev) {
    try { return {p: v5EventRow_(ev || {}, now)}; }
    catch (e) { return {err: e.code || 'bad_event', id: v5Str_(ev && ev.event_id, 80)}; }
  });
  return v5WithLock_(function() {
    var ss = v5Book_(), events = v5Tab_(ss, V5_TABS.EVENTS), journeys = v5Tab_(ss, V5_TABS.JOURNEYS), errors = v5Tab_(ss, V5_TABS.ERRORS);
    var seenE = v5ColumnSet_(events), seenJ = v5ColumnSet_(journeys), eRows = [], jRows = [], errRows = [], results = [];
    prepared.forEach(function(x) {
      if (x.err) {
        results.push({event_id:x.id, ok:false, error:x.err});
        errRows.push(v5RowArr_(V5_TABS.ERRORS, {received_utc:now, env:v5Env_(), action:'batch', error_code:x.err, message:'event rejected'}));
        return;
      }
      var p = x.p;
      if (seenE[p.eventId]) { results.push({event_id:p.eventId, ok:true, duplicate:true}); return; }
      seenE[p.eventId] = 1;
      if (!seenJ[p.journeyId]) { seenJ[p.journeyId] = 1; jRows.push(v5RowArr_(V5_TABS.JOURNEYS, v5JourneyObj_(p.journeyId, p.eventId, p.jtouch, now))); }
      eRows.push(v5RowArr_(V5_TABS.EVENTS, p.row));
      results.push({event_id:p.eventId, ok:true, duplicate:false, journey_id:p.journeyId});
    });
    v5AppendMany_(journeys, jRows); v5AppendMany_(events, eRows); v5AppendMany_(errors, errRows);
    return {ok:true, results:results, funnel_version:V5_FUNNEL_VERSION};
  });
}

function v5EnsureJourney_(ss, journeyId, eventId, touch, now) {
  var sh = v5Tab_(ss, V5_TABS.JOURNEYS);
  if (v5Exists_(sh, journeyId)) return false; // first touch is never overwritten
  v5Append_(sh, v5JourneyObj_(journeyId, eventId, touch, now));
  return true;
}

/* ----------------------------------------------------------- submissions */

function v5RecordSubmission_(b) {
  var submissionId = v5Id_(b.submission_id, 'submission_id', true);
  var journeyId = v5Id_(b.journey_id, 'journey_id', true);
  var sessionId = v5Id_(b.session_id, 'session_id', false);
  var a = b.answers || {};
  var ans = {};
  for (var i = 1; i <= 8; i++) {
    var v = Number(a['q' + i]);
    if (!(v === 0 || v === 1 || v === 2 || v === 3)) throw v5Err_('bad_answer', 'q' + i + ' must be 0-3');
    ans['q' + i] = v;
  }
  var email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) throw v5Err_('bad_email', 'Invalid email');
  var scoring = v5Score_(ans), matched = v5StageMatchedOn_(v5IsTest_(b)), build = matched ? V5_REC_VERSION : V5_BUILD_ID;
  if (matched) { var rec = v5Recommend_(scoring.qualifying); scoring.product = rec.product; scoring.price = rec.price; }
  var touch = v5Touch_(b.first_touch || {});
  var now = v5Now_();

  return v5WithLock_(function() {
    var ss = v5Book_();
    var sh = v5Tab_(ss, V5_TABS.RESPONSES);
    var existing = v5FindRow_(sh, submissionId);
    if (existing) {
      var hdr = V5_HEADERS[V5_TABS.RESPONSES];
      return {ok:true, duplicate:true, submission_id:submissionId, journey_id:journeyId,
        result_token:existing[hdr.indexOf('result_token')], recommended_product:existing[hdr.indexOf('recommended_product')],
        funnel_version:V5_FUNNEL_VERSION};
    }
    v5EnsureJourney_(ss, journeyId, 'srv_' + submissionId, touch, now);
    var token = 'r_' + Utilities.getUuid().replace(/-/g, '');
    v5Append_(sh, {
      submission_id:submissionId, received_utc:now, funnel_version:V5_FUNNEL_VERSION, build_id:build,
      env:v5Env_(), is_test:v5IsTest_(b), journey_id:journeyId, session_id:sessionId, result_token:token,
      first_name:v5Str_(b.first_name, 60), email:email,
      consent_marketing:b.consent_marketing === true, consent_version:v5Str_(b.consent_version, 60),
      q1:ans.q1, q2:ans.q2, q3:ans.q3, q4:ans.q4, q5:ans.q5, q6:ans.q6, q7:ans.q7, q8:ans.q8,
      q9:v5Str_(a.q9, 100), q10_text:v5Str_(a.q10_text, 2000), q11:v5Str_(a.q11, 100), q12:v5Str_(a.q12, 100),
      q13:v5Str_(a.q13, 100), q13_other_text:v5Str_(a.q13_other_text, 500),
      score_quiet_the_alarm:scoring.scores.quiet_the_alarm, score_break_the_pull:scoring.scores.break_the_pull,
      score_restore_self_trust:scoring.scores.restore_self_trust, score_return_to_you:scoring.scores.return_to_you,
      qualifying_stages:scoring.qualifying.join(' > '), qualifying_count:scoring.qualifying.length,
      recommended_product:scoring.product, recommended_price_gbp:scoring.price,
      first_touch_source:touch.utm_source, first_touch_medium:touch.utm_medium, first_touch_campaign:touch.utm_campaign
    });
    // Server-side completion event (dedup key derived from submission id). No answers or contact data.
    var events = v5Tab_(ss, V5_TABS.EVENTS), evId = 'srv_submit_' + submissionId;
    if (!v5Exists_(events, evId)) {
      v5Append_(events, {event_id:evId, received_utc:now, funnel_version:V5_FUNNEL_VERSION, build_id:build,
        env:v5Env_(), is_test:v5IsTest_(b), journey_id:journeyId, session_id:sessionId, submission_id:submissionId,
        event_name:'submit_success', consent_marketing:b.consent_marketing === true, product:scoring.product});
    }
    return {ok:true, duplicate:false, submission_id:submissionId, journey_id:journeyId, result_token:token,
      recommended_product:scoring.product, qualifying_stages:scoring.qualifying, funnel_version:V5_FUNNEL_VERSION};
  });
}

/** Read-only result lookup for the results page and returning results links (opaque token; no email, Q10 or free text returned). */
function v5GetResult_(b) {
  var token = String(b.result_token || '');
  if (!/^r_[0-9a-f]{32}$/.test(token)) throw v5Err_('bad_token', 'Invalid result token');
  var ss = v5Book_(), sh = v5Tab_(ss, V5_TABS.RESPONSES), H = V5_HEADERS[V5_TABS.RESPONSES];
  if (sh.getLastRow() < 2) throw v5Err_('not_found', 'Result not found');
  var col = H.indexOf('result_token') + 1;
  var hit = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(token).matchEntireCell(true).findNext();
  if (!hit) throw v5Err_('not_found', 'Result not found');
  var r = sh.getRange(hit.getRow(), 1, 1, H.length).getValues()[0], g = function(k) { return r[H.indexOf(k)]; };
  var items = {}; for (var i = 1; i <= 8; i++) items['q' + i] = Number(g('q' + i));
  var scoring = v5Score_(items); // recomputed from stored answers (server/client parity source of truth)
  var versioned = String(g('build_id')) === V5_REC_VERSION;   // older results keep the offer and email they were given
  if (versioned) { scoring.product = String(g('recommended_product')); scoring.price = Number(g('recommended_price_gbp')); }
  return {ok:true, funnel_version:V5_FUNNEL_VERSION, recommendation_version:versioned ? V5_REC_VERSION : '', submission_id:g('submission_id'), journey_id:g('journey_id'),
    first_name:String(g('first_name') || ''), items:items, scores:scoring.scores, qualifying:scoring.qualifying,
    product:scoring.product, price:scoring.price, q9:String(g('q9') || ''), q11:String(g('q11') || ''),
    q12:String(g('q12') || ''), q13:String(g('q13') || ''), stored_product:String(g('recommended_product') || '')};
}

/** Locked V5 scoring: each stage 0-6 (two questions 0-3), qualifies at >=3; sorted by score, ties in programme order. */
function v5Score_(ans) {
  var scores = {}, list = [];
  V5_STAGES.forEach(function(s, idx) {
    var sc = ans[s.q[0]] + ans[s.q[1]];
    scores[s.key] = sc;
    if (sc >= V5_STAGE_THRESHOLD) list.push({name:s.name, score:sc, order:idx});
  });
  list.sort(function(x, y) { return (y.score - x.score) || (x.order - y.order); });
  var q = list.map(function(x) { return x.name; });
  return {scores:scores, qualifying:q,
    product: q.length ? 'return_to_yourself' : 'bare_minimum',
    price: q.length ? 117 : 4.99};
}

/* ---------------------------------------------------- storage + guards */

function v5Env_() {
  var env = PropertiesService.getScriptProperties().getProperty('V5_ENV');
  return env === 'production' ? 'production' : 'staging';
}

function v5AssertSafeSheet_(id, env) {
  if (!id) throw v5Err_('no_sheet', 'V5_SHEET_ID not set');
  if (V5_NEVER_SHEET_IDS_.indexOf(id) !== -1) throw v5Err_('forbidden_sheet', 'Refusing historical workbook');
  if (env !== 'production' && id === V5_V4_PROD_SHEET_ID_) throw v5Err_('forbidden_sheet', 'Staging may not use the production workbook');
}

function v5Book_() {
  var id = PropertiesService.getScriptProperties().getProperty('V5_SHEET_ID');
  var env = v5Env_();
  v5AssertSafeSheet_(id, env);
  var ss = SpreadsheetApp.openById(id);
  if (env !== 'production' && ss.getName().indexOf('STAGING') === -1) throw v5Err_('forbidden_sheet', 'Staging workbook name must contain STAGING');
  return ss;
}

function v5Tab_(ss, name) {
  if (String(name).indexOf('V5 Funnel ') !== 0 || !V5_HEADERS[name]) throw v5Err_('forbidden_tab', 'Not a V5 Funnel tab');
  var sh = ss.getSheetByName(name);
  if (!sh) throw v5Err_('missing_tab', name + ' missing; run setup');
  return sh;
}

function v5Append_(sh, obj) {
  var hdr = V5_HEADERS[sh.getName()];
  sh.appendRow(hdr.map(function(h) { return Object.prototype.hasOwnProperty.call(obj, h) && obj[h] !== undefined ? obj[h] : ''; }));
}

function v5RowArr_(tab, obj) {
  return V5_HEADERS[tab].map(function(h) { return Object.prototype.hasOwnProperty.call(obj, h) && obj[h] !== undefined ? obj[h] : ''; });
}
function v5AppendMany_(sh, rows) {
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}
function v5ColumnSet_(sh) {
  var set = {}, n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, 1).getValues().forEach(function(r) { set[String(r[0])] = 1; });
  return set;
}

function v5FindRow_(sh, key) {
  if (sh.getLastRow() < 2) return null;
  var hit = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(key).matchEntireCell(true).findNext();
  return hit ? sh.getRange(hit.getRow(), 1, 1, sh.getLastColumn()).getValues()[0] : null;
}

function v5Exists_(sh, key) {
  if (sh.getName() === V5_TABS.EVENTS && CacheService.getScriptCache().get('v5ev:' + key)) return true;
  return !!v5FindRow_(sh, key);
}

function v5Remember_(eventId) {
  try { CacheService.getScriptCache().put('v5ev:' + eventId, '1', 21600); } catch (e) {}
}

function v5WithLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw v5Err_('busy', 'Lock timeout; retry with the same id');
  try { return fn(); } finally { lock.releaseLock(); }
}

function v5Fail_(action, code, message) {
  try {
    var ss = v5Book_();
    v5Append_(v5Tab_(ss, V5_TABS.ERRORS), {received_utc:v5Now_(), env:v5Env_(), action:v5Str_(action, 40),
      error_code:v5Str_(code, 40), message:v5Str_(message, 200)});
  } catch (e) {}
  return {ok:false, error:code, funnel_version:V5_FUNNEL_VERSION};
}

/* ------------------------------------------------------------ sanitisers */

function v5Err_(code, msg) { var e = new Error(msg); e.code = code; return e; }
function v5Now_() { return new Date().toISOString(); }
function v5Id_(v, field, required) {
  if (v === undefined || v === null || v === '') { if (required) throw v5Err_('missing_' + field, field + ' required'); return ''; }
  var s = String(v);
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(s)) throw v5Err_('bad_' + field, field + ' invalid');
  return s;
}
/** Free text: strip control chars and truncate. */
function v5Str_(v, max) {
  if (v === undefined || v === null) return '';
  var s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
  return s;
}
/** As v5Str_, but any value that looks like an email address is replaced (no PII in events or attribution). */
function v5NoPii_(v, max) {
  var s = v5Str_(v, max);
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(s) ? '[removed]' : s;
}
function v5Touch_(t) {
  var clickTypes = ['gclid','fbclid','ttclid','msclkid'], ct = '', cv = '';
  clickTypes.forEach(function(k) { if (!ct && t[k]) { ct = k; cv = v5Str_(t[k], 200); } });
  return {
    entry_page:v5Path_(t.entry_page), landing_path:v5Path_(t.landing_path), referrer_host:v5Host_(t.referrer),
    utm_source:v5NoPii_(t.utm_source, 150), utm_medium:v5NoPii_(t.utm_medium, 150), utm_campaign:v5NoPii_(t.utm_campaign, 150),
    utm_content:v5NoPii_(t.utm_content, 150), utm_term:v5NoPii_(t.utm_term, 150), utm_id:v5NoPii_(t.utm_id, 150),
    yms_ref:v5Host_(t.yms_ref) || v5NoPii_(t.yms_ref, 150), click_id_type:ct, click_id:cv,
    device_class:['mobile','tablet','desktop'].indexOf(t.device_class) !== -1 ? t.device_class : ''
  };
}
function v5Path_(v) { var s = v5Str_(v, 300).split(/[?#]/)[0]; return /^\/[A-Za-z0-9\/._-]*$/.test(s) ? s : ''; }
function v5Host_(v) {
  var s = v5Str_(v, 300); if (!s) return '';
  var m = s.match(/^(?:https?:\/\/)?([A-Za-z0-9.-]+\.[A-Za-z]{2,})(?:[\/:?#]|$)/);
  return m ? m[1].toLowerCase() : '';
}
function v5IsoOrBlank_(v) { var d = new Date(v); return v && !isNaN(d.getTime()) ? d.toISOString() : ''; }
function v5IntOrBlank_(v, lo, hi) { var n = Number(v); return (v !== undefined && v !== '' && Math.floor(n) === n && n >= lo && n <= hi) ? n : ''; }
function v5NumOrBlank_(v) { var n = Number(v); return (v !== undefined && v !== '' && isFinite(n)) ? n : ''; }
function v5BoolOrBlank_(v) { return v === true ? true : (v === false ? false : ''); }
function v5IsTest_(b) {
  // Owner test inboxes (+test / +v5…) are always marked test, so production checks never count as customers.
  // The owner's own inboxes are also always test, so her own phone checks never count as customers (8 Dec 2026).
  var em = String((b && b.email) || '').toLowerCase().trim();
  return v5Env_() !== 'production' || b.test === true || /\+(test|v5)[^@]*@/i.test(em) || V5_OWNER_INBOXES.indexOf(em) !== -1;
}
var V5_OWNER_INBOXES = ['yourmindstory.co.uk@gmail.com', 'yourmindstorycouk@gmail.com', 'kacijv@gmail.com'];
function v5Json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ----------------------------------------------------------------- setup */

/** Staging only: creates a private synthetic workbook and the V5 Funnel tabs. Safe to re-run. */
/** Launch: owner authorised the V5 production switch in chat on 7 Dec 2026 at 21:23 UK. Records that approval,
 *  points results links at the permanent /consultation/results/ URL, then runs setupProduction. */
function v5LaunchProduction() {
  var props = PropertiesService.getScriptProperties();
  props.setProperties({V5_GO_LIVE_APPROVED: 'yes', V5_GO_LIVE_APPROVED_NOTE: 'Owner, chat 2026-12-07 21:23 UK',
    V5_RESULTS_BASE: 'https://yourmindstory.co.uk/consultation/results/?r='});
  setupProduction();
  Logger.log(JSON.stringify({env: v5Env_(), results_base: props.getProperty('V5_RESULTS_BASE'), welcome_from: props.getProperty('V5_WELCOME_FROM')}));
}

/** READ-ONLY production check (safe to run any time): opens the production workbook without writing and reports
 *  which V5 Funnel tabs exist and whether their headers match. Changes nothing. */
function v5ProductionPreflight() {
  var ss = SpreadsheetApp.openById(V5_V4_PROD_SHEET_ID_), out = {workbook: ss.getName(), tabs: {}, other_tabs: 0};
  ss.getSheets().forEach(function(sh) { if (String(sh.getName()).indexOf('V5 Funnel ') !== 0) out.other_tabs++; });
  Object.keys(V5_HEADERS).forEach(function(name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { out.tabs[name] = 'missing (created at switch)'; return; }
    var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    var want = V5_HEADERS[name], missing = want.filter(function(h) { return have.indexOf(h) === -1; });
    out.tabs[name] = (sh.getLastRow() - 1) + ' rows; ' + (missing.length ? 'headers to add: ' + missing.join(',') : 'headers ok');
  });
  Logger.log(JSON.stringify(out));
  return out;
}

/** PRODUCTION SWITCH (owner-approved step only). Needs script property V5_GO_LIVE_APPROVED=yes, set by hand.
 *  Creates or extends only the "V5 Funnel" tabs in the production workbook (no other tab is read or written),
 *  then sets V5_ENV=production. In production the staging allowlist no longer applies and every consented
 *  submission is routed. Reverse with v5RollbackToStaging. */
function setupProduction() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('V5_GO_LIVE_APPROVED') !== 'yes') throw new Error('Refusing: V5_GO_LIVE_APPROVED is not yes');
  var ss = SpreadsheetApp.openById(V5_V4_PROD_SHEET_ID_);
  Object.keys(V5_HEADERS).forEach(function(name) {
    if (name.indexOf('V5 Funnel ') !== 0) throw new Error('Not a V5 tab: ' + name);
    var sh = ss.getSheetByName(name) || ss.insertSheet(name), want = V5_HEADERS[name];
    var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    if (!have.filter(String).length) { sh.getRange(1, 1, 1, want.length).setValues([want]).setFontWeight('bold'); sh.setFrozenRows(1); }
    else if (want.some(function(h, i) { return have[i] !== h; })) throw new Error('Header mismatch in ' + name + '; not changed');
  });
  props.setProperties({V5_STAGING_SHEET_ID: props.getProperty('V5_SHEET_ID') || '', V5_SHEET_ID: V5_V4_PROD_SHEET_ID_,
    V5_ENV: 'production', V5_WELCOME_ENABLED: 'true', V5_WELCOME_ALL: 'true', V5_WELCOME_FROM: new Date().toISOString(),
    V5_GO_LIVE_AT: new Date().toISOString()});
  Logger.log('V5 production: on. Workbook ' + ss.getName());
}

/** Back to staging: production workbook rows are kept; the project writes to the staging workbook again. */
function v5RollbackToStaging() {
  var props = PropertiesService.getScriptProperties(), st = props.getProperty('V5_STAGING_SHEET_ID');
  if (!st) throw new Error('No staging workbook recorded');
  props.setProperties({V5_SHEET_ID: st, V5_ENV: 'staging', V5_WELCOME_ALL: 'false', V5_GO_LIVE_APPROVED: 'no'});
  Logger.log('V5 back on staging.');
}

function setupStaging() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('V5_ENV') === 'production') throw new Error('Refusing: project is in production mode');
  var id = props.getProperty('V5_SHEET_ID'), ss;
  if (id) { ss = SpreadsheetApp.openById(id); }
  else {
    ss = SpreadsheetApp.create('YMS V5 Funnel STAGING (synthetic only) - ' + V5_FUNNEL_VERSION);
    props.setProperties({V5_SHEET_ID: ss.getId(), V5_ENV: 'staging'});
  }
  v5AssertSafeSheet_(ss.getId(), 'staging');
  Object.keys(V5_HEADERS).forEach(function(name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.getRange(1, 1, 1, V5_HEADERS[name].length).setValues([V5_HEADERS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  Logger.log('Staging workbook: ' + ss.getUrl());
  return ss.getId();
}

/** Staging only: creates the staging access key once. Read it from the execution log; never commit it. */
function setStagingKey() {
  if (v5Env_() === 'production') throw new Error('Staging only');
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('V5_STAGING_KEY');
  if (!key) { key = 'sk_' + Utilities.getUuid().replace(/-/g, ''); props.setProperty('V5_STAGING_KEY', key); }
  Logger.log('V5 staging key: ' + key);
}

/* ----------------------------------------------------------------- tests */

/** Synthetic self-tests against the staging workbook. Writes results to "V5 Funnel Test Log". */
function runSelfTests() {
  if (v5Env_() === 'production') throw new Error('Self-tests run in staging only');
  var ss = v5Book_(), runId = 'run_' + Utilities.getUuid().slice(0, 8), out = [];
  var ev = v5Tab_(ss, V5_TABS.EVENTS), rs = v5Tab_(ss, V5_TABS.RESPONSES), jn = v5Tab_(ss, V5_TABS.JOURNEYS);
  function rows(sh) { return sh.getLastRow(); }
  function check(name, expected, actual) {
    out.push([runId, v5Now_(), name, String(expected), String(actual), String(expected) === String(actual) ? 'PASS' : 'FAIL']);
  }
  var u = function(p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 16); };
  var jid = u('j_'), sid = u('s_'), sub = u('sub_');
  var answers = {q1:2,q2:1,q3:3,q4:3,q5:1,q6:1,q7:0,q8:3,q9:'still_together',q10_text:'synthetic text',
    q11:'feel_calm',q12:'bailey',q13:'something_else',q13_other_text:'synthetic other'};

  // T1 response stored, funnel version stamped server-side (client claims V4).
  var r0 = rows(rs), e0 = rows(ev), j0 = rows(jn);
  var res = v5Handle_({action:'submit', funnel_version:'V4', submission_id:sub, journey_id:jid, session_id:sid,
    first_name:'Synthetic', email:'synthetic+v5@example.invalid', consent_marketing:true, consent_version:'v5-test',
    answers:answers, first_touch:{utm_source:'tiktok', utm_medium:'bio', utm_campaign:'v5_test', landing_path:'/v5/', referrer:'https://www.tiktok.com/@x'}});
  check('T1 submit ok', true, res.ok);
  check('T1 one response row', r0 + 1, rows(rs));
  var row = v5FindRow_(rs, sub), H = V5_HEADERS[V5_TABS.RESPONSES];
  check('T1 funnel_version server-stamped', V5_FUNNEL_VERSION, row[H.indexOf('funnel_version')]);
  check('T1 UTC timestamp', true, /Z$/.test(row[H.indexOf('received_utc')]));
  check('T1 recommendation', 'return_to_yourself', row[H.indexOf('recommended_product')]);
  check('T1 qualifying order (score desc, ties programme order)', 'Break the Pull > Quiet the Alarm > Return to You', row[H.indexOf('qualifying_stages')]);
  check('T1 server submit_success event', e0 + 1, rows(ev));
  check('T1 journey created with first touch', j0 + 1, rows(jn));

  // T2 duplicate submission is idempotent.
  var res2 = v5Handle_({action:'submit', submission_id:sub, journey_id:jid, email:'synthetic+v5@example.invalid', answers:answers});
  check('T2 duplicate flagged', true, res2.duplicate);
  check('T2 same result token', res.result_token, res2.result_token);
  check('T2 no extra response row', r0 + 1, rows(rs));

  // T3 event dedup by event_id.
  var eid = u('e_'), e1 = rows(ev);
  v5Handle_({action:'event', event_name:'quiz_start', event_id:eid, journey_id:jid, session_id:sid, page_path:'/v5/quiz?x=1'});
  var d = v5Handle_({action:'event', event_name:'quiz_start', event_id:eid, journey_id:jid, session_id:sid});
  check('T3 duplicate event flagged', true, d.duplicate);
  check('T3 one event row', e1 + 1, rows(ev));

  // T4 later touch recorded on event; first touch on journey unchanged.
  var j1 = rows(jn), eid2 = u('e_');
  v5Handle_({action:'event', event_name:'cta_click', event_id:eid2, journey_id:jid, props:{cta_placement:'sticky'},
    touch:{utm_source:'email', utm_medium:'results_email', utm_campaign:'v5_email0'}});
  var jrow = v5FindRow_(jn, jid), JH = V5_HEADERS[V5_TABS.JOURNEYS], erow = v5FindRow_(ev, eid2), EH = V5_HEADERS[V5_TABS.EVENTS];
  check('T4 no new journey row', j1, rows(jn));
  check('T4 first touch kept', 'tiktok', jrow[JH.indexOf('utm_source')]);
  check('T4 referrer stored as host only', 'www.tiktok.com', jrow[JH.indexOf('referrer_host')]);
  check('T4 later touch on event', 'email', erow[EH.indexOf('touch_source')]);

  // T5 missing journey id: server mints one.
  var m = v5Handle_({action:'event', event_name:'landing_view', event_id:u('e_')});
  check('T5 journey id minted', true, /^j_[0-9a-f-]{36}$/.test(m.journey_id));

  // T6 unknown event rejected and logged.
  var bad = v5Handle_({action:'event', event_name:'buy_now_hack', event_id:u('e_'), journey_id:jid});
  check('T6 unknown event rejected', 'bad_event_name', bad.error);

  // T7 email-like values never stored in events or attribution.
  var eid3 = u('e_');
  v5Handle_({action:'event', event_name:'validation_error', event_id:eid3, journey_id:jid,
    props:{detail:'someone@example.invalid'}, touch:{utm_campaign:'leak@example.invalid'}});
  var prow = v5FindRow_(ev, eid3);
  check('T7 detail email removed', '[removed]', prow[EH.indexOf('detail')]);
  check('T7 utm email removed', '[removed]', prow[EH.indexOf('touch_campaign')]);
  check('T7 path query stripped', '/v5/quiz', v5FindRow_(ev, eid)[EH.indexOf('page_path')]);

  // T8 scoring boundaries.
  check('T8 all zero -> bare minimum', 'bare_minimum', v5Score_({q1:0,q2:0,q3:0,q4:0,q5:0,q6:0,q7:0,q8:0}).product);
  check('T8 score 2 does not qualify', 0, v5Score_({q1:1,q2:1,q3:2,q4:0,q5:0,q6:2,q7:1,q8:1}).qualifying.length);
  check('T8 score 3 qualifies', 'Quiet the Alarm', v5Score_({q1:3,q2:0,q3:0,q4:0,q5:0,q6:0,q7:0,q8:0}).qualifying.join());
  check('T8 all six -> four stages programme order', 'Quiet the Alarm,Break the Pull,Restore Self-Trust,Return to You',
    v5Score_({q1:3,q2:3,q3:3,q4:3,q5:3,q6:3,q7:3,q8:3}).qualifying.join());

  // T9 guards.
  var g1 = ''; try { v5AssertSafeSheet_(V5_V4_PROD_SHEET_ID_, 'staging'); } catch (e) { g1 = e.code; }
  check('T9 staging refuses production V4 workbook', 'forbidden_sheet', g1);
  var g2 = ''; try { v5AssertSafeSheet_(V5_NEVER_SHEET_IDS_[0], 'production'); } catch (e) { g2 = e.code; }
  check('T9 V3 history workbook always refused', 'forbidden_sheet', g2);
  var g3 = ''; try { v5Tab_(ss, 'V4 Responses'); } catch (e) { g3 = e.code; }
  check('T9 non-V5 tab refused', 'forbidden_tab', g3);

  // T10 invalid input rejected, nothing stored.
  var r1 = rows(rs);
  var inv = v5Handle_({action:'submit', submission_id:u('sub_'), journey_id:jid, email:'synthetic+v5@example.invalid',
    answers:{q1:4,q2:0,q3:0,q4:0,q5:0,q6:0,q7:0,q8:0}});
  check('T10 out-of-range answer rejected', 'bad_answer', inv.error);
  check('T10 no row stored', r1, rows(rs));
  check('T10 all rows marked test in staging', true, row[H.indexOf('is_test')]);

  // T11 restricted staging: web requests without the staging key are refused and store nothing.
  var e2 = rows(ev);
  var noKey = JSON.parse(doPost({postData:{contents:JSON.stringify({action:'event', event_name:'landing_view', event_id:u('e_'), journey_id:jid})}}).getContent());
  check('T11 request without staging key refused', 'forbidden', noKey.error);
  check('T11 nothing stored without key', e2, rows(ev));

  // T12 batch: new events stored in one write, duplicates and invalid items handled per event.
  var e3 = rows(ev), j3 = rows(jn), bj = u('j_'), b1 = u('e_'), b2 = u('e_');
  var br = v5Handle_({action:'batch', events:[
    {event_name:'question_view', event_id:b1, journey_id:bj, props:{question_number:1}, first_touch:{utm_source:'facebook'}},
    {event_name:'question_answer', event_id:b2, journey_id:bj, props:{question_number:1}},
    {event_name:'question_view', event_id:b1, journey_id:bj},
    {event_name:'not_allowed', event_id:u('e_'), journey_id:bj}]});
  check('T12 batch ok', true, br.ok);
  check('T12 two new rows', e3 + 2, rows(ev));
  check('T12 in-batch duplicate flagged', true, br.results[2].duplicate);
  check('T12 invalid item rejected', 'bad_event_name', br.results[3].error);
  check('T12 one journey row for batch', j3 + 1, rows(jn));
  var br2 = v5Handle_({action:'batch', events:[{event_name:'question_view', event_id:b2, journey_id:bj}]});
  check('T12 replayed batch is duplicate', true, br2.results[0].duplicate);
  check('T12 no rows from replay', e3 + 2, rows(ev));

  // T13 result lookup by token: answers needed for rendering, never email or free text; bad/unknown tokens refused.
  var lr = v5Handle_({action:'result', result_token:res.result_token});
  check('T13 lookup ok', true, lr.ok);
  check('T13 segment returned', 'bailey', lr.q12);
  check('T13 product matches stored', lr.stored_product, lr.product);
  check('T13 no email or free text returned', false, /@|synthetic text|synthetic other/.test(JSON.stringify(lr)));
  check('T13 malformed token refused', 'bad_token', v5Handle_({action:'result', result_token:'r_x'}).error);
  check('T13 unknown token refused', 'not_found', v5Handle_({action:'result', result_token:'r_' + Utilities.getUuid().replace(/-/g, '')}).error);

  v5Tab_(ss, V5_TABS.TESTS).getRange(v5Tab_(ss, V5_TABS.TESTS).getLastRow() + 1, 1, out.length, 6).setValues(out);
  var fails = out.filter(function(r) { return r[5] !== 'PASS'; }).length;
  var summary = runId + ': ' + (out.length - fails) + '/' + out.length + ' PASS';
  Logger.log(summary);
  return summary;
}

/** Cookieless aggregate count for the dedicated short links (/instagram, /tiktok, ...). Owner request, 8 Dec 2026.
 *  The page sends only the link name, with no cookies. Nothing is read from or stored on the visitor's device and no
 *  identifier, IP address or browser detail is kept: one row per day and link with a running total. */
var V5_ENTRY_SOURCES = ['instagram', 'tiktok', 'facebook', 'youtube', 'stan', 'email'];
function v5CountEntry_(body) {
  var src = String((body && body.source) || '').toLowerCase();
  if (V5_ENTRY_SOURCES.indexOf(src) === -1) return {ok: false, error: 'unknown_source'};
  return v5DailyCount_(V5_TABS.ENTRY, src);
}

/** Anonymous step counts for every visitor (owner request, 8 Dec 2026): the page sends only the step name, no cookies,
 *  no ids; one row per day and step with a running total. */
var V5_STEP_NAMES = ['landing', 'questions_page', 'started', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11', 'q12', 'q13',
  'contact_screen', 'submitted', 'result_seen', 'buy_click'];
function v5CountStep_(body) {
  var step = String((body && body.step) || '').toLowerCase();
  if (V5_STEP_NAMES.indexOf(step) === -1) return {ok: false, error: 'unknown_step'};
  return v5DailyCount_(V5_TABS.STEPS, step);
}

function v5DailyCount_(tab, key) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var ss = v5Book_(), sh = ss.getSheetByName(tab);
    if (!sh) { sh = ss.insertSheet(tab); sh.appendRow(V5_HEADERS[tab]); sh.setFrozenRows(1); }
    var day = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
    var n = sh.getLastRow() - 1, rows = n > 0 ? sh.getRange(2, 1, n, 3).getValues() : [];
    for (var i = rows.length - 1; i >= 0; i--) {
      var d = rows[i][0] instanceof Date ? Utilities.formatDate(rows[i][0], 'Europe/London', 'yyyy-MM-dd') : String(rows[i][0]);
      if (d === day && rows[i][1] === key) { sh.getRange(i + 2, 3, 1, 2).setValues([[Number(rows[i][2]) + 1, new Date().toISOString()]]); return {ok: true}; }
    }
    sh.appendRow(["'" + day, key, 1, new Date().toISOString()]);
    return {ok: true};
  } finally { lock.releaseLock(); }
}
