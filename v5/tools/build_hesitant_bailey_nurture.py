#!/usr/bin/env python3
"""Build Hesitant Bailey's 14 nurture emails (Email Master V22).

- Shared: Ashley V17 Section D emails 1, 5-14 with Section C links, word for word.
  Email 5 takes the approved subject 'But do you act like you have self-worth?' (preheader and body unchanged).
- Own: emails 2, 3, 4 from the owner handover (v5/copy/hesitant_bailey_v22_handover.txt).
Outputs v5/emails/nurture/hesitant_bailey/."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_ashley_nurture as A
import build_bailey_nurture as B

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
B.HANDOVER = os.path.join(ROOT, 'copy', 'hesitant_bailey_v22_handover.txt')
B.OUT = os.path.join(ROOT, 'emails', 'nurture', 'hesitant_bailey')
B.OWN = [2, 3, 4]
B.NO_PURCHASE = set()
SUBJ5 = 'But do you act like you have self-worth?'
PRE5 = 'Imagine knowing your worth and actually acting like you know it.'


def utm(n, content):
    return '%s?utm_source=mailerlite&utm_medium=email&utm_campaign=v5_nurture_hesitant_bailey_e%02d&utm_content=%s' % (B.DEST, n, content)
B.utm = utm


def handover_emails():
    t = open(B.HANDOVER, encoding='utf-8').read()
    chunk = t[t.index('2. Approved Hesitant Bailey-specific emails'):t.index('3. Design and purchase links')]
    parts = re.split(r'\n(?=Email \d+\n\nSubject: )', chunk)[1:]
    out = {}
    for p in parts:
        blocks = [b.strip() for b in re.split(r'\n\s*\n', p.strip()) if b.strip()]
        n = int(blocks[0].split()[1])
        out[n] = {'n': n, 'subject': blocks[1][9:], 'preheader': blocks[2][11:], 'paras': blocks[3:]}
    assert sorted(out) == [2, 3, 4]
    # Email 5 amendment, read from the handover so nothing is retyped
    assert ('Subject: ' + SUBJ5) in t and ('Preheader: ' + PRE5) in t
    return out


if __name__ == '__main__':
    ashley = {e['n']: e for e in A.section_d(open(B.MASTER, encoding='utf-8').read())}
    assert ashley[5]['preheader'] == PRE5
    own = handover_emails()
    os.makedirs(B.OUT, exist_ok=True)
    man = []
    for n in range(1, 15):
        if n in own:
            e = own[n]; doc, links = B.build_own(e, None); src = 'handover'
            sig = e['paras'][-1].split('\n'); sig = ['Onye \U0001F49C'] + sig[1:]
        else:
            e = dict(ashley[n]); src = 'Ashley V17 Section D'
            if n == 5: e['subject'] = SUBJ5; src += ' (subject amended)'
            doc, links = B.build_shared(e); sig = []
        ok, got, want = B.copy_check(e, doc, links, sig)
        if not ok:
            for i, (g, w) in enumerate(zip(got, want)):
                if g != w: print('DIFF', n, i, repr(g)[:140], '|', repr(w)[:140]); break
            print('len', len(got), len(want)); sys.exit(1)
        open(os.path.join(B.OUT, 'e%02d.html' % n), 'w', encoding='utf-8').write(doc)
        pt = re.sub(r'(utm_content=purchase_(?:early|middle))\.(\n|$)', r'\1\2', B.plain(doc))
        open(os.path.join(B.OUT, 'e%02d.txt' % n), 'w', encoding='utf-8').write(pt)
        man.append({'n': n, 'source': src, 'subject': e['subject'], 'preheader': e['preheader'], 'early_links': links, 'plain_len': len(pt)})
    json.dump(man, open(os.path.join(B.OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    for m in man: print('H%02d IDENTICAL  %-34s %-46s plain=%d' % (m['n'], m['source'][:34], m['subject'][:46], m['plain_len']))
