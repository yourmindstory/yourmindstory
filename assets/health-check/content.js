/* Relationship Health Check: approved copy (Campaign handover v1.0, 1 Jan 2027, section 3) and result rules.
 * LOCKED strings are verbatim. Anything under UI or NOTES is proposed interface wording awaiting Onye's sign-off.
 * No answers ever leave this file's callers: results are worked out in the browser. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.YMS_HC = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TITLE = 'The Bare Minimum: The Five Non-Negotiables a Woman Needs to Stay Healthy in Love';
  var C = {
    welcome: {
      kicker: 'Peace of mind in love.', h: 'Your Relationship Health Check',
      p: ['When was the last time you thought about how your relationship was affecting you?',
        'Take a few minutes to check whether the five non-negotiables you need to stay healthy in love are present in your relationship.',
        'Whether you\u2019re with someone now or reflecting on a previous relationship, answer according to what you\u2019ve actually experienced, rather than what you hope could happen.'],
      cta: 'Let\u2019s focus on you'
    },
    areas: [
      { key: 'consistency', name: 'Consistency', insight: 'You shouldn\u2019t have to spend your time wondering which version of someone you\u2019re going to get.' },
      { key: 'presence', name: 'Emotional presence', insight: 'You shouldn\u2019t have to carry the emotional weight of a relationship on your own.' },
      { key: 'safety', name: 'Emotional safety', insight: 'You shouldn\u2019t have to shrink yourself to maintain a connection.',
        expanded: ['You shouldn\u2019t have to shrink to stay connected.',
          'Your answers suggest that you don\u2019t always feel able to express yourself freely.',
          'Emotional safety means being able to talk about what matters to you without being afraid of the consequences.',
          'You are not asking for too much by wanting that.'] },
      { key: 'repair', name: 'Repair', insight: 'You shouldn\u2019t have to pretend something didn\u2019t hurt just to keep the peace.' },
      { key: 'reliability', name: 'Reliability', insight: 'You shouldn\u2019t have to constantly interpret someone\u2019s behaviour to know where you stand.' }
    ],
    questions: [
      { a: 0, q: 'Can you generally predict how this person will treat you?' },
      { a: 0, q: 'Does their effort remain consistent after periods of closeness?' },
      { a: 1, q: 'Can you have difficult conversations without them shutting down or withdrawing?' },
      { a: 1, q: 'When you\u2019re upset, do you feel emotionally supported?' },
      { a: 2, q: 'Can you express how you feel without worrying about their reaction?' },
      { a: 2, q: 'Can you be fully yourself without having to manage how much you say, feel or need?' },
      { a: 3, q: 'When something hurts you, is it acknowledged and addressed?' },
      { a: 3, q: 'After a disagreement, do you both make an effort to restore the connection?' },
      { a: 4, q: 'Do their words and actions match?' },
      { a: 4, q: 'Do you generally know where you stand without having to ask or guess?' }
    ],
    options: ['Almost always', 'Most of the time', 'Sometimes', 'Rarely', 'Almost never', 'I don\u2019t know yet / not applicable'],
    costs: { h: 'What has this been costing you?', sub: 'Select anything you\u2019ve experienced.',
      o: ['I\u2019ve lost sleep', 'I spend too much time overthinking', 'I\u2019ve struggled to concentrate', 'I\u2019ve questioned my own worth',
        'I\u2019ve stopped expressing what I need', 'I\u2019ve felt emotionally exhausted', 'I\u2019ve neglected things that matter to me', 'None of these'],
      none: 7, note: 'These experiences matter. Your wellbeing deserves to be part of how you evaluate a relationship.' },
    results: { kicker: 'YOUR PERSONAL RESULTS', h: 'What your answers tell you' },
    labels: { high: 'Usually present', some: 'Sometimes present', low: 'Often missing', mixed: 'Mixed / varies', none: 'Not enough information yet' },
    commit: { h: 'What will you do differently for yourself?',
      o: ['Stop dismissing what I feel', 'Stop questioning whether my needs are reasonable', 'Make my wellbeing part of my relationship decisions',
        'Pay attention to what someone consistently does', 'Make time for the things that matter to me'] },
    card: { kicker: 'MY COMMITMENT TO MYSELF', h: 'My peace matters.',
      p: 'I commit to protecting my wellbeing, listening to myself and taking my needs seriously.', end: 'I deserve to be healthy in love.', brand: 'YOUR MIND STORY' },
    book: { h: 'You are not asking for too much.',
      p1: 'There\u2019s a difference between compromising in a relationship and compromising your health to maintain one.',
      p2a: 'I wrote ', title: TITLE, p2b: ' to help you recognise that difference, understand why these five things matter and advocate for yourself.',
      p3: 'Because you deserve peace of mind in love.',
      quote: '\u201cYour book just validated boundaries that I did not have.\u201d', by: 'Jan, reader of The Bare Minimum', cta: 'Read The Bare Minimum | \u00a34.99', ctaPdf: 'Read The Bare Minimum' },   // no price in the PDF: saved copies must stay right (Onye, 1 Jan 2027)
    /* PROPOSED wording (not in the handover): buttons, and the two lines the handover asks for but doesn't word. */
    UI: { back: 'Back', next: 'Next', skip: 'Skip', see: 'See my results', of: 'Question {n} of 10', own: 'Write my own', ownLabel: 'I will', create: 'Create my commitment',
      change: 'Change my commitment', save: 'Keep this with you', pdf: 'Save my results as a PDF', wall: 'Save as a phone wallpaper', copy: 'Copy my commitment', copied: 'Copied',
      preparing: 'Preparing\u2026', hold: 'If it didn\u2019t save, press and hold the picture.', failed: 'That didn\u2019t work. Please try again.', open: 'Open my PDF', again: 'Start again', share: 'Share the free Relationship Health Check', returnTo: 'Take the Relationship Health Check again', linkCopied: 'Link copied',
      email: 'Your email', subscribe: 'Subscribe', joined: 'Thank you. You\u2019re subscribed.', badEmail: 'Please enter your email address.', needTick: 'Please tick the box so I can email you.',
      /* Same consent sentence as the live consultation (owner approved 26 Dec 2026). */
      consent: 'Keep helping me. Send me practical support, tools and invitations too. I can unsubscribe anytime.', privacy: 'Your answers stay on this device. They aren\u2019t sent to me.', ownError: 'Write your commitment first.' },
    NOTES: { high: 'Your answers show this is something you can usually count on.',
      none: 'You don\u2019t have to assume it\u2019s there or missing. Pay attention to what you actually experience.',
      partial: 'You weren\u2019t sure about the other question yet.' }
  };

  function group(v) { return v === 0 || v === 1 ? 'high' : v === 2 ? 'some' : v === 3 || v === 4 ? 'low' : null; }

  /** Result per non-negotiable. Never averages: a low answer always shows. Order: missing, mixed with a low answer, mixed/sometimes, present, unknown. */
  function results(ans) {
    return C.areas.map(function (area, i) {
      var qs = C.questions.map(function (q, n) { return { n: n, q: q.q, a: q.a, v: ans[n] }; }).filter(function (q) { return q.a === i; });
      var gs = qs.map(function (q) { return group(q.v); }), known = gs.filter(Boolean), state;
      if (!known.length) state = 'none';
      else if (known.length === 2 && known[0] !== known[1]) state = 'mixed';
      else state = known[0];
      var hasLow = known.indexOf('low') !== -1, gap = known.some(function (g) { return g !== 'high'; });
      var rank = state === 'low' ? 0 : state === 'mixed' && hasLow ? 1 : gap ? 2 : state === 'high' ? 3 : 4;
      return { key: area.key, name: area.name, state: state, label: C.labels[state], gap: gap, partial: known.length === 1, rank: rank, i: i,
        text: gap ? (area.expanded || [area.insight]) : [state === 'high' ? C.NOTES.high : C.NOTES.none],
        note: known.length === 1 ? C.NOTES.partial : '',
        answers: qs.map(function (q) { return { q: q.q, a: C.options[q.v] }; }) };
    }).sort(function (x, y) { return x.rank - y.rank || x.i - y.i; });
  }

  /** Turns a chosen or typed action into "I will ...". */
  function commitment(text) {
    var s = String(text || '').replace(/\s+/g, ' ').trim().replace(/^(i\s+will|i[\u2019']ll|will)\s+/i, '').replace(/[.\s]+$/, '').slice(0, 140).trim();
    if (!s) return '';
    if (/^[A-Z][a-z]/.test(s) && !/^I[\u2019' ]/.test(s)) s = s.charAt(0).toLowerCase() + s.slice(1);
    return 'I will ' + s + (/[!?]$/.test(s) ? '' : '.');
  }
  function cardText(line) { return [C.card.kicker, '', C.card.h, '', C.card.p, '', line, '', C.card.end, '', C.card.brand].join('\n'); }
  return { C: C, results: results, commitment: commitment, cardText: cardText, group: group };
});
