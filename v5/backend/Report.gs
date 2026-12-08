/** V5 consultation report email, every 2 hours (owner request, 8 Dec 2026).
 *  Same layout as the September quiz report: big numbers, plain English, what they clicked to buy, where people stopped,
 *  and a card for each woman who finished. Real people only (is_test rows are left out). Counts from the V5 switch.
 *  In the live project this file is appended to the end of Email.gs. Install once with v5ReportInstall(). */
var V5_REPORT_FROM_DEFAULT = '2026-12-08T00:35:00Z';   // permanent URLs and redirects went live
var V5_REPORT_TZ = 'Europe/London';
var V5_REPORT_PRODUCT = {return_to_yourself: 'Return to Yourself - £117', bare_minimum: 'The Bare Minimum - £4.99'};
var V5_REPORT_PLACE = {inline_top: 'top button', inline_bottom: 'bottom button', sticky: 'sticky bar', low_result: 'result button'};
var V5_REPORT_Q13 = {nothing_will_work: 'Worried nothing will work', hypnotherapy_fit: 'Unsure hypnotherapy is for her',
  follow_through: 'Struggles to trust herself to follow through', not_leave_him: "Doesn't want to leave him", cost: 'Worried about the cost',
  time: 'Worried about time', ready: 'Ready to start', something_else: 'Something else'};
var V5_REPORT_WHY = {suppressed_status: 'had unsubscribed before', suppressed_purchaser: 'already a customer',
  suppressed_already_sent: 'already had a results email', held_results_only: 'asked for her result only', held_no_segment: 'no matching email'};
var V5_REPORT_EVENT = {landing_view: 'Opened the consultation page', quiz_start: 'Started the questions',
  contact_view: 'Reached the name and email screen', submit_success: 'Gave her name and email', result_render: 'Saw her result',
  offer_exposure: 'Saw the Return to Yourself offer', result_return_view: 'Came back to her result', email_link_click: 'Clicked a link in her email'};

function v5ReportRows_(ss, tab) {
  var sh = v5Tab_(ss, tab), H = V5_HEADERS[tab], n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, H.length).getValues().map(function(v) { var o = {}; H.forEach(function(h, i) { o[h] = v[i]; }); return o; });
}
function v5ReportReal_(o) { return !(o.is_test === true || String(o.is_test).toUpperCase() === 'TRUE'); }
function v5ReportTime_(x) { var d = x instanceof Date ? x : new Date(x); return isNaN(d) ? null : d; }
function v5ReportFmt_(d, f) { return Utilities.formatDate(d, V5_REPORT_TZ, f || 'd MMM, HH:mm'); }

function v5BuildReport_() {
  var props = PropertiesService.getScriptProperties();
  var from = new Date(props.getProperty('V5_REPORT_FROM') || V5_REPORT_FROM_DEFAULT), now = new Date();
  var ss = v5Book_();
  var since = function(rows, k) { return rows.filter(function(o) { var d = v5ReportTime_(o[k]); return d && d >= from && v5ReportReal_(o); }); };
  var resp = since(v5ReportRows_(ss, V5_TABS.RESPONSES), 'received_utc');
  var allResp = v5ReportRows_(ss, V5_TABS.RESPONSES), testJ = {};
  allResp.forEach(function(r) { if (!v5ReportReal_(r)) testJ[String(r.journey_id)] = 1; });   // a test submission marks its whole visit as test
  var ev = since(v5ReportRows_(ss, V5_TABS.EVENTS), 'received_utc').filter(function(e) { return !testJ[String(e.journey_id)]; });
  var sales = v5ReportRows_(ss, V5_TABS.SALES).filter(function(o) { var d = v5ReportTime_(o.received_utc); return d && d >= from; });
  var mail = since(v5ReportRows_(ss, V5_TABS.EMAIL), 'received_utc');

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
    var k = (V5_REPORT_PRODUCT[e.product] || String(e.product || 'unknown')) + ' (' + (V5_REPORT_PLACE[e.cta_placement] || e.cta_placement || 'button') + ')';
    clickCounts[k] = (clickCounts[k] || 0) + 1; });

  // Purchases: Stan orders since the switch, matched to a V5 respondent by hashed email
  var hashToSub = {}; resp.forEach(function(r) { hashToSub[v5Sha256_(String(r.email || '').toLowerCase())] = r.submission_id; });
  var boughtSub = {}, bought = 0, revenue = 0, other = 0, otherRev = 0;
  sales.forEach(function(s) {
    var amt = Number(s.amount) || 0, sub = hashToSub[String(s.email_sha256)];
    if (sub) { bought++; revenue += amt; (boughtSub[sub] = boughtSub[sub] || []).push(s.product + ' £' + amt.toFixed(2)); }
    else { other++; otherRev += amt; }
  });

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
  var subject = 'V5 consultation: ' + finished + ' finished, ' + Object.keys(clickedJ).length + ' clicked buy, ' + bought + ' bought';

  var S = 'font-family:Arial,sans-serif;color:#111827;max-width:640px;';
  var P = 'font-size:14px;line-height:1.5;margin:0 0 6px;color:#374151;';
  var big = function(n, label) { return '<td style="padding:10px 14px;text-align:center;"><div style="font-size:28px;font-weight:700;">' + v5Esc_(n) +
    '</div><div style="font-size:13px;color:#6b7280;">' + v5Esc_(label) + '</div></td>'; };
  var h3 = function(t) { return '<h3 style="font-family:Georgia,serif;font-weight:normal;margin:18px 0 6px;">' + v5Esc_(t) + '</h3>'; };
  var list = function(obj) { var ks = Object.keys(obj).sort(function(a, b) { return obj[b] - obj[a]; });
    return ks.length ? ks.map(function(k) { return '<div style="' + P + '">' + obj[k] + ' × ' + v5Esc_(k) + '</div>'; }).join('') : '<div style="' + P + '">None yet.</div>'; };

  var h = '<div style="' + S + '"><div style="font-weight:700;letter-spacing:3px;font-size:13px;">YOUR MIND STORY</div>' +
    '<h2 style="font-family:Georgia,serif;font-weight:normal;margin:6px 0 4px;">V5 consultation report</h2>' +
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
    h3('What they clicked to buy') + list(clickCounts) +
    h3('Started but didn\'t finish: ' + notFinished) + list(left) +
    h3('Each woman who finished, and exactly what she clicked');

  resp.slice().sort(function(a, b) { return v5ReportTime_(b.received_utc) - v5ReportTime_(a.received_utc); }).forEach(function(r) {
    var j = String(r.journey_id), d = v5ReportTime_(r.received_utc), sub = String(r.submission_id);
    var src = r.first_touch_source ? String(r.first_touch_source) : (byJ[j] ? 'direct' : 'not known (cookies not accepted)');
    var seg = (V5_ML.SEGMENT_NAME && V5_ML.SEGMENT_NAME[r.q12]) || r.q12 || '';
    var buy = boughtSub[sub] ? 'YES: ' + boughtSub[sub].join(', ') : (clickedJ[j] ? 'no (clicked buy but no Stan order yet)' : 'no');
    var mailSt = mailBySub[sub] || 'waiting';
    mailSt = /^email0/.test(mailSt) ? 'results email (MailerLite)' : /^results_only/.test(mailSt) ? 'just her result (' + (V5_REPORT_WHY[mailSt.split(':')[1]] || mailSt.split(':')[1]) + ')' : mailSt === 'retry' ? 'FAILED' : mailSt;
    var steps = (byJ[j] || []).filter(function(e) { return V5_REPORT_EVENT[e.event_name] || e.event_name === 'cta_click'; })
      .sort(function(a, b) { return (v5ReportTime_(a.client_ts_utc) || v5ReportTime_(a.received_utc)) - (v5ReportTime_(b.client_ts_utc) || v5ReportTime_(b.received_utc)); })
      .map(function(e) {
        var t = e.event_name === 'cta_click' ? '<b style="color:#047857;">CLICKED BUY: ' + v5Esc_(V5_REPORT_PRODUCT[e.product] || e.product) +
          ' (' + v5Esc_(V5_REPORT_PLACE[e.cta_placement] || e.cta_placement || 'button') + ')</b>' : v5Esc_(V5_REPORT_EVENT[e.event_name]);
        return '<div style="font-size:13px;color:#374151;">' + v5ReportFmt_(v5ReportTime_(e.received_utc), 'HH:mm') + '&nbsp; ' + t + '</div>'; });
    if (!steps.length) steps = ['<div style="font-size:13px;color:#374151;">' + v5ReportFmt_(d, 'HH:mm') + '&nbsp; Gave her name and email</div>'];
    h += '<div style="border:1px solid #e7e8e6;border-radius:10px;padding:10px 12px;margin:0 0 10px;' + (boughtSub[sub] ? 'background:#ecfdf5;' : '') + '">' +
      '<div style="font-weight:700;">' + v5Esc_(r.first_name || 'No name') + ' · ' + v5ReportFmt_(d) + ' · from ' + v5Esc_(src) + '</div>' +
      '<div style="font-size:13px;">Recommended: ' + v5Esc_(V5_REPORT_PRODUCT[r.recommended_product] || r.recommended_product || 'not reached') +
      (seg ? ' · ' + v5Esc_(seg) : '') + '</div>' +
      '<div style="font-size:13px;">Holding her back: ' + v5Esc_(V5_REPORT_Q13[r.q13] || r.q13 || 'not answered') + '</div>' +
      '<div style="font-size:13px;">Email: ' + v5Esc_(mailSt) + (String(r.consent_marketing).toUpperCase() === 'TRUE' ? ' · opted in' : ' · result only') + '</div>' +
      '<div style="font-size:13px;margin-bottom:4px;">Bought: ' + v5Esc_(buy) + '</div>' + steps.join('') + '</div>';
  });
  if (!resp.length) h += '<div style="' + P + '">Nobody has finished yet.</div>';
  h += '</div>';
  var text = 'Since ' + v5ReportFmt_(from) + ': ' + started + ' started, ' + finished + ' finished, ' + Object.keys(clickedJ).length +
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
