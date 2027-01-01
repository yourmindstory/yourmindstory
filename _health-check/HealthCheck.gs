/**
 * Your Mind Story | Bare Minimum campaign tracking and dashboard feed (New Year 2027).
 * A SEPARATE Apps Script project in the Your Mind Story Google account. The live consultation backend is never touched.
 *
 * What it does
 *   doPost            counts steps from /relationship-health-check/, its PDF links, and optional sign-ups
 *   hcPrepare         run once just before launch: gives each eligible contact an opaque code and a random A or B
 *   hcHourly          refreshes MailerLite numbers, clicks and verified Stan orders in the dashboard
 *
 * Answers are kept only as nameless totals (hcTally_, asked for by Onye on 1 Jan 2027).
 * What it never does: link an answer to a person; receive typed commitment wording; send an email; change the purchase
 * sync, nurture or post-purchase automations; treat a checkout click as a sale.
 *
 * Writes to: the dashboard (HC_DASHBOARD_ID, tabs starting "Data ") and a private code list it creates itself (HC_PRIVATE_ID).
 * Reads only: "V5 Funnel Sales Events" in the existing tracking workbook (HC_SALES_ID).
 *
 * Script properties (Onye types ML_API_KEY in herself; it is never in code):
 *   ML_API_KEY, HC_DASHBOARD_ID, HC_SALES_ID, HC_ENV ('production' at launch; anything else = test mode),
 *   HC_CAMPAIGNS {"a":"id","b":"id","2a":"id","2b":"id","3":"id"}, HC_ELIGIBLE (MailerLite segment id)
 *   HC_PRIVATE_ID and HC_LAUNCH are filled in by the script.
 */
var HC = {
  ML: 'https://connect.mailerlite.com/api/', MASTER: '205756095795299684', SUPPRESS: '206557116139308133', SALES_TAB: 'V5 Funnel Sales Events',
  EVENTS: ['viewed', 'started', 'completed', 'result_shown', 'commitment_created', 'commitment_copied', 'wallpaper_saved', 'pdf_saved', 'book_click_results',
    'share_web', 'book_click_pdf', 'share_click_pdf', 'share_done_pdf'],
  NO_VISIT: {book_click_pdf: 1, share_click_pdf: 1, share_done_pdf: 1},            // opened from a saved PDF: no visit id, each tap counted
  OWNER: /^(yourmindstory\.co\.uk|yourmindstorycouk|kacijv)(\+[a-z0-9._-]+)?@(gmail|googlemail)\.com$/i,
  EMAILS: ['a', 'b', '2a', '2b', '3'],
  LINKS: /utm_content=((?:launch_a|launch_b|email_2a|email_2b|email_3)_(?:check|book))/,
  CREDIT_DAYS: 7, MAX_DAY: 5000,
  TABS: {
    EVENTS: ['Data events', ['time_utc', 'event', 'channel', 'source', 'variant', 'known_recipient', 'env']],
    EMAIL: ['Data email', ['time_utc', 'hours_since_launch', 'email', 'recipients', 'delivered', 'opened', 'clicked', 'check_clicks', 'book_clicks', 'unsubscribed', 'hard_bounced', 'soft_bounced', 'spam', 'sent_at_utc']],
    SALES: ['Data sales', ['sale_time_utc', 'amount_gbp', 'campaign_recipient', 'variant', 'source', 'source_time_utc', 'completed_check_first', 'saved_pdf_first', 'order_ref']],
    SUBS: ['Data subscribers', ['time_utc', 'source', 'channel', 'outcome', 'env']],
    STATUS: ['Data status', ['check', 'value', 'updated_utc']]
  },
  PRIVATE: {
    CODES: ['Codes', ['code', 'ml_id', 'email_sha256', 'variant', 'written']],
    SEEN: ['Seen', ['key', 'time_utc']],
    TOUCH: ['Touches', ['email_sha256', 'time_utc', 'touch', 'click_id']],
    TODO: ['To do', ['code', 'field_date', 'tries', 'done']]
  }
};

/* ------------------------------------------------------------ web requests */
function doGet() { return hcJson_({ok: true, service: 'yms-health-check', env: hcEnv_()}); }

function doPost(e) {
  var b; try { b = JSON.parse(e.postData.contents); } catch (x) { return hcJson_({ok: false, error: 'bad_json'}); }
  try {
    if (b.action === 'step') return hcJson_(hcStep_(b));
    if (b.action === 'tally') return hcJson_(hcTally_(b));
    if (b.action === 'subscribe') return hcJson_(hcSubscribe_(b));
    return hcJson_({ok: false, error: 'unknown_action'});
  } catch (x) { return hcJson_({ok: false, error: x.code || 'server_error'}); }
}

function hcStep_(b) {
  var ev = String(b.event || ''), sid = String(b.sid || ''), h = String(b.h || ''), src = hcSrc_(b.src), now = new Date().toISOString();
  if (HC.EVENTS.indexOf(ev) === -1) return {ok: false, error: 'unknown_event'};
  if (!HC.NO_VISIT[ev] && !/^[a-f0-9]{24}$/.test(sid)) return {ok: false, error: 'bad_visit'};
  if (!hcAllow_('step')) return {ok: false, error: 'limit'};
  var person = /^[a-f0-9]{32}$/.test(h) ? hcCode_(h) : null;
  if (HC.NO_VISIT[ev]) src = 'pdf';
  // A recipient counts once per step however many times she comes back. Everyone else counts once per visit.
  var key = HC.NO_VISIT[ev] ? null : ev + '|' + (person ? 'p' + h : 's' + sid);
  var fresh = hcLock_(function () {
    if (key) { if (hcFind_(hcPriv_('SEEN'), 1, key)) return false; hcAdd_(hcPriv_('SEEN'), [key, now]); }
    hcAdd_(hcTab_('EVENTS'), [now, ev, person && /^(launch_|email_)/.test(src) ? 'email' : hcChannel_(src), src, person ? person.variant : '', person ? 'yes' : 'no', hcEnv_()]);
    if (person && (ev === 'book_click_results' || ev === 'completed' || ev === 'pdf_saved')) hcAdd_(hcPriv_('TOUCH'), [person.hash, now, ev, '']);
    if (person && ev === 'completed') hcAdd_(hcPriv_('TODO'), [h, now.slice(0, 10), 0, '']);
    return true;
  });
  if (fresh && person && ev === 'completed') { try { hcCompletions_(); } catch (x) {} }   // hourly job retries anything left
  return {ok: true, duplicate: !fresh};
}

/** Tells MailerLite who finished, so Day 3 and Day 5 go to the right women. Only a date is sent: never an answer. */
function hcCompletions_() {
  var sh = hcPriv_('TODO'), rows = hcRows_(sh), n = 0;
  rows.forEach(function (r, i) {
    if (r[3] || Number(r[2]) >= 20) return;
    var p = hcCode_(String(r[0])); if (!p) return;
    try { hcMl_('put', 'subscribers/' + p.ml_id, {fields: {yms_hc_completed: hcDay_(r[1])}}); sh.getRange(i + 2, 4).setValue('yes'); n++; }
    catch (x) { sh.getRange(i + 2, 3).setValue(Number(r[2]) + 1); }
  });
  return n;
}

/** Optional sign-up after the results. Needs the ticked box. Never re-adds a do-not-contact, bounced or complained contact. */
function hcSubscribe_(b) {
  var email = String(b.email || '').trim().toLowerCase(), src = hcSrc_(b.src), now = new Date();
  if (b.website) return {ok: true};                                                  // hidden field filled in: a robot
  if (b.consent !== true || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) return {ok: false, error: 'invalid'};
  if (!hcAllow_('subscribe', 300)) return {ok: false, error: 'limit'};
  if (hcEnv_() !== 'production' && !HC.OWNER.test(email)) return {ok: false, error: 'test_mode'};
  var sub = (hcMl_('get', 'subscribers/' + encodeURIComponent(email), null, true) || {}).data, outcome = 'new';
  if (sub) {
    var blocked = (sub.groups || []).some(function (g) { return String(g.id) === HC.SUPPRESS; });
    if (blocked || sub.status === 'bounced' || sub.status === 'junk') outcome = 'not_added';
    else outcome = sub.status === 'active' ? 'already_subscribed' : 'rejoined';
  }
  if (outcome === 'new' || outcome === 'rejoined') {
    var body = {email: email, groups: [HC.MASTER], fields: {yms_consent_marketing: 'yes', yms_consent_version: 'health-check-v1', yms_consent_date: now.toISOString().slice(0, 10), yms_source: 'health_check_' + src}};
    if (outcome === 'new') body.status = 'active'; else body.resubscribe = true;      // a fresh, explicit opt-in made after she unsubscribed
    hcMl_('post', 'subscribers', body);
  }
  hcLock_(function () { hcAdd_(hcTab_('SUBS'), [now.toISOString(), src, hcChannel_(src), outcome, hcEnv_()]); });
  return {ok: true};                                                                  // same answer every time: never reveals who is on the list
}

/* ---------------------------------------------------- what women answer (owner, 1 Jan 2027, evening) */
/** Totals only. No name, code, visit id or time arrives or is kept, so a total can't be traced back to anyone. Typed commitments are counted, never sent. */
var HT = {TAB: 'What women said', Q0: 7, C0: 21, K0: 33,
  Q: [['Consistency', 'Can you generally predict how this person will treat you?'], ['Consistency', 'Does their effort remain consistent after periods of closeness?'], ['Emotional presence', 'Can you have difficult conversations without them shutting down or withdrawing?'],
    ['Emotional presence', 'When you\u2019re upset, do you feel emotionally supported?'], ['Emotional safety', 'Can you express how you feel without worrying about their reaction?'], ['Emotional safety', 'Can you be fully yourself without having to manage how much you say, feel or need?'],
    ['Repair', 'When something hurts you, is it acknowledged and addressed?'], ['Repair', 'After a disagreement, do you both make an effort to restore the connection?'], ['Reliability', 'Do their words and actions match?'], ['Reliability', 'Do you generally know where you stand without having to ask or guess?']],
  O: ['Almost always', 'Most of the time', 'Sometimes', 'Rarely', 'Almost never', 'Don\u2019t know / n/a'],
  C: ['I\u2019ve lost sleep', 'I spend too much time overthinking', 'I\u2019ve struggled to concentrate', 'I\u2019ve questioned my own worth', 'I\u2019ve stopped expressing what I need', 'I\u2019ve felt emotionally exhausted', 'I\u2019ve neglected things that matter to me', 'None of these', 'Skipped this question'],
  K: ['Stop dismissing what I feel', 'Stop questioning whether my needs are reasonable', 'Make my wellbeing part of my relationship decisions', 'Pay attention to what someone consistently does', 'Make time for the things that matter to me', 'Wrote her own']};
function hcTally_(b) {
  var A = b.a, C = b.c, K = b.k, int = function (v, m) { return typeof v === 'number' && v % 1 === 0 && v >= 0 && v <= m; };
  var full = Array.isArray(A) && A.length === 10 && A.every(function (v) { return int(v, 5); }) && Array.isArray(C) && C.length <= 7 && C.every(function (v, i) { return int(v, 7) && C.indexOf(v) === i; });
  if (!full && !int(K, 5)) return {ok: false, error: 'invalid'};
  if (!hcAllow_('tally')) return {ok: false, error: 'limit'};
  hcLock_(function () {
    var sh = hcSaid_(), add = function (r, c) { var x = sh.getRange(r, c); x.setValue((Number(x.getValue()) || 0) + 1); };
    if (full) {
      add(3, 2);
      var R = sh.getRange(HT.Q0, 3, 10, 6), v = R.getValues(); A.forEach(function (o, q) { v[q][o] = (Number(v[q][o]) || 0) + 1; }); R.setValues(v);
      (C.length ? C : [8]).forEach(function (o) { add(HT.C0 + o, 3); });
    } else add(HT.K0 + K, 3);
  });
  return {ok: true};
}
function hcSaid_() { return SpreadsheetApp.openById(hcProps_().getProperty('HC_DASHBOARD_ID')).getSheetByName(HT.TAB) || hcSaidSetup(); }
/** Builds (or resets to zero) the "What women said" tab. */
function hcSaidSetup() {
  var ss = SpreadsheetApp.openById(hcProps_().getProperty('HC_DASHBOARD_ID')), sh = ss.getSheetByName(HT.TAB); if (sh) sh.clear(); else sh = ss.insertSheet(HT.TAB, 1);
  var put = function (r, rows) { sh.getRange(r, 1, rows.length, rows[0].length).setValues(rows); }, head = function (r, n) { sh.getRange(r, 1, 1, n).setBackground('#111827').setFontColor('#ffffff').setFontWeight('bold').setWrap(true); };
  put(1, [['What women said']]); put(2, [['Totals from everyone who finishes the health check. No names. Counting began 1 January 2027, evening.']]);
  put(3, [['Health checks counted', 0]]); sh.getRange(3, 1, 1, 2).setBackground('#dce4d8').setFontWeight('bold');
  put(5, [['How often is it there?']]); put(6, [['Non-negotiable', 'Question'].concat(HT.O, ['Rarely or almost never'])]); head(6, 9);
  put(HT.Q0, HT.Q.map(function (q, i) { var r = HT.Q0 + i; return [q[0], q[1], 0, 0, 0, 0, 0, 0, '=IFERROR((F' + r + '+G' + r + ')/SUM(C' + r + ':G' + r + '),0)']; }));
  put(19, [['What has this been costing her?']]); put(20, [['Cost', '', 'Women', 'Share']]); head(20, 4);
  put(HT.C0, HT.C.map(function (t, i) { return [t, '', 0, '=IFERROR(C' + (HT.C0 + i) + '/$B$3,0)']; }));
  put(31, [['The commitment she chose']]); put(32, [['Commitment', '', 'Women', 'Share']]); head(32, 4);
  put(HT.K0, HT.K.map(function (t, i) { return [t, '', 0, '=IFERROR(C' + (HT.K0 + i) + '/SUM($C$' + HT.K0 + ':$C$' + (HT.K0 + 5) + '),0)']; }));
  sh.getRange(1, 1).setFontSize(18).setFontWeight('bold'); [5, 19, 31].forEach(function (r) { sh.getRange(r, 1).setFontSize(13).setFontWeight('bold'); });
  sh.getRange('I7:I16').setNumberFormat('0%'); sh.getRange('D21:D29').setNumberFormat('0%'); sh.getRange('D33:D38').setNumberFormat('0%');
  sh.setColumnWidth(1, 300); sh.setColumnWidth(2, 420); sh.getRange('B7:B16').setWrap(true);
  return sh;
}

/* ------------------------------------------------------------- before launch */
/** Creates the private list and the dashboard tabs, and the hourly refresh. Safe to run again. */
function hcSetup() {
  var p = hcProps_();
  if (!p.getProperty('HC_PRIVATE_ID')) p.setProperty('HC_PRIVATE_ID', SpreadsheetApp.create('PRIVATE - Health Check codes (do not share or edit)').getId());
  Object.keys(HC.TABS).forEach(function (k) { hcTab_(k); });
  Object.keys(HC.PRIVATE).forEach(function (k) { hcPriv_(k); });
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'hcHourly'; })) ScriptApp.newTrigger('hcHourly').timeBased().everyHours(1).create();
  hcHourly();
  return 'ready';
}

/** Gives every eligible contact a code and a random half. Run again if Google stops it: it carries on where it left off. */
function hcPrepare() {
  var p = hcProps_(), seg = p.getProperty('HC_ELIGIBLE'), have = {}, list = [], cursor = '', sh = hcPriv_('CODES'), t0 = Date.now();
  hcRows_(sh).forEach(function (r) { have[String(r[1])] = 1; });
  do {
    var res = hcMl_('get', 'segments/' + seg + '/subscribers?limit=100&filter[status]=active' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
    (res.data || []).forEach(function (s) { if (!have[String(s.id)]) { have[String(s.id)] = 1; list.push({id: String(s.id), email: String(s.email).toLowerCase()}); } });
    cursor = res.meta && res.meta.next_cursor || '';
  } while (cursor);
  if (hcEnv_() !== 'production') list = list.filter(function (x) { return HC.OWNER.test(x.email); });
  var rows = hcSplit_(list, Math.random).map(function (x) { return [hcNewCode_(), x.id, hcHash_(x.email), x.variant, '']; });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  return hcWriteCodes_(t0);
}

/** Random order, then pairs: one of each pair gets A, the other B. Halves never differ by more than one. */
function hcSplit_(list, rnd) {
  var a = list.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
  for (var k = 0; k < a.length; k += 2) { var first = rnd() < 0.5 ? 'A' : 'B'; a[k].variant = first; if (a[k + 1]) a[k + 1].variant = first === 'A' ? 'B' : 'A'; }
  return a;
}

function hcWriteCodes_(t0) {
  var sh = hcPriv_('CODES'), rows = hcRows_(sh), todo = [];
  rows.forEach(function (r, i) { if (!r[4]) todo.push({row: i + 2, r: r}); });
  for (var i = 0; i < todo.length; i += 50) {
    if (Date.now() - t0 > 270000) return 'Run hcPrepare again: ' + (todo.length - i) + ' left';
    var part = todo.slice(i, i + 50);
    var res = hcMl_('post', 'batch', {requests: part.map(function (x) { return {method: 'PUT', path: 'api/subscribers/' + x.r[1], body: {fields: {yms_hc_rid: String(x.r[0]), yms_hc_variant: String(x.r[3])}}}; })});
    (res.responses || []).forEach(function (o, k) { if (o.code >= 200 && o.code < 300) sh.getRange(part[k].row, 5).setValue('yes'); });
    Utilities.sleep(600);
  }
  CacheService.getScriptCache().remove('codes');
  var c = {A: 0, B: 0, left: 0}; hcRows_(sh).forEach(function (r) { if (r[4]) c[r[3]]++; else c.left++; });
  return 'A ' + c.A + ', B ' + c.B + ', not written ' + c.left;
}

/** Live test with the owner's own addresses: points the feed at the two owner-only test campaigns. Test mode only. */
function hcTestFeed() {
  if (hcEnv_() === 'production') throw new Error('already live');
  hcProps_().setProperty('HC_CAMPAIGNS', JSON.stringify({a: '208479664073606148', b: '208479665542661425'}));
  console.log(JSON.stringify(hcHourly()));
}

/** Launch day, after the owner's yes: clears every test record, switches to production and prepares the real audience. Run again if it says "left". */
function hcGoLive() {
  var p = hcProps_();
  if (hcEnv_() !== 'production') {
    hcRows_(hcPriv_('CODES')).forEach(function (r) { hcMl_('put', 'subscribers/' + r[1], {fields: {yms_hc_completed: null}}); });
    ['EVENTS', 'EMAIL', 'SALES', 'SUBS'].forEach(function (k) { hcWipe_(hcTab_(k)); });
    ['SEEN', 'TOUCH', 'TODO'].forEach(function (k) { hcWipe_(hcPriv_(k)); });
    p.deleteProperty('HC_LAUNCH');
    p.setProperty('HC_CAMPAIGNS', JSON.stringify({a: '208476687160050720', b: '208476688505374228', '2a': '208476861394585078', '2b': '208476862625612837', '3': '208476863813649569'}));
    p.setProperty('HC_ENV', 'production');
  }
  console.log(hcPrepare());
}
function hcWipe_(sh) { var n = sh.getLastRow() - 1; if (n > 0) sh.getRange(2, 1, n, sh.getLastColumn()).clearContent(); }

/* ---------------------------------------------------------------- hourly feed */
function hcHourly() {
  var out = {};
  [['completions', hcCompletions_], ['email', hcEmail_], ['clicks', hcClicks_], ['sales', hcSales_]].forEach(function (j) {
    try { out[j[0]] = 'ok ' + j[1](); } catch (x) { out[j[0]] = 'problem: ' + String(x.message || x).slice(0, 120); }
  });
  out['last refresh'] = new Date().toISOString(); out.environment = hcEnv_(); out.launch = hcProps_().getProperty('HC_LAUNCH') || 'not launched';
  out['website tracking'] = hcTab_('EVENTS').getLastRow() > 1 ? 'receiving' : 'nothing received yet';
  var sh = hcTab_('STATUS'), keys = Object.keys(out); sh.getRange(2, 1, keys.length, 3).setValues(keys.map(function (k) { return [k, out[k], out['last refresh']]; }));
  return out;
}

function hcCampaigns_() { return JSON.parse(hcProps_().getProperty('HC_CAMPAIGNS') || '{}'); }

/** One row per sent email per refresh: hourly for 3 days, then every 6 hours to day 35, so each review shows the numbers as they stood. */
function hcEmail_() {
  var ids = hcCampaigns_(), now = new Date(), n = 0, clicks = hcClickCounts_(), sh = hcTab_('EMAIL');
  HC.EMAILS.forEach(function (k) {
    if (!ids[k]) return;
    var c = hcMl_('get', 'campaigns/' + ids[k]).data, s = c.emails[0].stats;
    if (!c.started_at || !s.sent) return;
    var start = new Date(c.started_at.replace(' ', 'T') + 'Z'), p = hcProps_(), L = p.getProperty('HC_LAUNCH');
    if ((k === 'a' || k === 'b') && (!L || start < new Date(L))) { p.setProperty('HC_LAUNCH', start.toISOString()); L = start.toISOString(); }
    var hours = L ? (now - new Date(L)) / 36e5 : 0;
    if (hours > 840 || (hours > 73 && now.getUTCHours() % 6)) return;
    hcAdd_(sh, [now.toISOString(), Math.round(hours * 100) / 100, k, s.sent, s.deliveries_count, s.opens_count, s.clicks_count, clicks[k + '_check'] || 0, clicks[k + '_book'] || 0,
      s.unsubscribes_count, s.hard_bounces_count, s.soft_bounces_count, s.spam_count, start.toISOString()]); n++;
  });
  return n;
}

/** Which link each clicker used, from MailerLite's own click log. Kept in the private list as one line per woman per link. */
function hcClicks_() {
  var ids = hcCampaigns_(), sh = hcPriv_('TOUCH'), seen = {}, n = 0;
  hcRows_(sh).forEach(function (r) { if (r[3]) seen[String(r[3])] = 1; });
  HC.EMAILS.forEach(function (k) {
    if (!ids[k]) return;
    var page = 1, last = 1;
    do {
      var res; try { res = hcMl_('get', 'campaigns/' + ids[k] + '/reports/subscriber-activity?filter[type]=clicked&limit=100&page=' + page); } catch (x) { return; }   // not sent yet
      last = res.meta ? res.meta.last_page : 1;
      (res.data || []).forEach(function (s) {
        var log = hcMl_('get', 'subscribers/' + s.subscriber_id + '/activity-log?filter[log_name]=link_click&limit=100').data || [];
        log.forEach(function (c) {
          var pr = c.properties || {}, m = HC.LINKS.exec(String(pr.link_url || ''));
          if (String(pr.campaign_id) !== String(ids[k]) || !m || seen[String(c.id)]) return;
          seen[String(c.id)] = 1; n++;
          hcAdd_(sh, [hcHash_(s.subscriber_email), c.created_at.replace(' ', 'T') + 'Z', 'email:' + m[1], "'" + c.id]);
        });
      });
    } while (++page <= last && page < 30);
  });
  return n;
}
function hcClickCounts_() {
  var u = {}, out = {}, map = {launch_a: 'a', launch_b: 'b', email_2a: '2a', email_2b: '2b', email_3: '3'};
  hcRows_(hcPriv_('TOUCH')).forEach(function (r) { var m = /^email:(.+)_(check|book)$/.exec(String(r[2])); if (!m) return; var k = map[m[1]] + '_' + m[2]; if (!u[k + r[0]]) { u[k + r[0]] = 1; out[k] = (out[k] || 0) + 1; } });
  return out;
}

/** Verified Stan orders only, from the existing purchase log. Source = her last identified click in the 7 days before the order. */
function hcSales_() {
  var L = hcProps_().getProperty('HC_LAUNCH'); if (!L) return 0;
  var ss = SpreadsheetApp.openById(hcProps_().getProperty('HC_SALES_ID')), v = ss.getSheetByName(HC.SALES_TAB).getDataRange().getValues(), H = v[0], col = function (k) { return H.indexOf(k); };
  var people = {}; hcRows_(hcPriv_('CODES')).forEach(function (r) { people[String(r[2])] = {variant: r[3]}; });
  var touch = {}; hcRows_(hcPriv_('TOUCH')).forEach(function (r) { (touch[r[0]] = touch[r[0]] || []).push({t: new Date(r[1]), k: String(r[2])}); });
  var rows = v.slice(1).filter(function (r) {
    return r[col('provider')] === 'stan' && /bare minimum/i.test(r[col('product')]) && String(r[col('is_test')]).toUpperCase() !== 'TRUE' && new Date(r[col('received_utc')]) >= new Date(L);
  }).map(function (r) { return hcCredit_(new Date(r[col('received_utc')]), Number(r[col('amount')]) || 0, String(r[col('email_sha256')]), String(r[col('order_key')]), people, touch); });
  var sh = hcTab_('SALES'), old = sh.getLastRow() - 1;
  if (old > 0) sh.getRange(2, 1, old, 9).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 9).setValues(rows);
  return rows.length;
}
function hcCredit_(at, amount, hash, order, people, touch) {
  var p = people[hash], T = (touch[hash] || []).filter(function (x) { return x.t <= at; }).sort(function (a, b) { return b.t - a.t; });
  var hit = T.filter(function (x) { return (x.k === 'book_click_results' || /^email:.*_book$/.test(x.k)) && at - x.t <= HC.CREDIT_DAYS * 864e5; })[0];
  var had = function (k) { return T.some(function (x) { return x.k === k; }) ? 'yes' : 'no'; };
  return [at.toISOString(), amount, p ? 'yes' : 'no', p ? p.variant : '', hit ? (hit.k === 'book_click_results' ? 'results_page' : hit.k.replace('email:', '').replace('_book', '')) : (p ? 'recipient_no_click' : 'not_matched'),
    hit ? hit.t.toISOString() : '', p ? had('completed') : '', p ? had('pdf_saved') : '', String(order).slice(-6)];
}

/* --------------------------------------------------------------------- helpers */
function hcProps_() { return PropertiesService.getScriptProperties(); }
function hcEnv_() { return hcProps_().getProperty('HC_ENV') === 'production' ? 'production' : 'test'; }
function hcJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function hcSrc_(s) { s = String(s || '').toLowerCase(); return /^[a-z0-9_]{1,40}$/.test(s) ? s : 'direct'; }
function hcChannel_(s) {
  if (/^shared_/.test(s)) return 'shared'; if (/^pdf/.test(s)) return 'pdf'; if (/^(launch_|email_|mailerlite)/.test(s)) return 'email_forwarded';
  if (/^(tiktok|instagram|facebook|youtube|pinterest|threads|linkedin)/.test(s)) return 'social'; return /^(website|referral)$/.test(s) ? 'website' : 'direct';
}
function hcAllow_(kind, max) { var c = CacheService.getScriptCache(), k = 'lim_' + kind + new Date().toISOString().slice(0, 10), n = Number(c.get(k) || 0) + 1; c.put(k, String(n), 21600); return n <= (max || HC.MAX_DAY); }
function hcLock_(fn) { var l = LockService.getScriptLock(); if (!l.tryLock(15000)) { var e = new Error('busy'); e.code = 'busy'; throw e; } try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); } }
function hcOpen_(id, def) {
  var ss = SpreadsheetApp.openById(id), sh = ss.getSheetByName(def[0]);
  if (!sh) { sh = ss.insertSheet(def[0]); sh.getRange(1, 1, 1, def[1].length).setValues([def[1]]); sh.setFrozenRows(1); }
  return sh;
}
function hcTab_(k) { return hcOpen_(hcProps_().getProperty('HC_DASHBOARD_ID'), HC.TABS[k]); }
function hcPriv_(k) { return hcOpen_(hcProps_().getProperty('HC_PRIVATE_ID'), HC.PRIVATE[k]); }
function hcRows_(sh) { var n = sh.getLastRow() - 1; return n < 1 ? [] : sh.getRange(2, 1, n, sh.getLastColumn()).getValues(); }
function hcAdd_(sh, row) { sh.appendRow(row); }
function hcFind_(sh, c, v) { var n = sh.getLastRow() - 1; return n > 0 && sh.getRange(2, c, n, 1).createTextFinder(v).matchEntireCell(true).findNext() ? true : false; }
function hcCode_(h) {
  var c = CacheService.getScriptCache(), hit = c.get('c_' + h); if (hit) return JSON.parse(hit);
  var sh = hcPriv_('CODES'), n = sh.getLastRow() - 1; if (n < 1) return null;
  var f = sh.getRange(2, 1, n, 1).createTextFinder(h).matchEntireCell(true).findNext(); if (!f) return null;
  var r = sh.getRange(f.getRow(), 1, 1, 5).getValues()[0], o = {ml_id: String(r[1]), hash: String(r[2]), variant: String(r[3])}; c.put('c_' + h, JSON.stringify(o), 21600); return o;
}
function hcNewCode_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').replace(/^(.{12}).(.{3}).(.{16})/, '$1$2$3').slice(0, 32); }
function hcHash_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s).toLowerCase().trim()).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function hcDay_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Etc/UTC', 'yyyy-MM-dd') : String(v).slice(0, 10); }
function hcMl_(method, path, body, ok404) {
  var key = hcProps_().getProperty('ML_API_KEY'); if (!key) throw new Error('ML_API_KEY not set');
  var o = {method: method, muteHttpExceptions: true, contentType: 'application/json', headers: {Authorization: 'Bearer ' + key, Accept: 'application/json'}}; if (body) o.payload = JSON.stringify(body);
  for (var t = 0; t < 4; t++) {
    var r = UrlFetchApp.fetch(encodeURI(HC.ML + path).replace(/%25/g, '%'), o), c = r.getResponseCode();
    if (c === 404 && ok404) return null;
    if (c >= 200 && c < 300) { var x = r.getContentText(); return x ? JSON.parse(x) : {}; }
    if (c === 429 || c >= 500) { Utilities.sleep(1500 * Math.pow(2, t)); continue; }
    throw new Error('MailerLite ' + path.split('/')[0] + ' ' + c);
  }
  throw new Error('MailerLite busy');
}
