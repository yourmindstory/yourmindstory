// Runs the real HealthCheck.gs against simulated Google and MailerLite services. Synthetic people only.
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  -> ' + JSON.stringify(x))); };
class Sheet { constructor(n) { this.n = n; this.d = []; } getLastRow() { return this.d.length; } getLastColumn() { return Math.max(0, ...this.d.map(r => r.length)); } setFrozenRows() {}
  appendRow(r) { this.d.push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)); } getDataRange() { return this.getRange(1, 1, this.d.length, this.getLastColumn()); }
  clear() { this.d = []; } setColumnWidth() {}
  getRange(r, c, h = 1, w = 1) { if (typeof r === 'string') return chain({}); const s = this; return chain({ getValue: () => (s.d[r - 1] || [])[c - 1] ?? '', getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (s.d[r - 1 + i] || [])[c - 1 + j] ?? '')),
    setValues: v => v.forEach((row, i) => { while (s.d.length < r + i) s.d.push([]); row.forEach((x, j) => { s.d[r - 1 + i][c - 1 + j] = x; }); }), setValue: v => { s.d[r - 1][c - 1] = v; }, clearContent: () => { s.d.splice(r - 1, h); },
    createTextFinder: t => ({ matchEntireCell() { return this; }, findNext: () => { for (let i = 0; i < h; i++) if (String((s.d[r - 1 + i] || [])[c - 1]) === t) return { getRow: () => r + i }; return null; } }) }); } }
const chain = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : () => chain(o) });
class Book { constructor(id) { this.id = id; this.s = {}; } getId() { return this.id; } getSheetByName(n) { return this.s[n] || null; } insertSheet(n) { return this.s[n] = new Sheet(n); } }
const books = { dash: new Book('dash'), sales: new Book('sales') }, props = { ML_API_KEY: 'k', HC_DASHBOARD_ID: 'dash', HC_SALES_ID: 'sales', HC_ENV: 'production', HC_ELIGIBLE: '900', HC_CAMPAIGNS: '{"a":"11","b":"12","2a":"13","2b":"14","3":"15"}' };
let cache = {}, down = false, locked = false; const people = {}, calls = [], triggers = [], camps = {}, clicks = {};
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
for (let i = 1; i <= 207; i++) people['m' + i] = { id: 'm' + i, email: `p${i}@example.test`, status: 'active', fields: {}, groups: [] };
function api(method, p, body) { calls.push(method + ' ' + p); if (down) return [503, {}]; let m;
  if ((m = /^segments\/900\/subscribers\?.*?(?:cursor=(\d+))?$/.exec(p))) { const a = Object.values(people).filter(x => x.status === 'active'), o = +(m[1] || 0); return [200, { data: a.slice(o, o + 100).map(x => ({ id: x.id, email: x.email })), meta: { next_cursor: o + 100 < a.length ? String(o + 100) : null } }]; }
  if (p === 'batch') return [200, { responses: body.requests.map(r => { const id = r.path.split('/')[2]; Object.assign(people[id].fields, r.body.fields); return { code: 200 }; }) }];
  if ((m = /^campaigns\/(\d+)$/.exec(p))) return [200, { data: { started_at: camps[m[1]] ? camps[m[1]].at : null, emails: [{ stats: camps[m[1]] ? camps[m[1]].stats : { sent: 0 } }] } }];
  if ((m = /^campaigns\/(\d+)\/reports/.exec(p))) return camps[m[1]] ? [200, { data: [...new Set((clicks[m[1]] || []).map(c => c.id))].map(id => ({ subscriber_id: id, subscriber_email: people[id].email })), meta: { last_page: 1 } }] : [404, {}];
  if ((m = /^subscribers\/([^/]+)\/activity-log/.exec(p))) return [200, { data: Object.entries(clicks).flatMap(([c, a]) => a.filter(x => x.id === m[1]).map(x => ({ id: x.cid, properties: { campaign_id: c, link_url: x.url }, created_at: x.at }))) }];
  if (p === 'subscribers') { let s = Object.values(people).find(x => x.email === body.email); if (!s) s = people['n' + body.email] = { id: 'n' + body.email, email: body.email, fields: {}, groups: [] }; if (body.status) s.status = body.status; if (body.resubscribe) s.status = 'active'; Object.assign(s.fields, body.fields); body.groups.forEach(g => s.groups.push({ id: g })); return [200, { data: s }]; }
  if ((m = /^subscribers\/(.+)$/.exec(p))) { const k = decodeURIComponent(m[1]), s = people[k] || Object.values(people).find(x => x.email === k); if (!s) return [404, {}]; if (method === 'put') Object.assign(s.fields, body.fields); return [200, { data: s }]; }
  return [404, {}]; }
const g = { console, JSON, Math, Date, String, Number, Object, encodeURIComponent, encodeURI,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => !locked, releaseLock() {} }) }, ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
  SpreadsheetApp: { openById: id => books[id], create: n => (books.priv = new Book('priv'), books.priv), flush() {} }, ScriptApp: { getProjectTriggers: () => triggers, newTrigger: f => ({ timeBased: () => ({ everyHours: () => ({ create: () => triggers.push({ getHandlerFunction: () => f }) }) }) }) },
  Utilities: { sleep() {}, getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => b > 127 ? b - 256 : b), formatDate: d => d.toISOString().slice(0, 10) },
  UrlFetchApp: { fetch: (u, o) => { const [c, b] = api(o.method, decodeURI(u.replace('https://connect.mailerlite.com/api/', '')), o.payload && JSON.parse(o.payload)); return { getResponseCode: () => c, getContentText: () => JSON.stringify(b) }; } } };
vm.createContext(g); vm.runInContext(fs.readFileSync(path.join(__dirname, '../HealthCheck.gs'), 'utf8'), g);
const post = b => g.doPost({ postData: { contents: JSON.stringify(b) } }), tab = n => books.dash.s[n] ? books.dash.s[n].d.slice(1) : [], sid = () => crypto.randomBytes(12).toString('hex');
books.sales.insertSheet('V5 Funnel Sales Events').d = [['event_id', 'received_utc', 'funnel_version', 'env', 'is_test', 'journey_id', 'submission_id', 'provider', 'order_key', 'product', 'amount', 'currency', 'status', 'match_method', 'email_sha256']];
const sale = (email, when, o = {}) => books.sales.s['V5 Funnel Sales Events'].d.push(['x', when, '', '', o.test || false, '', '', 'stan', 'orderkey' + Math.random(), o.product || 'The Bare Minimum', o.amount || 4.99, 'GBP', '', '', sha(email)]);

g.hcSetup(); ok('setup creates tabs and one hourly refresh', books.dash.s['Data events'] && triggers.length === 1); g.hcSetup(); ok('setup can run twice without a second refresh', triggers.length === 1);
console.log(g.hcPrepare()); const V = Object.values(people).map(p => p.fields.yms_hc_variant), R = Object.values(people).map(p => p.fields.yms_hc_rid);
ok('everyone eligible gets A or B', V.every(v => v === 'A' || v === 'B')); ok('halves differ by at most one', Math.abs(V.filter(v => v === 'A').length - V.filter(v => v === 'B').length) <= 1);
ok('codes are 32 characters, random and unique', R.every(r => /^[a-f0-9]{32}$/.test(r)) && new Set(R).size === 207, R[0]); const before = R.join(); g.hcPrepare(); ok('running it again changes nobody', Object.values(people).map(p => p.fields.yms_hc_rid).join() === before);
const P = i => people['m' + i], H = i => P(i).fields.yms_hc_rid;

const s1 = sid(); ok('step accepted', post({ action: 'step', event: 'started', sid: s1, h: H(1), src: 'launch_a_check' }).ok); post({ action: 'step', event: 'started', sid: s1, h: H(1), src: 'launch_a_check' }); post({ action: 'step', event: 'started', sid: sid(), h: H(1), src: 'launch_a_check' });
ok('recipient counted once per step, even on a second visit', tab('Data events').filter(r => r[1] === 'started').length === 1); ok('her variant is recorded', tab('Data events')[0][4] === P(1).fields.yms_hc_variant && tab('Data events')[0][2] === 'email');
post({ action: 'step', event: 'completed', sid: s1, h: H(1), src: 'launch_a_check', answers: [4, 4], result: 'secret', line: 'I will leave' }); ok('completion reaches MailerLite as a date only', /^\d{4}-\d\d-\d\d$/.test(P(1).fields.yms_hc_completed)); ok('answers sent by mistake are never stored', !JSON.stringify([books.dash, books.priv]).match(/secret|I will leave|answers/));
ok('no email address in the dashboard or private list', !JSON.stringify([books.dash, books.priv]).includes('@'));
down = true; post({ action: 'step', event: 'completed', sid: sid(), h: H(2), src: 'email_2a_check' }); ok('completion kept when MailerLite is down', !P(2).fields.yms_hc_completed); down = false; g.hcCompletions_(); ok('and delivered on the next refresh', !!P(2).fields.yms_hc_completed);
locked = true; ok('busy system says so, so the page retries', post({ action: 'step', event: 'started', sid: sid() }).error === 'busy'); locked = false;
ok('unknown step refused', !post({ action: 'step', event: 'hack', sid: sid() }).ok); ok('made-up code is treated as an unknown visitor', post({ action: 'step', event: 'viewed', sid: sid(), h: 'a'.repeat(32), src: 'launch_a_check' }).ok && tab('Data events').at(-1)[5] === 'no' && tab('Data events').at(-1)[2] === 'email_forwarded');
for (const [s, c] of [['tiktok', 'social'], ['instagram', 'social'], ['facebook', 'social'], ['shared_pdf', 'shared'], ['shared_web', 'shared'], ['pdf', 'pdf'], ['direct', 'direct'], ['website', 'website']]) { post({ action: 'step', event: 'viewed', sid: sid(), src: s }); ok(`source ${s} counts as ${c}`, tab('Data events').at(-1)[2] === c); }
post({ action: 'step', event: 'book_click_pdf' }); post({ action: 'step', event: 'share_click_pdf' }); ok('PDF taps counted under pdf, with no person attached', tab('Data events').slice(-2).every(r => r[2] === 'pdf' && r[5] === 'no'));

ok('sign-up refused without the tick', !post({ action: 'subscribe', email: 'new@example.test', src: 'tiktok' }).ok); ok('sign-up works', post({ action: 'subscribe', email: 'New@example.test', consent: true, src: 'tiktok' }).ok && people['nnew@example.test'].status === 'active' && people['nnew@example.test'].fields.yms_consent_marketing === 'yes' && tab('Data subscribers').at(-1)[3] === 'new');
ok('new subscriber is not put into this campaign', !people['nnew@example.test'].fields.yms_hc_variant); post({ action: 'subscribe', email: 'p5@example.test', consent: true, src: 'pdf' }); ok('existing subscriber not counted as new', tab('Data subscribers').at(-1)[3] === 'already_subscribed');
P(6).status = 'unsubscribed'; post({ action: 'subscribe', email: 'p6@example.test', consent: true, src: 'pdf' }); ok('someone who unsubscribed can rejoin only by ticking the box herself', P(6).status === 'active' && tab('Data subscribers').at(-1)[3] === 'rejoined');
P(7).status = 'junk'; post({ action: 'subscribe', email: 'p7@example.test', consent: true }); P(8).status = 'unsubscribed'; P(8).groups = [{ id: '206557116139308133' }]; post({ action: 'subscribe', email: 'p8@example.test', consent: true }); ok('complained and do-not-contact are never re-added', P(7).status === 'junk' && P(8).status === 'unsubscribed');
const n0 = tab('Data subscribers').length; post({ action: 'subscribe', email: 'bot@example.test', consent: true, website: 'x' }); ok('robots ignored', tab('Data subscribers').length === n0 && !people['nbot@example.test']);

const at = h => new Date(Date.now() - h * 36e5).toISOString(), ml = h => at(h).slice(0, 19).replace('T', ' '), st = (sent, o) => ({ sent, deliveries_count: sent - 3, opens_count: o, clicks_count: 9, unsubscribes_count: 1, hard_bounces_count: 2, soft_bounces_count: 1, spam_count: 0 });
camps['11'] = { at: ml(50), stats: st(104, 30) }; camps['12'] = { at: ml(50), stats: st(103, 40) }; const U = k => 'https://x/?utm_content=' + k; let c = 1;
clicks['11'] = [{ id: 'm10', cid: 'c' + c++, url: U('launch_a_book'), at: ml(40) }, { id: 'm10', cid: 'c' + c++, url: U('launch_a_book'), at: ml(39) }, { id: 'm11', cid: 'c' + c++, url: U('launch_a_check') + '&h=zz', at: ml(40) }, { id: 'm12', cid: 'c' + c++, url: 'https://unsub', at: ml(40) }, { id: 'm14', cid: 'c' + c++, url: U('launch_a_book'), at: ml(45) }]; clicks['12'] = [{ id: 'm13', cid: 'c' + c++, url: U('launch_b_book'), at: ml(300) }];
books.priv.s['Touches'].appendRow([sha('p14@example.test'), at(20), 'pdf_saved', '']); books.priv.s['Touches'].appendRow([sha('p14@example.test'), at(10), 'book_click_results', '']);
sale('p10@example.test', at(30)); sale('p14@example.test', at(9)); sale('p15@example.test', at(5)); sale('stranger@example.test', at(4)); sale('p13@example.test', at(3)); sale('p16@example.test', at(90)); sale('p17@example.test', at(2), { test: true }); sale('p18@example.test', at(2), { product: 'Return to Yourself', amount: 117 });
g.hcHourly(); g.hcHourly(); const em = tab('Data email'), A = em.filter(r => r[2] === 'a').at(-1), S = tab('Data sales');
ok('unsent emails are left out', !em.some(r => r[2] === '2a')); ok('two clicks by one woman count once', A[8] === 2 && A[7] === 1, A); ok('hours since launch correct', Math.abs(A[1] - 50) < 0.1); ok('launch time set from the real send', !!props.HC_LAUNCH);
ok('only real book orders after launch count', S.length === 5, S); const src = S.map(r => r[4]); ok('email click then order: credited to launch_a', src[0] === 'launch_a'); ok('later results-page click wins over earlier email click', src[1] === 'results_page' && S[1][7] === 'yes'); ok('recipient without a click is not guessed', src[2] === 'recipient_no_click'); ok('buyer we cannot match is labelled not matched', src[3] === 'not_matched' && S[3][2] === 'no'); ok('click older than 7 days gets no credit', src[4] === 'recipient_no_click');
ok('refreshing again does not duplicate sales', tab('Data sales').length === 5); ok('a click is never a sale', tab('Data events').filter(r => /book_click/.test(r[1])).length > 0 && S.every(r => r[1] === 4.99));
ok('one problem does not stop the rest', (() => { const x = books.sales; books.sales = null; const r = g.hcHourly(); books.sales = x; return /^problem/.test(r.sales) && /^ok/.test(r.email); })());
props.HC_ENV = 'test'; ok('test mode: outside addresses refused', post({ action: 'subscribe', email: 'x@example.test', consent: true }).error === 'test_mode'); ok('test mode: Onye\u2019s own test address accepted', post({ action: 'subscribe', email: 'yourmindstory.co.uk+hc1@gmail.com', consent: true }).ok);
// go live: test records cleared, real campaigns set, everyone prepared
props.HC_ENV = 'test'; props.HC_LAUNCH = 'x'; people.m1.fields.yms_hc_completed = '2027-01-01'; const codes = Object.values(people).map(p => p.fields.yms_hc_rid).join();
g.hcGoLive(); ok('go live clears every test record', ['Data events', 'Data email', 'Data sales', 'Data subscribers'].every(n => tab(n).length === 0) && ['Seen', 'Touches', 'To do'].every(n => books.priv.s[n].d.length === 1) && !props.HC_LAUNCH && people.m1.fields.yms_hc_completed === null);
ok('go live switches to production with the five real campaigns', props.HC_ENV === 'production' && Object.keys(JSON.parse(props.HC_CAMPAIGNS)).length === 5 && Object.values(people).filter(p => /^m/.test(p.id)).every(p => p.fields.yms_hc_rid));
post({ action: 'step', event: 'viewed', sid: sid() }); g.hcGoLive(); ok('running go live again keeps live records', tab('Data events').length === 1);
let refused = false; try { g.hcTestFeed(); } catch (e) { refused = true; } ok('test feed refused once live', refused);
// answer totals
{ books.dash.s['What women said'] = undefined; const T = a => post(Object.assign({ action: 'tally' }, a)), cell = (r, c) => books.dash.s['What women said'].d[r - 1][c - 1];
T({ a: [4, 3, 0, 1, 2, 5, 4, 4, 0, 0], c: [0, 5] }); T({ a: [4, 0, 0, 1, 2, 5, 3, 4, 0, 0], c: [] }); T({ k: 2 }); T({ k: 5 });
ok('answers counted in the right boxes', cell(3, 2) === 2 && cell(7, 7) === 2 && cell(8, 6) === 1 && cell(8, 3) === 1 && cell(12, 8) === 2 && cell(13, 7) === 1 && cell(13, 6) === 1, books.dash.s['What women said'].d.slice(6, 16));
ok('costs and commitments counted', cell(21, 3) === 1 && cell(26, 3) === 1 && cell(29, 3) === 1 && cell(35, 3) === 1 && cell(38, 3) === 1);
ok('bad answers refused', [{ a: [1, 2], c: [] }, { a: Array(10).fill(9), c: [] }, { a: Array(10).fill(1), c: [0, 0] }, { k: 9 }, { k: 'x' }].every(x => !T(x).ok) && cell(3, 2) === 2);
ok('no code, visit or words reach the totals', !/[a-f0-9]{24}/.test(JSON.stringify(books.dash.s['What women said'].d))); }
ok('the script has no way to send an email', !/MailApp|GmailApp|campaigns\/[^']*schedule/.test(fs.readFileSync(path.join(__dirname, '../HealthCheck.gs'), 'utf8')));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
