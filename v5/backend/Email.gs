/**
 * Your Mind Story V5 (V5-2026-12): MailerLite sync, Email 0 routing and Stan purchase suppression (G4).
 *
 * How the immediate results email works:
 *   submit (Code.gs) stores the response  ->  v5MlSync (time trigger, every minute) decides the route
 *   ->  for a qualifying, marketing-consented non-purchaser it upserts the MailerLite subscriber with the
 *   personalised fields and adds them to "V5 | Email 0 trigger | <segment>". The matching MailerLite
 *   automation (built from Email Master V11, locked) sends Email 0 when that group is joined.
 *   The submit request never waits on MailerLite.
 *
 * Safety rules enforced here (not only in MailerLite):
 *   - Never creates or re-subscribes anyone without marketing consent; never changes an unsubscribed,
 *     bounced or junk subscriber's status; never adds them to any group.
 *   - Purchasers (any known purchase) never enter an Email 0 trigger group.
 *   - One Email 0 per person: yms_results_email_sent blocks re-entry, keyed by submission_id.
 *   - Zero qualifying stages -> Bare Minimum Email 0 (Email Master v13).
 *   - Everyone gets the result she asked for. Anyone not routed to a MailerLite Email 0 (no consent, purchaser,
 *     unsubscribed, repeat) gets ONE service email with the same approved template from the owner's Gmail
 *     (MailApp): no list, no follow-up. MailerLite is never contacted for anyone without marketing consent.
 *   - Post-purchase welcome (Email Master V4) once per Return to Yourself order, after V5_WELCOME_FROM.
 *   - Staging: only addresses on V5_ML_ALLOWLIST (comma-separated, owner test inboxes) are ever synced.
 *   - Master switch V5_ML_ENABLED must be 'true' or nothing is sent to MailerLite.
 *
 * Script properties (set in the Apps Script UI by the owner; never committed):
 *   ML_API_KEY, V5_ML_ENABLED ('true'|'false'), V5_ML_ALLOWLIST, V5_RESULTS_BASE (optional),
 *   V5_WELCOME_ENABLED, V5_WELCOME_FROM (ISO time), V5_WELCOME_ALL ('true' = all buyers, else allowlist only), V5_REPLY_TO.
 */

var V5_ML = {
  API: 'https://connect.mailerlite.com/api/',
  MASTER: '205756095795299684',
  SEGMENT: {ashley:'206221565755393319', bailey:'206221565771121964', bailey_hesitant:'206221565784753456', charlie:'206221565798384947'},
  EMAIL0: {ashley:'206221565813065017', bailey:'206221565827745090', bailey_hesitant:'206221565840328006', charlie:'206221565852910923'},
  EMAIL0_BM: '206223096898652112',   // Bare Minimum Email 0 (Email Master v13, locked)
  PURCHASER: {rty:'206221565866542419', hypno:'206221565882271066', bm:'206221565894853985'},
  // Legacy buyer groups that also mean "has purchased" (read-only).
  LEGACY_BUYER: ['184915999778145550','178745877559510118','184729246331045139','178330246442911105','179383901503882516',
    '177693352699889303','179389409589724160','179386329843369738','179289308702705343'],
  // Post-purchase (Master 11 Dec 2026): start groups per stage, do-not-contact suppression, fields.
  PP: {qta:'206557113627969270', btp:'206557114098779516', rst:'206557114557007682', rtu:'206557115087587315', bm:'206557115620262961'},
  PP_ORDER: ['qta','btp','rst','rtu'],
  SUPPRESS: '206557116139308133',
  SEGMENT_NAME: {ashley:'Ashley', bailey:'Bailey', bailey_hesitant:'Hesitant Bailey', charlie:'Charlie'},
  MAX_ATTEMPTS: 5,
  BATCH: 20
};

var V5_RESULTS_BASE_DEFAULT = 'https://yourmindstory.co.uk/v5/results/?r=';

/* ------------------------------------------------------------- findings */

/** One supported finding + one desired-outcome sentence (Email Master V11 rule), from the locked v19 modules. */
function v5EmailFindings_(items, qualifying, q11) {
  var M = V5_MODULES, N2K = {'Quiet the Alarm':'quiet_the_alarm','Break the Pull':'break_the_pull','Restore Self-Trust':'restore_self_trust','Return to You':'return_to_you'};
  var finding = '';
  for (var i = 0; i < qualifying.length && !finding; i++) {
    var k = N2K[qualifying[i]] || qualifying[i], pair = M.items[k];
    if (!pair) continue;
    var sig = pair.filter(function(q) { return Number(items[q]) >= M.significant; });
    finding = sig.length === 2 ? M.area[k] : (sig.length ? M.item[sig[0]] : '');
  }
  var goal = (M.goals[q11] || [])[0] || '';
  return {finding: finding, goal: goal};
}

/* ------------------------------------------------------------- routing */

/** Pure decision (unit-tested): what to do with one submission given the MailerLite subscriber state. */
function v5Route_(r, sub) {
  if (r.consent_marketing !== true) return 'held_results_only';          // needs neutral results email + transactional sender
  // A previous unsubscribe is overridden only by a fresh, explicit opt-in (active choice on the contact screen, required,
  // never preselected) made after the unsubscribe date. Bounced, junk (spam complaint) and unconfirmed are never overridden.
  if (sub && sub.status && sub.status !== 'active' && !v5FreshOptIn_(r, sub)) return 'suppressed_status';
  if (v5IsPurchaser_(sub)) return 'suppressed_purchaser';
  if (sub && sub.fields && sub.fields.yms_results_email_sent) return 'suppressed_already_sent';
  if (!r.qualifying.length) return 'email0_bm';                            // zero qualifying: Bare Minimum Email 0 (v13)
  if (!V5_ML.EMAIL0[r.q12]) return 'held_no_segment';
  if (sub && sub.fields && sub.fields.yms_results_email_sent) return 'suppressed_already_sent';
  return 'email0';
}

function v5FreshOptIn_(r, sub) {
  if ((sub && sub.groups || []).some(function(g) { return String(g.id) === V5_ML.SUPPRESS; })) return false;   // do-not-contact is never reactivated
  if (!sub || sub.status !== 'unsubscribed' || r.consent_marketing !== true || !r.consent_version) return false;
  var at = new Date(String(sub.unsubscribed_at || '').replace(' ', 'T') + 'Z'), got = r.received_utc instanceof Date ? r.received_utc : new Date(r.received_utc);
  return !isNaN(at) && !isNaN(got) && got > at;
}

function v5IsPurchaser_(sub) {
  if (!sub) return false;
  var f = sub.fields || {};
  if (String(f.yms_purchaser || '').toUpperCase() === 'YES' || f.yms_purchaser_rty || f.yms_purchaser_hypno || f.yms_purchaser_bm) return true;
  var ids = (sub.groups || []).map(function(g) { return String(g.id); });
  var buyer = [V5_ML.PURCHASER.rty, V5_ML.PURCHASER.hypno, V5_ML.PURCHASER.bm].concat(V5_ML.LEGACY_BUYER);
  return ids.some(function(id) { return buyer.indexOf(id) !== -1; });
}

/* ------------------------------------------------------------- runner */

/** Time-driven (every minute). Processes unsynced V5 responses. Idempotent by submission_id. */
function v5MlSync() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('V5_ML_ENABLED') !== 'true') return 'disabled';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 'busy';
  try {
    var ss = v5Book_(), resp = v5Tab_(ss, V5_TABS.RESPONSES), log = v5Tab_(ss, V5_TABS.EMAIL);
    var H = V5_HEADERS[V5_TABS.RESPONSES], n = resp.getLastRow() - 1;
    if (n < 1) return 'empty';
    var rows = resp.getRange(2, 1, n, H.length).getValues();
    var done = v5LogIndex_(log), processed = 0;
    for (var i = 0; i < rows.length && processed < V5_ML.BATCH; i++) {
      var g = function(k) { return rows[i][H.indexOf(k)]; };
      var sid = String(g('submission_id')), key = 'ml_' + sid, prev = done[key];
      if (prev && (prev.final || prev.attempts >= V5_ML.MAX_ATTEMPTS)) continue;
      processed++;
      var r = v5ResponseObj_(g);
      var outcome;
      try { outcome = v5SyncOne_(r, props); }
      catch (e) { outcome = {status: 'retry', detail: String(e.message || e).slice(0, 180)}; }
      v5LogUpsert_(log, done, key, r, outcome);
    }
    return 'ok:' + processed;
  } finally { lock.releaseLock(); }
}

function v5ResponseObj_(g) {
  var items = {}; for (var q = 1; q <= 8; q++) items['q' + q] = Number(g('q' + q));
  var qual = String(g('qualifying_stages') || '').split(' > ').filter(String);
  return {submission_id: String(g('submission_id')), email: String(g('email') || '').toLowerCase(), first_name: String(g('first_name') || ''),
    consent_marketing: g('consent_marketing') === true || String(g('consent_marketing')).toUpperCase() === 'TRUE',
    consent_version: String(g('consent_version') || ''), received_utc: g('received_utc'), is_test: g('is_test') === true || String(g('is_test')).toUpperCase() === 'TRUE',
    items: items, qualifying: qual, q11: String(g('q11') || ''), q12: String(g('q12') || ''), q13: String(g('q13') || ''), token: String(g('result_token') || ''),
    product: String(g('recommended_product') || '')};
}

function v5SyncOne_(r, props) {
  if (v5Env_() !== 'production' || r.is_test) {
    var allow = String(props.getProperty('V5_ML_ALLOWLIST') || '').toLowerCase().split(',').map(function(s) { return s.trim(); }).filter(String);
    // The owner's own Gmail with any +tag (e.g. yourmindstory.co.uk+test7@gmail.com) is always allowed, so she can test
    // with a fresh address each time. Every other test address must be on the allowlist.
    var ownerTag = /^(yourmindstory\.co\.uk|kacijv)\+[a-z0-9._-]+@gmail\.com$/i.test(String(r.email || ''));
    if (!ownerTag && allow.indexOf(r.email) === -1) return {status: 'skipped_not_allowlisted', final: true};
  }
  var sub = r.consent_marketing ? v5MlGetSubscriber_(r.email) : null;   // never look up or touch MailerLite without consent
  var route = v5Route_(r, sub);
  if (route !== 'email0' && route !== 'email0_bm') {
    // Everyone still receives the result they asked for: one service email, same approved template, no list, no follow-up.
    var sent = v5SendResultsOnly_(r, props);
    if (route !== 'held_results_only' && route !== 'suppressed_status' && r.consent_marketing && sub && sub.status === 'active') {
      try { v5MlUpsertProfile_(r, sub, props, route); } catch (e) {}   // keep segment/fields current; never a trigger group
    }
    return {status: sent ? 'results_only:' + route : 'retry', final: !!sent, ml_id: sub ? sub.id : '', detail: sent ? '' : 'mail quota'};
  }

  var res = v5MlUpsertProfile_(r, sub, props, route);
  return {status: route, final: true, ml_id: res && res.data ? res.data.id : ''};
}

function v5MlUpsertProfile_(r, sub, props, route) {
  var f = v5EmailFindings_(r.items, r.qualifying, r.q11);
  var fields = {
    name: v5CleanName_(r.first_name) || (sub && sub.fields && sub.fields.name) || null,
    yms_v5_segment: V5_ML.SEGMENT_NAME[r.q12] || '', yms_segment_confidence: 'high', yms_segment_source: 'V5 Q12 ' + String(r.received_utc).slice(0, 10),
    yms_funnel_version: V5_FUNNEL_VERSION, yms_submission_id: r.submission_id,
    yms_result_url: (props.getProperty('V5_RESULTS_BASE') || V5_RESULTS_BASE_DEFAULT) + encodeURIComponent(r.token),
    yms_finding: f.finding, yms_goal: f.goal, yms_product_recommended: r.product,
    yms_consent_marketing: 'yes', yms_consent_version: r.consent_version, yms_consent_date: String(r.received_utc).slice(0, 10),
    yms_source: 'v5'
  };
  var groups = [V5_ML.MASTER];
  if (V5_ML.SEGMENT[r.q12]) groups.push(V5_ML.SEGMENT[r.q12]);
  if (route === 'email0') {
    groups.push(V5_ML.EMAIL0[r.q12]); fields.yms_results_email_sent = 'email0 ' + r.submission_id;
    var ps = v5Ps_(r.q12, r.q13); fields.yms_ps1 = ps.yms_ps1; fields.yms_ps2 = ps.yms_ps2 || null; fields.yms_ps3 = ps.yms_ps3 || null;
  }
  if (route === 'email0_bm') { groups.push(V5_ML.EMAIL0_BM); fields.yms_results_email_sent = 'email0_bm ' + r.submission_id; }
  // Consented: create or update as active. Existing non-active subscribers were stopped above.
  // MailerLite HTML-escapes straight apostrophes in field values, which shows as &#039; in the plain-text version.
  // The typographic apostrophe looks the same in the HTML email and stays readable in plain text.
  ['yms_finding', 'yms_goal', 'yms_ps1', 'yms_ps2', 'yms_ps3'].forEach(function(k) { if (fields[k]) fields[k] = String(fields[k]).replace(/'/g, '\u2019'); });
  var body = {email: r.email, fields: fields, groups: groups};
  if (!sub) body.status = 'active';
  else if (v5FreshOptIn_(r, sub)) body.resubscribe = true;   // MailerLite reactivation for a fresh explicit opt-in only
  return v5MlFetch_('post', 'subscribers', body);
}

/* ------------------------------------------- service emails (Gmail, one-off) */

function v5ResultUrl_(r, props) { return (props.getProperty('V5_RESULTS_BASE') || V5_RESULTS_BASE_DEFAULT) + encodeURIComponent(r.token); }

function v5Esc_(s) { return String(s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

/** Renders an approved template with server-side tokens (all values escaped). */
function v5Render_(key, vals) {
  var t = V5_TEMPLATES[key];
  if (!t) throw new Error('No template ' + key);
  var html = t.html.replace(/\{\{(\w+)\}\}/g, function(m, k) { return v5Esc_(vals[k] !== undefined ? vals[k] : ''); });
  var text = String(t.text || '').replace(/\{\{(\w+)\}\}/g, function(m, k) { return vals[k] !== undefined ? String(vals[k]) : ''; });
  return {subject: t.subject, html: html, text: text};
}

/** Results-only delivery: the same approved Email 0 template for her result, sent once from the owner's Gmail. */
function v5SendResultsOnly_(r, props) {
  if (MailApp.getRemainingDailyQuota() < 1) return false;
  var key = r.qualifying.length ? (V5_ML.EMAIL0[r.q12] ? r.q12 : 'ashley') : 'bare_minimum';
  var f = v5EmailFindings_(r.items, r.qualifying, r.q11);
  var m = v5Render_(key, {name: v5CleanName_(r.first_name) || 'love', finding: f.finding, goal: f.goal, result_url: v5ResultUrl_(r, props)});
  MailApp.sendEmail({to: r.email, subject: m.subject, htmlBody: m.html, body: m.text, name: 'Onye | Your Mind Story',
    replyTo: props.getProperty('V5_REPLY_TO') || 'yourmindstory.co.uk@gmail.com'});
  return true;
}

/** Approved post-purchase welcome ("A few tips before you press play"), once per Return to Yourself order. */
function v5SendWelcome_(email, props) {
  if (MailApp.getRemainingDailyQuota() < 1) return false;
  var m = v5Render_('welcome_tips', {});
  MailApp.sendEmail({to: email, subject: m.subject, htmlBody: m.html, name: 'Onye | Your Mind Story',
    replyTo: props.getProperty('V5_REPLY_TO') || 'yourmindstory.co.uk@gmail.com'});
  return true;
}

function v5CleanName_(s) {
  s = String(s || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}][\p{L}'’\-]{0,39}$/u.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/* ----------------------------------------------------- Stan purchases */

/** Time-driven (every 5 min). Reads Stan seller notifications, records each order once, flags the buyer. */
function v5StanSync(days) {
  var props = PropertiesService.getScriptProperties();
  var ss = v5Book_(), sales = v5Tab_(ss, V5_TABS.SALES), seen = v5ColumnSet_(sales), added = 0;
  var threads = GmailApp.search('from:orders@stan.store subject:"Purchase Confirmation @Yourmindstory" newer_than:' + (typeof days === 'number' ? days : 3) + 'd', 0, 100);
  threads.forEach(function(t) {
    t.getMessages().forEach(function(m) {
      var id = 'stan_' + m.getId();
      if (seen[id]) return;
      var o = v5ParseStan_(m.getSubject(), m.getPlainBody());
      if (!o) { v5Fail_('stan_sync', 'parse', 'Unparsed Stan message ' + m.getId()); return; }
      var kind = v5ProductKind_(o.product, o.amount);
      var status = 'recorded';
      if (props.getProperty('V5_ML_ENABLED') === 'true') {
        var pp = '';
        if (props.getProperty('V5_PP_ENABLED') === 'true') { try { pp = ';' + v5PpEnrol_(o, m.getDate()); } catch (e) { pp = ';pp_retry'; v5Fail_('stan_sync', 'pp', String(e).slice(0, 140)); } }
        try { status = v5FlagPurchaser_(o.email, kind, m.getDate()) + pp; } catch (e) { status = 'ml_retry' + pp; }
      }
      // Welcome email: only for Return to Yourself orders placed after V5_WELCOME_FROM (set at go-live), once per order.
      var from = props.getProperty('V5_WELCOME_FROM');
      if (kind === 'rty' && props.getProperty('V5_PP_ENABLED') !== 'true' && props.getProperty('V5_WELCOME_ENABLED') === 'true' && from && m.getDate() >= new Date(from)) {
        var allow = String(props.getProperty('V5_ML_ALLOWLIST') || '').toLowerCase().split(',').map(function(x) { return x.trim(); });
        if (props.getProperty('V5_WELCOME_ALL') === 'true' || allow.indexOf(o.email) !== -1)
          status += v5SendWelcome_(o.email, props) ? ';welcome_sent' : ';welcome_quota';
      }
      v5Append_(sales, {event_id: id, received_utc: v5Now_(), funnel_version: V5_FUNNEL_VERSION, env: v5Env_(), is_test: false,
        provider: 'stan', order_key: m.getId(), product: o.product, amount: o.amount, currency: 'GBP', status: status,
        match_method: kind, email_sha256: v5Sha256_(o.email)});
      seen[id] = 1; added++;
    });
  });
  return added;
}

/** Stages a Stan order delivers. The £117 programme (any of its store names, or >= £100) = all four stages. */
function v5PpStages_(name, amount) {
  var n = String(name).toLowerCase();
  if (/bare minimum/.test(n)) return {bm: true, stages: []};
  if (Number(amount) >= 100 || /complete self-?guided journey|return to you series/.test(n)) return {bm: false, stages: ['qta','btp','rst','rtu']};
  if (/quiet the alarm/.test(n)) return {bm: false, stages: ['qta']};
  if (/break the pull/.test(n)) return {bm: false, stages: ['btp']};
  if (/restore self/.test(n)) return {bm: false, stages: ['rst']};
  if (/return to you(rself)?$/.test(n.trim())) return {bm: false, stages: ['rtu']};   // stage-4 single (< £100)
  return {bm: false, stages: []};   // older products: no post-purchase sequence
}

/** Enrols a verified Stan buyer in the post-purchase sequences. Creates the contact if needed; never reactivates an
 *  unsubscribed, bounced or do-not-contact contact. Owned stages run in order; a later purchase is picked up by the
 *  running chain (yms_pp_owns), otherwise the first new stage starts now. Idempotent per order (caller dedupes). */
function v5PpEnrol_(o, when) {
  var map = v5PpStages_(o.product, o.amount);
  if (!map.bm && !map.stages.length) return 'pp_none';
  var sub = v5MlGetSubscriber_(o.email);
  if (sub && sub.status !== 'active') return 'pp_skip_' + sub.status;
  if (sub && (sub.groups || []).some(function(g) { return String(g.id) === V5_ML.SUPPRESS; })) return 'pp_skip_suppressed';
  if (!sub) sub = v5MlFetch_('post', 'subscribers', {email: o.email, fields: o.name ? {name: o.name.split(' ')[0]} : {}}).data;
  var f = sub.fields || {}, fields = {}, start = null;
  if (map.bm) {
    v5MlFetch_('post', 'subscribers/' + sub.id + '/groups/' + V5_ML.PP.bm, null);
    return 'pp_bm';
  }
  var owns = String(f.yms_pp_owns || '').split(/\s+/).filter(String);
  var fresh = map.stages.filter(function(x) { return owns.indexOf(x) === -1; });
  if (!fresh.length) return 'pp_already_owned';
  owns = V5_ML.PP_ORDER.filter(function(x) { return owns.indexOf(x) !== -1 || fresh.indexOf(x) !== -1; });
  var today = new Date(Utilities.formatDate(when, 'Europe/London', 'yyyy-MM-dd') + 'T00:00:00Z');
  var busy = f.yms_pp_busy_until ? new Date(String(f.yms_pp_busy_until).slice(0, 10) + 'T00:00:00Z') : null;
  var base = busy && busy > today ? busy : today;
  if (!(busy && busy > today)) start = fresh[0];
  fields.yms_pp_owns = owns.join(' ');
  fields.yms_pp_busy_until = Utilities.formatDate(new Date(base.getTime() + 22 * 864e5 * fresh.length), 'Etc/UTC', 'yyyy-MM-dd');
  v5MlFetch_('put', 'subscribers/' + sub.id, {fields: fields});
  if (start) v5MlFetch_('post', 'subscribers/' + sub.id + '/groups/' + V5_ML.PP[start], null);
  return start ? 'pp_start_' + start : 'pp_queued_' + fresh.join('+');
}

/** Manual test hook (owner-run): pretends a Stan order arrived now for a test inbox. */
function v5PpTest() {
  var t = String(PropertiesService.getScriptProperties().getProperty('V5_PP_TEST') || '').split('|');   // email|product|amount
  if (!/\+/.test(t[0] || '')) throw new Error('Test inbox must be a +tagged address');
  var r = v5PpEnrol_({email: t[0].toLowerCase(), product: t[1], amount: Number(t[2]), name: 'Test'}, new Date());
  Logger.log(r); return r;
}

function v5ParseStan_(subject, body) {
  var p = /Purchase Confirmation @Yourmindstory:\s*(.+)$/.exec(String(subject || ''));
  var e = /Email:\s*\*?([^\s*|]+@[^\s*|]+)\*?/.exec(body || '');
  var a = /Amount:\s*\*?£\s?([0-9]+(?:\.[0-9]{2})?)/.exec(body || '');
  if (!p || !e) return null;
  var nm = /Name:\s*\*?([^*|\n]+?)\*?\s*Email:/.exec(body || '');
  return {product: p[1].trim(), email: e[1].trim().toLowerCase(), amount: a ? Number(a[1]) : '', name: nm ? nm[1].trim() : ''};
}

/** The £117 programme and the stage-4 single share similar titles, so the amount decides (>= £100 = programme). */
function v5ProductKind_(name, amount) {
  var n = String(name).toLowerCase();
  if (/bare minimum/.test(n)) return 'bm';
  if (Number(amount) >= 100 || /complete self-?guided journey|return to you series/.test(n)) return 'rty';
  return 'hypno';
}

/** Flags an EXISTING subscriber as a purchaser and removes them from every Email 0 trigger group. Never creates contacts. */
function v5FlagPurchaser_(email, kind, when) {
  var sub = v5MlGetSubscriber_(email);
  if (!sub) return 'buyer_not_subscriber';
  var fields = {yms_last_purchase_at: Utilities.formatDate(when, 'Etc/UTC', 'yyyy-MM-dd')};
  fields['yms_purchaser_' + kind] = 'yes';
  v5MlFetch_('put', 'subscribers/' + sub.id, {fields: fields});
  v5MlFetch_('post', 'subscribers/' + sub.id + '/groups/' + V5_ML.PURCHASER[kind], null);
  Object.keys(V5_ML.EMAIL0).map(function(k) { return V5_ML.EMAIL0[k]; }).concat([V5_ML.EMAIL0_BM]).forEach(function(gid) {
    if ((sub.groups || []).some(function(g) { return String(g.id) === gid; }))
      v5MlFetch_('delete', 'subscribers/' + sub.id + '/groups/' + gid, null);
  });
  return 'flagged_' + kind;
}

/* ------------------------------------------------------- MailerLite IO */

function v5MlGetSubscriber_(email) {
  var res = v5MlFetch_('get', 'subscribers/' + encodeURIComponent(email), null, true);
  return res && res.data ? res.data : null;
}

/** Retries 429/5xx with backoff (3 tries per call); the runner retries the whole job up to MAX_ATTEMPTS. */
function v5MlFetch_(method, path, body, allow404) {
  var key = PropertiesService.getScriptProperties().getProperty('ML_API_KEY');
  if (!key) throw new Error('ML_API_KEY not set');
  var opt = {method: method, muteHttpExceptions: true, contentType: 'application/json',
    headers: {Authorization: 'Bearer ' + key, Accept: 'application/json'}};
  if (body) opt.payload = JSON.stringify(body);
  for (var t = 0; t < 3; t++) {
    var r = UrlFetchApp.fetch(V5_ML.API + path, opt), c = r.getResponseCode();
    if (c === 404 && allow404) return null;
    if (c >= 200 && c < 300) { var txt = r.getContentText(); return txt ? JSON.parse(txt) : {}; }
    if (c === 429 || c >= 500) { Utilities.sleep(1000 * Math.pow(2, t)); continue; }
    var why = ''; try { var j = JSON.parse(r.getContentText()); why = j.errors ? Object.keys(j.errors).join('|') + ': ' + JSON.stringify(j.errors) : (j.message || ''); } catch (e) {}
    why = String(why).replace(/[\w.+-]+@[\w.-]+/g, '[email]').slice(0, 140);   // field names and reasons only, never addresses
    throw new Error('MailerLite ' + method + ' ' + path.split('/')[0] + ' ' + c + (why ? ' ' + why : ''));
  }
  throw new Error('MailerLite retry exhausted ' + path.split('/')[0]);
}

/* ------------------------------------------------------- delivery log */

function v5LogIndex_(log) {
  var idx = {}, n = log.getLastRow() - 1, H = V5_HEADERS[V5_TABS.EMAIL];
  if (n < 1) return idx;
  log.getRange(2, 1, n, H.length).getValues().forEach(function(v, i) {
    var st = String(v[H.indexOf('status')]);
    idx[String(v[0])] = {row: i + 2, attempts: Number(v[H.indexOf('attempts')]) || 0, final: st !== 'retry'};
  });
  return idx;
}

function v5LogUpsert_(log, idx, key, r, out) {
  var prev = idx[key], attempts = (prev ? prev.attempts : 0) + 1;
  var row = v5RowArr_(V5_TABS.EMAIL, {event_id: key, received_utc: v5Now_(), funnel_version: V5_FUNNEL_VERSION, env: v5Env_(),
    is_test: r.is_test, submission_id: r.submission_id, template: out.status === 'email0' ? 'email0_' + r.q12 : (out.status === 'email0_bm' ? 'email0_bm' : ''),
    status: out.status, provider_message_id: out.ml_id || out.detail || '', attempts: attempts});
  if (prev) log.getRange(prev.row, 1, 1, row.length).setValues([row]);
  else log.appendRow(row);
  idx[key] = {row: prev ? prev.row : log.getLastRow(), attempts: attempts, final: out.status !== 'retry'};
  if (out.status === 'retry' && attempts >= V5_ML.MAX_ATTEMPTS) v5Fail_('ml_sync', 'gave_up', key + ' ' + (out.detail || ''));
}

function v5Sha256_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s).toLowerCase().trim())
    .map(function(b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* ------------------------------------------------------------- setup */

/** Touches every scope once so Google shows the full permission screen. Sends nothing. */
function v5RequestPermissions() {
  UrlFetchApp.fetch('https://connect.mailerlite.com/api/', {muteHttpExceptions: true});
  GmailApp.search('from:orders@stan.store', 0, 1);
  MailApp.getRemainingDailyQuota();
  ScriptApp.getProjectTriggers();
  return 'all permissions granted';
}

/** Logs which settings exist (never their values). */
function v5ConfigStatus() {
  var p = PropertiesService.getScriptProperties(), keys = ['ML_API_KEY','V5_ML_ENABLED','V5_ML_ALLOWLIST','V5_WELCOME_ENABLED','V5_WELCOME_FROM','V5_WELCOME_ALL','V5_ENV','V5_SHEET_ID'];
  var out = {}; keys.forEach(function(k) { var v = p.getProperty(k); out[k] = k === 'ML_API_KEY' ? (v ? 'set' : 'missing') : (k === 'V5_SHEET_ID' ? (v ? 'set' : 'missing') : (v || '')); });
  out.mail_quota = MailApp.getRemainingDailyQuota();
  out.triggers = ScriptApp.getProjectTriggers().map(function(t) { return t.getHandlerFunction(); });
  if (out.ML_API_KEY === 'set') { try { v5MlFetch_('get', 'groups?limit=1', null); out.ml_connection = 'ok'; } catch (e) { out.ml_connection = String(e.message).slice(0, 80); } }
  Logger.log(JSON.stringify(out));
  return out;
}

/** Staging email test mode: MailerLite + Gmail delivery ON for allowlisted owner test inboxes only; welcome email
 *  for allowlisted buyers only. Real customers are never emailed in staging. */
function setupV5EmailStagingTest() {
  if (v5Env_() === 'production') throw new Error('Staging only');
  PropertiesService.getScriptProperties().setProperties({
    V5_ML_ENABLED: 'true', V5_ML_ALLOWLIST: ['yourmindstory.co.uk@gmail.com', 'kacijv@gmail.com'].concat(['test','ashley','bailey','baileyhesitant','charlie','bm'].map(function(t) { return V5_E2E_INBOX.replace('+v5test', '+v5' + t); })).join(','),
    V5_WELCOME_ENABLED: 'true', V5_WELCOME_FROM: new Date().toISOString(), V5_WELCOME_ALL: 'false'
  });
  setupStaging();
  return setupV5MailerLiteTriggers();
}

/* ------------------------------------------------- end-to-end tests (staging) */

var V5_E2E_INBOX = 'yourmindstory.co.uk+v5test@gmail.com';

/** Staging only: writes synthetic submissions for the owner's test inbox, then runs the real sync. */
function v5E2E_(cases) {
  if (v5Env_() === 'production') throw new Error('Staging only');
  var stamp = Date.now().toString(36);
  cases.forEach(function(c, i) {
    v5RecordSubmission_({submission_id: 'e2e_' + stamp + '_' + i, journey_id: 'e2e_j_' + stamp + '_' + i, test: true,
      first_name: 'Onye', email: c.email || V5_E2E_INBOX, consent_marketing: c.consent, consent_version: 'cj-v1.63-s5',
      answers: c.answers});
  });
  var r = v5MlSync();
  Logger.log('sync: ' + r);
  return r;
}
var V5_E2E_ANS = {
  ashley: {q1:0,q2:0,q3:3,q4:3,q5:0,q6:0,q7:0,q8:0,q9:'still_in_it',q11:'move_on',q12:'ashley',q13:'ready'},
  bailey: {q1:3,q2:1,q3:0,q4:0,q5:0,q6:0,q7:0,q8:0,q9:'ended_still_caught',q11:'peace_of_mind',q12:'bailey',q13:'ready'},
  bailey_hesitant: {q1:0,q2:0,q3:0,q4:0,q5:2,q6:2,q7:0,q8:0,q9:'still_in_it',q11:'trust_myself',q12:'bailey_hesitant',q13:'ready'},
  charlie: {q1:0,q2:0,q3:0,q4:0,q5:0,q6:0,q7:3,q8:2,q9:'new_pattern',q11:'feel_like_myself',q12:'charlie',q13:'ready'},
  low: {q1:1,q2:0,q3:0,q4:1,q5:0,q6:0,q7:1,q8:0,q9:'still_in_it',q11:'understand',q12:'ashley',q13:'ready'}
};
/** Results-only (no marketing consent): one Gmail service email, MailerLite untouched. */
function v5E2E_resultsOnly() { return v5E2E_([{consent: false, answers: V5_E2E_ANS.ashley}]); }
/** Consented, qualifying: MailerLite Email 0 for each profile (needs ML_API_KEY and authenticated domain). */
function v5E2E_email0() { return v5E2E_(['ashley','bailey','bailey_hesitant','charlie'].map(function(k) { return {consent: true, answers: V5_E2E_ANS[k], email: V5_E2E_INBOX.replace('+v5test', '+v5' + k.replace('_', ''))}; })); }
/** Admin (staging): upload the designed Email 0 HTML to the five MailerLite automations, byte for byte from the
 *  repository commit named in V5_EMAIL_DESIGN_COMMIT. Each automation must be paused first. */
var V5_EMAIL_DESIGN_COMMIT_DEFAULT = '108ce78';
var V5_ML_EMAIL_STEPS = {ashley: ['206221909628553113', '206221909687273423'], bailey: ['206221921071663015', '206221921123043296'],
  bailey_hesitant: ['206221921811957297', '206221921909475073'], charlie: ['206221922582660433', '206221922638234980'],
  bare_minimum: ['206223101537552363', '206223101595224050']};
function v5AdminPushEmailHtml() {
  var c = PropertiesService.getScriptProperties().getProperty('V5_EMAIL_DESIGN_COMMIT') || V5_EMAIL_DESIGN_COMMIT_DEFAULT;
  if (!/^[0-9a-f]{7,40}$/.test(c || '')) throw new Error('Set V5_EMAIL_DESIGN_COMMIT');
  Object.keys(V5_ML_EMAIL_STEPS).forEach(function(k) {
    var html = UrlFetchApp.fetch('https://raw.githubusercontent.com/yourmindstory/yourmindstory/' + c + '/v5/emails/ml/' + k + '.html').getContentText('UTF-8');
    var ids = V5_ML_EMAIL_STEPS[k];
    var res = v5MlFetch_('put', 'automations/' + ids[0] + '/emails/' + ids[1] + '/content', {html: html});
    Logger.log(k + ': ' + html.length + ' chars -> ' + (res && res.data ? 'ok ' + String(res.data.content || '').length : JSON.stringify(res).slice(0, 200)));
  });
}
/** Admin (staging): compare what MailerLite stores (HTML body, plain text, subject, sender) with the repository files. */
function v5AdminVerifyEmails() {
  var c = PropertiesService.getScriptProperties().getProperty('V5_EMAIL_DESIGN_COMMIT') || V5_EMAIL_DESIGN_COMMIT_DEFAULT;
  var raw = function(p) { return UrlFetchApp.fetch('https://raw.githubusercontent.com/yourmindstory/yourmindstory/' + c + '/v5/emails/' + p).getContentText('UTF-8'); };
  var norm = function(s) { return String(s).replace(/\r\n/g, '\n').replace(/\s+$/, ''); };
  var text = function(h) { return String(h).replace(/<div style="display:none[\s\S]*?<\/div>/, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); };
  Object.keys(V5_ML_EMAIL_STEPS).forEach(function(k) {
    var ids = V5_ML_EMAIL_STEPS[k];
    var a = v5MlFetch_('get', 'automations/' + ids[0]).data, st = a.steps.filter(function(s) { return s.email_id === ids[1]; })[0];
    var html = v5MlFetch_('get', 'automations/' + ids[0] + '/emails/' + ids[1] + '/content').data.html;
    var wantHtml = raw('ml/' + k + '.html'), wantPt = raw('plain/' + k + '.txt');
    Logger.log(k + ' | enabled ' + a.enabled + ' | from ' + st.from + ' / ' + st.from_name + ' reply ' + st.reply_to +
      ' | subject "' + st.subject + '" | body text ' + (text(html) === text(wantHtml) ? 'MATCH' : 'DIFF') +
      ' | plain text ' + (norm(st.email.plain_text) === norm(wantPt) ? 'MATCH ' : 'DIFF ') + st.email.plain_text.length);
  });
}
/** Design check: one consented submission per Email 0 (four Q13 answers plus Bare Minimum) to fresh test inboxes,
 *  and one results-only submission (no consent). Tag t keeps each run's inboxes unique. */
function v5E2E_design() {
  var props = PropertiesService.getScriptProperties(), t = Date.now().toString(36).slice(-4);
  var allow = String(props.getProperty('V5_ML_ALLOWLIST') || '').split(',');
  var em = function(s) { var e = V5_E2E_INBOX.replace('+v5test', '+v5d' + t + s); if (allow.indexOf(e) === -1) allow.push(e); return e; };
  var a = function(k, q) { var x = JSON.parse(JSON.stringify(V5_E2E_ANS[k])); x.q13 = q; return x; };
  var cases = [{consent: true, answers: a('ashley', 'cost'), email: em('a')}, {consent: true, answers: a('bailey', 'not_leave_him'), email: em('b')},
    {consent: true, answers: a('bailey_hesitant', 'something_else'), email: em('h')}, {consent: true, answers: a('charlie', 'ready'), email: em('c')},
    {consent: true, answers: a('low', 'ready'), email: em('m')}, {consent: false, answers: a('bailey', 'time'), email: em('r')}];
  props.setProperty('V5_ML_ALLOWLIST', allow.join(','));
  Logger.log('tag ' + t);
  return v5E2E_(cases);
}
/** Customer onboarding: the approved welcome email, sent to the staging test inbox only. */
function v5E2E_welcome() { if (v5Env_() === 'production') throw new Error('Staging only'); return v5SendWelcome_(V5_E2E_INBOX.replace('+v5test', '+v5welcome'), PropertiesService.getScriptProperties()); }
/** Q13 P.S.: one consented submission per profile, each with a different Q13 answer, to fresh test inboxes. */
function v5E2E_q13() {
  var props = PropertiesService.getScriptProperties(), cases = [['ashley','cost'],['bailey','not_leave_him'],['bailey_hesitant','something_else'],['charlie','ready']];
  var allow = String(props.getProperty('V5_ML_ALLOWLIST') || '').split(',');
  return v5E2E_(cases.map(function(c, i) {
    var em = V5_E2E_INBOX.replace('+v5test', '+v5q13' + (i + 1));
    if (allow.indexOf(em) === -1) allow.push(em);
    props.setProperty('V5_ML_ALLOWLIST', allow.join(','));
    var a = JSON.parse(JSON.stringify(V5_E2E_ANS[c[0]])); a.q13 = c[1];
    return {consent: true, answers: a, email: em};
  }));
}
/** Purchaser suppression: flag a test inbox as a Return to Yourself buyer, then submit again with consent.
 *  Expected: no MailerLite Email 0 (results arrive as the one-off service email). */
function v5E2E_purchaser() {
  var em = V5_E2E_INBOX.replace('+v5test', '+v5bailey');
  Logger.log('flag: ' + v5FlagPurchaser_(em, 'rty', new Date()));
  return v5E2E_([{consent: true, answers: V5_E2E_ANS.bailey, email: em}]);
}
/** Purchase reconciliation: read the last 30 days of Stan order emails into the Sales tab and flag buyers. */
function v5E2E_stanReconcile() { var n = v5StanSync(30); Logger.log('stan orders recorded: ' + n); return n; }

/** Consented, zero qualifying: Bare Minimum Email 0. */
function v5E2E_bareMinimum() { return v5E2E_([{consent: true, answers: V5_E2E_ANS.low, email: V5_E2E_INBOX.replace('+v5test', '+v5bm')}]); }

/** Owner runs once after setting ML_API_KEY: installs the two time triggers. Safe to re-run. */
function setupV5MailerLiteTriggers() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (['v5MlSync', 'v5StanSync'].indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('v5MlSync').timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger('v5StanSync').timeBased().everyMinutes(5).create();
  return 'triggers installed';
}

/** Pure tests for routing, findings and Stan parsing (no network). Returns failures (empty = pass). */
function v5EmailSelfTests() {
  var fails = [], eq = function(n, a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(n + ': ' + JSON.stringify(a)); };
  var base = {consent_marketing: true, qualifying: ['Break the Pull'], q12: 'ashley'};
  eq('ps ready keeps template', v5Ps_('bailey', 'ready').yms_ps1.indexOf("P.S. You've spent enough time") === 0, true);
  eq('ps blank keeps template', v5Ps_('charlie', '').yms_ps1.indexOf('P.S. Give yourself') === 0, true);
  eq('ps cost 3 paras', [!!v5Ps_('ashley', 'cost').yms_ps3, v5Ps_('ashley', 'cost').yms_ps1.indexOf('P.S. I understand that £117') === 0], [true, true]);
  eq('ps leave replaces not stacks', [v5Ps_('ashley', 'not_leave_him').yms_ps1.indexOf("P.S. I'm not asking you to leave") === 0, v5Ps_('ashley', 'not_leave_him').yms_ps2], [true, '']);
  eq('ps something else', v5Ps_('bailey', 'something_else').yms_ps1.indexOf('P.S. If you have a question') === 0, true);
  eq('no consent', v5Route_({consent_marketing: false, qualifying: ['x'], q12: 'ashley'}, null), 'held_results_only');
  eq('new email0', v5Route_(base, null), 'email0');
  eq('unsubscribed', v5Route_(base, {status: 'unsubscribed'}), 'suppressed_status');
  eq('bounced', v5Route_(base, {status: 'bounced'}), 'suppressed_status');
  eq('zero qualifying', v5Route_({consent_marketing: true, qualifying: [], q12: 'charlie'}, null), 'email0_bm');
  eq('zero qualifying buyer', v5Route_({consent_marketing: true, qualifying: [], q12: 'charlie'}, {status: 'active', fields: {yms_purchaser_bm: 'yes'}}), 'suppressed_purchaser');
  eq('purchaser flag', v5Route_(base, {status: 'active', fields: {yms_purchaser: 'YES'}}), 'suppressed_purchaser');
  eq('purchaser group', v5Route_(base, {status: 'active', fields: {}, groups: [{id: V5_ML.PURCHASER.rty}]}), 'suppressed_purchaser');
  eq('legacy buyer', v5Route_(base, {status: 'active', fields: {}, groups: [{id: '184915999778145550'}]}), 'suppressed_purchaser');
  eq('already sent', v5Route_(base, {status: 'active', fields: {yms_results_email_sent: 'email0 x'}}), 'suppressed_already_sent');
  eq('bad segment', v5Route_({consent_marketing: true, qualifying: ['x'], q12: ''}, null), 'held_no_segment');
  var f = v5EmailFindings_({q1:0,q2:0,q3:3,q4:3,q5:0,q6:0,q7:0,q8:0}, ['Break the Pull'], 'move_on');
  eq('area finding', f.finding, V5_MODULES.area.break_the_pull);
  eq('goal', f.goal, V5_MODULES.goals.move_on[0]);
  f = v5EmailFindings_({q1:3,q2:1,q3:0,q4:0,q5:0,q6:0,q7:0,q8:0}, ['Quiet the Alarm'], 'understand');
  eq('item finding', f.finding, V5_MODULES.item.q1);
  eq('stan parse', v5ParseStan_('Purchase Confirmation @Yourmindstory: Break the Pull',
    '| Purchase Details: Name: *A B* Email: *a.b@example.com* Amount: *£37.00* *Details:* |'),
    {product: 'Break the Pull', email: 'a.b@example.com', amount: 37});
  eq('kind rty', v5ProductKind_('Return to Yourself', 117), 'rty');
  eq('kind single', v5ProductKind_('Return to Yourself', 37), 'hypno');
  eq('kind bm', v5ProductKind_('The Bare Minimum', 4.99), 'bm');
  eq('kind hypno', v5ProductKind_('Quiet the Alarm', 37), 'hypno');
  var tr = v5Render_('ashley', {name: 'Misa', finding: 'F<b>', goal: 'G', result_url: 'https://x/?r=1'});
  eq('render subject', tr.subject, 'When an avoidant loves you');
  eq('render escapes', tr.html.indexOf('F&lt;b&gt;') > 0 && tr.html.indexOf('{{') === -1 && tr.html.indexOf('unsubscribe') === -1, true);
  eq('render bm', v5Render_('bare_minimum', {name: 'love', result_url: 'u'}).subject, 'Is your relationship costing you your health?');
  eq('render welcome', v5Render_('welcome_tips', {}).subject, 'A few tips before you press play');
  eq('name clean', v5CleanName_(' misa polanco '), 'Misa');
  eq('name reject', v5CleanName_('<b>'), '');
  Logger.log(fails.length ? 'FAIL ' + JSON.stringify(fails) : 'ALL PASS (' + 25 + ' checks)');
  return fails;
}

/** Owner-run admin: push a nurture sequence's designed HTML (byte for byte from the repository) into a MailerLite
 *  automation. Script property V5_NURTURE_PUSH = '<automation id>|<profile>|<commit>'. Emails are matched by their
 *  internal names "V5 <Profile> NNN ..." so step order can never mix them up. The automation must be disabled. */
function v5AdminPushNurture() {
  var cfg = String(PropertiesService.getScriptProperties().getProperty('V5_NURTURE_PUSH') || '').split('|');
  var aid = cfg[0], prof = cfg[1], c = cfg[2];
  if (!/^\d+$/.test(aid || '') || !/^[a-z_]+$/.test(prof || '') || !/^[0-9a-f]{7,40}$/.test(c || '')) throw new Error('Set V5_NURTURE_PUSH');
  var a = v5MlFetch_('get', 'automations/' + aid, null).data;
  if (a.enabled) throw new Error('Automation is enabled; disable it first');
  var label = prof.charAt(0).toUpperCase() + prof.slice(1), done = 0;
  a.steps.filter(function(s) { return s.type === 'email'; }).forEach(function(s) {
    var m = String(s.name || '').match(new RegExp('^V5 ' + label + ' N(\\d\\d) '));
    if (!m) throw new Error('Unexpected email step name');
    var html = UrlFetchApp.fetch('https://raw.githubusercontent.com/yourmindstory/yourmindstory/' + c + '/v5/emails/nurture/' + prof + '/e' + m[1] + '.html').getContentText('UTF-8');
    v5MlFetch_('put', 'automations/' + aid + '/emails/' + s.email_id + '/content', {html: html});
    done++; Logger.log('N' + m[1] + ' ' + html.length + ' chars');
  });
  Logger.log('pushed ' + done);
}

/* ------------------------------------------------ post-purchase admin (owner-run in the editor) */

/** Pushes the post-purchase email HTML (built by tools/build_post_purchase.py) into the five disabled automations. */
function v5AdminPushPostPurchase() {
  var c = '199e07625a0b991b327855ba4e961425722230bf', props = PropertiesService.getScriptProperties();
  [['206557183288018322','ppqta'],['206557184188745214','ppbtp'],['206557205744322424','pprst'],['206557159939376497','pprtu'],['206557206654485846','ppbm']]
    .forEach(function(x) { props.setProperty('V5_NURTURE_PUSH', x[0] + '|' + x[1] + '|' + c); v5AdminPushNurture(); });
  props.deleteProperty('V5_NURTURE_PUSH');
}
function v5PpEnable() { PropertiesService.getScriptProperties().setProperty('V5_PP_ENABLED', 'true'); return 'on'; }
function v5PpTestQta() { PropertiesService.getScriptProperties().setProperty('V5_PP_TEST', 'yourmindstory.co.uk+ppqta@gmail.com|Quiet the Alarm|37'); return v5PpTest(); }
function v5PpTestJourney() { PropertiesService.getScriptProperties().setProperty('V5_PP_TEST', 'yourmindstory.co.uk+ppjourney@gmail.com|Return to You Series|117'); return v5PpTest(); }
function v5PpTestBm() { PropertiesService.getScriptProperties().setProperty('V5_PP_TEST', 'yourmindstory.co.uk+ppbm@gmail.com|The Bare Minimum|4.99'); return v5PpTest(); }
