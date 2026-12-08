#!/usr/bin/env python3
"""Build Charlie's 14 nurture emails (Email Master V23).
Shared: Ashley V17 Section D emails 1, 5-14 (word for word, Section C links).
Own: emails 2, 3, 4 from the owner handover (v5/copy/charlie_v23_handover.txt), written in Markdown:
**bold** paragraphs are approved emphasis; [Text.](https://yourmindstory.co.uk/return-to-yourself) is the early purchase link."""
import json, os, re, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_ashley_nurture as A
import build_bailey_nurture as B

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
B.HANDOVER = os.path.join(ROOT, 'copy', 'charlie_v23_handover.txt')
B.OUT = os.path.join(ROOT, 'emails', 'nurture', 'charlie')
B.OWN = [2, 3, 4]; B.NO_PURCHASE = set()
B.LINK_RE = re.compile(r'^\[(.+?)\.?\]\((https://yourmindstory\.co\.uk/return-to-yourself)\)$')


def utm(n, content):
    return '%s?utm_source=mailerlite&utm_medium=email&utm_campaign=v5_nurture_charlie_e%02d&utm_content=%s' % (B.DEST, n, content)
B.utm = utm


def handover_emails():
    t = open(B.HANDOVER, encoding='utf-8').read()
    chunk = t[t.index('## 3. Charlie-specific emails'):t.index('## 4. Design and implementation')]
    parts = re.split(r'\n(?=### Email \d+\n)', chunk)[1:]
    out, bold = {}, {}
    for p in parts:
        blocks = [b.strip() for b in re.split(r'\n\s*\n', p.strip()) if b.strip()]
        n = int(blocks[0].split()[2])
        s = re.fullmatch(r'\*\*Subject:\*\* (.+)', blocks[1]).group(1)
        h = re.fullmatch(r'\*\*Preheader:\*\* (.+)', blocks[2]).group(1)
        paras, bset = [], set()
        for b in blocks[3:]:
            m = re.fullmatch(r'\*\*(.+)\*\*', b)
            if m: b = m.group(1); bset.add(b)
            paras.append(b)
        out[n] = {'n': n, 'subject': s, 'preheader': h, 'paras': paras}; bold[n] = bset
    assert sorted(out) == [2, 3, 4]
    return out, bold


if __name__ == '__main__':
    ashley = {e['n']: e for e in A.section_d(open(B.MASTER, encoding='utf-8').read())}
    own, bold = handover_emails()
    os.makedirs(B.OUT, exist_ok=True)
    man = []
    for n in range(1, 15):
        if n in own:
            e = own[n]; doc, links = B.build_own(e, None); src = 'handover'
            for bt in bold[n]:   # approved bold emphasis
                para = B.P + A.md_links(bt) + '</p>'
                assert doc.count(para) == 1, (n, bt); doc = doc.replace(para, B.P + '<strong>' + A.md_links(bt) + '</strong></p>')
            sig = ['Onye \U0001F49C'] + e['paras'][-1].split('\n')[1:]
        else:
            e = ashley[n]; doc, links = B.build_shared(e); sig = []; src = 'Ashley V17 Section D'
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
    for m in man: print('C%02d IDENTICAL  %-22s %-40s | %s' % (m['n'], m['source'][:22], m['subject'][:40], m['preheader'][:40]))
