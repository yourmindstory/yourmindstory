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
 *     unsubscribed, repeat) gets ONE requested results email using the same approved Email 0 template from the owner's Gmail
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
  // £37 / £74 Email 0 only. Deliberately separate from EMAIL0, which also starts the £117 nurture sequences.
  EMAIL0_NARROW: {ashley:'207057664445777459', bailey:'207057664961677003', bailey_hesitant:'207057665430390613', charlie:'207057665942095817'},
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
  if (r.consent_marketing !== true) return 'held_results_only';          // legacy internal route; success is logged as sent_no_marketing_consent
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
    product: String(g('recommended_product') || ''),
    rec: String(g('build_id')) === V5_REC_VERSION ? v5NarrowRec_(qual, String(g('recommended_product') || '')) : null};
}

/** The £37/£74 recommendation for a stage-matched response, or null. Refuses a stored product that does not match the stages. */
function v5NarrowRec_(qualifying, stored) {
  var rec = v5Recommend_(qualifying);
  if (stored !== rec.product) throw new Error('Stored product does not match stages');
  return rec.narrow ? rec : null;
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
    // Everyone still receives the result they asked for: one requested results email using the approved Email 0 template, no list, no follow-up.
    var sent = v5SendResultsOnly_(r, props);
    if (route !== 'held_results_only' && route !== 'suppressed_status' && r.consent_marketing && sub && sub.status === 'active') {
      try { v5MlUpsertProfile_(r, sub, props, route); } catch (e) {}   // keep segment/fields current; never a trigger group
    }
    return {status: sent ? 'results_only:' + (route === 'held_results_only' ? 'sent_no_marketing_consent' : route) : 'retry', final: !!sent, ml_id: sub ? sub.id : '', detail: sent ? '' : 'mail quota'};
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
  if (r.rec) {
    var s = r.rec.stages, pair = s.length === 2;
    fields.yms_rec_name = r.rec.name; fields.yms_rec_plain = s.map(function(x) { return x.name; }).join(' \u2192 '); fields.yms_rec_url = r.rec.url; fields.yms_rec_price = '£' + r.rec.price;
    fields.yms_rec_first = r.rec.first; fields.yms_rec_weeks = String(r.rec.weeks); fields.yms_rec_practice = r.rec.practice;
    fields.yms_rec_stage1 = pair ? s[0].name : null; fields.yms_rec_copy1 = s[0].copy;
    fields.yms_rec_stage2 = pair ? s[1].name : null; fields.yms_rec_copy2 = pair ? s[1].copy : null;
  }
  if (route === 'email0') {
    groups.push((r.rec ? V5_ML.EMAIL0_NARROW : V5_ML.EMAIL0)[r.q12]); fields.yms_results_email_sent = 'email0 ' + r.submission_id;
    var ps = r.rec ? v5PsNarrow_(r.q12, r.q13) : v5Ps_(r.q12, r.q13); fields.yms_ps1 = ps.yms_ps1; fields.yms_ps2 = ps.yms_ps2 || null; fields.yms_ps3 = ps.yms_ps3 || null;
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
function v5Render_(key, vals, rec) {
  var t = rec ? v5NarrowTemplate_(key, rec) : V5_TEMPLATES[key];
  if (!t) throw new Error('No template ' + key);
  var html = t.html.replace(/\{\{(\w+)\}\}/g, function(m, k) { return v5Esc_(vals[k] !== undefined ? vals[k] : ''); });
  var text = String(t.text || '').replace(/\{\{(\w+)\}\}/g, function(m, k) { return vals[k] !== undefined ? String(vals[k]) : ''; });
  return {subject: t.subject, html: html, text: text};
}

/** £37/£74 version of an approved Email 0 template: only the product details change. Any unexpected template stops the send. */
function v5NarrowTemplate_(key, rec) {
  var t = V5_TEMPLATES[key], OLD = 'https://stan.store/YourMindStory/p/return-to-yourself-eli637kx';
  function swap(s, a, b) { if (s.split(a).length !== 2) throw new Error('Template changed: ' + key); return s.split(a).join(b); }
  var P = '<p style="margin:0 0 18px">', html = t.html, text = t.text, N = v5Esc_(rec.name);
  if (key === 'charlie') {
    html = html.replace(/ It&#x27;s why I created <a [^>]*purchase_inline"[^>]*>Return to Yourself<\/a>\./, '');
    text = text.replace(/ It's why I created Return to Yourself: \S+purchase_inline\./, '');
  }
  if (key === 'bailey_hesitant') {
    html = swap(swap(html, 'Four stages. One session', 'One session'), 'We start with Quiet the Alarm.', 'We start with ' + rec.first + '.');
    text = swap(text, 'We start with Quiet the Alarm.', 'We start with ' + rec.first + '.');
  }
  html = swap(html, 'Start your first session today with Return to Yourself', 'Start your first session today with ' + N);
  text = swap(text, 'Start your first session today with Return to Yourself', 'Start your first session today with ' + rec.name);
  html = html.split(OLD).join(rec.url); text = text.split(OLD).join(rec.url);
  var pair = rec.stages.length === 2, weekly = "Receive a personal email from me every week throughout your " + rec.weeks + "-week journey, helping you recognise what's changing and how far you've come.";
  var h = rec.stages.map(function(s) { return P + (pair ? '<strong>' + s.name + '</strong><br>' : '') + s.copy + '</p>'; }).join('') +
    P + rec.practice + '</p>' + P + '<strong>Weekly Progress Support</strong><br>' + weekly.replace(/'/g, '&#x27;') + '</p>' + P + '£' + rec.price + '. No subscription. Just one payment.</p>' + P + '21-day money-back guarantee. No questions asked.</p>';
  var x = rec.stages.map(function(s) { return (pair ? s.name + '\n' : '') + s.copy; }).concat([rec.practice, 'Weekly Progress Support\n' + weekly, '£' + rec.price + '. No subscription. Just one payment.', '21-day money-back guarantee. No questions asked.']).join('\n\n');
  html = swap(html, P + '£117. No subscription. Just one payment.</p>' + P + '21-day money-back guarantee. No questions asked.</p>', h);
  text = swap(text, '£117. No subscription. Just one payment.\n\n21-day money-back guarantee. No questions asked.', x);
  html = swap(html, '<strong>Return to Yourself</strong>', '<strong>' + N + '</strong>');
  text = swap(text, 'Return to Yourself\nFeel like', rec.name + '\nFeel like');
  if (/Return to Yourself|117|Four stages|eli637kx/.test(html + text)) throw new Error('Programme wording left in narrow email: ' + key);
  return {subject: t.subject, html: html, text: text};
}

/** Reuse the exact approved Email 0 template for one-off results delivery. */
function v5ResultsOnlyTemplateKey_(r) {
  return r.qualifying.length ? (V5_ML.EMAIL0[r.q12] ? r.q12 : 'ashley') : 'bare_minimum';
}
function v5ResultsOnlyMessage_(r, props) {
  if (!r.token) throw new Error('Missing result token');
  var key = v5ResultsOnlyTemplateKey_(r);
  var f = v5EmailFindings_(r.items, r.qualifying, r.q11);
  return v5Render_(key, {name: v5CleanName_(r.first_name) || 'love', finding: f.finding, goal: f.goal, result_url: v5ResultUrl_(r, props)}, r.rec);
}

/** Results-only delivery: one approved results email from the owner's Gmail. */
function v5SendResultsOnly_(r, props) {
  if (MailApp.getRemainingDailyQuota() < 1) return false;
  var m = v5ResultsOnlyMessage_(r, props);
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
      var status = v5ProcessBuyer_(o, kind, m.getDate(), props);
      // Welcome email: only for Return to Yourself orders placed after V5_WELCOME_FROM (set at go-live), once per order.
      var from = props.getProperty('V5_WELCOME_FROM');
      if (kind === 'rty' && props.getProperty('V5_PP_ENABLED') !== 'true' && props.getProperty('V5_WELCOME_ENABLED') === 'true' && from && m.getDate() >= new Date(from)) {
        var allow = String(props.getProperty('V5_ML_ALLOWLIST') || '').toLowerCase().split(',').map(function(x) { return x.trim(); });
        if (props.getProperty('V5_WELCOME_ALL') === 'true' || allow.indexOf(o.email) !== -1)
          status += v5SendWelcome_(o.email, props) ? ';welcome_sent' : ';welcome_quota';
      }
      v5Append_(sales, {event_id: id, received_utc: v5Now_(), funnel_version: V5_FUNNEL_VERSION, env: v5Env_(), is_test: v5IsTest_({email: o.email}),
        provider: 'stan', order_key: m.getId(), product: o.product, amount: o.amount, currency: 'GBP', status: status,
        match_method: kind, email_sha256: v5Sha256_(o.email)});
      seen[id] = 1; added++;
    });
  });
  try { v5ReconcileSales_(ss, props); } catch (e) { v5Fail_('stan_sync', 'reconcile', String(e).slice(0, 140)); }   // never blocks logging an order
  return added;
}

/** MailerLite side of an order: post-purchase enrolment, then the purchaser flag. Safe to repeat for the same order. */
function v5ProcessBuyer_(o, kind, when, props) {
  if (props.getProperty('V5_ML_ENABLED') !== 'true') return 'recorded';
  var pp = '';
  if (props.getProperty('V5_PP_ENABLED') === 'true') { try { pp = ';' + v5PpEnrol_(o, when); } catch (e) { pp = ';pp_retry'; v5Fail_('stan_sync', 'pp', String(e).slice(0, 140)); } }
  try { return v5FlagPurchaser_(o.email, kind, when) + pp; } catch (e) { return 'ml_retry' + pp; }
}

/** Canonical offer for a Stan order, using the same keys as the results page, so clicks and sales line up per offer. */
function v5OfferKey_(name, amount) {
  var n = String(name || '').trim().toLowerCase();
  if (/bare minimum/.test(n)) return 'bare_minimum';
  if (/with one-to-one sessions$/.test(n)) return 'return_to_yourself_one_to_one';
  if (/with group sessions$/.test(n)) return 'return_to_yourself';
  if (/self-?guided hypnotherapy sessions$/.test(n)) return 'return_to_yourself_self_guided';
  if (/^(return to yourself|return to you series|complete self-?guided journey)$/.test(n) && Number(amount) >= 100) return 'return_to_yourself';
  var keys = n.split(/\s*\u2192\s*/).map(function(x) { var s = V5_STAGES.filter(function(y) { return y.name.toLowerCase() === x; })[0]; return s && s.key; });
  if (keys.some(function(k) { return !k; }) || keys.length > 2) return '';
  return (keys.length === 2 ? 'pair_' : 'single_') + keys.join('__');
}

/** Links each recent order to the buyer's latest consultation before it (exact email, compared as a hash) and retries any
 *  MailerLite step that failed. match_method becomes '<kind>;<offer>;email' or '<kind>;<offer>;no_consultation'. */
function v5ReconcileSales_(ss, props) {
  var sh = v5Tab_(ss, V5_TABS.SALES), H = V5_HEADERS[V5_TABS.SALES], n = sh.getLastRow() - 1, changed = 0, byHash = null;
  if (n < 1) return 0;
  var col = function(k) { return H.indexOf(k); }, limit = Date.now() - 14 * 864e5;
  sh.getRange(2, 1, n, H.length).getValues().forEach(function(r, i) {
    var at = new Date(r[col('received_utc')]).getTime();
    if (!(at >= limit) || r[col('provider')] !== 'stan') return;
    var retry = /(ml_retry|pp_retry)/.test(String(r[col('status')])), open = !r[col('submission_id')];
    if (!retry && !open) return;
    if (retry) {
      var m = GmailApp.getMessageById(String(r[col('order_key')])), o = m && v5ParseStan_(m.getSubject(), m.getPlainBody());
      if (o) { var st = v5ProcessBuyer_(o, v5ProductKind_(o.product, o.amount), m.getDate(), props); if (st !== r[col('status')]) { sh.getRange(i + 2, col('status') + 1).setValue(st); changed++; } }
    }
    if (!open) return;
    if (!byHash) {
      byHash = {};
      v5ReportRows_(ss, V5_TABS.RESPONSES).filter(v5ReportReal_).forEach(function(x) { var k = v5Sha256_(String(x.email || '').toLowerCase()); (byHash[k] = byHash[k] || []).push(x); });
    }
    var hit = (byHash[String(r[col('email_sha256')])] || []).filter(function(x) { return new Date(x.received_utc).getTime() <= at; })
      .sort(function(a, b) { return new Date(b.received_utc) - new Date(a.received_utc); })[0];
    var how = String(r[col('match_method')]).split(';')[0] + ';' + (v5OfferKey_(r[col('product')], r[col('amount')]) || 'other') + ';' + (hit ? 'email' : 'no_consultation');
    if (how !== r[col('match_method')]) { sh.getRange(i + 2, col('match_method') + 1).setValue(how); changed++; }
    if (hit) { sh.getRange(i + 2, col('submission_id') + 1).setValue(hit.submission_id); sh.getRange(i + 2, col('journey_id') + 1).setValue(hit.journey_id); changed++; }
  });
  return changed;
}

/** Stages a Stan order delivers. The £117 programme (any of its store names, or >= £100) = all four stages. */
function v5PpStages_(name, amount) {
  var n = String(name).toLowerCase();
  if (/bare minimum/.test(n)) return {bm: true, stages: []};
  if (Number(amount) >= 100 || /complete self-?guided journey|return to you series|self-?guided hypnotherapy sessions|with (group|one-to-one) sessions/.test(n)) return {bm: false, stages: ['qta','btp','rst','rtu']};
  // Singles and two-stage pathways (< £100): every stage named in the product, in programme order.
  var stages = [];
  if (/quiet the alarm/.test(n)) stages.push('qta');
  if (/break the pull/.test(n)) stages.push('btp');
  if (/restore self/.test(n)) stages.push('rst');
  if (/return to you(rself)?$/.test(n.trim())) stages.push('rtu');
  return {bm: false, stages: stages};   // empty for older products: no post-purchase sequence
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
  // What she bought, in her welcome emails. Written before the start group so the first email never goes out without it.
  v5MlFetch_('put', 'subscribers/' + sub.id, {fields: v5PpWords_(o, owns, start || fresh[0])});
  // Start first, then record what she owns: if either call fails, a retry repeats both safely (joining a group twice does nothing).
  if (start) v5MlFetch_('post', 'subscribers/' + sub.id + '/groups/' + V5_ML.PP[start], null);
  v5MlFetch_('put', 'subscribers/' + sub.id, {fields: fields});
  return start ? 'pp_start_' + start : 'pp_queued_' + fresh.join('+');
}

/** Wording for the four stage welcome emails, from the exact order. Weekly progress support comes with every hypnotherapy
 *  offer; community and live group sessions only with £117 and £497; one-to-one sessions only with £497 (17 Dec 2026). */
function v5PpWords_(o, owns, first) {
  var key = v5OfferKey_(o.product, o.amount), four = /^return_to_yourself/.test(key) || v5PpStages_(o.product, o.amount).stages.length === 4;
  var bought = v5PpStages_(o.product, o.amount).stages.map(function(k) { return {qta: 'Quiet the Alarm', btp: 'Break the Pull', rst: 'Restore Self-Trust', rtu: 'Return to You'}[k]; });
  var plain = 'I\u2019ll also be sending your weekly check-ins and progress support';
  var extra = key === 'return_to_yourself_one_to_one' ? ', along with information about your one-to-one sessions, private community and live group sessions'
    : /with group sessions$/i.test(String(o.product).trim()) ? ', along with information about your private community and live group sessions' : '';
  var has = function(k) { return owns.indexOf(k) !== -1; };
  var calm = 'helping you feel calmer in your mind and body', time = 'taking your time and energy back';
  var before = [has('qta') ? calm : '', has('btp') ? time : ''].filter(String).join(' and ');
  return {
    yms_pp_bought: four ? 'Return to Yourself' : bought.join(' and '),
    yms_pp_listen: owns.length > 1 ? 'Listen once a day for 21 days before moving on to the next stage.' : 'Listen once a day for 21 days.',
    yms_pp_support: plain + (first === 'qta' ? extra : '') + '.',
    yms_pp_support_next: plain + (first === 'qta' ? '' : extra) + '.',
    yms_pp_btp_intro: has('qta') ? 'During Quiet the Alarm, we focused on ' + calm + '. Now we\u2019re going to work on the habits that keep your mind on him.' : 'We\u2019re going to work on the habits that keep your mind on him.',
    yms_pp_rst_intro: (before ? 'We\u2019ve been working on ' + before + '. Now we\u2019re' : 'We\u2019re') + ' going to work on your relationship with yourself.'
  };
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
  if (Number(amount) >= 100 || /complete self-?guided journey|return to you series|self-?guided hypnotherapy sessions|with (group|one-to-one) sessions/.test(n)) return 'rty';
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
  Object.keys(V5_ML.EMAIL0).map(function(k) { return V5_ML.EMAIL0[k]; }).concat(Object.keys(V5_ML.EMAIL0_NARROW).map(function(k) { return V5_ML.EMAIL0_NARROW[k]; }), [V5_ML.EMAIL0_BM]).forEach(function(gid) {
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
    is_test: r.is_test, submission_id: r.submission_id, template: out.status === 'email0' ? 'email0_' + r.q12 + (r.rec ? ':' + r.rec.product : '') : (out.status === 'email0_bm' ? 'email0_bm' : (/^results_only:/.test(out.status) ? 'results_only_email0_' + v5ResultsOnlyTemplateKey_(r) + (r.rec ? ':' + r.rec.product : '') : '')),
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
  var testProps = {getProperty:function() {return 'https://yourmindstory.co.uk/consultation/results/?r=';}};
  ['ashley','bailey','bailey_hesitant','charlie','bare_minimum'].forEach(function(key) {
    var r = {first_name:'Onye', token:'synthetic-test', items:{q1:3,q2:1}, qualifying:key==='bare_minimum'?[]:['Quiet the Alarm'], q11:'understand', q12:key};
    var findings = v5EmailFindings_(r.items,r.qualifying,r.q11);
    eq('approved shared template ' + key, v5ResultsOnlyMessage_(r,testProps), v5Render_(key,{name:'Onye',finding:findings.finding,goal:findings.goal,result_url:v5ResultUrl_(r,testProps)}));
  });
  Logger.log(fails.length ? 'FAIL ' + JSON.stringify(fails) : 'ALL PASS (service email and existing checks)');
  return fails;
}


/* ---- Q13.gs (repo file, appended here) ---- */
/** Q13 personalised P.S. for the four programme results emails (MailerLite fields yms_ps1-3).
 *  Response text = the approved Q13 register (Results Copy v19), heading omitted, one response only, never stacked.
 *  'ready', blank or unknown keeps the template's approved P.S. (Email Master V11). GENERATED by tools/build_q13_ps.py. */
var V5_Q13_PS = {
 "nothing_will_work": [
  "When you've already tried so many things, it's understandable to wonder whether this will be any different. The guided sessions give you a way to practise the changes you've been trying to make. You can explore the work with my 21-day money-back guarantee."
 ],
 "hypnotherapy_fit": [
  "You don't need previous experience of hypnosis. The recordings guide you through each session. If you're unsure whether hypnotherapy is suitable for you, please get in touch before you begin."
 ],
 "follow_through": [
  "I've made this as simple as possible for you. Just press play each day.",
  "Make it part of your routine before bed. Time to switch off from everything else and give yourself some of the care and attention you've been giving to everyone else.",
  "We'll recognise your progress and celebrate your wins together."
 ],
 "not_leave_him": [
  "I'm not asking you to leave anyone. That's not what this work is about. It's about taking the time, love and energy you've been overpouring into someone else and putting it back into yourself."
 ],
 "cost": [
  "I understand that £117 is an investment, and I want you to feel comfortable making it.",
  "You're getting four guided hypnotherapy sessions, a workbook to create your own mini autobiography, a private community, 12 weeks of progress support and live group sessions with me, and the Emergency Reset audio.",
  "It's one payment of £117, which works out at £9.75 per week over the 12 weeks. No subscription. You also have my 21-day money-back guarantee."
 ],
 "time": [
  "Listen to the guided sessions at a time that suits you. Before bed is a practical time to fit them into your routine.",
  "Set aside a little time each week for your workbook and progress review. You can literally voice-note your answers and use them to put your own mini autobiography together over the 12 weeks."
 ],
 "something_else": [
  "If you have a question you'd like me to answer, just ask me. These relationships can leave you feeling confused, and I'm here to help you move with clarity."
 ]
};
var V5_EMAIL0_PS = {
 "ashley": "People often think I'm asking them to leave or stay. This is about returning you to yourself and breaking the patterns within you that you're tired of living with.",
 "bailey": "You've spent enough time learning about his patterns. Imagine what could change if you started working on your own.",
 "bailey_hesitant": "You don't have to leave anyone to begin working on yourself.",
 "charlie": "Give yourself some of the time and energy you've been giving to everyone else. Start tonight. Just press play."
};
function v5Ps_(q12, q13) {
  var r = V5_Q13_PS[q13];
  var p = r ? r.slice() : [V5_EMAIL0_PS[q12] || V5_EMAIL0_PS.ashley];
  p[0] = 'P.S. ' + p[0];
  return {yms_ps1: p[0], yms_ps2: p[1] || '', yms_ps3: p[2] || ''};
}

/** P.S. for £37/£74 emails: approved sentences only. Anything that only describes the £117 programme (price,
 *  four sessions, workbook, community, live sessions, 12 weeks) is left out; if nothing is left, her profile's approved P.S. is used. */
var V5_Q13_PS_NARROW = {
  cost: null,
  time: ["Listen to the guided sessions at a time that suits you. Before bed is a practical time to fit them into your routine."]
};
function v5PsNarrow_(q12, q13) {
  var r = V5_Q13_PS_NARROW[q13];
  if (r === undefined) return v5Ps_(q12, q13);
  return r ? {yms_ps1: 'P.S. ' + r[0], yms_ps2: r[1] || '', yms_ps3: r[2] || ''} : v5Ps_(q12, '');
}


/** V5 consultation report email, every 2 hours (owner request, 8 Dec 2026).
 *  Same layout as the September quiz report: big numbers, plain English, what they clicked to buy, where people stopped,
 *  and a card for each woman who finished. Real people only (is_test rows are left out). Counts from the V5 switch.
 *  In the live project this file is appended to the end of Email.gs. Install once with v5ReportInstall(). */
var V5_REPORT_FROM_DEFAULT = '2026-12-08T00:35:00Z';   // permanent URLs and redirects went live
var V5_REPORT_TZ = 'Europe/London';
var V5_REPORT_PRODUCT = {return_to_yourself: 'Return to Yourself with Group Sessions - £117', return_to_yourself_one_to_one: 'Return to Yourself with One-to-One Sessions - £497', return_to_yourself_self_guided: 'Return to Yourself: Self-Guided Hypnotherapy Sessions - £87', bare_minimum: 'The Bare Minimum - £4.99'};
function v5ReportProduct_(p) {
  p = String(p || ''); if (V5_REPORT_PRODUCT[p]) return V5_REPORT_PRODUCT[p];
  var m = /^(single|pair)_(.+)$/.exec(p); if (!m) return p;
  return m[2].split('__').map(function(k) { return (V5_REC_STAGE[k] || {name: k}).name; }).join(' & ') + (m[1] === 'pair' ? ' - £74' : ' - £37');
}
var V5_REPORT_PLACE = {offer_497: '£497 card', offer_117: '£117 card', offer_87: '£87 card', inline_top: 'top button', inline_bottom: 'bottom button', sticky: 'sticky bar', low_result: 'result button'};
var V5_REPORT_Q13 = {nothing_will_work: 'Worried nothing will work', hypnotherapy_fit: 'Unsure hypnotherapy is for her',
  follow_through: 'Struggles to trust herself to follow through', not_leave_him: "Doesn't want to leave him", cost: 'Worried about the cost',
  time: 'Worried about time', ready: 'Ready to start', something_else: 'Something else'};
var V5_REPORT_WHY = {suppressed_status: 'had unsubscribed before', suppressed_purchaser: 'already a customer',
  suppressed_already_sent: 'already had a results email', held_results_only: 'asked for her result only (legacy sent status)', sent_no_marketing_consent: 'sent her requested results only', held_no_segment: 'no matching email'};
var V5_REPORT_EVENT = {landing_view: 'Opened the consultation page', quiz_view: 'Opened the questions', reveal_view: 'Saw the “So what should I do?” button', recommendation_view: 'Saw her recommendation', quiz_start: 'Started the questions',
  contact_view: 'Reached the name and email screen', submit_success: 'Gave her name and email', result_render: 'Saw her result',
  offer_exposure: 'Saw the offer', reveal_click: 'Tapped So what should I do?', price_view: 'Saw the price', purchase_button_view: 'Saw the buy button', result_return_view: 'Came back to her result', email_link_click: 'Clicked a link in her email'};

function v5ReportRows_(ss, tab) {
  var sh = v5Tab_(ss, tab), H = V5_HEADERS[tab], n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, H.length).getValues().map(function(v) { var o = {}; H.forEach(function(h, i) { o[h] = v[i]; }); return o; });
}
function v5ReportReal_(o) { return !(o.is_test === true || String(o.is_test).toUpperCase() === 'TRUE'); }
function v5ReportTime_(x) { var d = x instanceof Date ? x : new Date(x); return isNaN(d) ? null : d; }
function v5ReportFmt_(d, f) { return Utilities.formatDate(d, V5_REPORT_TZ, f || 'd MMM, HH:mm'); }

/** One woman: who she is, what she was recommended, her email, any order, and every step in order. */
function v5ReportCard_(r, events, mail, bought, clicked, extra) {
  var d = v5ReportTime_(r.received_utc);
  var src = r.first_touch_source ? String(r.first_touch_source) : (events ? 'direct' : 'not known (cookies not accepted)');
  var seg = (V5_ML.SEGMENT_NAME && V5_ML.SEGMENT_NAME[r.q12]) || r.q12 || '';
  var buy = bought ? 'YES: ' + bought.join(', ') : (clicked ? 'no (clicked buy but no Stan order yet)' : 'no');
  var mailSt = mail || 'waiting';
  mailSt = /^email0/.test(mailSt) ? 'results email (MailerLite)' : /^results_only/.test(mailSt) ? 'just her result (' + (V5_REPORT_WHY[mailSt.split(':')[1]] || mailSt.split(':')[1]) + ')' : mailSt === 'retry' ? 'FAILED' : mailSt;
  var steps = (events || []).filter(function(e) { return V5_REPORT_EVENT[e.event_name] || e.event_name === 'cta_click'; })
    .sort(function(a, b) { return (v5ReportTime_(a.client_ts_utc) || v5ReportTime_(a.received_utc)) - (v5ReportTime_(b.client_ts_utc) || v5ReportTime_(b.received_utc)); })
    .map(function(e) {
      var t = e.event_name === 'cta_click' ? '<b style="color:#047857;">CLICKED BUY: ' + v5Esc_(v5ReportProduct_(e.product)) +
        ' (' + v5Esc_(V5_REPORT_PLACE[e.cta_placement] || e.cta_placement || 'button') + ')</b>' : /^error=/.test(String(e.detail)) ? 'Her result failed to load' : v5Esc_(V5_REPORT_EVENT[e.event_name] +
        (/^(price_view|purchase_button_view)$/.test(e.event_name) && V5_REPORT_PLACE[e.cta_placement] ? ' (' + V5_REPORT_PLACE[e.cta_placement] + ')' : ''));
      return '<div style="font-size:13px;color:#374151;">' + v5ReportFmt_(v5ReportTime_(e.received_utc), 'HH:mm') + '&nbsp; ' + t + '</div>'; });
  if (!steps.length) steps = ['<div style="font-size:13px;color:#374151;">' + v5ReportFmt_(d, 'HH:mm') + '&nbsp; Gave her name and email</div>'];
  return '<div style="border:1px solid #e7e8e6;border-radius:10px;padding:10px 12px;margin:0 0 10px;' + (bought ? 'background:#ecfdf5;' : '') + '">' +
    '<div style="font-weight:700;">' + v5Esc_(r.first_name || 'No name') + ' · ' + v5ReportFmt_(d) + ' · from ' + v5Esc_(src) + '</div>' +
    '<div style="font-size:13px;">Recommended: ' + v5Esc_(v5ReportProduct_(r.recommended_product) || 'not reached') +
    (seg ? ' · ' + v5Esc_(seg) : '') + '</div>' +
    '<div style="font-size:13px;">Holding her back: ' + v5Esc_(V5_REPORT_Q13[r.q13] || r.q13 || 'not answered') + '</div>' +
    '<div style="font-size:13px;">Email: ' + v5Esc_(mailSt) + (String(r.consent_marketing).toUpperCase() === 'TRUE' ? ' · opted in' : ' · result only') + '</div>' +
    '<div style="font-size:13px;margin-bottom:4px;">Bought: ' + v5Esc_(buy) + '</div>' + (extra || '') + steps.join('') + '</div>';
}

/* ---- V6 Stage-Matched: a reporting label only. Same site, scoring and build IDs; new visitors from this moment. ---- */
var V6_CUT = '2026-12-17T20:17:55Z';
var V6_CHECKPOINTS = [50, 100];
// Cookie-free counters hold daily totals with no times. These were the 17 December totals at the cutoff (last change 20:00:22 UTC).
var V6_DAY = '2026-12-17';
var V6_STEP_BASE = {landing: 11, questions_page: 5, q1: 4, started: 4, q2: 4, q3: 3, q4: 3, q5: 3, q6: 3, q7: 3, q8: 3, q9: 3, q10: 3, q11: 3, q12: 3, q13: 3, contact_screen: 3, result_seen: 2};
var V6_PRODUCTS = ['return_to_yourself_one_to_one', 'return_to_yourself', 'return_to_yourself_self_guided',
  'pair_quiet_the_alarm__break_the_pull', 'pair_quiet_the_alarm__restore_self_trust', 'pair_quiet_the_alarm__return_to_you',
  'pair_break_the_pull__restore_self_trust', 'pair_break_the_pull__return_to_you', 'pair_restore_self_trust__return_to_you',
  'single_quiet_the_alarm', 'single_break_the_pull', 'single_restore_self_trust', 'single_return_to_you', 'bare_minimum'];
var V6_THREE = V6_PRODUCTS.slice(0, 3);

/** Daily counter totals since the cutoff. A total below its baseline means the counter was reset, so that step is unknown (null). */
function v6Counts_(ss, tab, base) {
  var sh = ss.getSheetByName(tab), out = {}; if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function(r) {
    var d = r[0] instanceof Date ? Utilities.formatDate(r[0], V5_REPORT_TZ, 'yyyy-MM-dd') : String(r[0]).replace(/^'/, ''), k = String(r[1]), n = Number(r[2]) || 0;
    if (d < V6_DAY || out[k] === null) return;
    if (d === V6_DAY) n -= base[k] || 0;
    out[k] = n < 0 ? null : (out[k] || 0) + n;
  });
  return out;
}

/** New visitors since the cutoff. A woman is new only if her visit was first seen, and her email first used, after it. */
function v6Report_(ss) {
  var cut = new Date(V6_CUT), T = v5ReportTime_, key = function(r) { return String(r.email || '').trim().toLowerCase(); };
  var allResp = v5ReportRows_(ss, V5_TABS.RESPONSES), allEv = v5ReportRows_(ss, V5_TABS.EVENTS), first = {}, testJ = {};
  var seen = function(j, d) { if (j && d && (!first[j] || d < first[j])) first[j] = d; };
  v5ReportRows_(ss, V5_TABS.JOURNEYS).forEach(function(o) { seen(String(o.journey_id || ''), T(o.first_seen_utc)); });
  allEv.forEach(function(e) { var j = String(e.journey_id || ''); seen(j, T(e.received_utc)); if (!v5ReportReal_(e)) testJ[j] = 1; });
  allResp.forEach(function(r) { var j = String(r.journey_id || ''); seen(j, T(r.received_utc)); if (!v5ReportReal_(r)) testJ[j] = 1; });

  // Finished: one per submission ID, then one per woman (her first), so a repeat go is not counted twice.
  var oldEmail = {}, ids = {}, women = {}, subs = {}, done = [], returning = [], repeats = 0, backJ = {};
  var real = allResp.filter(function(r) { var id = String(r.submission_id); if (!v5ReportReal_(r) || ids[id]) return false; ids[id] = 1; return !!T(r.received_utc); })
    .sort(function(a, b) { return T(a.received_utc) - T(b.received_utc); });
  real.forEach(function(r) { if (T(r.received_utc) < cut) oldEmail[key(r)] = 1; });
  real.forEach(function(r) {
    if (T(r.received_utc) < cut) return;
    var j = String(r.journey_id || '');
    if (oldEmail[key(r)] || first[j] < cut) { returning.push(r); backJ[j] = 1; return; }
    subs[String(r.submission_id)] = 1;
    if (women[key(r)]) { repeats++; women[key(r)].journeys[j] = 1; return; }
    women[key(r)] = {r: r, journeys: {}}; women[key(r)].journeys[j] = 1; done.push(r);
  });
  var newJ = function(j) { return j && first[j] >= cut && !testJ[j] && !backJ[j]; };
  var ids2 = {}, byJ = {};
  allEv.forEach(function(e) {
    var j = String(e.journey_id || ''), id = String(e.event_id);
    if (!newJ(j) || !v5ReportReal_(e) || ids2[id]) return;
    ids2[id] = 1; (byJ[j] = byJ[j] || []).push(e);
  });
  // One visitor per woman: a repeat visit in the same cohort is folded into her first one.
  var who = {}; Object.keys(women).forEach(function(k) { Object.keys(women[k].journeys).forEach(function(j) { who[j] = 'w_' + k; }); });
  var person = function(j) { return who[j] || j; };
  var count = function(test) { var s = {}; Object.keys(byJ).forEach(function(j) { if (byJ[j].some(test)) s[person(j)] = 1; }); return s; };
  var N = function(o) { return Object.keys(o).length; };
  var isEv = function(name, q) { return function(e) { return e.event_name === name && (!q || Number(e.question_number) === q); }; };
  var bad = function(e) { return e.event_name === 'result_render' && /^error=/.test(String(e.detail)); };
  // submit_success is written by the server for everyone, so on its own it is not a tracked visit.
  var tracked = count(function(e) { return e.event_name !== 'submit_success'; });
  var savedW = {}; done.forEach(function(r) { savedW['w_' + key(r)] = 1; });
  var started = count(function(e) { return e.event_name === 'quiz_start' || e.event_name === 'question_answer'; });
  Object.keys(savedW).forEach(function(w) { started[w] = 1; });
  var clicked = count(isEv('cta_click'));
  var linkedDone = Object.keys(savedW).filter(function(w) { return tracked[w]; }).length, unknown = done.length - linkedDone;

  // Orders: credited to V6 only when the buyer is one of these women and she finished before buying.
  var hashNew = {}, hashOld = {};
  done.forEach(function(r) { hashNew[v5Sha256_(key(r))] = r; });
  real.forEach(function(r) { var h = v5Sha256_(key(r)); if (!hashNew[h]) hashOld[h] = 1; });
  var O = {}, off = function(k) { return O[k] = O[k] || {v6: 0, other: 0, money: 0, refunds: 0}; };
  var bought = 0, revenue = 0, refunds = 0, buyerSub = {}, back = {n: 0, money: 0}, loose = {n: 0, money: 0}, sid = {};
  v5ReportRows_(ss, V5_TABS.SALES).forEach(function(s) {
    var d = T(s.received_utc), id = String(s.event_id); if (!d || d < cut || !v5ReportReal_(s) || sid[id]) return; sid[id] = 1;
    var amt = Number(s.amount) || 0, k = v5OfferKey_(s.product, s.amount) || String(s.product), h = String(s.email_sha256), r = hashNew[h], x = off(k);
    if (r && T(r.received_utc) <= d) {
      bought++; revenue += amt; x.v6++; x.money += amt; var su = String(r.submission_id); (buyerSub[su] = buyerSub[su] || []).push(s.product + ' £' + amt.toFixed(2));
      if (/refund/i.test(String(s.status))) { refunds += amt; x.refunds += amt; }
    } else { x.other++; var g = hashOld[h] ? back : loose; g.n++; g.money += amt; }
  });

  // Emails, checked against what each woman agreed to
  var mailBy = {}; v5ReportRows_(ss, V5_TABS.EMAIL).forEach(function(m) { mailBy[String(m.submission_id)] = String(m.status); });
  var yes = function(r) { return String(r.consent_marketing).toUpperCase() === 'TRUE'; };
  var m = {ml: 0, only: 0, fail: 0, wait: 0, wrong: 0}, wrongRec = 0;
  done.forEach(function(r) {
    var st = mailBy[String(r.submission_id)] || '';
    if (/^email0/.test(st)) { m.ml++; if (!yes(r)) m.wrong++; } else if (/^results_only/.test(st)) m.only++; else if (st === 'retry') m.fail++; else m.wait++;
    var ans = {}; for (var i = 1; i <= 8; i++) ans['q' + i] = Number(r['q' + i]);
    if (v5Recommend_(v5Score_(ans).qualifying).product !== String(r.recommended_product)) wrongRec++;
  });

  var P = 'font-size:14px;line-height:1.5;margin:0 0 6px;color:#374151;', G = P + 'color:#6b7280;', R = P + 'color:#b91c1c;';
  var line = function(x, s) { return '<div style="' + (s || P) + '">' + v5Esc_(x) + '</div>'; };
  var h3 = function(t) { return '<h3 style="font-family:Georgia,serif;font-weight:normal;margin:18px 0 6px;">' + v5Esc_(t) + '</h3>'; };
  var big = function(n, label) { return '<td style="padding:10px 14px;text-align:center;"><div style="font-size:28px;font-weight:700;">' + v5Esc_(n) +
    '</div><div style="font-size:13px;color:#6b7280;">' + v5Esc_(label) + '</div></td>'; };
  var plural = function(n, a, b) { return n + ' ' + (n === 1 ? a : b); }, gbp = function(x) { return '£' + x.toFixed(2); };
  var next = V6_CHECKPOINTS.filter(function(c) { return done.length < c; })[0];

  var h = '<div style="border:2px solid #111827;border-radius:10px;padding:14px;margin:12px 0 24px;">' +
    '<h2 style="font-family:Georgia,serif;font-weight:normal;margin:0 0 4px;">V6 Stage-Matched</h2>' +
    line('New visitors only, since ' + v5ReportFmt_(cut, 'd MMM') + ' at ' + v5ReportFmt_(cut, 'HH:mm') + '. Your tests are left out.') +
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:14px 0;background:#f6f5f1;border-radius:10px;"><tr>' +
    big(N(started), 'started') + big(done.length, 'finished') + big(N(clicked), 'clicked buy') + big(bought, 'bought') + big('£' + revenue.toFixed(0), 'revenue') + '</tr></table>' +
    line(next ? done.length + ' of ' + next + ' finished consultations needed before the ' + (next === 50 ? 'first' : 'second') + ' review.' : 'Both review points reached: ' + done.length + ' finished.') +
    (done.length ? line('£' + (100 * revenue / done.length).toFixed(0) + ' per 100 who finished. Refunds are not recorded automatically, so this is before any refunds' + (refunds ? ' except ' + gbp(refunds) + ' already marked' : '') + '.') : '') +
    (repeats ? line(plural(repeats, 'repeat go', 'repeat goes') + ' by the same woman not counted again.', G) : '') +
    (wrongRec ? line(plural(wrongRec, 'recommendation does', 'recommendations do') + ' not match her answers: needs checking.', R) : '');

  h += h3('Step by step (women who accepted cookies)');
  var step = function(name, label, q) { return line(N(count(isEv(name, q))) + ' × ' + label); };
  h += step('landing_view', 'Opened the consultation page') + step('quiz_view', 'Opened the questions');
  for (var q = 1; q <= 13; q++) h += line(N(count(isEv('question_view', q))) + ' × Saw question ' + q + ', ' + N(count(isEv('question_answer', q))) + ' answered it');
  h += step('contact_view', 'Reached the name and email screen') + line(linkedDone + ' × Gave her name and email') +
    line(N(count(function(e) { return e.event_name === 'result_render' && !bad(e); })) + ' × Saw her result') +
    line(N(count(bad)) + ' × Result failed to load', N(count(bad)) ? R : P) +
    step('reveal_view', 'Saw the “So what should I do?” button') + step('reveal_click', 'Tapped it') + step('recommendation_view', 'Saw her recommendation') +
    step('price_view', 'Saw a price') + step('purchase_button_view', 'Saw a buy button') + step('cta_click', 'Clicked a buy button') +
    (unknown ? line(plural(unknown, 'more woman', 'more women') + ' finished without accepting cookies, so her other steps are unknown.'.replace('her', unknown === 1 ? 'her' : 'their')) : '') +
    line('A missing step does not prove she left. Reaching the Stan checkout is not tracked.', G);

  var c = v6Counts_(ss, V5_TABS.STEPS, V6_STEP_BASE);
  h += h3('Everyone (counted without cookies)') + V5_REPORT_STEP_LABEL.map(function(s) { return line((c[s[0]] === null ? 'Unknown' : c[s[0]] || 0) + ' × ' + s[1]); }).join('') +
    line('Page visits, not separate women. Includes your own tests and returning visitors.', G);
  var en = v6Counts_(ss, V5_TABS.ENTRY, {}), ek = Object.keys(en).filter(function(k) { return en[k]; }).sort(function(a, b) { return en[b] - en[a]; });
  h += h3('Visits through your social links (counted without cookies)') + (ek.length ? ek.map(function(k) { return line(en[k] + ' × yourmindstory.co.uk/' + k); }).join('') : line('None yet.'));

  // All 14 products
  var evP = function(name, k) { return N(count(function(e) { return e.event_name === name && String(e.product) === k; })); }, quiet = [], rows = '';
  V6_PRODUCTS.concat(Object.keys(O).filter(function(k) { return V6_PRODUCTS.indexOf(k) === -1; })).forEach(function(k) {
    var rec = done.filter(function(r) { return String(r.recommended_product) === k; }).length, x = O[k] || {v6: 0, other: 0, money: 0, refunds: 0};
    var pv = evP('price_view', k), bv = evP('purchase_button_view', k), cl = evP('cta_click', k);
    var label = v5ReportProduct_(k);
    if (!(rec || pv || bv || cl || x.v6 || x.other)) { quiet.push(label); return; }
    rows += '<div style="' + P + '"><b>' + v5Esc_(label) + '</b><br>' + (V6_THREE.indexOf(k) === -1 || k === 'return_to_yourself' ? rec + ' recommended' + (k === 'return_to_yourself' ? ' the three-offer choice' : '') + ', ' : '') +
      pv + ' saw the price, ' + bv + ' saw the button, ' + cl + ' clicked, ' + x.v6 + ' bought (' + gbp(x.money) + ')' +
      (x.refunds ? ', ' + gbp(x.refunds) + ' refunded' : '') + (x.other ? '. Plus ' + plural(x.other, 'order', 'orders') + ' not from V6' : '') + '</div>';
  });
  var any = function(name) { return N(count(function(e) { return e.event_name === name && V6_THREE.indexOf(String(e.product)) !== -1; })); };
  h += h3('Each offer') + line('Three-offer choice: ' + any('price_view') + ' saw at least one price, ' + any('cta_click') + ' clicked at least one.') + (rows || '') +
    (quiet.length ? line('Nothing yet for: ' + quiet.join('; ') + '.', G) : '') + line('Saw and clicked only include women who accepted cookies.', G);

  if (back.n || loose.n || returning.length) h += h3('Not counted in V6') +
    (returning.length ? line(plural(returning.length, 'woman', 'women') + ' who had visited or finished before V6 finished again.') : '') +
    (back.n ? line(plural(back.n, 'order', 'orders') + ' from women who finished before V6: ' + gbp(back.money)) : '') +
    (loose.n ? line(plural(loose.n, 'order', 'orders') + ' with no matching consultation: ' + gbp(loose.money)) : '');

  h += h3('Results emails') + line(m.ml + ' sent her results email from MailerLite (opted in)') + line(m.only + ' sent just her result') +
    (m.wait ? line(m.wait + ' waiting to send (goes within a minute or two)') : '') + (m.fail ? line(m.fail + ' failed after retries: check the V5 Funnel Email Delivery Log', R) : '') +
    (m.wrong ? line(m.wrong + ' got the marketing version without opting in: needs checking.', R) : '');

  var left = {}, nLeft = 0;
  Object.keys(byJ).forEach(function(j) {
    var p = person(j), es = byJ[j], q = 0; if (savedW[p] || !started[p]) return; nLeft++;
    es.forEach(function(e) { if (/^question_(view|answer)$/.test(e.event_name)) q = Math.max(q, Number(e.question_number) || 0); });
    var k = es.some(isEv('contact_view')) ? 'Last seen at the name and email screen' : 'Last seen at question ' + (q || 1); left[k] = (left[k] || 0) + 1;
  });
  h += h3('Started but haven\'t finished: ' + nLeft) + (nLeft ? Object.keys(left).sort(function(a, b) { return left[b] - left[a]; }).map(function(k) { return line(left[k] + ' × ' + k); }).join('') : line('None yet.'));

  h += h3('Each woman who finished, and exactly what she clicked');
  done.slice().reverse().forEach(function(r) {
    var es = []; Object.keys(women[key(r)].journeys).forEach(function(j) { es = es.concat(byJ[j] || []); });
    var at = function(name, n) { var x = es.filter(isEv(name, n)).map(function(e) { return T(e.client_ts_utc) || T(e.received_utc); }).sort(function(a, b) { return a - b; })[0]; return x ? v5ReportFmt_(x, 'HH:mm') : '?'; };
    var qs = []; for (var n = 1; n <= 13; n++) if (es.some(isEv('question_view', n)) || es.some(isEv('question_answer', n))) qs.push('Q' + n + ' ' + at('question_view', n) + ', ' + at('question_answer', n));
    h += v5ReportCard_(r, es.some(function(e) { return e.event_name !== 'submit_success'; }) ? es : null, mailBy[String(r.submission_id)], buyerSub[String(r.submission_id)], clicked['w_' + key(r)],
      qs.length ? '<div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Questions (seen, answered): ' + qs.join(' · ') + '</div>' : '');
  });
  if (!done.length) h += line('Nobody new has finished yet.');
  h += '</div>';
  return {html: h, subs: subs, started: N(started), finished: done.length, clicked: N(clicked), bought: bought, revenue: revenue};
}

function v5BuildReport_() {
  var props = PropertiesService.getScriptProperties();
  var from = new Date(props.getProperty('V5_REPORT_FROM') || V5_REPORT_FROM_DEFAULT), now = new Date();
  var ss = v5Book_();
  var since = function(rows, k) { return rows.filter(function(o) { var d = v5ReportTime_(o[k]); return d && d >= from && v5ReportReal_(o); }); };
  var resp = since(v5ReportRows_(ss, V5_TABS.RESPONSES), 'received_utc');
  var allResp = v5ReportRows_(ss, V5_TABS.RESPONSES), testJ = {};
  allResp.forEach(function(r) { if (!v5ReportReal_(r)) testJ[String(r.journey_id)] = 1; });   // a test submission marks its whole visit as test
  var ev = since(v5ReportRows_(ss, V5_TABS.EVENTS), 'received_utc').filter(function(e) { return !testJ[String(e.journey_id)]; });
  var sales = v5ReportRows_(ss, V5_TABS.SALES).filter(function(o) { var d = v5ReportTime_(o.received_utc); return d && d >= from && v5ReportReal_(o); });
  var mail = since(v5ReportRows_(ss, V5_TABS.EMAIL), 'received_utc');
  var v6; try { v6 = v6Report_(ss); }   // a fault here never stops the rest of the report
  catch (e) { v5Fail_('report', 'v6', String(e).slice(0, 140)); v6 = {html: '<p style="color:#b91c1c;">The V6 section could not be built this time.</p>', subs: {}, started: '?', finished: '?', clicked: '?', bought: '?', revenue: 0}; }

  var byJ = {}; ev.forEach(function(e) { var j = String(e.journey_id || ''); if (j) (byJ[j] = byJ[j] || []).push(e); });
  var has = function(j, name) { return (byJ[j] || []).some(function(e) { return e.event_name === name; }); };
  var finishedJ = {}; resp.forEach(function(r) { finishedJ[String(r.journey_id)] = 1; });

  var landed = Object.keys(byJ).filter(function(j) { return has(j, 'landing_view') || has(j, 'quiz_view'); }).length;
  var startedSet = {}; Object.keys(byJ).forEach(function(j) { if (has(j, 'quiz_start') || has(j, 'question_answer')) startedSet[j] = 1; });
  Object.keys(finishedJ).forEach(function(j) { startedSet[j] = 1; });
  var started = Object.keys(startedSet).length, finished = resp.length;

  // Buy clicks
  var clicks = ev.filter(function(e) { return e.event_name === 'cta_click'; });
  var clickedJ = {}; clicks.forEach(function(e) { clickedJ[String(e.journey_id)] = 1; });
  var clickCounts = {}; clicks.forEach(function(e) {
    var k = (v5ReportProduct_(e.product) || 'unknown') + ' (' + (V5_REPORT_PLACE[e.cta_placement] || e.cta_placement || 'button') + ')';
    clickCounts[k] = (clickCounts[k] || 0) + 1; });

  // Purchases: Stan orders since the switch, matched to a V5 respondent by hashed email
  var hashToSub = {}; resp.forEach(function(r) { hashToSub[v5Sha256_(String(r.email || '').toLowerCase())] = r.submission_id; });
  var boughtSub = {}, bought = 0, revenue = 0, other = 0, otherRev = 0;
  sales.forEach(function(s) {
    var amt = Number(s.amount) || 0, sub = hashToSub[String(s.email_sha256)];
    if (sub) { bought++; revenue += amt; (boughtSub[sub] = boughtSub[sub] || []).push(s.product + ' £' + amt.toFixed(2)); }
    else { other++; otherRev += amt; }
  });

  // Each offer: women who saw its price, clicked it, and Stan orders for it
  var offers = {}, offer = function(k) { return offers[k] = offers[k] || {saw: {}, clicked: {}, orders: 0, money: 0}; };
  ev.forEach(function(e) {
    if (e.event_name === 'price_view' && e.product) offer(e.product).saw[e.journey_id] = 1;
    if (e.event_name === 'cta_click' && e.product) offer(e.product).clicked[e.journey_id] = 1;
  });
  sales.forEach(function(s) { var x = offer(v5OfferKey_(s.product, s.amount) || String(s.product)); x.orders++; x.money += Number(s.amount) || 0; });
  var offerLines = Object.keys(offers).sort(function(a, b) { return offers[b].money - offers[a].money || Object.keys(offers[b].saw).length - Object.keys(offers[a].saw).length; })
    .map(function(k) { var x = offers[k]; return v5ReportProduct_(k) + ': ' + Object.keys(x.saw).length + ' saw the price, ' + Object.keys(x.clicked).length + ' clicked, ' + x.orders + ' bought (£' + x.money.toFixed(2) + ')'; });

  // Results emails
  var mailBySub = {}; mail.forEach(function(m) { mailBySub[String(m.submission_id)] = String(m.status); });
  var mlSent = mail.filter(function(m) { return /^email0/.test(m.status); }).length;
  var onlySent = mail.filter(function(m) { return /^results_only/.test(m.status); }).length;
  var failed = mail.filter(function(m) { return m.status === 'retry'; }).length;
  var waiting = resp.filter(function(r) { return !mailBySub[String(r.submission_id)]; }).length;

  // Where people stopped (cookie-accepted visitors only: their steps are recorded)
  var left = {}, notFinished = 0;
  Object.keys(startedSet).forEach(function(j) {
    if (finishedJ[j]) return; notFinished++;
    var es = byJ[j] || [], k;
    if (es.some(function(e) { return e.event_name === 'contact_view'; })) k = 'Left at the name and email screen';
    else { var q = 0; es.forEach(function(e) { if (/^question_(view|answer)$/.test(e.event_name)) q = Math.max(q, Number(e.question_number) || 0); });
      k = q ? 'Left at question ' + q : 'Left before question 1'; }
    left[k] = (left[k] || 0) + 1;
  });

  var pct = function(a, b) { return b ? (100 * a / b).toFixed(1) + '%' : '0.0%'; };
  var per100 = finished ? (100 * revenue / finished) : 0;
  var subject = 'V6 consultation: ' + v6.finished + ' finished, ' + v6.clicked + ' clicked buy, ' + v6.bought + ' bought';

  var S = 'font-family:Arial,sans-serif;color:#111827;max-width:640px;';
  var P = 'font-size:14px;line-height:1.5;margin:0 0 6px;color:#374151;';
  var big = function(n, label) { return '<td style="padding:10px 14px;text-align:center;"><div style="font-size:28px;font-weight:700;">' + v5Esc_(n) +
    '</div><div style="font-size:13px;color:#6b7280;">' + v5Esc_(label) + '</div></td>'; };
  var h3 = function(t) { return '<h3 style="font-family:Georgia,serif;font-weight:normal;margin:18px 0 6px;">' + v5Esc_(t) + '</h3>'; };
  var list = function(obj) { var ks = Object.keys(obj).sort(function(a, b) { return obj[b] - obj[a]; });
    return ks.length ? ks.map(function(k) { return '<div style="' + P + '">' + obj[k] + ' × ' + v5Esc_(k) + '</div>'; }).join('') : '<div style="' + P + '">None yet.</div>'; };

  var h = '<div style="' + S + '"><div style="font-weight:700;letter-spacing:3px;font-size:13px;">YOUR MIND STORY</div>' + v6.html +
    '<h2 style="font-family:Georgia,serif;font-weight:normal;margin:6px 0 4px;">V5 consultation report</h2>' +
    '<p style="' + P + '">Everything since 8 December, for comparison. Mixes older versions and includes the V6 women.</p>' +
    '<p style="' + P + '">Since the switch on ' + v5ReportFmt_(from, 'd MMM') + ' at ' + v5ReportFmt_(from, 'HH:mm') +
    '. Real people only (your tests are left out). Report time: ' + v5ReportFmt_(now) + '.</p>' +
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:14px 0;background:#f6f5f1;border-radius:10px;"><tr>' +
    big(started, 'started') + big(finished, 'finished') + big(Object.keys(clickedJ).length, 'clicked buy') + big(bought, 'bought') +
    big('£' + revenue.toFixed(0), 'revenue') + '</tr></table>' +
    '<p style="' + P + '">In plain English: ' + landed + (landed === 1 ? ' person' : ' people') + ' opened the consultation, ' + started + ' started it and ' + finished +
    ' finished. ' + Object.keys(clickedJ).length + ' clicked a buy button and ' + bought + ' bought.</p>' +
    '<p style="' + P + '">September benchmark: about 1 in 80 women who finish buys (1.24%), and £76 for every 100 who finish. V5 so far: ' +
    pct(bought, finished) + ' bought, £' + per100.toFixed(0) + ' per 100 who finished.</p>' +
    '<p style="' + P + 'color:#6b7280;">Opened and step-by-step numbers only include people who accepted cookies. Everyone who finishes is counted, whatever they chose.</p>' +
    h3('Results emails') +
    '<div style="' + P + '">' + mlSent + ' sent her results email from MailerLite (opted in)</div>' +
    '<div style="' + P + '">' + onlySent + ' sent just her result (results only, purchaser or already emailed)</div>' +
    (failed ? '<div style="' + P + 'color:#b91c1c;">' + failed + ' failed after retries: check the V5 Funnel Email Delivery Log</div>' : '') +
    (waiting ? '<div style="' + P + '">' + waiting + ' waiting to send (goes within a minute or two)</div>' : '') +
    (other ? '<div style="' + P + '">Other Stan orders since the switch (not matched to a V5 consultation): ' + other + ', £' + otherRev.toFixed(2) + '</div>' : '') +
    h3('Visits through your social links (counted without cookies)') + list(v5ReportEntries_(ss, from)) +
    h3('Where everyone got to (counted without cookies)') + v5ReportSteps_(ss, from, P) +
    h3('Each offer') + (offerLines.length ? offerLines.map(function(x) { return '<div style="' + P + '">' + v5Esc_(x) + '</div>'; }).join('') : '<div style="' + P + '">None yet.</div>') +
    '<div style="' + P + 'color:#6b7280;">Saw and clicked only include people who accepted cookies. Price views started on 17 December, so earlier clicks have none. Bought includes every Stan order.</div>' +
    h3('What they clicked to buy') + list(clickCounts) +
    h3('Started but didn\'t finish: ' + notFinished) + list(left) +
    h3('Each woman who finished, and exactly what she clicked');

  // Women in the V6 section above are shown there, once, with their full timeline.
  var older = resp.filter(function(r) { return !v6.subs[String(r.submission_id)]; });
  if (older.length < resp.length) h += '<div style="' + P + '">' + (resp.length - older.length) + ' since the V6 start ' + (resp.length - older.length === 1 ? 'is' : 'are') + ' in the V6 section at the top.</div>';
  older.sort(function(a, b) { return v5ReportTime_(b.received_utc) - v5ReportTime_(a.received_utc); }).forEach(function(r) {
    h += v5ReportCard_(r, byJ[String(r.journey_id)], mailBySub[String(r.submission_id)], boughtSub[String(r.submission_id)], clickedJ[String(r.journey_id)]);
  });
  if (!resp.length) h += '<div style="' + P + '">Nobody has finished yet.</div>';
  h += '</div>';
  var text = 'V6 since ' + v5ReportFmt_(new Date(V6_CUT)) + ': ' + v6.started + ' started, ' + v6.finished + ' finished, ' + v6.clicked + ' clicked buy, ' + v6.bought + ' bought, £' + v6.revenue.toFixed(2) + '.\nSince ' + v5ReportFmt_(from) + ': ' + started + ' started, ' + finished + ' finished, ' + Object.keys(clickedJ).length +
    ' clicked buy, ' + bought + ' bought, £' + revenue.toFixed(2) + '.';
  return {subject: subject, html: h, text: text};
}

/** Time-driven, every 2 hours. */
function v5SendReport() {
  var r = v5BuildReport_();
  MailApp.sendEmail({to: 'yourmindstory.co.uk@gmail.com', subject: r.subject, htmlBody: r.html, body: r.text, name: 'YMS system'});
  return r.subject;
}

/** Owner runs once: installs the 2-hourly trigger (safe to re-run) and sends the first report now. */
function v5ReportInstall() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'v5SendReport') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('v5SendReport').timeBased().everyHours(2).create();
  return v5SendReport();
}

function v5ReportEntries_(ss, from, tab) {
  var out = {}, sh = ss.getSheetByName(tab || V5_TABS.ENTRY); if (!sh) return out; var n = sh.getLastRow() - 1, start = Utilities.formatDate(from, V5_REPORT_TZ, 'yyyy-MM-dd');
  if (n < 1) return out;
  sh.getRange(2, 1, n, 3).getValues().forEach(function(r) {
    var d = r[0] instanceof Date ? Utilities.formatDate(r[0], V5_REPORT_TZ, 'yyyy-MM-dd') : String(r[0]);
    if (d >= start) { var k = tab ? String(r[1]) : 'yourmindstory.co.uk/' + r[1]; out[k] = (out[k] || 0) + (Number(r[2]) || 0); }
  });
  return out;
}

var V5_REPORT_STEP_LABEL = [['landing', 'Opened the consultation page'], ['questions_page', 'Opened the questions'], ['q1', 'Saw question 1'], ['started', 'Answered question 1'],
  ['q2', 'Reached question 2'], ['q3', 'Reached question 3'], ['q4', 'Reached question 4'], ['q5', 'Reached question 5'], ['q6', 'Reached question 6'],
  ['q7', 'Reached question 7'], ['q8', 'Reached question 8'], ['q9', 'Reached question 9'], ['q10', 'Reached question 10'], ['q11', 'Reached question 11'],
  ['q12', 'Reached question 12'], ['q13', 'Reached question 13'], ['contact_screen', 'Reached the name and email screen'],
  ['result_seen', 'Saw her result'], ['buy_click', 'Clicked a buy button']];
function v5ReportSteps_(ss, from, P) {
  var c = v5ReportEntries_(ss, from, V5_TABS.STEPS);
  if (!Object.keys(c).length) return '<div style="' + P + '">None yet.</div>';
  return V5_REPORT_STEP_LABEL.map(function(s) { return '<div style="' + P + '">' + (c[s[0]] || 0) + ' × ' + v5Esc_(s[1]) + '</div>'; }).join('') +
    '<div style="' + P + 'color:#6b7280;">Totals for each step, counted once per page visit. Includes your own tests.</div>';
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

function v5AdminPushAshleyNurture() {
  PropertiesService.getScriptProperties().setProperty('V5_NURTURE_PUSH', '206284038535645025|ashley|4ab7def');
  v5AdminPushNurture();
}


function v5AdminPushBaileyNurture() {
  PropertiesService.getScriptProperties().setProperty('V5_NURTURE_PUSH', '206286023345309108|bailey|e426644');
  v5AdminPushNurture();
}

function v5AdminPushHesitantBaileyNurture() {
  PropertiesService.getScriptProperties().setProperty('V5_NURTURE_PUSH', '206287873165494027|hesitant_bailey|526c005');
  v5AdminPushNurture();
}

function v5AdminPushCharlieNurture() {
  PropertiesService.getScriptProperties().setProperty('V5_NURTURE_PUSH', '206289464109041490|charlie|3fd7444');
  v5AdminPushNurture();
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
/** Owner test: one +tagged inbox per offer, so every welcome email can be read exactly as a buyer receives it. */
function v5PpTestWelcome() {
  var out = [['q37','Quiet the Alarm',37],['b37','Break the Pull',37],['s37','Restore Self-Trust',37],['y37','Return to You',37],['qb74','Quiet the Alarm \u2192 Break the Pull',74],
    ['r87','Return to Yourself: Self-Guided Hypnotherapy Sessions',87],['r117','Return to Yourself with Group Sessions',117],['r497','Return to Yourself with One-to-One Sessions',497]].map(function(x) {
    return x[0] + ' ' + v5PpEnrol_({email: 'yourmindstory.co.uk+v5w' + x[0] + '@gmail.com', product: x[1], amount: x[2], name: 'Test'}, new Date());
  });
  Logger.log(out.join(' | ')); return out;
}
function v5PpTestBm() { PropertiesService.getScriptProperties().setProperty('V5_PP_TEST', 'yourmindstory.co.uk+ppbm@gmail.com|The Bare Minimum|4.99'); return v5PpTest(); }
