#!/usr/bin/env python3
"""Build the post-purchase emails from the approved Post-Purchase Email Master (11 Dec 2026).
Wording is copied, never edited. Outputs v5/emails/nurture/pp<stage>/eNN.html (+ .txt, manifest.json).
NN = programme day (00..21); 01 = QTA tips supplement; 80 = standalone Day 0 (opening line about previous stages omitted)."""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_email_design import P, BTN, INLINE, HEADER, plain

HERE = os.path.dirname(os.path.abspath(__file__))
MASTER = os.path.join(HERE, '..', 'copy', 'post_purchase_master_2026-12-11.txt')
OUTROOT = os.path.join(HERE, '..', 'emails', 'nurture')
DEST = 'https://yourmindstory.co.uk/return-to-yourself'
FIRST_CHECKIN = 'https://yourmindstory.co.uk/checkin-quiet.html?point=baseline'   # verified live check-in link (CHECK-IN LINKS tab)
FOOTER = ('<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e7e8e6;font-size:13px;line-height:1.6;color:#4b5563">'
          'Your Mind Story &middot; You are receiving this because you purchased from Your Mind Story.</p>'
          '<p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:#4b5563">If I&#x27;m no longer giving you what you need, you don&#x27;t have to hold on to me either. '
          '<a href="{$unsubscribe}" style="color:#0645AD;text-decoration:underline">Unsubscribe</a>. No hard feelings.</p>')
SECTIONS = [('QUIET THE ALARM', 'ppqta'), ('BREAK THE PULL', 'ppbtp'), ('RESTORE SELF-TRUST', 'pprst'), ('RETURN TO YOU', 'pprtu'), ('THE BARE MINIMUM', 'ppbm')]
# Lines that refer to earlier stages: kept for progressing customers, omitted for standalone buyers (master instruction).
PREV_LINE = {'ppbtp': 'During Quiet the Alarm, we focused on helping you feel calmer in your mind and body.',
             'pprst': "We've been working on helping you feel calmer in your mind and body and taking your time and energy back."}


def esc(t):
    return html.escape(t, quote=False).replace("'", '&#x27;')


def parse(text):
    body = text.split('\nQUIET THE ALARM\n', 1)[1].split('\nEND OF COPY', 1)[0]
    body = 'QUIET THE ALARM\n' + body
    out, cur = {}, None
    names = [s for s, _ in SECTIONS]
    blocks = re.split(r'\n(?=(?:%s)\n)' % '|'.join(re.escape(n) for n in names), body)
    for b in blocks:
        head, rest = b.split('\n', 1)
        key = dict(SECTIONS)[head.strip()]
        parts = re.split(r'\n(?=(?:Day \d+ \| |Existing onboarding supplement \| ))', rest)
        emails = []
        for p in parts:
            m = re.match(r'(?:Day (\d+)|Existing onboarding supplement) \| (.+)', p)
            if not m: continue   # section notes before the first email
            lines = p.split('\n')
            day = int(m.group(1)) if m.group(1) else 1
            title = m.group(2).strip()
            subj, pre = title, ''
            if ' | ' in title: subj, pre = title.split(' | ', 1)
            rest_lines = lines[1:]
            if rest_lines and rest_lines[0].startswith('Preheader: '):
                pre = rest_lines[0][len('Preheader: '):]; rest_lines = rest_lines[1:]
            paras = [x.strip() for x in re.split(r'\n\s*\n', '\n'.join(rest_lines).strip()) if x.strip()]
            emails.append({'day': day, 'subject': subj, 'preheader': pre, 'paras': paras})
        out[key] = emails
    return out


def utm(key, day):
    return '%s?utm_source=mailerlite&utm_medium=email&utm_campaign=pp_%s_d%02d&utm_content=purchase_button' % (DEST, key[2:], day)


def render(key, e, standalone=False):
    out = []
    paras = list(e['paras'])
    if key == 'ppqta' and e['day'] == 0:   # Stan delivers access (owner decision): drop the access-block placeholder and its heading
        paras.remove('Your programme\n[Stan product access/download block]')
    if standalone:
        paras.remove(PREV_LINE[key])
    for t in paras:
        m = re.fullmatch(r'\[([^\]]+)\]\((https?://[^)]+)\)', t)
        if m: out.append(BTN % (m.group(2), esc(m.group(1)))); continue
        if t == '[Complete my first check-in – verified link to be inserted]':
            out.append(BTN % (FIRST_CHECKIN, 'Complete my first check-in')); continue
        if t == '[EXPLORE RETURN TO YOURSELF]':
            out.append(BTN % (utm(key, e['day']), 'EXPLORE RETURN TO YOURSELF')); continue
        assert '[' not in t, (key, e['day'], t)
        out.append(P + esc(t).replace('\n', '<br>') + '</p>')
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<title>%s</title></head><body style="margin:0;padding:0;background:#ffffff">'
            '<div style="display:none;max-height:0;overflow:hidden">%s</div>'
            '<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:8px 16px 32px">'
            '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#111827;font-size:16px;line-height:1.65;text-align:left">'
            '%s%s%s</div></td></tr></table></body></html>') % (esc(e['subject']), esc(e['preheader']), HEADER, ''.join(out), FOOTER)


def check(e, doc, standalone, key):
    got = [html.unescape(re.sub(r'<[^>]+>', '', x.replace('<br>', '\n'))).strip() for x in re.findall(r'<a[^>]*display:inline-block[^>]*>(.*?)</a>|<p style="margin:0 0 18px">(.*?)</p>', doc, re.S) for x in x if x]
    want = []
    for t in e['paras']:
        if t == 'Your programme\n[Stan product access/download block]': continue
        if standalone and t == PREV_LINE.get(key): continue
        t = re.sub(r'^\[(.+?)\](\(https?://[^)]+\))?$', r'\1', t)
        if t.startswith('Complete my first check-in'): t = 'Complete my first check-in'
        want.append(t)
    return got == want, got, want


if __name__ == '__main__':
    data = parse(open(MASTER, encoding='utf-8').read())
    for key, emails in data.items():
        od = os.path.join(OUTROOT, key); os.makedirs(od, exist_ok=True); man = []
        variants = [(e, False, e['day']) for e in emails]
        if key in PREV_LINE: variants.append((emails[0], True, 80))
        for e, sa, n in variants:
            doc = render(key, e, sa)
            ok, got, want = check(e, doc, sa, key)
            if not ok:
                for i, (g, w) in enumerate(zip(got, want)):
                    if g != w: print('DIFF', key, n, i, repr(g)[:100], '|', repr(w)[:100]); break
                print(len(got), len(want)); sys.exit(1)
            open(os.path.join(od, 'e%02d.html' % n), 'w', encoding='utf-8').write(doc)
            open(os.path.join(od, 'e%02d.txt' % n), 'w', encoding='utf-8').write(plain(doc))
            man.append({'n': n, 'day': e['day'], 'subject': e['subject'], 'preheader': e['preheader'], 'standalone': sa})
        json.dump(man, open(os.path.join(od, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
        print(key, [(m['n'], m['subject'][:40]) for m in man])
