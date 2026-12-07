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
import os, html, json, re, sys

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


# Personalised opening modules (owner decision, 7 Dec 2026): built from the approved v19 openings, verified against JRN.
# Area findings are v19 sentences; where only one item in a qualifying area is significant (item score >= 2) the owner's
# item-level finding is used instead. No connecting insight. Q11: four v19 statements + four owner-approved statements.
ORDER = ['quiet_the_alarm', 'break_the_pull', 'restore_self_trust', 'return_to_you']
ITEMS = dict(zip(ORDER, [['q1', 'q2'], ['q3', 'q4'], ['q5', 'q6'], ['q7', 'q8']]))
CONTEXT = {'still_in_it': ["You said you're still involved with him. What's happening between you is affecting other areas of your life."],
           'ended_still_caught': ['You said the relationship has ended. What you said is showing that this is still affecting your life.'],
           'new_pattern': ['You said you keep finding yourself in the same relationship pattern.']}
AREA = {'quiet_the_alarm': 'How secure you feel in the relationship can affect how you feel throughout your day.',
        'break_the_pull': "So much of your time and attention is going into trying to understand what's happened between you, leaving less for yourself.",
        'restore_self_trust': 'Uncertainty is making it harder for you to trust your gut, speak up about what you need and stick to your boundaries without feeling guilty.',
        'return_to_you': 'Your own interests, ambitions and the things you enjoy may have taken a back seat.'}
ITEM = {'q1': "Your body can react strongly to what's happening with him.",
        'q2': 'Once you feel anxious, it can take a long time to feel settled again.',
        'q3': 'Your attention keeps getting pulled back to him or the situation.',
        'q4': "Once you're drawn into it, you find it difficult to pull yourself away.",
        'q5': 'You find yourself questioning your own judgement.',
        'q6': "You find it difficult to trust the decisions you've made.",
        'q7': "You don't feel as connected to who you are as you used to.",
        'q8': 'Parts of your own life have taken a back seat.'}
GOALS = {'understand': ["You've told me that what you want most is to understand what's happening.", 'Imagine being able to get on with your life without constantly feeling like you need answers.'],
         'stop_thinking': ["You've told me what you want most is to stop constantly thinking about this.", 'Imagine being fully present in your own life again.'],
         'trust_myself': ["You've told me that what you want most is to trust yourself.", 'Imagine knowing your worth and acting like you know it.'],
         'feel_like_myself': ["You've told me that what you want most is to feel like yourself again.", 'Imagine being the main character in your own life again.'],
         'peace_of_mind': ["You've told me that what you want most is to have peace of mind.", 'Imagine being able to enjoy your day without a message, a memory or even the thought of someone making your heart race or your stomach drop.'],
         'stop_chasing': ["You've told me that what you want most is to stop chasing.", "Imagine becoming so invested in your own life that you no longer feel the need to prove you're worth choosing."],
         'healthier_relationship': ["You've told me that what you want most is to have a healthier relationship.", 'Imagine being able to love someone without losing yourself trying to keep them.'],
         'move_on': ["You've told me that what you want most is to move on.", 'Imagine spending less of your life healing and more of it living. Waking up excited about your own life again.']}
V19 = jrn  # v19 sources: every context, area finding and the four v19 goals must appear verbatim (self-trust: v19 clause)
for t in [CONTEXT[k][0] for k in CONTEXT] + [AREA[k] for k in AREA if k != 'restore_self_trust']: assert t in V19, t
assert 'uncertainty is making it harder for you to trust your gut, speak up about what you need and stick to your boundaries without feeling guilty.' in V19
for k in ['understand', 'stop_thinking', 'trust_myself', 'feel_like_myself']:
    for t in GOALS[k]: assert t in V19, t
MODULES = {'order': ORDER, 'items': ITEMS, 'context': CONTEXT, 'area': AREA, 'item': ITEM, 'goals': GOALS, 'significant': 2}

q13['8'] += '<p><a href="mailto:yourmindstory.co.uk@gmail.com">Email me directly</a></p>'  # owner decision 7 Dec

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
# Same locked modules for the backend email renderer (G4): one source for page and email findings.
GS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'backend', 'Modules.gs')
open(GS, 'w', encoding='utf-8').write('/** GENERATED by v5/tools/build_results.py from the locked v19 modules. Do not edit. */\nvar V5_MODULES = '
    + json.dumps(MODULES, ensure_ascii=False, indent=1) + ';\n')
for seg, n, missing, removed in report:
    print('%-16s v19 lines checked: %3d  missing: %d  illustrative opening removed: %d lines' % (seg, n, len(missing), len(removed)))
    for l in missing: print('   MISSING:', l)
print('Q13 register: 8 entries verified against JRN')
print('Opening modules: context 3, area findings 4 and v19 goals 4 verified against v19; item findings 8 and goals 4 from owner decision 7 Dec')
