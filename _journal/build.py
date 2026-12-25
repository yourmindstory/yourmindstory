#!/usr/bin/env python3
"""Builds the Your Mind Story Journal. Run from the site root: python3 _journal/build.py
See _journal/README.md. Python standard library only."""
import html, json, re, shutil
from datetime import date
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent; SITE='https://yourmindstory.co.uk'
CFG=json.loads((ROOT/'_journal/journal.json').read_text())
V='20261225f'
e=lambda s:html.escape(s,quote=True)
FONTS='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&display=swap" rel="stylesheet">'
AUTHOR={"@type":"Person","name":"Onye","url":SITE+"/about.html"}

def load(slug):
    head,body=(ROOT/f'_journal/articles/{slug}.md').read_text().split('\n---\n',1)
    a={'slug':slug,'body':body,'images':{}}
    for l in head.splitlines():
        k,v=l.split(':',1);v=v.strip()
        if k.startswith('image.'):a['images'][k[6:]]=[x.strip() for x in v.split('|')]
        else:a[k]=v
    return a

def pic(a,name,sizes,eager=False):
    f,alt,pos=a['images'][name];b=f'/assets/journal/img/{f}'
    ss=', '.join(f'{b}-{w}.webp {w}w' for w in (480,768,1122))
    return (f'<picture><source type="image/webp" srcset="{ss}" sizes="{sizes}"><img src="{b}-1122.jpg" width="1122" height="1402" alt="{e(alt)}" style="object-position:{pos}" '
            +('fetchpriority="high"' if eager else 'loading="lazy"')+' decoding="async"></picture>')

def link(m):
    text,url,kind=m.groups();url=CFG['links'].get(url,url)
    ext=' target="_blank" rel="noopener"' if url.startswith('http') else ''
    return f'<a href="{e(url)}" data-j="{kind}"{ext}>{text}</a>'
inline=lambda s:re.sub(r'\[([^\]]+)\]\(([^)]+)\)\{(\w+)\}',link,html.escape(s,quote=False))

def paths(rows,tag='h3',pre='',about=False):
    o='<div class="paths">'
    for r in rows:
        k,q,c=[x.strip() for x in r.split('|')]
        o+=f'<div class="path"><div><{tag}>{e(q)}</{tag}>{"".join(f"<p>{e(x)}</p>" for x in CFG["rty"]) if about and k=="rty" else ""}</div><a class="btn{"" if k=="rty" else " alt"}" id="{pre}{k}" href="{CFG["links"][k]}" data-j="{k}">{e(c)}</a></div>'
    return o+'</div>'

def body(a,live):
    o=[]
    for b in re.split(r'\n\s*\n',a['body'].strip()):
        if b.startswith('::image '):o.append(f'<figure class="photo">{pic(a,b[8:],"(max-width:800px) 100vw, 632px")}</figure>')
        elif b=='::tiktok':
            i,u,q=[x.strip() for x in a['tiktok'].split('|')]
            o.append(f'<figure class="tt" data-video="{i}"><div class="tt-frame"><button class="tt-play" type="button" aria-label="Play the TikTok video"><q>{e(q)}</q><b><i></i>Play video</b></button></div><figcaption><span class="tt-fail" role="status">The video didn\'t load here.</span> <a href="{e(u)}" data-j="tiktok" target="_blank" rel="noopener">Watch on TikTok</a></figcaption></figure>')
        elif b.startswith('::related '):
            s=b[10:].strip()
            if s in live:o.append(f'<p>Related reading: <a href="/journal/{s}/" data-j="related">{e(live[s]["title"])}</a></p>')
            else:print(f'  held back in {a["slug"]}: related link to "{s}" (not live yet)')
        elif b.startswith('::paths'):o.append(paths(b.splitlines()[1:],pre='article-'))
        elif b.startswith('::button '):
            k,c=[x.strip() for x in b[9:].split('|')];o.append(f'<p class="solo"><a class="btn" id="article-{k}" href="{CFG["links"][k]}" data-j="{k}">{e(c)}</a></p>')
        elif b.startswith('- '):o.append('<ul>'+''.join(f'<li>{inline(l[2:])}</li>' for l in b.splitlines())+'</ul>')
        elif b.startswith('::sign '):o.append(f'<p class="sign">{e(b[7:])}</p>')
        elif b.startswith('::health '):o.append(f'<p class="health">{inline(b[9:])}</p>')
        elif b.startswith('## '):o.append(f'<h2>{html.escape(b[3:],quote=False)}</h2>')
        elif b.startswith('> '):o.append(f'<p class="pull">{inline(b[2:])}</p>')
        else:o.append(f'<p>{inline(b)}</p>')
    return '\n'.join(o)

def page(t,desc,path,og,ogalt,otype,ld,main,attrs='',extra='',index=True):
    u=SITE+path
    return f'''<!doctype html>
<html lang="en-GB"{attrs}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(t)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="{"index,follow,max-image-preview:large" if index else "noindex,nofollow"}">
<link rel="canonical" href="{u}">
<meta property="og:type" content="{otype}"><meta property="og:site_name" content="Your Mind Story"><meta property="og:locale" content="en_GB">
<meta property="og:title" content="{e(t.split(" | ")[0])}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{u}">
<meta property="og:image" content="{SITE}/assets/journal/img/{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{e(ogalt)}">
<meta name="twitter:card" content="summary_large_image">{extra}
{FONTS}
<link rel="stylesheet" href="/assets/journal/journal.css?v={V}">
<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False).replace("</","<\\/")}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<nav class="nav" aria-label="Main"><div class="navin"><a class="logo textlink" href="/">YOUR MIND STORY</a><div class="links"><a class="assess" id="journalConsultNav" href="{CFG["links"]["consultation"]}" data-j="consultation">Free Consultation</a><a href="/journal/" aria-current="{"page" if path=="/journal/" else "true"}">Journal</a><a href="/#shop">Shop</a><a href="/why-this-works.html">Why This Works</a><a href="/about.html">About</a><a href="/success-stories.html">Success Stories</a></div></div></nav>
<main id="main">
{main}
</main>
<footer class="footer"><div class="wrap">Your Mind Story · <a class="textlink" href="/journal/">Journal</a> · <a class="textlink" href="/about.html">About</a> · <a class="textlink" href="/why-this-works.html">Why This Works</a> · <a class="textlink" href="/success-stories.html">Success Stories</a> · <a class="textlink" href="/anxiety-hypnotherapy/">Hypnotherapy for anxiety</a> · <a class="textlink" href="/privacy.html">Privacy</a></div></footer>
<script src="/assets/yms-consent.js?v=20261001-tracking" defer></script>
<script src="/assets/journal/journal.js?v={V}" defer></script>
</body>
</html>
'''

PORTRAIT='<picture><source srcset="/assets/img/onye-portrait.webp?v=2322ceb6" type="image/webp"><img src="/assets/img/onye-portrait.jpg?v=44ec4875" width="900" height="1272" alt="Onye" loading="lazy" decoding="async"></picture>'
def related(items,h='More to read'):
    return f'<section class="related"><div class="wrap"><h2>{h}</h2><ul>'+''.join(f'<li><a href="{u}" data-j="related">{e(t)}</a></li>' for u,t in items)+'</ul></div></section>'

def signup(test=False):
    if not (CFG['newsletter_live'] or test): return ''
    return f'''<section class="signup" aria-labelledby="signup-h"><div class="wrap"><div><h2 id="signup-h">Get new articles by email</h2></div><form id="journal-signup" action="{CFG["newsletter"]}" method="post" novalidate><div class="row"><label class="vh" for="signup-email">Email address</label><input id="signup-email" type="email" name="fields[email]" autocomplete="email" placeholder="Your email address" required><button class="btn" type="submit">Subscribe</button></div><label class="agree"><input id="signup-agree" type="checkbox" required><span>Yes, email me new Journal articles and updates from Your Mind Story. I can unsubscribe at any time. <a href="/privacy.html">Privacy</a></span></label><input type="hidden" name="ml-submit" value="1"><input type="hidden" name="anticsrf" value="true"><div class="robot"></div><p class="msg" role="status" aria-live="polite"></p></form></div></section>'''

def article(a,live):
    path=f'/journal/{a["slug"]}/';d=date.fromisoformat(a['published']);words=len(a['body'].split())
    ogalt=a['images'][a['hero']][1]
    ld={"@context":"https://schema.org","@graph":[{"@type":"Article","mainEntityOfPage":SITE+path,"headline":a['title'],"description":a['description'],"image":[SITE+'/assets/journal/img/'+a['og']],"datePublished":a['published'],"dateModified":a['updated'],"author":AUTHOR,"publisher":{"@type":"Organization","name":"Your Mind Story","url":SITE+"/"},"articleSection":a['section'],"inLanguage":"en-GB","citation":[x.strip() for x in a.get('citations','').split(',') if x.strip()]},
      {"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Your Mind Story","item":SITE+"/"},{"@type":"ListItem","position":2,"name":"Journal","item":SITE+"/journal/"},{"@type":"ListItem","position":3,"name":a['title'],"item":SITE+path}]}]}
    rel=[(f'/journal/{s}/',x['title']) for s,x in live.items() if s!=a['slug']]+[(u,CFG['existing'][u]) for u in [r.strip() for r in a['related'].split(',')]]
    main=f'''<article>
<header class="head"><div class="wrap"><div class="eyebrow">{e(a["section"])}</div><h1>{e(a["title"])}</h1>
<div class="byline">{PORTRAIT.replace(' loading="lazy"','')}<div><strong>By Onye</strong><span><time datetime="{a["published"]}">{d.day} {d:%B %Y}</time> · {max(1,round(words/220))} min read</span></div></div></div></header>
<figure class="hero-img"><div class="wrap">{pic(a,a["hero"],"(max-width:800px) 100vw, 1072px",True)}</div></figure>
<div class="body">
{body(a,live)}
</div>
</article>
<section class="author"><div class="wrap">{PORTRAIT}<div><p class="signature"><strong>Onye</strong><br>Cognitive Behavioural Hypnotherapist<br>Your Mind Story</p><p>Your Mind Story is my online hypnotherapy practice. I work with people all over the world.</p><p>My work is to give you the tools to change the patterns within yourself, so you can spend less of your life healing and more of it living.</p><p><a href="/about.html">Read my story</a></p></div></div></section>
{signup()}
{related(rel[:3])}'''
    return page(a['title']+' | Your Mind Story',a['description'],path,a['og'],ogalt,'article',ld,main,f' data-article="{a["slug"]}" data-title="{e(a["title"])}"',f'<meta property="article:published_time" content="{a["published"]}"><meta property="article:author" content="Onye">')

def landing(live):
    items=list(live.values());f=items[0]
    ld={"@context":"https://schema.org","@type":"Blog","name":"The Your Mind Story Journal","url":SITE+"/journal/","inLanguage":"en-GB","publisher":{"@type":"Organization","name":"Your Mind Story","url":SITE+"/"},"blogPost":[{"@type":"Article","headline":a['title'],"url":f'{SITE}/journal/{a["slug"]}/',"datePublished":a['published'],"author":AUTHOR} for a in items]}
    more=''.join(f'<a href="/journal/{a["slug"]}/" data-j="article">{pic(a,a["hero"],"(max-width:800px) 100vw, 340px")}<h3>{e(a["title"])}</h3></a>' for a in items[1:])
    main=f'''<header class="j-head"><div class="wrap"><div class="eyebrow">Your Mind Story</div><h1>The Journal</h1><p>Break the cycle. Take your life back.</p></div></header>
<div class="wrap"><a class="lead" href="/journal/{f["slug"]}/" data-j="article">{pic(f,f["hero"],"(max-width:800px) 100vw, 550px",True)}<div><div class="eyebrow">{e(f["section"])}</div><h2>{e(f["title"])}</h2><p>{e(f["teaser"])}</p><span class="more">Read the article</span></div></a>
{f'<div class="cards">{more}</div>' if more else ''}</div>
<section class="begin"><div class="wrap">{paths(["rty | Ready to get your mind back? | Explore Return to Yourself","consultation | Not sure where to begin? | Take the free consultation"],"h2","journal-",True)}</div></section>
{signup()}
{related(list(CFG["existing"].items()))}'''
    return page('The Journal | Your Mind Story',"Articles by Onye on what avoidant relationships do to your health, your mind and your life, and how to return to yourself.",'/journal/',f['og'],f['images'][f['hero']][1],'website',ld,main)

def sitemap(live):
    p=ROOT/'sitemap.xml';s=re.sub(r'\n?  <!-- journal -->.*?<!-- /journal -->','',p.read_text(),flags=re.S)
    last=max(a['updated'] for a in live.values())
    rows=[f'  <url><loc>{SITE}/journal/</loc><lastmod>{last}</lastmod><priority>0.8</priority></url>']+[f'  <url><loc>{SITE}/journal/{k}/</loc><lastmod>{a["updated"]}</lastmod><priority>0.9</priority></url>' for k,a in live.items()]
    p.write_text(s.replace('\n</urlset>','\n  <!-- journal -->\n'+'\n'.join(rows)+'\n  <!-- /journal -->\n</urlset>'))

if __name__=='__main__':
    arts={s:load(s) for s in CFG['order']}
    live=arts # only articles listed in "order" are built, linked and put in the sitemap
    for u in CFG['existing']: assert (ROOT/u.lstrip('/')).exists(),f'missing page {u}'
    for s,a in live.items():
        d=ROOT/'journal'/s;d.mkdir(parents=True,exist_ok=True);(d/'index.html').write_text(article(a,live));print('built /journal/'+s+'/')
    t=ROOT/'journal/signup-test' # hidden page for proving a real sign-up before newsletter_live is switched on
    if CFG['newsletter_live']: shutil.rmtree(t,ignore_errors=True)
    else:
        f=next(iter(live.values()));t.mkdir(parents=True,exist_ok=True)
        (t/'index.html').write_text(page('Sign-up test | Your Mind Story','Sign-up test','/journal/signup-test/',f['og'],'','website',{},signup(True),index=False))
    (ROOT/'journal/index.html').write_text(landing(live));sitemap(live);print('built /journal/ and sitemap')
