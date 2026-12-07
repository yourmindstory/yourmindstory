#!/usr/bin/env python3
"""Build the MailerLite Email 0 HTML, the full plain-text versions and the results-only templates from the
approved copy, in the Your Mind Story email design (run from v5/).

Copy source: emails/<key>.html. That HTML is checked word for word against Email Master V18 (V11 for the four
results emails, V13 for Bare Minimum). This script never changes wording; it only applies the design and the link
placement the owner set on 7 Dec 2026:
  - Design: the reference is the 7 Dec 16:23 email "Misa, before you press play" (header, Arial 16px #111827 at
    1.65, 18px paragraph spacing, 600px, #111827 buttons with white bold text, signature with the purple heart).
  - The four £117 emails: the purchase button stays straight after the Return to Yourself offer. The results link
    moves below it, as a blue underlined link, before the signature. Bare Minimum keeps its approved order.
  - Inline links: #0645AD, underlined.
  - Click tracking: MailerLite counts every link separately. UTM tags also tell purchase and results clicks apart
    (utm_content=purchase_button, purchase_inline or results_link).
Outputs: emails/ml/<key>.html (MailerLite, with merge tags), emails/plain/<key>.txt (full approved copy),
backend/Templates.gs (results-only Gmail route: same design, service footer, no unsubscribe)."""
import html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..')
KEYS = ['ashley', 'bailey', 'bailey_hesitant', 'charlie', 'bare_minimum']
STAN_RTY = 'https://stan.store/YourMindStory/p/return-to-yourself-eli637kx'
INK, BLUE, GOLD, RULE = '#111827', '#0645AD', '#9b7a45', '#e7e8e6'
P = '<p style="margin:0 0 18px">'
BTN = ('<p style="margin:0 0 24px"><a href="%s" style="display:inline-block;background:#111827;color:#ffffff;'
       'padding:15px 22px;text-decoration:none;font-weight:bold;font-family:Arial,Helvetica,sans-serif;'
       'font-size:16px;line-height:1.65">%s</a></p>')
INLINE = 'style="color:#0645AD;text-decoration:underline"'
HEADER = ('<div style="border-bottom:1px solid #e7e8e6;padding:18px 0;margin-bottom:26px">'
          '<div style="font-weight:700;letter-spacing:3px;font-size:13px">YOUR MIND STORY</div>'
          '<div style="font-family:Georgia,serif;color:#9b7a45;font-size:15px">Break the cycle. Take your life back.</div></div>')
MKT_FOOTER = ('<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e7e8e6;font-size:13px;line-height:1.6;color:#4b5563">'
              'Your Mind Story &middot; You are receiving this because you took the Your Mind Story assessment and asked me to keep in touch.</p>'
              # Owner-approved permanent unsubscribe wording, 7 Dec 2026 21:09. Every marketing email. Do not edit.
              '<p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:#4b5563">If I&#x27;m no longer giving you what you need, you don&#x27;t have to hold on to me either. '
              '<a href="{$unsubscribe}" style="color:#0645AD;text-decoration:underline">Unsubscribe</a>. No hard feelings.</p>')
SVC_FOOTER = ('<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e7e8e6;font-size:12px;line-height:1.5;color:#4b5563">'
              'Your Mind Story &middot; You are receiving this one-off email because you asked for your assessment results. '
              'You have not been added to any mailing list.</p>')


def utm(url, key, content, source):
    sep = '&' if '?' in url or url.startswith('{$') else '?'
    return '%s%sutm_source=%s&utm_medium=email&utm_campaign=v5_email0_%s&utm_content=%s' % (url, sep, source, key, content)


def parse(key):
    src = open(os.path.join(ROOT, 'emails', key + '.html'), encoding='utf-8').read()
    subject = re.search(r'<title>(.*?)</title>', src).group(1)
    pre = re.search(r'<div style="display:none[^>]*>(.*?)</div>', src, re.S).group(1).strip()
    blocks = []
    for p in re.findall(r'<p[^>]*>(.*?)</p>', src, re.S):
        if 'You are receiving this because' in p: continue
        m = re.fullmatch(r'\s*<a href="([^"]+)"[^>]*>(.*?)</a>\s*', p, re.S)
        if m: blocks.append({'t': 'button', 'href': m.group(1), 'label': m.group(2)}); continue
        if p.startswith('P.S. '): blocks.append({'t': 'ps', 'html': p}); continue
        if p.startswith('Onye<br>'): blocks.append({'t': 'sig', 'html': p}); continue
        blocks.append({'t': 'p', 'html': p})
    return subject, pre, blocks


def build(key, mode):
    """mode: 'ml' (MailerLite, Q13 P.S. fields) or 'svc' (results-only Gmail service email, static P.S.)."""
    subject, pre, B = parse(key)
    source = 'mailerlite' if mode == 'ml' else 'results_email'
    if key not in ('bare_minimum', 'welcome_tips'):      # owner 7 Dec: results link below the purchase button, purchase link first
        res = [b for b in B if b['t'] == 'button' and b['href'] == '{$yms_result_url}']
        assert len(res) == 1, key
        B.remove(res[0])
        i = next(n for n, b in enumerate(B) if b['t'] == 'button' and b['href'] == STAN_RTY)
        B.insert(i + 1, {'t': 'results_link', 'label': res[0]['label']})
        # Owner 7 Dec 21:09: early purchase link straight after the personalised finding and desired outcome.
        g = next(n for n, b in enumerate(B) if b['t'] == 'p' and b['html'].strip() == '{$yms_goal}')
        B.insert(g + 1, {'t': 'early_link'})
    out = []
    for b in B:
        if b['t'] == 'p':
            h = re.sub(r'<a href="([^"]+)"[^>]*>(.*?)</a>',
                       lambda m: '<a href="%s" %s>%s</a>' % (utm(m.group(1), key, 'purchase_inline', source), INLINE, m.group(2)), b['html'])
            out.append(P + h + '</p>')
        elif b['t'] == 'button':
            content = 'results_button' if b['href'] == '{$yms_result_url}' else 'purchase_button'
            out.append(BTN % (utm(b['href'], key, content, source), b['label']))
        elif b['t'] == 'results_link':
            out.append('<p style="margin:0 0 24px"><a href="%s" style="color:#0645AD;text-decoration:underline;font-weight:bold">%s</a></p>'
                       % (utm('{$yms_result_url}', key, 'results_link', source), b['label']))
        elif b['t'] == 'early_link':
            out.append('<p style="margin:0 0 18px"><a href="%s" %s>Start your first session today with Return to Yourself</a></p>'
                       % (utm(STAN_RTY, key, 'purchase_early', source), INLINE))
        elif b['t'] == 'sig':
            out.append(P + b['html'].replace('Onye<br>', 'Onye &#x1F49C;<br>', 1) + '</p>')
        elif b['t'] == 'ps':
            if mode == 'ml':
                out += [P + '{$yms_ps1}</p>', P + '{$yms_ps2}</p>', P + '{$yms_ps3}</p>']
            else:
                out.append(P + b['html'] + '</p>')
    footer = MKT_FOOTER if mode == 'ml' else (SVC_FOOTER if mode == 'svc' else '')
    doc = ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
           '<title>%s</title></head><body style="margin:0;padding:0;background:#ffffff">'
           '<div style="display:none;max-height:0;overflow:hidden">%s</div>'
           '<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:8px 16px 32px">'
           '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#111827;font-size:16px;line-height:1.65;text-align:left">'
           '%s%s%s</div></td></tr></table></body></html>') % (subject, pre, HEADER, ''.join(out), footer)
    return subject, pre, doc


def plain(doc):
    t = re.sub(r'<div style="display:none.*?</div>', '', doc, flags=re.S)
    t = re.sub(r'<title>.*?</title>', '', t)
    t = re.sub(r'<div style="font-weight:700[^>]*>YOUR MIND STORY</div>', '<p>YOUR MIND STORY</p>', t)
    t = re.sub(r'<div style="font-family:Georgia[^>]*>(.*?)</div>', r'<p>\1</p>', t)
    t = re.sub(r'<a href="(\{\$unsubscribe\})"[^>]*>Unsubscribe</a>', r'Unsubscribe (\1)', t)
    t = re.sub(r'<a href="([^"]+)"[^>]*>(.*?)</a>', r'\2: \1', t)
    t = t.replace('<br>', '\n')
    paras = [html.unescape(re.sub(r'<[^>]+>', '', p)).strip() for p in re.findall(r'<p[^>]*>(.*?)</p>', t, re.S)]
    return '\n\n'.join(p for p in paras if p)


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'emails', 'ml'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'emails', 'plain'), exist_ok=True)
    tpl = {}
    for k in KEYS:
        subject, pre, doc = build(k, 'ml')
        open(os.path.join(ROOT, 'emails', 'ml', k + '.html'), 'w', encoding='utf-8').write(doc)
        pt = plain(doc)
        open(os.path.join(ROOT, 'emails', 'plain', k + '.txt'), 'w', encoding='utf-8').write(pt)
        _, _, sdoc = build(k, 'svc')
        body = (sdoc.replace("{$name|default('love')}", '{{name}}').replace('{$yms_finding}', '{{finding}}')
                    .replace('{$yms_goal}', '{{goal}}').replace('{$yms_result_url}', '{{result_url}}'))
        assert '{$' not in body, k
        text = plain(body)
        assert '{$' not in text, k
        tpl[k] = {'subject': html.unescape(subject), 'html': body, 'text': text}
        print('%-16s html %5d  plain %5d' % (k, len(doc), len(pt)))
    # post-purchase welcome (approved Email Master V4): same design, no marketing footer, wording unchanged
    _, _, wdoc = build('welcome_tips', 'welcome')
    os.makedirs(os.path.join(ROOT, 'emails', 'service'), exist_ok=True)
    open(os.path.join(ROOT, 'emails', 'service', 'welcome_tips.html'), 'w', encoding='utf-8').write(wdoc)
    tpl['welcome_tips'] = {'subject': 'A few tips before you press play', 'html': wdoc, 'text': plain(wdoc)}
    open(os.path.join(ROOT, 'backend', 'Templates.gs'), 'w', encoding='utf-8').write(
        '/** GENERATED by v5/tools/build_email_design.py from v5/emails/*.html. Do not edit. */\n'
        'var V5_TEMPLATES = ' + json.dumps(tpl, ensure_ascii=False, indent=1) + ';\n')
