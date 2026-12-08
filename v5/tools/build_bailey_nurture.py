#!/usr/bin/env python3
"""Build Bailey's 14 nurture emails.

Sources (wording is copied, never edited):
- Shared emails 1, 5, 6, 7*, 9-14: Ashley locked copy, Email Master V20 Section D, with the Section C link placement.
- Bailey-specific emails 2, 3, 4, 8 and the Bailey Email 7 link amendment: owner's handover (v5/copy/bailey_v21_handover.txt).
  In the handover, a paragraph written  "Sentence." (https://yourmindstory.co.uk/return-to-yourself)  is the early purchase link.
- Email 2 has no purchase link or button (owner's deliberate exception).
- A signature written as just "Onye" in the handover takes the universal signature from Section F.
Outputs v5/emails/nurture/bailey/eNN.html, eNN.txt and manifest.json.
"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_email_design import P, BTN, INLINE, HEADER, MKT_FOOTER, plain
import build_ashley_nurture as A

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MASTER = '/home/claude/YMS_Email_Master_v20_Q13_Amendment_2026-12-08.txt'
HANDOVER = os.path.join(ROOT, 'copy', 'bailey_v21_handover.txt')
OUT = os.path.join(ROOT, 'emails', 'nurture', 'bailey')
DEST = A.DEST
SHARED = [1, 5, 6, 9, 10, 11, 12, 13, 14]
OWN = [2, 3, 4, 7, 8]
NO_PURCHASE = {2}
UNIVERSAL_SIG = ['Onye', 'Cognitive Behavioural Hypnotherapist', 'Your Mind Story']
LINK_RE = re.compile(r'^"(.+?)\.?" \((https://yourmindstory\.co\.uk/return-to-yourself)\)$')


def handover_emails():
    t = open(HANDOVER, encoding='utf-8').read()
    chunk = t[t.index('4. Bailey-specific emails'):t.index('5. Universal email design')]
    parts = re.split(r'\n(?=Email \d+\n\nSubject: )', chunk)[1:]
    out = {}
    for p in parts:
        p = p.split('\nImplementation:', 1)[0]
        blocks = [b.strip() for b in re.split(r'\n\s*\n', p.strip()) if b.strip()]
        n = int(blocks[0].split()[1])
        assert blocks[1].startswith('Subject: ') and blocks[2].startswith('Preheader: ')
        out[n] = {'n': n, 'subject': blocks[1][9:], 'preheader': blocks[2][11:], 'paras': blocks[3:]}
    assert sorted(out) == OWN, sorted(out)
    return out


def utm(n, content):
    return '%s?utm_source=mailerlite&utm_medium=email&utm_campaign=v5_nurture_bailey_e%02d&utm_content=%s' % (DEST, n, content)


def link_p(n, text, content='purchase_early'):
    return '<p style="margin:0 0 18px"><a href="%s" %s>%s</a>.</p>' % (utm(n, content), INLINE, A.esc(text))


def sig_html(lines):
    lines = list(lines); lines[0] = 'Onye &#x1F49C;'
    return P + '<br>'.join([lines[0]] + [A.esc(x) for x in lines[1:]]) + '</p>'


def wrap(e, inner):
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>%s</title></head><body style="margin:0;padding:0;background:#ffffff">'
            '<div style="display:none;max-height:0;overflow:hidden">%s</div>'
            '<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:8px 16px 32px">'
            '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#111827;font-size:16px;line-height:1.65;text-align:left">'
            '%s%s%s</div></td></tr></table></body></html>') % (A.esc(e['subject']), A.esc(e['preheader']), HEADER, inner, MKT_FOOTER)


def build_shared(e):
    """Ashley locked copy and link placement, Bailey tracking."""
    n, out, used = e['n'], [], {'early': 0, 'middle': 0, 'button': 0}
    anchor, early_text = A.EARLY[n]
    for para in e['paras']:
        txt = para.strip()
        if re.fullmatch(r'\[([^\]|]+?)(?: \| (£\d+))?\]', txt):
            out.append(BTN % (utm(n, 'purchase_button'), A.esc(txt[1:-1]))); used['button'] += 1; continue
        if txt.startswith('Onye\n'):
            out.append(sig_html(txt.split('\n'))); continue
        if txt.startswith('Hi [First name],'):
            out.append(P + "Hi {$name|default('love')},</p>"); continue
        body = A.md_links(txt).replace('\n', '<br>')
        if (n == 1 and txt in A.BOLD1) or (n == 12 and txt in A.HEAD12):
            body = '<strong>%s</strong>' % body
        out.append(P + body + '</p>')
        if txt == anchor or txt.replace('\n', ' ') == anchor:
            out.append(link_p(n, early_text)); used['early'] += 1
        if n == 12 and txt == A.MIDDLE12[0]:
            out.append(link_p(n, A.MIDDLE12[1], 'purchase_middle')); used['middle'] += 1
    assert used['early'] == 1 and used['button'] == 1 and used['middle'] == (1 if n == 12 else 0), (n, used)
    return wrap(e, ''.join(out)), [early_text] + ([A.MIDDLE12[1]] if n == 12 else [])


def build_own(e, ashley_sig):
    n, out, used, links = e['n'], [], {'early': 0, 'button': 0}, []
    for para in e['paras']:
        txt = para.strip()
        m = LINK_RE.match(txt)
        if m:
            out.append(link_p(n, m.group(1))); used['early'] += 1; links.append(m.group(1)); continue
        if re.fullmatch(r'\[([^\]|]+?)(?: \| (£\d+))?\]', txt):
            out.append(BTN % (utm(n, 'purchase_button'), A.esc(txt[1:-1]))); used['button'] += 1; continue
        if txt == 'Onye':
            out.append(sig_html(ashley_sig or UNIVERSAL_SIG)); continue
        if txt.startswith('Onye\n'):   # signature written out in full: as written, with the approved heart
            out.append(sig_html(txt.split('\n'))); continue
        if txt.startswith('Hi [First name],'):
            out.append(P + "Hi {$name|default('love')},</p>"); continue
        out.append(P + A.md_links(txt).replace('\n', '<br>') + '</p>')
    want = (0, 0) if n in NO_PURCHASE else (1, 1)
    assert (used['early'], used['button']) == want, (n, used)
    return wrap(e, ''.join(out)), links


def copy_check(e, doc, links, sig):
    got = [html.unescape(re.sub(r'<[^>]+>', '', x.replace('<br>', '\n'))).strip() for x in re.findall(r'<p[^>]*>(.*?)</p>', doc, re.S)]
    got = [g for g in got if not g.startswith('Your Mind Story ·') and not g.startswith('If I')]
    want = []
    for para in e['paras']:
        t = para.strip()
        m = LINK_RE.match(t)
        if m: t = m.group(1) + '.'
        t = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'\1', t)
        if re.fullmatch(r'\[[^\]]+\]', t): t = t[1:-1]
        if t.startswith('Hi [First name],'): t = "Hi {$name|default('love')},"
        if t == 'Onye': t = '\n'.join(sig)
        if t.startswith('Onye\n'): t = t.replace('Onye\n', 'Onye \U0001F49C\n', 1)
        want.append(t)
    if links and e['n'] not in OWN:   # shared emails: the inserted early/middle link paragraphs
        got = [g for g in got if g not in {l + '.' for l in links}]
    return got == want, got, want


if __name__ == '__main__':
    ashley = {e['n']: e for e in A.section_d(open(MASTER, encoding='utf-8').read())}
    own = handover_emails()
    os.makedirs(OUT, exist_ok=True)
    man = []
    for n in range(1, 15):
        if n in OWN:
            e = own[n]
            # Email 7 is Ashley's locked copy with a moved link: keep Ashley's signature for it.
            asig = ashley[7]['paras'][-1].split('\n') if n == 7 else None
            if n == 7:
                body_a = [p for p in ashley[7]['paras']]
                body_b = [p for p in e['paras'] if not LINK_RE.match(p.strip())]
                assert body_a[:-1] == body_b[:-1] and e['subject'] == ashley[7]['subject'] and e['preheader'] == ashley[7]['preheader'], 'Bailey 7 must equal Ashley 7 apart from the link'
            doc, links = build_own(e, asig)
            sig = (asig or UNIVERSAL_SIG); sig = ['Onye \U0001F49C'] + sig[1:]
            src = 'handover'
        else:
            e = ashley[n]; doc, links = build_shared(e); sig = None; src = 'Ashley V17 Section D'
        ok, got, want = copy_check(e, doc, links, sig or [])
        if not ok:
            for i, (g, w) in enumerate(zip(got, want)):
                if g != w: print('DIFF', n, i, repr(g)[:140], '|', repr(w)[:140]); break
            print('len', len(got), len(want)); sys.exit(1)
        open(os.path.join(OUT, 'e%02d.html' % n), 'w', encoding='utf-8').write(doc)
        pt = plain(doc)
        pt = re.sub(r'(utm_content=purchase_(?:early|middle))\.(\n|$)', r'\1\2', pt)
        open(os.path.join(OUT, 'e%02d.txt' % n), 'w', encoding='utf-8').write(pt)
        man.append({'n': n, 'source': src, 'subject': e['subject'], 'preheader': e['preheader'], 'early_links': links,
                    'purchase': n not in NO_PURCHASE, 'plain_len': len(pt)})
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    for m in man: print('B%02d IDENTICAL  %-22s %-50s plain=%d' % (m['n'], m['source'][:22], m['subject'][:50], m['plain_len']))
