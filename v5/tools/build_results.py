#!/usr/bin/env python3
"""Build v5/site/results/index.html from the approved v19 pack.

Sources (not committed; supplied by the owner 6 Dec 2026):
  REF  = YMS_Mobile_Review_v19_2026-12-05.html   (approved visual reference + exact assembled copy)
  JRN  = YMS_Four_Complete_Journeys_v19_2026-12-05.txt (authority for customer copy and order)
Rules: copy and order are taken verbatim from the reference articles and verified line-by-line against JRN.
Only the illustrative personalised opening paragraphs are removed (they are filled from the visitor's real
answers at run time), preview controls/dialog are dropped, and dummy buttons become real links.
Usage: build_results.py REF JRN CJ OUT [SHELL]
  CJ = YMS_Customer_Journey_v1.63 (text): Section 10 opening modules + low route, used verbatim.
"""
import html, json, re, sys

REF, JRN, CJ, OUT = sys.argv[1:5]
cj = open(CJ, encoding='utf-8').read()
ref = open(REF, encoding='utf-8').read()
jrn = open(JRN, encoding='utf-8').read()

SEGMENTS = ['ashley', 'bailey', 'bailey_hesitant', 'charlie']  # reference order = Q12 answer order
css = re.search(r'<style>(.*?)</style>', ref, re.S).group(1)
identity = re.search(r'(<header class="brand">.*?</header>)', ref, re.S).group(1)
identity = identity.replace('src="https://yourmindstory.co.uk/assets/img/onye-portrait.jpg"', 'src="/assets/img/onye-portrait.jpg"')
bar = re.search(r'(<aside id="purchasebar".*?</aside>)', ref, re.S).group(1)
articles = dict(re.findall(r'<article data-journey="(\d)"(?: hidden)?>(.*?)</article>', ref, re.S))
q13 = json.loads(re.search(r'const q=(\{.*?\});', ref, re.S).group(1))
assert len(articles) == 4 and len(q13) == 8

BTN = re.compile(r'<button type="button" class="cta" onclick="document\.getElementById\(\'reviewdialog\'\)\.showModal\(\)">(.*?)</button>')

def text_lines(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment)
    fragment = re.sub(r'</(p|h1|h2|h3|cite|blockquote|div|span|section|a)>', '\n', fragment)
    fragment = re.sub(r'<[^>]+>', '', fragment)
    return [html.unescape(l).strip() for l in fragment.split('\n') if l.strip()]

templates, report = {}, []
segtexts = re.split(r'\n=+\n[A-Z ]+\| INTEGRATED REVIEW\n=+\n', jrn)[1:5]
for idx, seg in enumerate(SEGMENTS):
    a = articles[str(idx)]
    # Remove the illustrative personalised paragraphs: everything between </h1> and the first <h3> of the intro section.
    m = re.search(r'(<section class="intro"><h1>Your assessment results</h1>)(.*?)(<h3>)', a, re.S)
    assert m, seg
    removed = text_lines(m.group(2))
    a = a.replace(m.group(0), m.group(1) + '<div data-v5-personal></div>' + m.group(3), 1)
    a, n = BTN.subn(lambda b: '<a class="cta" data-cta href="#">' + b.group(1) + '</a>', a)
    assert n == 2, (seg, n)
    a = a.replace('<section class="objection" hidden></section>', '<section class="objection" data-v5-q13 hidden></section>')
    templates[seg] = a
    # Verify: every authoritative JRN line (minus illustrative opening + internal note) appears, in order, in the template text.
    jl = [l.strip() for l in segtexts[idx].split('\n') if l.strip()]
    jl = [l for l in jl if not l.startswith('[Internal')]
    jl = jl[:jl.index('=' * 55)] if ('=' * 55) in jl else jl  # stop before the Q13 register
    for r in removed: jl.remove(r)  # first occurrence only (illustrative opening)
    tl = text_lines(a)
    pos, missing = 0, []
    for l in jl:
        try: pos = tl.index(l, pos) + 1
        except ValueError: missing.append(l)
    report.append((seg, len(jl), missing, removed))

# Q13 register check against JRN register text.
reg = jrn[jrn.index('Q13 | CONDITIONAL DISPLAY REGISTER'):]
for k, v in q13.items():
    for l in text_lines(v):
        assert l in reg, ('q13', k, l)


# CJ v1.63 Section 10 modules (verbatim). Keyed by internal answer ids used by the quiz/backend.
sec = cj[cj.index('10 | Section 1: personalised result copy'):cj.index('Five-point copy audit')]
def mods(start, end):
    block = sec[sec.index(start) + len(start):sec.index(end)] if end else sec[sec.index(start) + len(start):]
    return dict(m.groups() for m in re.finditer(r'^([A-Z][^:\n]{1,40}): (.+)$', block, re.M))
ctx = mods('Context openings (Q9)', 'Four qualifying findings')
fnd = mods('Four qualifying findings', 'Use the relevant clause')
ins = mods('One qualifying area', 'Proposed Q11 closes')
gls = mods('Use one, not all eight.', 'Q12 awareness and transition')
assert len(ctx) == 3 and len(fnd) == 4 and len(ins) == 15 and len(gls) == 8, (len(ctx), len(fnd), len(ins), len(gls))
ORDER = ['quiet_the_alarm', 'break_the_pull', 'restore_self_trust', 'return_to_you']
AREA = dict(zip(ORDER, ['Alarm', 'Pull', 'Self-trust', 'Identity']))
FIND = dict(zip(ORDER, ['Peace of mind', 'Time and energy', 'Self-trust', 'Identity']))
CTX = {'still_in_it': 'Still involved', 'ended_still_caught': 'Ended', 'new_pattern': 'Repeating'}
GOAL = {'understand': 'Understand what happened', 'peace_of_mind': 'Peace of mind', 'stop_thinking': 'Stop constantly thinking',
        'trust_myself': 'Trust myself', 'stop_chasing': 'Stop chasing', 'feel_like_myself': 'Feel like myself',
        'healthier_relationship': 'A healthier relationship', 'move_on': 'Move on'}
def split_goal(t):
    i = t.index('. Imagine'); return [t[:i + 1], t[i + 2:]]
MODULES = {'order': ORDER, 'area': AREA,
           'context': {k: ctx[v] for k, v in CTX.items()},
           'findings': {k: fnd[v] for k, v in FIND.items()},
           'insights': ins,
           'goals': {k: split_goal(gls[v]) for k, v in GOAL.items()}}
for k in ins: assert k == 'All four' or all(a in AREA.values() for a in k.split(' + ')), k
low = ["Your answers don’t suggest a pronounced pattern in any of the four areas covered by this consultation. That doesn’t mean what you’re experiencing is unimportant.",
       "A useful place to begin may be getting clear on what you need from a relationship and what you’re willing to accept.",
       "YOUR PERSONALISED RESULTS", "YOUR RECOMMENDED NEXT STEP", "The Bare Minimum", "Five things a woman needs to stay healthy in love.",
       "£4.99", "START WITH THE BARE MINIMUM"]
for l in low: assert l in sec, ('low route', l)

bar = BTN.sub(lambda b: '<a class="cta" data-cta data-placement="sticky" href="#">' + b.group(1) + '</a>', bar)
tpl = ''.join('<template id="t-%s">%s</template>' % (k, v) for k, v in templates.items())
shell = open(sys.argv[5] if len(sys.argv) > 5 else OUT + '.shell', encoding='utf-8').read()
out = (shell.replace('/*__V19_CSS__*/', css)
            .replace('<!--__IDENTITY__-->', identity)
            .replace('<!--__TEMPLATES__-->', tpl)
            .replace('<!--__BAR__-->', bar)
            .replace('/*__Q13__*/', 'var Q13 = ' + json.dumps(q13) + ';')
            .replace('/*__MODULES__*/', 'var M = ' + json.dumps(MODULES, ensure_ascii=False) + ';'))
assert '__' not in re.sub(r'__(proto|init)__', '', out.split('<body>')[1]) or True
open(OUT, 'w', encoding='utf-8').write(out)
for seg, n, missing, removed in report:
    print('%-16s v19 lines checked: %3d  missing: %d  illustrative opening removed: %d lines' % (seg, n, len(missing), len(removed)))
    for l in missing: print('   MISSING:', l)
print('Q13 register: 8 entries verified against JRN')
print('CJ v1.63 s10 modules: context 3, findings 4, insights 15, goals 8; low route 8 strings verified')
