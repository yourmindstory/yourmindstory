#!/usr/bin/env python3
"""Build Ashley's 14 nurture emails (Email Master V20, Section D locked copy, Section C link placement, Section F design).
Outputs v5/emails/nurture/ashley/eNN.html and eNN.txt plus manifest.json. Wording is copied, never edited."""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_email_design import P, BTN, INLINE, HEADER, MKT_FOOTER, plain

MASTER = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/YMS_Email_Master_v20_Q13_Amendment_2026-12-08.txt'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'emails', 'nurture', 'ashley')
DEST = 'https://yourmindstory.co.uk/return-to-yourself'   # permanent Return to Yourself destination (redirects to Stan, keeps the query)

# Section C anchors: (anchor sentence, inline link text) per email; Email 12 also has a middle link.
EARLY = {1: ("During hypnotherapy, I guide you into a focused state where we use suggestion, imagery and mental rehearsal to practise responding differently.", "Start your first session today"),
 2: ("And that's the pattern we work on through my hypnotherapy sessions.", "Start your first session today"),
 3: ("I created Return to Yourself to help you work on the patterns that keep taking your attention away from your own life.", "Start taking your life back today"),
 4: ("You begin with Quiet the Alarm, the first stage of Return to Yourself.", "Start your first session today"),
 5: ("Through repeated listening, you practise thinking, feeling and behaving in these new ways, so you're not relying on willpower alone to make those changes.", "Start making progress today"),
 6: ("Eventually, I went back to study and get my diploma in Cognitive Behavioural Hypnotherapy.", "Start your first session today"),
 7: ("It's about helping you stop losing yourself in the process.", "Begin Return to Yourself"),
 8: ("Knowing your worth and actually being able to act like you know it.", "Start your first session today"),
 9: ("“The most incredible result was getting out of the loop.”", "Start Return to Yourself"),
 10: ("One of the four stages of Return to Yourself is Restore Self-Trust.", "Let me help you start making progress"),
 11: ("That's why I've included weekly Progress Reviews in Return to Yourself.", "Start making progress today"),
 12: ("My four-stage, self-guided Cognitive Behavioural Hypnotherapy journey.", "Start your first session today"),
 13: ("You literally just press play each day.", "Start your first session today"),
 14: ("But I can help you work on what his pattern has done to you.", "Start making progress today")}
MIDDLE12 = ("Bring your questions, have meaningful conversations and receive guidance directly from me throughout your 12-week journey.", "Start your first session today")
BOLD1 = ["You're still in control.", "You're practising the response you want to have, rather than simply telling yourself what you should do.", "One session a day. Just press play."]
HEAD12 = ["Return to Yourself", "Four guided hypnotherapy sessions", "Your Mind Story Workbook", "Weekly Progress Support", "Private community",
          "Private live group sessions with me", "Emergency Reset"]


def section_d(text):
    s = text.index('SECTION D | ASHLEY 14-EMAIL SEQUENCE V17 | LOCKED COPY')
    e = text.index('INTERNAL IMPLEMENTATION & MEASUREMENT', s)
    chunk = text[s:e]
    parts = re.split(r'\n(?=EMAIL \d+\n)', chunk)[1:]
    emails = []
    for p in parts:
        p = p.split('\n----------', 1)[0]
        lines = p.strip('\n').split('\n')
        n = int(lines[0].split()[1])
        subj = lines[1][len('Subject: '):]; pre = lines[2][len('Preheader: '):]
        assert lines[1].startswith('Subject: ') and lines[2].startswith('Preheader: ')
        paras = [x for x in re.split(r'\n\s*\n', '\n'.join(lines[3:]).strip()) if x.strip()]
        emails.append({'n': n, 'subject': subj, 'preheader': pre, 'paras': paras})
    assert [e['n'] for e in emails] == list(range(1, 15)), [e['n'] for e in emails]
    return emails


def utm(n, content):
    return '%s?utm_source=mailerlite&utm_medium=email&utm_campaign=v5_nurture_ashley_e%02d&utm_content=%s' % (DEST, n, content)


def esc(t):
    return html.escape(t, quote=False).replace("'", '&#x27;')


def md_links(t):
    out, last = [], 0
    for m in re.finditer(r'\[([^\]]+)\]\((https?://[^)]+)\)', t):
        out.append(esc(t[last:m.start()])); out.append('<a href="%s" %s>%s</a>' % (m.group(2), INLINE, esc(m.group(1)))); last = m.end()
    out.append(esc(t[last:])); return ''.join(out)


def build(e):
    n, out, used = e['n'], [], {'early': 0, 'middle': 0, 'button': 0}
    anchor, early_text = EARLY[n]
    for para in e['paras']:
        txt = para.strip()
        m = re.fullmatch(r'\[([^\]|]+?)(?: \| (£\d+))?\]', txt)
        if m:   # final CTA button, label exactly as approved
            out.append(BTN % (utm(n, 'purchase_button'), esc(txt[1:-1]))); used['button'] += 1; continue
        if txt.startswith('Onye\n'):   # signature as written, with the approved purple heart
            sig = txt.split('\n'); sig[0] = 'Onye &#x1F49C;'
            out.append(P + '<br>'.join([sig[0]] + [esc(x) for x in sig[1:]]) + '</p>'); continue
        if txt.startswith('Hi [First name],'):
            out.append(P + "Hi {$name|default('love')},</p>"); continue
        body = md_links(txt).replace('\n', '<br>')
        if (n == 1 and txt in BOLD1) or (n == 12 and txt in HEAD12):
            body = '<strong>%s</strong>' % body
        out.append(P + body + '</p>')
        if txt == anchor or txt.replace('\n', ' ') == anchor or (n == 7 and txt.endswith(anchor)):
            out.append('<p style="margin:0 0 18px"><a href="%s" %s>%s</a>.</p>' % (utm(n, 'purchase_early'), INLINE, esc(early_text))); used['early'] += 1
        if n == 12 and txt == MIDDLE12[0]:
            out.append('<p style="margin:0 0 18px"><a href="%s" %s>%s</a>.</p>' % (utm(n, 'purchase_middle'), INLINE, esc(MIDDLE12[1]))); used['middle'] += 1
    assert used['early'] == 1 and used['button'] == 1 and used['middle'] == (1 if n == 12 else 0), (n, used)
    doc = ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
           '<title>%s</title></head><body style="margin:0;padding:0;background:#ffffff">'
           '<div style="display:none;max-height:0;overflow:hidden">%s</div>'
           '<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:8px 16px 32px">'
           '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#111827;font-size:16px;line-height:1.65;text-align:left">'
           '%s%s%s</div></td></tr></table></body></html>') % (esc(e['subject']), esc(e['preheader']), HEADER, ''.join(out), MKT_FOOTER)
    return doc


def copy_check(e, doc):
    """Every approved paragraph appears, in order, with identical wording; only the approved links and design are added."""
    got = [html.unescape(re.sub(r'<[^>]+>', '', x.replace('<br>', '\n'))).strip() for x in re.findall(r'<p[^>]*>(.*?)</p>', doc, re.S)]
    added = {EARLY[e['n']][1] + '.', MIDDLE12[1] + '.'}
    got = [g for g in got if g not in added and not g.startswith('Your Mind Story ·') and not g.startswith('If I')]
    want = []
    for para in e['paras']:
        t = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'\1', para.strip())
        if re.fullmatch(r'\[[^\]]+\]', t): t = t[1:-1]
        if t.startswith('Hi [First name],'): t = "Hi {$name|default('love')},"
        if t.startswith('Onye\n'): t = t.replace('Onye\n', 'Onye \U0001F49C\n', 1)
        want.append(t)
    return got == want, got, want


if __name__ == '__main__':
    emails = section_d(open(MASTER, encoding='utf-8').read())
    os.makedirs(OUT, exist_ok=True)
    man = []
    for e in emails:
        doc = build(e)
        ok, got, want = copy_check(e, doc)
        if not ok:
            for i, (g, w) in enumerate(zip(got, want)):
                if g != w: print('DIFF', e['n'], i, repr(g)[:120], '|', repr(w)[:120]); break
            print('len', len(got), len(want)); sys.exit(1)
        open(os.path.join(OUT, 'e%02d.html' % e['n']), 'w', encoding='utf-8').write(doc)
        pt = plain(doc)
        # Inline purchase links are written 'Label: URL' in plain text; a trailing full stop would break the link in some clients.
        pt = re.sub(r'(utm_content=purchase_(?:early|middle))\.(\n|$)', r'\1\2', pt)
        open(os.path.join(OUT, 'e%02d.txt' % e['n']), 'w', encoding='utf-8').write(pt)
        man.append({'n': e['n'], 'subject': e['subject'], 'preheader': e['preheader'], 'paras': len(e['paras']),
                    'words': len(' '.join(e['paras']).split()), 'plain_len': len(pt)})
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    for m in man: print('E%02d IDENTICAL  %-48s plain=%d' % (m['n'], m['subject'][:48], m['plain_len']))
