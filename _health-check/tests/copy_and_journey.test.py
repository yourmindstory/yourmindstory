"""1) Approved copy is word for word. 2) The five-day branching, run with the same rules as the MailerLite audiences."""
import re,html,json,sys,os,random,subprocess
S=sys.argv[1]; R=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); P=F=0
def ok(n,c,x=''):
    global P,F;P+=bool(c);F+=not c;print(('PASS ' if c else 'FAIL ')+n+('' if c else f' -> {x}'))
n=lambda t:re.sub(r'\s+',' ',t.replace('\u2019',"'").replace('\u2018',"'").replace('\u201c','"').replace('\u201d','"')).strip()
lines=[re.sub(r'^\d+\t','',l.rstrip('\n')) for l in open(S)]
g=lambda a,b:[n(x) for x in lines if x.strip()][a:b]
L=[n(x) for x in lines]; at=lambda s,f=0:next(i for i in range(f,len(L)) if L[i].startswith(s))
def body(f):
    t=open(f'{R}/_health-check/emails/{f}.html').read(); t=re.sub(r'<div style="display:none.*?</div>','',t,flags=re.S); t=re.sub(r'<title>.*?</title>','',t); return n(html.unescape(re.sub(r'<[^>]+>',' ',t.replace('<br>',' ')))).replace(' ,',',').replace(' .','.')
i=at('Body (verbatim'); j=at('Links: hyperlink'); want=L[i+1:j]
for f in('launch_a','launch_b'): b=body(f); miss=[w for w in want if w.strip('[]') not in b]; ok(f'{f}: all {len(want)} approved lines present',not miss,miss)
i=at('Email 2A'); a2,b2,e3,z=i,at('Email 2B',i),at('Email 3',i),at('6. Implementation',i)
ix=json.load(open(f'{R}/_health-check/emails/index.json'))
for k,x,y in(('2a',a2,b2),('2b',b2,e3),('3',e3,z)):
    m=re.match(r'Subject: (.+?) Preview: (.+)',L[x+1]); b=body(ix[k]['file']); miss=[w for w in L[x+2:y] if w and w.strip('[]') not in b]; ok(f'email {k}: body word for word',not miss,miss); ok(f'email {k}: subject and preview exact',(n(ix[k]['subject']),n(ix[k]['preview']))==m.groups(),m.groups())
v=at('A'if 0 else 'Preview text'); ok('launch subjects and previews exact',[n(ix['a']['subject']),n(ix['a']['preview']),n(ix['b']['subject']),n(ix['b']['preview'])]==[L[v+2],L[v+3],L[v+5],L[v+6]],L[v+1:v+7])
strip=lambda f:re.sub(r'launch_[ab]','X',re.sub(r'<title>.*?</title>|<div style="display:none.*?</div>','',open(f'{R}/_health-check/emails/{f}.html').read(),flags=re.S)); ok('A and B are identical apart from subject and preview',strip('launch_a')==strip('launch_b'))
js=n(json.dumps(json.loads(subprocess.check_output(['node','-e',f"console.log(JSON.stringify(require('{R}/assets/health-check/content.js').C))"])),ensure_ascii=False)).replace('\\"','"')
i=at('Welcome'); j=at('Example emotional safety'); skip=('Welcome','Button:','Ten questions','For every question','Reflection screen','Multiple choices','Results','Show all five','Implementation rule','For gaps use','Non-negotiable','Insight','YOUR MIND STORY'); miss=[]
for w in L[i:j]:
    if not w or w.startswith(skip): 
        if w.startswith('Button:') and w[8:] not in js: miss.append(w)
        continue
    w=re.sub(r'^(Consistency|Emotional presence|Emotional safety|Repair|Reliability): ','',w)
    if w not in js: miss.append(w)
ok('health check screens word for word',not miss,miss)
i=at('Example emotional safety'); j=at('4. Jan'); miss=[w for w in L[i+1:j] if w and not w.startswith(('Use this example','Personal commitment','Let her choose','Render the','I will [','Give immediate','Book offer','I wrote The Bare','Only link')) and w.strip('[]') not in js]; ok('commitment, card and book offer word for word',not miss,miss)
# ---- five-day branching: same conditions as the five MailerLite audiences
random.seed(7); W=[]
for k in range(20000): W.append(dict(v='AB'[k%2],done=random.choice([None,None,random.uniform(0,6)]),buy=random.choice([None,None,None,random.uniform(0,6)]),unsub=random.choice([None]*9+[random.uniform(0,6)]),bounce=random.random()<.03,old=random.random()<.05,dnc=random.random()<.01,nurture=random.random()<.05,got=[]))
T=lambda x,t:x is not None and x<=t
def send(t,name,rule):
    for w in W:
        base=not(w['old'] or T(w['buy'],t) or T(w['unsub'],t) or w['dnc'] or w['nurture'] or (w['bounce'] and t>0))
        if base and rule(w,t): w['got'].append(name)
L1=lambda w:'1A' in w['got'] or '1B' in w['got']
send(0,'1A',lambda w,t:w['v']=='A'); send(0,'1B',lambda w,t:w['v']=='B'); send(2,'2A',lambda w,t:L1(w) and not T(w['done'],t)); send(2,'2B',lambda w,t:L1(w) and T(w['done'],t)); send(4,'3',lambda w,t:L1(w) and T(w['done'],t))
ok('nobody gets more than three emails',max(len(w['got']) for w in W)==3); ok('nobody gets both A and B, or both Day 3 emails',not any({'1A','1B'}<=set(w['got']) or {'2A','2B'}<=set(w['got']) for w in W)); ok('no email twice',all(len(set(w['got']))==len(w['got']) for w in W))
ok('existing buyers, do-not-contact and active-nurture contacts get nothing',not any(w['got'] for w in W if w['old'] or w['dnc'] or w['nurture'])); ok('nothing after she buys',not any((T(w['buy'],2) and {'2A','2B'}&set(w['got'])) or (T(w['buy'],4) and '3' in w['got']) for w in W)); ok('nothing after she unsubscribes',not any((T(w['unsub'],2) and {'2A','2B'}&set(w['got'])) or (T(w['unsub'],4) and '3' in w['got']) for w in W))
late=[w for w in W if L1(w) and w['done'] and 2<w['done']<=4 and not T(w['buy'],4) and not T(w['unsub'],4) and not w['bounce']]; ok(f'late completers ({len(late)}) get the reminder, then the Day 5 email',late and all(w['got'][1:]==['2A','3'] for w in late)); ok('still not completed by Day 5: no third email',not any('3' in w['got'] for w in W if not T(w['done'],4)))
print(f'\n{P} passed, {F} failed'); sys.exit(F>0)
