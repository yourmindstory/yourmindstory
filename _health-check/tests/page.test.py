"""Full journey in a real mobile browser against a stand-in tracker. Synthetic answers only."""
import json, re, sys, threading, os, http.server, functools
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
B='http://127.0.0.1:8123/relationship-health-check/'; P=F=0
def ok(n,c,x=''):
    global P,F; P+=bool(c); F+=not c; print(('PASS ' if c else 'FAIL ')+n+('' if c else f'  -> {x}'))
CODE='ab'*16
with sync_playwright() as pw:
    br=pw.chromium.launch()
    def visit(url,w=390,h=844,ep=True,fail=0):
        cx=br.new_context(viewport={'width':w,'height':h},device_scale_factor=2,is_mobile=True,has_touch=True,accept_downloads=True,permissions=['clipboard-read','clipboard-write']); pg=cx.new_page(); pg.posts=[]; pg.ext=[]; pg.errs=[]; n=[fail]
        def tr(r):
            b=json.loads(r.request.post_data); pg.posts.append((b,dict(r.request.headers)))
            if n[0]>0: n[0]-=1; return r.fulfill(status=200,body='{"ok":false,"error":"busy"}',content_type='application/json',headers={'access-control-allow-origin':'*'})
            r.fulfill(status=200,body='{"ok":true}',content_type='application/json',headers={'access-control-allow-origin':'*'})
        pg.route('https://tracker.test/**',tr); pg.on('request',lambda r: None if r.url.startswith(('http://127.0.0.1','blob:','data:','https://tracker.test')) else pg.ext.append(r.url)); pg.on('pageerror',lambda e:pg.errs.append(str(e)))
        cx.route('**/config.js',lambda r:r.fulfill(body=re.sub(r"endpoint: '[^']*'","endpoint: 'https://tracker.test/exec'" if ep else "endpoint: ''",open(ROOT+'/assets/health-check/config.js').read()),content_type='text/javascript'))
        pg.goto(url); return pg
    def answer(pg,a,costs=(0,1)):
        pg.click('.welcome .btn')
        for i,x in enumerate(a):
            pg.wait_for_selector(f'text=Question {i+1} of 10'); pg.locator('.opt').nth(x).click(); pg.wait_for_function(f"!document.body.innerText.includes('Question {i+1} of 10')")
        pg.wait_for_selector('text=What has this been costing you?')
        if costs is None: pg.click('text=Skip')
        else:
            for c in costs: pg.locator('.opt').nth(c).click()
            pg.click('text=See my results')
        pg.wait_for_selector('.results')
    def tags(pg): return dict(zip(pg.locator('.res h2').all_inner_texts(),pg.locator('.res .tag').all_inner_texts()))
    # --- email visitor, mixed answers
    pg=visit(B+f'?utm_source=mailerlite&utm_medium=email&utm_campaign=bare_minimum_2027&utm_content=launch_a_check&h={CODE}')
    ok('personal code removed from the address bar at once',CODE not in pg.url,pg.url); pg.screenshot(path=OUT+'/1-welcome.png')
    pg.click('.welcome .btn'); pg.wait_for_selector('text=Question 1 of 10'); ok('Next is off until she answers',pg.locator('.nav .btn').is_disabled()); ok('six answers on every question',pg.locator('.opt').count()==6); pg.screenshot(path=OUT+'/2-question.png')
    pg.locator('.opt').nth(0).click(); pg.wait_for_selector('text=Question 2 of 10'); pg.click('text=Back'); pg.wait_for_selector('text=Question 1 of 10'); ok('Back keeps her answer',pg.locator('.opt[aria-checked=true]').count()==1); pg.click('.nav .btn'); pg.wait_for_selector('text=Question 2 of 10')
    pg.reload(); ok('refresh keeps her place',pg.locator('text=Question 2 of 10').count()==1)
    for i,x in list(enumerate([0,3, 3,4, 2,0, 5,5, 1,5]))[1:]:
        pg.wait_for_selector(f'text=Question {i+1} of 10'); pg.locator('.opt').nth(x).click(); pg.wait_for_function(f"!document.body.innerText.includes('Question {i+1} of 10')")
    pg.wait_for_selector('text=What has this been costing you?'); pg.locator('.opt').nth(0).click(); ok('approved line appears when a cost is chosen',pg.locator('.callout').is_visible()); pg.screenshot(path=OUT+'/3-costs.png')
    pg.locator('.opt').nth(7).click(); ok('"None of these" clears the others',pg.locator('.opt[aria-checked=true]').count()==1 and not pg.locator('.callout').is_visible()); pg.locator('.opt').nth(1).click(); ok('and is cleared by another choice',pg.locator('.opt').nth(7).get_attribute('aria-checked')=='false'); pg.click('text=See my results'); pg.wait_for_selector('.results')
    T=tags(pg); ok('labels follow the rule',T=={'Emotional presence':'Often missing','Consistency':'Mixed / varies','Emotional safety':'Mixed / varies','Reliability':'Usually present','Repair':'Not enough information yet'},T)
    ok('order: missing, mixed, present, unknown',list(T)==['Emotional presence','Consistency','Emotional safety','Reliability','Repair'],list(T)); ok('mixed result shows both answers',pg.locator('.res.mixed').first.locator('dd').all_inner_texts()==['Almost always','Rarely'])
    ok('no score or percentage',not re.search(r'\d+\s?%|\d+\s*/\s*\d+|score',pg.locator('.results').inner_text(),re.I)); ok('no sign-up box for existing subscribers',pg.locator('.signup').count()==0)
    pg.screenshot(path=OUT+'/4-results.png'); pg.locator('#commit').scroll_into_view_if_needed(); pg.locator('#commit .opt').nth(2).click(); pg.screenshot(path=OUT+'/5-commitment.png'); pg.click('text=Create my commitment'); pg.wait_for_selector('#card'); ok('commitment reads properly','I will make my wellbeing part of my relationship decisions.' in pg.locator('#card').inner_text()); pg.wait_for_timeout(700); pg.screenshot(path=OUT+'/6-card.png')
    with pg.expect_download() as dl: pg.click('text=Save to my phone')
    dl.value.save_as(OUT+'/my-commitment.png'); ok('wallpaper saves',dl.value.suggested_filename=='my-commitment.png')
    with pg.expect_download() as dl: pg.click('text=Download my results')
    dl.value.save_as(OUT+'/my-notes.pdf'); ok('PDF saves with a discreet name',dl.value.suggested_filename=='my-notes.pdf')
    pg.click('text=Copy my commitment'); pg.wait_for_selector('text=Copied'); c=pg.evaluate('navigator.clipboard.readText()'); ok('commitment copies in full',c.startswith('MY COMMITMENT TO MYSELF') and c.endswith('YOUR MIND STORY'),c)
    a=pg.locator('.book a').get_attribute('href'); ok('book button goes to the verified Stan page',a.startswith('https://stan.store/Yourmindstory/p/the-bare-minimum?utm_source=health_check'),a); ok('no code in the book link',CODE not in a); pg.locator('.book').scroll_into_view_if_needed(); pg.locator('.book').screenshot(path=OUT+'/7-book.png')
    pg.evaluate("document.querySelector('.book a').addEventListener('click',e=>e.preventDefault())"); pg.click('.book a'); pg.evaluate('navigator.share=undefined'); pg.click('text=Share the free Relationship Health Check'); pg.wait_for_selector('text=Link copied'); u=pg.evaluate('navigator.clipboard.readText()'); ok('shared link is the public page only',u=='https://yourmindstory.co.uk/relationship-health-check/?s=shared_web',u); pg.wait_for_timeout(300)
    TL=[b for b,_ in pg.posts if b['action']=='tally']; ok('answers sent once, as nameless choices only',[set(b) for b in TL]==[{'action','a','c'},{'action','k'}] and len(TL[0]['a'])==10 and all(type(v) is int for v in TL[0]['a']+TL[0]['c']+[TL[1]['k']]),TL); pg.posts=[x for x in pg.posts if x[0]['action']!='tally']
    ev=[b['event'] for b,_ in pg.posts]; ok('each step sent once',len(ev)==len(set(ev)) and set(ev)=={'viewed','started','completed','result_shown','commitment_created','wallpaper_saved','pdf_saved','commitment_copied','book_click_results','share_web'},ev)
    ok('only step, visit, code and source are ever sent',all(set(b)<={'action','event','sid','h','src'} for b,_ in pg.posts)); ok('no cookies, no Google, Clarity or outside requests',not pg.ext and not pg.context.cookies(),pg.ext); ok('no page errors',not pg.errs,pg.errs)
    pg.screenshot(path=OUT+'/full-results.png',full_page=True)
    # --- public visitor
    pg=visit(B+'?s=tiktok'); answer(pg,[0]*10,None); ok('all high: no weakness invented',set(tags(pg).values())=={'Usually present'} and pg.locator('.insight').count()==0); ok('public visitor can finish without giving an email',True); ok('optional sign-up offered after results',pg.locator('.signup').count()==1 and not pg.locator('.signup input[type=checkbox]').is_checked())
    pg.fill('#em','new@example.test'); pg.click('.signup .btn'); ok('sign-up needs the tick',pg.locator('.signup .status').inner_text().startswith('Please tick') and not [1 for b,_ in pg.posts if b['action']=='subscribe']); pg.check('#ok'); pg.locator('.signup').screenshot(path=OUT+'/8-signup.png'); pg.click('.signup .btn'); pg.wait_for_selector('text=subscribed'); sb=[b for b,_ in pg.posts if b['action']=='subscribe'][0]; ok('sign-up sends email, tick and source only',set(sb)=={'action','email','consent','sid','src','website'} and sb['src']=='tiktok',sb)
    for n,a,want in [('all unknown',[5]*10,{'Not enough information yet'}),('all low',[4]*10,{'Often missing'}),('all sometimes',[2]*10,{'Sometimes present'})]: pg=visit(B); answer(pg,a); ok(n,set(tags(pg).values())==want,tags(pg))
    ok('emotional safety wording only with a supporting answer','able to express yourself freely' in pg.locator('.results').inner_text())
    for t,w in [('I will stop checking my phone.','I will stop checking my phone.'),("I'll rest more","I will rest more."),('Read on Sundays','I will read on Sundays.'),('<b>x</b> '+'y'*200,None)]:
        pg=visit(B); g=pg.evaluate('t=>YMS_HC.commitment(t)',t); ok('own words: '+t[:24],g==w if w else len(g)<=150,g)
    pg=visit(B); answer(pg,[3]*10); pg.locator('#commit .opt').nth(5).click(); pg.click('text=Create my commitment'); ok('empty own commitment asks for words',pg.locator('.err').is_visible()); pg.fill('#own','<img src=x onerror=alert(1)> '+'longword'*12); pg.click('text=Create my commitment'); ok('typed code is shown as plain text',pg.locator('#card img').count()==0); ok('long words stay on screen',pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    with pg.expect_download() as dl: pg.click('text=Save to my phone')
    dl.value.save_as(OUT+'/long.png')
    pg=visit(B,fail=2); pg.click('.welcome .btn'); pg.wait_for_timeout(9000); ok('busy tracker: page carries on and retries',sum(b.get('event')=='started' for b,_ in pg.posts)>=2)
    pg=visit(B,w=320,h=568); answer(pg,[1,3]*5); ok('fits the smallest phones',pg.evaluate('document.documentElement.scrollWidth<=innerWidth')); pg=visit(B,ep=False); answer(pg,[1]*10); ok('works with tracking off',not pg.posts)
    # --- pages opened from the PDF
    pg=visit(B+'share/'); pg.wait_for_timeout(300); pg.evaluate('navigator.share=undefined'); pg.click('#cp'); pg.wait_for_selector('text=Link copied'); ok('PDF share page shares the public link',pg.evaluate('navigator.clipboard.readText()')=='https://yourmindstory.co.uk/relationship-health-check/?s=shared_pdf'); ok('PDF share taps counted with no person attached',[set(b) for b,_ in pg.posts]==[{'action','event'}]*2); pg.screenshot(path=OUT+'/9-share.png')
    cx=br.new_context(); pg=cx.new_page(); cx.route('https://stan.store/**',lambda r:r.fulfill(body='stan')); pg.goto(B+'book/'); pg.wait_for_url('https://stan.store/**'); ok('PDF book link lands on the Stan page','/p/the-bare-minimum?' in pg.url and 'utm_medium=pdf' in pg.url,pg.url)
    br.close()
import pypdf; r=pypdf.PdfReader(OUT+'/my-notes.pdf'); L=[x.get_object()['/A']['/URI'] for p in r.pages for x in (p.get('/Annots') or [])]; tx='\n'.join(p.extract_text() for p in r.pages)
ok('PDF has exactly three links: book, share, return',L==['https://yourmindstory.co.uk/relationship-health-check/book/','https://yourmindstory.co.uk/relationship-health-check/share/','https://yourmindstory.co.uk/relationship-health-check/?s=pdf'],L); ok('PDF button has no price','Read The Bare Minimum' in tx and '4.99' not in tx and '£' not in tx); ok('PDF carries no personal code',CODE not in open(OUT+'/my-notes.pdf','rb').read().decode('latin1') and CODE not in tx); ok('PDF has Jan\u2019s exact quote before the book link','Your book just validated boundaries' in tx and 'walk away' not in tx); ok('PDF has no script, form action or open tracking',isinstance(r.trailer['/Root'].get('/OpenAction',[]),list) and not any(k in r.trailer['/Root'] for k in('/AA','/AcroForm','/Names')) and not any('/AA' in p for p in r.pages)); print(len(r.pages),'pages',os.path.getsize(OUT+'/my-notes.pdf'),'bytes')
print(f'\n{P} passed, {F} failed'); sys.exit(F>0)
