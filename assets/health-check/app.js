/* Relationship Health Check. Answers live in this browser tab only (sessionStorage). Sent: a step name
 * ("started", "completed", ...) with the opaque code from the email link and, separately, her choices as nameless totals. Never typed words. */
(function (w, d) {
  'use strict';
  var H = w.YMS_HC, C = H.C, UI = C.UI, CFG = w.YMS_HC_CONFIG || {}, root = d.getElementById('hc'), bar = d.getElementById('bar'), KEY = 'yms_hc', mem = null;
  var ASSET = w.YMS_HC_ASSETS || '/assets/health-check/';

  /* ---- opaque code + source, removed from the address bar straight away */
  var params = new URLSearchParams(w.location.search), h = params.get('h') || '', src = (params.get('s') || params.get('utm_content') || params.get('utm_source') || '').toLowerCase();
  function load() { try { return JSON.parse(w.sessionStorage.getItem(KEY)); } catch (e) { return mem; } }
  function save() { mem = st; try { w.sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function code() { var a = new Uint8Array(12); w.crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function fresh(old) { return { step: 0, ans: {}, costs: [], pick: null, own: '', line: '', sid: old ? old.sid : code(), h: old ? old.h : '', src: old ? old.src : '', sent: old ? old.sent : {} }; }
  var st = load();
  if (!st || !st.sid) st = fresh();
  if (/^[a-f0-9]{32}$/.test(h)) st.h = h;
  if (/^[a-z0-9_]{1,40}$/.test(src)) st.src = src;
  if (!st.src) { try { var rf = new URL(d.referrer).hostname; if (rf !== w.location.hostname) st.src = 'referral'; else st.src = 'website'; } catch (e) { st.src = 'direct'; } }
  save();
  if (params.has('h')) { params.delete('h'); var qs = params.toString(); try { w.history.replaceState(null, '', w.location.pathname + (qs ? '?' + qs : '')); } catch (e) {} }

  /* ---- step counts (no cookies, no answers, each step once per visit) */
  function track(ev) {
    (w.__hcEvents = w.__hcEvents || []).push(ev);
    if (!CFG.endpoint || st.sent[ev]) return;
    st.sent[ev] = 1; save();
    var tries = 0;
    (function post() {
      tries++;
      w.fetch(CFG.endpoint, { method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'step', event: ev, sid: st.sid, h: st.h || undefined, src: st.src || undefined }) })
        .then(function (r) { return r.json(); }).then(function (r) { if (!r.ok && r.error === 'busy') throw new Error('busy'); })
        .catch(function () { if (tries < 4) setTimeout(post, 1500 * tries * tries); });
    })();
  }

  /* ---- nameless totals: choices only, with no code, visit id or typed words. Once per visit. */
  function tally(kind, d1) {
    if (!CFG.endpoint || st.sent['t_' + kind]) return;
    st.sent['t_' + kind] = 1; save(); d1.action = 'tally'; var body = JSON.stringify(d1), tries = 0;
    (function post() {
      tries++;
      w.fetch(CFG.endpoint, { method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' }, body: body })
        .then(function (r) { return r.json(); }).then(function (r) { if (!r.ok && r.error === 'busy') throw new Error('busy'); })
        .catch(function () { if (tries < 4) setTimeout(post, 1700 * tries * tries); });
    })();
  }

  function el(tag, cls, txt) { var n = d.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function btn(cls, txt, fn) { var b = el('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; }
  function show(node, pct, focus) {
    bar.style.width = pct + '%'; bar.parentNode.setAttribute('aria-valuenow', String(Math.round(pct)));
    root.replaceChildren(node); w.scrollTo(0, 0);
    var hd = node.querySelector('h1'); if (hd && focus !== false) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); }
  }
  function go(n) { st.step = n; save(); render(); }

  /* ---- screens: 0 welcome, 1-10 questions, 11 costs, 12 results */
  function welcome() {
    var s = el('section', 'welcome');
    add(s, el('p', 'kicker', C.welcome.kicker), el('h1', 'big', C.welcome.h));
    C.welcome.p.forEach(function (t, i) { s.appendChild(el('p', i ? null : 'lead', t)); });
    add(s, btn('btn wide', C.welcome.cta, function () { track('started'); go(1); }));
    show(s, 0, false); track('viewed');
  }

  var timer = null;
  function question(n) {
    var q = C.questions[n - 1], s = el('section'), cur = st.ans[n - 1];
    var hd = el('h1', 'prompt', q.q); hd.id = 'qh';
    var top = el('div', 'qtop'); add(top, el('span', 'area', C.areas[q.a].name), el('span', 'count', UI.of.replace('{n}', n)));
    var box = el('div', 'options'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-labelledby', 'qh');
    function move() { clearTimeout(timer); timer = null; go(n + 1); }
    var nx = btn('btn', UI.next, move); nx.disabled = cur == null;
    C.options.forEach(function (o, i) {
      var b = btn('opt' + (i === 5 ? ' unsure' : ''), o, function () {
        st.ans[n - 1] = i; save();
        box.querySelectorAll('.opt').forEach(function (x, k) { x.setAttribute('aria-checked', k === i ? 'true' : 'false'); });
        nx.disabled = false; clearTimeout(timer);
        timer = setTimeout(move, 260);
      });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', cur === i ? 'true' : 'false'); box.appendChild(b);
    });
    var nav = el('div', 'nav'); add(nav, btn('ghost', UI.back, function () { clearTimeout(timer); timer = null; go(n - 1); }), nx);
    add(s, top, hd, box, nav); show(s, (n - 1) / 11 * 100);
  }

  function costs() {
    var K = C.costs, s = el('section'), hd = el('h1', 'prompt', K.h), box = el('div', 'options'), note = el('p', 'callout', K.note); hd.id = 'qh';
    note.setAttribute('role', 'status');
    box.setAttribute('role', 'group'); box.setAttribute('aria-labelledby', 'qh');
    var nx = btn('btn', UI.see, finish), sk = btn('ghost', UI.skip, function () { st.costs = []; save(); finish(); });
    function paint() {
      box.querySelectorAll('.opt').forEach(function (x, k) { x.setAttribute('aria-checked', st.costs.indexOf(k) !== -1 ? 'true' : 'false'); });
      var some = st.costs.some(function (k) { return k !== K.none; });
      note.style.visibility = some ? 'visible' : 'hidden'; note.textContent = some ? K.note : ''; note.hidden = !some;
      nx.disabled = !st.costs.length;
    }
    K.o.forEach(function (o, i) {
      var b = btn('opt check', o, function () {
        var at = st.costs.indexOf(i);
        if (at !== -1) st.costs.splice(at, 1);
        else if (i === K.none) st.costs = [i];
        else st.costs = st.costs.filter(function (k) { return k !== K.none; }).concat(i);
        save(); paint();
      });
      b.setAttribute('role', 'checkbox'); box.appendChild(b);
    });
    function finish() { track('completed'); tally('answers', { a: st.ans.length ? st.ans : Object.keys(st.ans).map(function (k) { return st.ans[k]; }), c: st.costs }); go(12); }
    var nav = el('div', 'nav'), right = el('div', 'navr'); add(right, sk, nx);
    add(nav, btn('ghost', UI.back, function () { go(10); }), right);
    add(s, hd, el('p', 'sub', K.sub), box, note, nav); paint(); show(s, 10 / 11 * 100);
  }

  function resultsPage() {
    var s = el('section', 'results'), R = H.results(st.ans);
    add(s, el('p', 'kicker', C.results.kicker), el('h1', 'big', C.results.h));
    R.forEach(function (r) {
      var a = el('article', 'res ' + r.state), top = el('div', 'restop');
      add(top, el('h2', null, r.name), el('span', 'tag', r.label)); a.appendChild(top);
      r.text.forEach(function (t, i) { a.appendChild(el('p', i === 0 && r.gap ? 'insight' : null, t)); });
      var dl = el('dl');
      r.answers.forEach(function (x) { add(dl, el('dt', null, x.q), el('dd', null, x.a)); });
      a.appendChild(dl);
      if (r.note) a.appendChild(el('p', 'fine', r.note));
      s.appendChild(a);
    });
    var holder = el('div', 'commit'); holder.id = 'commit'; s.appendChild(holder);
    s.appendChild(book());
    s.appendChild(shareBox());
    if (!st.h) s.appendChild(signUp());
    var foot = el('div', 'again'); add(foot, btn('ghost', UI.back, function () { go(11); }), btn('ghost', UI.again, function () { st = fresh(st); save(); render(); }));
    s.appendChild(foot);
    show(s, 100); commitUi(holder, R); track('result_shown');
  }

  function commitUi(box, R) {
    box.replaceChildren();
    var saves = el('div', 'saves'), status = el('p', 'fine status'), shot = el('div', 'shot'); status.setAttribute('role', 'status');
    if (!st.line) {
      var hd = el('h2', 'sec', C.commit.h), list = el('div', 'options'), own = el('div', 'own'), lab = el('label', null, UI.ownLabel), inp = el('input'), err = el('p', 'err', UI.ownError);
      hd.id = 'ch'; list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-labelledby', 'ch'); inp.type = 'text'; inp.maxLength = 120; inp.id = 'own'; lab.htmlFor = 'own'; inp.value = st.own || ''; err.hidden = true;
      var all = C.commit.o.concat(UI.own), make = btn('btn wide', UI.create, function () {
        var line = H.commitment(st.pick === 5 ? inp.value : C.commit.o[st.pick]);
        if (!line) { err.hidden = false; inp.focus(); return; }
        st.line = line; save(); track('commitment_created'); tally('commit', { k: st.pick }); commitUi(box, R);
        var c = d.getElementById('card'); c.tabIndex = -1; c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'start', behavior: w.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
      function paint() { list.querySelectorAll('.opt').forEach(function (x, k) { x.setAttribute('aria-checked', k === st.pick ? 'true' : 'false'); }); own.hidden = st.pick !== 5; make.disabled = st.pick == null; }
      all.forEach(function (o, i) { var b = btn('opt', o, function () { st.pick = i; err.hidden = true; save(); paint(); if (i === 5) inp.focus(); }); b.setAttribute('role', 'radio'); list.appendChild(b); });
      inp.oninput = function () { st.own = inp.value; err.hidden = true; save(); };
      add(own, lab, inp, err); add(box, hd, list, own, make); paint();
    } else {
      var card = el('div', 'card'); card.id = 'card';
      add(card, el('p', 'kicker', C.card.kicker), el('h2', null, C.card.h), el('p', null, C.card.p), el('p', 'mine', st.line), el('p', null, C.card.end), el('p', 'mark', C.card.brand));
      add(box, card, el('h2', 'sec small', UI.save));
      saves.appendChild(btn('btn wide', UI.wall, function () { var b = this; busy(b, UI.wall, wallpaper().then(function (blob) {
        var img = el('img'); img.alt = H.cardText(st.line).replace(/\n+/g, ' '); img.src = w.URL.createObjectURL(blob); shot.replaceChildren(img, el('p', 'fine', UI.hold));
        give(blob, 'my-commitment.png'); track('wallpaper_saved'); })); }));
      saves.appendChild(btn('btn line wide', UI.copy, function () { var b = this; copy(H.cardText(st.line)).then(function () { b.textContent = UI.copied; track('commitment_copied'); setTimeout(function () { b.textContent = UI.copy; }, 1800); }, function () { status.textContent = UI.failed; }); }));
    }
    saves.appendChild(btn('btn line wide', UI.pdf, function () { var b = this; busy(b, UI.pdf, makePdf(R).then(function (blob) {
      var a = el('a', null, UI.open); a.href = w.URL.createObjectURL(blob); a.target = '_blank'; a.rel = 'noopener'; status.replaceChildren(a); give(blob, 'my-notes.pdf'); track('pdf_saved'); })); }));
    add(box, saves, shot, status);
    if (st.line) box.appendChild(btn('ghost', UI.change, function () { st.line = ''; save(); commitUi(box, R); d.getElementById('ch').scrollIntoView(); }));
    function busy(b, label, p) { b.disabled = true; b.textContent = UI.preparing; status.textContent = ''; p.catch(function (e) { w.__hcError = String(e && e.stack || e); status.textContent = UI.failed; }).then(function () { b.disabled = false; b.textContent = label; }); }
  }

  function book() {
    var B = C.book, s = el('aside', 'book'), p = el('p'), i = el('em', null, B.title), q = el('blockquote'), a = el('a', 'btn wide', B.cta);
    add(p, d.createTextNode(B.p2a), i, d.createTextNode(B.p2b)); add(q, el('p', null, B.quote), el('cite', null, B.by));
    a.href = CFG.bookUrl + '?utm_source=health_check&utm_medium=web&utm_campaign=' + CFG.campaign + '&utm_content=results_book'; a.rel = 'noopener'; a.referrerPolicy = 'no-referrer';
    a.addEventListener('click', function () { track('book_click_results'); });
    return add(s, el('h2', null, B.h), el('p', null, B.p1), p, el('p', 'strong', B.p3), q, a);
  }

  function shareUrl() { return CFG.publicUrl + '?s=shared_web'; }
  /** Shares the public address only: no answers, no result, no code. */
  function shareBox() {
    var s = el('div', 'share'), out = el('p', 'fine status'); out.setAttribute('role', 'status');
    add(s, btn('btn line wide', UI.share, function () {
      track('share_web');
      if (w.navigator.share) return void w.navigator.share({ title: C.welcome.h, url: shareUrl() }).catch(function (e) { if (e && e.name !== 'AbortError') link(); });
      link();
    }), out);
    function link() { copy(shareUrl()).then(function () { out.textContent = UI.linkCopied; }, function () { out.textContent = shareUrl(); }); }
    return s;
  }
  /** Optional, after the results, and only for visitors who didn't come from one of Onye's emails. Box starts unticked. */
  function signUp() {
    var f = el('form', 'signup'), l = el('label', null, UI.email), i = el('input'), t = el('label', 'tick'), c = el('input'), b = el('button', 'btn wide', UI.subscribe), m = el('p', 'fine status'), trap = el('input');
    f.noValidate = true; i.type = 'email'; i.id = 'em'; i.autocomplete = 'email'; i.maxLength = 160; l.htmlFor = 'em'; c.type = 'checkbox'; c.id = 'ok'; b.type = 'submit'; m.setAttribute('role', 'status');
    trap.type = 'text'; trap.name = 'website'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.className = 'trap'; trap.setAttribute('aria-hidden', 'true');
    add(t, c, el('span', null, UI.consent)); add(f, l, i, trap, t, b, m);
    if (st.joined) { f.replaceChildren(el('p', 'status', UI.joined)); return f; }
    f.onsubmit = function (e) {
      e.preventDefault(); m.textContent = '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(i.value.trim())) { m.textContent = UI.badEmail; i.focus(); return; }
      if (!c.checked) { m.textContent = UI.needTick; c.focus(); return; }
      b.disabled = true;
      (CFG.endpoint ? w.fetch(CFG.endpoint, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ action: 'subscribe', email: i.value.trim(), consent: true, sid: st.sid, src: st.src, website: trap.value }) }).then(function (r) { return r.json(); }) : Promise.reject(new Error('off')))
        .then(function (r) { if (!r || !r.ok) throw new Error('refused'); st.joined = true; save(); f.replaceChildren(el('p', 'status', UI.joined)); })
        .catch(function () { b.disabled = false; m.textContent = UI.failed; });
    };
    return f;
  }

  /* ---- saving */
  function copy(t) {
    if (w.navigator.clipboard && w.isSecureContext) return w.navigator.clipboard.writeText(t).catch(function () { return old(); });
    return old();
    function old() { var x = el('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; d.body.appendChild(x); x.select(); var ok = d.execCommand('copy'); x.remove(); return ok ? Promise.resolve() : Promise.reject(new Error('copy')); }
  }
  function give(blob, name) { var a = el('a'); a.href = w.URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click(); a.remove(); }

  function wrap(ctx, text, max) { var out = [], line = ''; text.split(' ').forEach(function (word) {
    while (ctx.measureText(word).width > max) { var k = word.length; while (k > 1 && ctx.measureText(word.slice(0, k)).width > max) k--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, k)); word = word.slice(k); }
    var t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > max && line) { out.push(line); line = word; } else line = t; }); if (line) out.push(line); return out; }

  /** 1290 x 2796 phone wallpaper. Words sit below the clock and above the lock-screen buttons. */
  function wallpaper() {
    return Promise.all([d.fonts.load('600 90px YMSFraunces'), d.fonts.load('400 50px YMSSans'), d.fonts.load('600 50px YMSSans')]).then(function () {
      var W = 1290, Ht = 2796, c = el('canvas'), x = c.getContext('2d'), size = 1; c.width = W; c.height = Ht;
      x.fillStyle = '#dce4d8'; x.fillRect(0, 0, W, Ht); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      function blocks(k) { return [
        { f: '600 ' + 30 * k + 'px YMSSans', c: '#806137', t: C.card.kicker, lh: 46 * k, gap: 62 * k, sp: 6 },
        { f: '600 ' + 108 * k + 'px YMSFraunces', c: '#111827', t: C.card.h, lh: 122 * k, gap: 66 * k },
        { f: '400 ' + 46 * k + 'px YMSSans', c: '#111827', t: C.card.p, lh: 68 * k, gap: 62 * k },
        { f: '600 ' + 60 * k + 'px YMSFraunces', c: '#111827', t: st.line, lh: 78 * k, gap: 62 * k },
        { f: '400 ' + 46 * k + 'px YMSSans', c: '#111827', t: C.card.end, lh: 68 * k, gap: 0 }]; }
      var B, total, top = 920, room = 1330;
      do { B = blocks(size); total = 0; B.forEach(function (b) { x.font = b.f; b.l = wrap(x, b.t, W - 260); total += b.l.length * b.lh + b.gap; }); size -= 0.05; } while (total > room && size > 0.5);
      var y = top + (room - total) / 2;
      B.forEach(function (b) { x.font = b.f; x.fillStyle = b.c; if ('letterSpacing' in x) x.letterSpacing = (b.sp || 0) + 'px'; b.l.forEach(function (l) { y += b.lh; x.fillText(l, W / 2, y - b.lh * 0.25); }); y += b.gap; });
      x.fillStyle = '#9b7a45'; x.fillRect(W / 2 - 60, 2330, 120, 4);
      x.font = '600 28px YMSSans'; x.fillStyle = '#111827'; if ('letterSpacing' in x) x.letterSpacing = '7px'; x.fillText(C.card.brand, W / 2, 2392);
      return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(new Error('image')); }, 'image/png'); });
    });
  }

  var libs = null;
  function b64(url) { return w.fetch(url).then(function (r) { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }).then(function (b) { var s = '', a = new Uint8Array(b); for (var i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return w.btoa(s); }); }
  function loadLibs() {
    libs = libs || Promise.all([new Promise(function (ok, no) { if (w.jspdf) return ok(); var s = el('script'); s.src = ASSET + 'jspdf.umd.min.js'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('pdf')); }; d.head.appendChild(s); }),
      b64(ASSET + 'fonts/Fraunces-600.ttf'), b64(ASSET + 'fonts/DMSans-400.ttf'), b64(ASSET + 'fonts/DMSans-600.ttf')]);
    libs.catch(function () { libs = null; }); return libs;
  }
  /** Phone-sized pages, real text, live book link. */
  function makePdf(R) {
    return loadLibs().then(function (L) {
      var W = 420, P = 820, M = 34, y = 0, D = new w.jspdf.jsPDF({ unit: 'pt', format: [W, P], compress: true });
      [['Fraunces-600.ttf', 'F', L[1]], ['DMSans-400.ttf', 'S', L[2]], ['DMSans-600.ttf', 'B', L[3]]].forEach(function (f) { D.addFileToVFS(f[0], f[2]); D.addFont(f[0], f[1], 'normal'); });
      D.setProperties({ title: 'My notes', author: 'Your Mind Story' }); D.setLanguage('en-GB');
      function clean(t) { return String(t).replace(/[^\u0020-\u007e\u00a0-\u017f\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, '').replace(/\s+/g, ' ').trim(); }
      function page(first, bg) { if (!first) D.addPage([W, P]); if (bg) { D.setFillColor(bg); D.rect(0, 0, W, P, 'F'); } D.setFont('B'); D.setFontSize(9); D.setTextColor('#111827'); D.text(C.card.brand, M, 36, { charSpace: 1.4 }); D.setDrawColor(bg ? '#b9c6b3' : '#e7e8e6'); D.line(M, 50, W - M, 50); y = 84; }
      function text(t, font, size, col, lh, x, max) { D.setFont(font); D.setFontSize(size); D.setTextColor(col); var ls = D.splitTextToSize(clean(t), max || W - 2 * M - ((x || M) - M)); ls.forEach(function (l) { D.text(l, x || M, y); y += size * (lh || 1.45); }); return ls.length; }
      function height(t, font, size, lh, max) { D.setFont(font); D.setFontSize(size); return D.splitTextToSize(clean(t), max).length * size * (lh || 1.45); }
      page(true); text(C.results.kicker, 'B', 9, '#806137'); y += 12; text(C.results.h, 'F', 25, '#111827', 1.18); y += 6;
      R.forEach(function (r) {
        var mw = W - 2 * M - 14, need = 46 + r.text.reduce(function (a, t) { return a + height(t, 'S', 12.5, 1.45, mw) + 5; }, 0) + r.answers.reduce(function (a, x) { return a + height(x.q, 'S', 10.5, 1.4, mw) + 20; }, 0) + (r.note ? 18 : 0);
        if (y + need > P - 40) page();
        var y0 = y - 12; y += 4; text(r.name, 'F', 17, '#111827', 1.2, M + 14); y += 1; text(r.label, 'B', 10.5, '#806137', 1.7, M + 14); y += 2;
        r.text.forEach(function (t, i) { text(t, i === 0 && r.gap ? 'B' : 'S', 12.5, '#111827', 1.45, M + 14); y += 5; });
        r.answers.forEach(function (x) { text(x.q, 'S', 10.5, '#62666d', 1.4, M + 14); text(x.a, 'B', 10.5, '#111827', 1.55, M + 14); y += 2; });
        if (r.note) text(r.note, 'S', 10.5, '#62666d', 1.5, M + 14);
        D.setFillColor(r.gap ? '#9b7a45' : '#879782'); D.rect(M, y0, 3, y - y0 - 6, 'F'); y += 20;
      });
      if (st.line) {
        page(false, '#dce4d8'); y = 250; text(C.card.kicker, 'B', 10, '#806137'); y += 20; text(C.card.h, 'F', 34, '#111827', 1.2); y += 10; text(C.card.p, 'S', 15, '#111827', 1.55); y += 14;
        text(st.line, 'F', 20, '#111827', 1.35); y += 14; text(C.card.end, 'S', 15, '#111827', 1.55);
      }
      page(); var B = C.book; y = 110; text(B.h, 'F', 25, '#111827', 1.2); y += 8; text(B.p1, 'S', 13.5, '#111827', 1.55); y += 9; text(B.p2a + B.title + B.p2b, 'S', 13.5, '#111827', 1.55); y += 9; text(B.p3, 'B', 13.5, '#111827', 1.55);
      y += 22; var qy = y - 16; text(B.quote, 'F', 16, '#111827', 1.35, M + 14); y += 4; text(B.by, 'S', 11.5, '#62666d', 1.5, M + 14); D.setFillColor('#9b7a45'); D.rect(M, qy, 3, y - qy - 10, 'F');
      y += 20; D.setFillColor('#111827'); D.rect(M, y, W - 2 * M, 52, 'F'); D.setFont('B'); D.setFontSize(14); D.setTextColor('#ffffff'); D.text(B.ctaPdf, W / 2, y + 31, { align: 'center' });
      D.link(M, y, W - 2 * M, 52, { url: CFG.pdfBookUrl });
      y += 52 + 34;
      [[UI.share, CFG.pdfShareUrl], [UI.returnTo, CFG.publicUrl + '?s=pdf']].forEach(function (k) {
        D.setDrawColor('#111827'); D.rect(M, y, W - 2 * M, 46, 'S'); D.setFont('B'); D.setFontSize(12.5); D.setTextColor('#111827'); D.text(k[0], W / 2, y + 28, { align: 'center' });
        D.link(M, y, W - 2 * M, 46, { url: k[1] }); y += 58;
      });
      return D.output('blob');
    });
  }

  function render() { var n = st.step; if (n <= 0) return welcome(); if (n <= 10) { for (var i = 0; i < n - 1; i++) if (st.ans[i] == null) { st.step = i + 1; return question(i + 1); } return question(n); } if (n === 11) return costs(); return resultsPage(); }
  w.__hcTest = { pdf: function () { return makePdf(H.results(st.ans)); }, wallpaper: wallpaper };
  render();
})(window, document);
