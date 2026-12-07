#!/usr/bin/env python3
"""Plain-text versions of the approved Email 0 HTML (run from v5/). MailerLite caps an email's plain text at
1,000 characters, so whole approved paragraphs are left out (testimonial first, then the paragraphs after the
results link) until it fits; nothing is reworded. HTML emails are unchanged."""
import re, html
for f in ['ashley', 'bailey', 'bailey_hesitant', 'charlie', 'bare_minimum']:
    t = open('emails/%s.html' % f).read()
    t = re.sub(r'<div style="display:none.*?</div>', '', t, flags=re.S)
    t = re.sub(r'<title>.*?</title>', '', t)
    t = re.sub(r'<a href="(\{\$unsubscribe\})"[^>]*>Unsubscribe</a>', r'Unsubscribe: \1', t)
    t = re.sub(r'<a href="([^"]+)"[^>]*>(.*?)</a>', r'\2: \1', t)
    if f != 'bare_minimum':
        t = re.sub(r'<p[^>]*>P\.S\. .*?</p>', '<p>{$yms_ps1}</p><p>{$yms_ps2}</p><p>{$yms_ps3}</p>', t)
    t = t.replace('<br>', '\n')
    P = [html.unescape(re.sub(r'<[^>]+>', '', p)).strip() for p in re.findall(r'<p[^>]*>(.*?)</p>', t, re.S)]
    P = [p for p in P if p and not p.startswith('Your Mind Story · You are receiving') and not p.startswith('Your Mind Story &middot;')]
    P.append('Unsubscribe: {$unsubscribe}')
    L = lambda: len('\n\n'.join(P))
    k = next((k for k, p in enumerate(P) if 'listened to' in p), None)
    if k is not None and L() > 990: P.pop(k); P.pop(k)
    i = next(k for k, p in enumerate(P) if '{$yms_result_url}' in p) + 1
    while L() > 990 and not P[i].startswith(('Return to Yourself', 'Get ', '£', 'Start', 'Onye')):
        P.pop(i)
    assert L() <= 1000
    open('emails/plain/%s.ml.txt' % f, 'w').write('\n\n'.join(P))
    print(f, L())
