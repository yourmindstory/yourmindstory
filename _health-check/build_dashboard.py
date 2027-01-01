"""Builds the campaign dashboard. `python build_dashboard.py out.xlsx [fixture.json]` (fixture = synthetic rows for testing only)."""
import sys, json
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, Reference
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter as L
INK,SAGE,BRASS,SOFT,MUTED='111827','DCE4D8','806137','F6F8F5','62666D'
wb=Workbook(); wb.remove(wb.active)
DATA={'Data events':['time_utc','event','channel','source','variant','known_recipient','env'],
 'Data email':['time_utc','hours_since_launch','email','recipients','delivered','opened','clicked','check_clicks','book_clicks','unsubscribed','hard_bounced','soft_bounced','spam','sent_at_utc'],
 'Data sales':['sale_time_utc','amount_gbp','campaign_recipient','variant','source','source_time_utc','completed_check_first','saved_pdf_first','order_ref'],
 'Data subscribers':['time_utc','source','channel','outcome','env'],'Data status':['check','value','updated_utc']}
N=20000
def rg(t,c): return f"'{t}'!${c}$2:${c}${N}"
EV=lambda c: rg('Data events',c); EM=lambda c: rg('Data email',c); SA=lambda c: rg('Data sales',c); SU=lambda c: rg('Data subscribers',c)
def f(**k): return Font(name='Arial',**k)
def sheet(name,title,sub,widths):
    w=wb.create_sheet(name); w.sheet_view.showGridLines=False
    w['A1']=title; w['A1'].font=f(size=18,bold=True,color=INK); w['A2']=sub; w['A2'].font=f(size=10,color=MUTED)
    w.row_dimensions[1].height=30
    for i,x in enumerate(widths): w.column_dimensions[L(i+1)].width=x
    return w
def head(w,r,cells,c0=1):
    for i,t in enumerate(cells):
        c=w.cell(r,c0+i,t); c.font=f(size=10,bold=True,color='FFFFFF'); c.fill=PatternFill('solid',fgColor=INK); c.alignment=Alignment(horizontal='left' if i==0 else 'right',vertical='center',wrap_text=True)
    w.row_dimensions[r].height=32
def sec(w,r,t): w.cell(r,1,t).font=f(size=13,bold=True,color=INK)
def put(w,r,c,v,fmt=None,bold=False,color=INK):
    x=w.cell(r,c,v); x.font=f(size=10,bold=bold,color=color); x.border=Border(bottom=Side(style='thin',color='E7E8E6'))
    x.alignment=Alignment(horizontal='left' if c==1 else 'right',vertical='center',wrap_text=c==1)
    if fmt: x.number_format=fmt
    return x
def note(w,r,t,cols=6): c=w.cell(r,1,t); c.font=f(size=10,color=MUTED); c.alignment=Alignment(wrap_text=True,vertical='top'); w.merge_cells(start_row=r,start_column=1,end_row=r,end_column=cols); w.row_dimensions[r].height=15*(1+len(t)//105)
I,PC,GBP='#,##0','0.0%','£#,##0.00'
def div(a,b): return f'=IF({b}=0,0,{a}/{b})'
def mx(col,email,hrs=None): return f"SUMPRODUCT(MAX(({EM('C')}=\"{email}\")*"+(f"({EM('B')}<={hrs})*" if hrs else '')+f"{EM(col)}))"
def ev(e,*c): return f"COUNTIFS({EV('B')},\"{e}\",{EV('G')},\"production\""+''.join(f",{EV(k)},\"{v}\"" for k,v in c)+")"
LAUNCH="INDEX('Data status'!$B$2:$B$40,MATCH(\"launch\",'Data status'!$A$2:$A$40,0))"

# ------------------------------------------------ Dashboard
d=sheet('Dashboard','The Bare Minimum campaign','New Year 2027. Updates every hour. Times are UK winter time (UTC).',[40,17,17,17,17,17])
d['A3']=f'=IF(LEFT({LAUNCH},3)="not","Not launched yet. Every figure below stays at zero until the first email goes out.","Launched "&LEFT({LAUNCH},10)&" at "&MID({LAUNCH},12,5)&". Last updated "&SUBSTITUTE(LEFT(INDEX(\'Data status\'!$B$2:$B$40,MATCH("last refresh",\'Data status\'!$A$2:$A$40,0)),16),"T"," at "))'
d['A3'].font=f(size=11,bold=True,color=BRASS)
K=[('Women emailed',"='Emails'!B5+'Emails'!B6",I),('Health checks completed','='+ev('completed'),I),('New subscribers',f"=COUNTIFS({SU('D')},\"new\",{SU('E')},\"production\")",I),('Verified purchases',f"=COUNT({SA('B')})",I),('Revenue',f"=SUM({SA('B')})",GBP),('Unsubscribed',"=SUM('Emails'!K5:K9)",I)]
for i,(a,b,c) in enumerate(K):
    for r in (5,6):
        d.cell(r,i+1).fill=PatternFill('solid',fgColor=SAGE)
    x=d.cell(5,i+1,a); x.font=f(size=10,color=INK); x.alignment=Alignment(horizontal='left',indent=1,vertical='bottom',wrap_text=True)
    x=d.cell(6,i+1,b); x.font=f(size=20,bold=True,color=INK); x.number_format=c; x.alignment=Alignment(horizontal='left',indent=1)
d.row_dimensions[5].height=30; d.row_dimensions[6].height=34
sec(d,8,'A or B: which launch email brings more buyers?'); head(d,9,['','A: When an avoidant loves you','B: How healthy is your relationship making you?','Difference (B minus A)'])
d.row_dimensions[9].height=58
def both(r,label,a,b,fmt,diff=True):
    put(d,r,1,label); put(d,r,2,a,fmt); put(d,r,3,b,fmt); put(d,r,4,f'=C{r}-B{r}' if diff else '',fmt)
def vs(col,src=None): return lambda v: f"=COUNTIFS({SA('D')},\"{v}\")"
both(10,'Delivered',"='Emails'!C5","='Emails'!C6",I)
both(11,'Opened (a guide only: some phones open emails by themselves)','='+mx('F','a'),'='+mx('F','b'),I); both(12,'Open rate',div('B11','B10'),div('C11','C10'),PC)
both(13,'Clicked the health check',"='Emails'!F5","='Emails'!F6",I); both(14,'Health check click rate',div('B13','B10'),div('C13','C10'),PC)
both(15,'Clicked the book link',"='Emails'!H5","='Emails'!H6",I); both(16,'Book click rate',div('B15','B10'),div('C15','C10'),PC)
both(17,'Started the health check','='+ev('started',('E','A')),'='+ev('started',('E','B')),I); both(18,'Completed the health check','='+ev('completed',('E','A')),'='+ev('completed',('E','B')),I); both(19,'Completion rate (of those who started)',div('B18','B17'),div('C18','C17'),PC)
both(20,'Clicked the book on the results page','='+ev('book_click_results',('E','A')),'='+ev('book_click_results',('E','B')),I)
both(21,'Verified purchases','='+f"COUNTIFS({SA('D')},\"A\")",'='+f"COUNTIFS({SA('D')},\"B\")",I); both(22,'Revenue','='+f"SUMIFS({SA('B')},{SA('D')},\"A\")",'='+f"SUMIFS({SA('B')},{SA('D')},\"B\")",GBP); both(23,'Purchases per 100 delivered',div('100*B21','B10'),div('100*C21','C10'),'0.00')
both(24,'Unsubscribed from the launch email',"='Emails'!K5","='Emails'!K6",I)
for r in (21,22): 
    for c in (1,2,3,4): d.cell(r,c).font=f(size=10,bold=True,color=INK)
note(d,25,'Rows 17 to 23 follow each half through the whole campaign, including the Day 3 and Day 5 emails. A higher open rate does not make a winner. With fewer than about 20 purchases in each half, a difference can easily be chance.')
sec(d,27,'Where women stop'); head(d,28,['Stage','Email recipients','% of the stage before','% of delivered','Public visitors','% of the stage before'])
S=[('Launch email delivered',"=B10+C10",None),('Clicked through to the health check (any email)',"=SUM('Emails'!F5:F9)",None),('Opened the health check','='+ev('viewed',('C','email')),"="+ev('viewed')+'-'+ev('viewed',('C','email'))),
 ('Started it','='+ev('started',('C','email')),'='+ev('started')+'-'+ev('started',('C','email'))),('Completed it','='+ev('completed',('C','email')),'='+ev('completed')+'-'+ev('completed',('C','email'))),
 ('Made a commitment','='+ev('commitment_created',('C','email')),'='+ev('commitment_created')+'-'+ev('commitment_created',('C','email'))),
 ('Went to checkout from her results (a click, not a sale)','='+ev('book_click_results',('C','email')),'='+ev('book_click_results')+'-'+ev('book_click_results',('C','email')))]
for i,(a,b,c) in enumerate(S):
    r=29+i; put(d,r,1,a); put(d,r,2,b,I); put(d,r,3,'' if i==0 else div(f'B{r}',f'B{r-1}'),PC); put(d,r,4,div(f'B{r}','B$29'),PC); put(d,r,5,c if c else '',I); put(d,r,6,div(f'E{r}',f'E{r-1}') if i>2 else '',PC)
put(d,36,1,'Verified purchases (any route, including straight from an email)',bold=True); put(d,36,2,f"=COUNTIFS({SA('C')},\"yes\")",I,True); put(d,36,3,''); put(d,36,4,div('B36','B$29'),PC,True); put(d,36,5,f"=COUNTIFS({SA('C')},\"no\")",I,True); put(d,36,6,'')
note(d,37,'Purchases come only from Stan Store order confirmations. Public purchases are buyers whose email is not on the campaign list, so their route is unknown.')
ch=BarChart(); ch.type='bar'; ch.style=10; ch.title='Email recipients at each stage'; ch.add_data(Reference(d,min_col=2,min_row=30,max_row=36)); ch.set_categories(Reference(d,min_col=1,min_row=30,max_row=36)); ch.legend=None; ch.y_axis.delete=False; ch.x_axis.delete=False; ch.x_axis.scaling.orientation='maxMin'; ch.height=9; ch.width=24; ch.series[0].graphicalProperties.solidFill='9B7A45'; d.add_chart(ch,'A39')

# ------------------------------------------------ Reviews
v=sheet('Reviews','Performance reviews','The numbers as they stood 24 hours, 72 hours, 7, 14 and 30 days after launch.',[42,20,20,20,20,20])
head(v,4,['','24 hours','72 hours','7 days','14 days','30 days']); put(v,5,1,'Hours after launch')
for i,h in enumerate([24,72,168,336,720]): x=put(v,5,2+i,h,I); x.font=f(size=10,color='0000FF')
put(v,6,1,'Review ready?'); put(v,7,1,'Cut-off time (UTC)')
T=f"(DATEVALUE(LEFT({LAUNCH},10))+TIMEVALUE(MID({LAUNCH},12,8)))"
R=[('EMAIL',None,None),('Emails delivered (all five)','em:E',I),('Opened','em:F',I),('Open rate',('r',9+0,0),PC)]
def em_sum(col,c): return '='+'+'.join(mx(col,k,f'{c}$5') for k in ['a','b','2a','2b','3'])
def evt(e,c,extra=''): return f"=SUMPRODUCT(({EV('B')}=\"{e}\")*({EV('G')}=\"production\")*({EV('A')}<={c}$7){extra})"
rows=[('Email',),('Emails delivered (all five)',lambda c:em_sum('E',c),I),('Opened (guide only)',lambda c:em_sum('F',c),I),('Open rate',lambda c:div(f'{c}10',f'{c}9'),PC),('Clicked any link, including unsubscribe',lambda c:em_sum('G',c),I),('Health check clicks',lambda c:em_sum('H',c),I),('Book link clicks',lambda c:em_sum('I',c),I),('Unsubscribed',lambda c:em_sum('J',c),I),('Hard bounces',lambda c:em_sum('K',c),I),('Spam complaints',lambda c:em_sum('M',c),I),
 ('Health check',),('Started',lambda c:evt('started',c),I),('Completed',lambda c:evt('completed',c),I),('Completion rate',lambda c:div(f'{c}20',f'{c}19'),PC),('Went to checkout from results (clicks)',lambda c:evt('book_click_results',c),I),
 ('PDF and sharing',),('PDFs saved',lambda c:evt('pdf_saved',c),I),('Book taps from a PDF',lambda c:evt('book_click_pdf',c),I),('Share taps (web and PDF)',lambda c:evt('share_web',c)+'+'+evt('share_click_pdf',c)[1:],I),('Health checks started from a shared link',lambda c:evt('started',c,f"*({EV('C')}=\"shared\")"),I),('New subscribers',lambda c:f"=SUMPRODUCT(({SU('D')}=\"new\")*({SU('E')}=\"production\")*({SU('A')}<={c}$7))",I),
 ('Sales',),('Verified purchases',lambda c:f"=SUMPRODUCT(({SA('A')}<>\"\")*({SA('A')}<={c}$7))",I),('Revenue',lambda c:f"=SUMPRODUCT(({SA('A')}<>\"\")*({SA('A')}<={c}$7)*{SA('B')})",GBP),('Purchases per 100 women emailed',lambda c:f"=IF({mx('D','a',c+'$5')}+{mx('D','b',c+'$5')}=0,0,100*{c}30/({mx('D','a',c+'$5')}+{mx('D','b',c+'$5')}))",'0.00')]
for j,c in enumerate('BCDEF'):
    put(v,6,2+j,f'=IF(LEFT({LAUNCH},3)="not","Not launched",IF(NOW()>={T}+{c}5/24,"Yes","So far"))'); put(v,7,2+j,f'=IF(LEFT({LAUNCH},3)="not","",TEXT({T}+{c}5/24,"yyyy-mm-dd")&"T"&TEXT({T}+{c}5/24,"hh:mm:ss")&"Z")').font=f(size=8,color=MUTED)
for i,x in enumerate(rows):
    r=8+i
    if len(x)==1:
        for c in range(1,7): v.cell(r,c).fill=PatternFill('solid',fgColor=SAGE)
        v.cell(r,1,x[0]).font=f(size=10,bold=True,color=INK); continue
    put(v,r,1,x[0])
    for j,c in enumerate('BCDEF'): put(v,r,2+j,x[1](c),x[2],x[0] in('Verified purchases','Revenue'))
note(v,8+len(rows)+1,'"So far" means the review point has not been reached yet. MailerLite figures are saved every hour for three days, then every six hours, so a later click never changes an earlier review.')

# ------------------------------------------------ Emails
w=sheet('Emails','Each email','Unique women, not total clicks.',[46]+[12]*13)
head(w,4,['Email','Sent to','Delivered','Opened (guide)','Open rate','Health check clicks','Click rate','Book clicks','Click rate','Verified purchases','Unsubscribed','Unsubscribe rate','Hard bounce rate','Spam complaints']); w.row_dimensions[4].height=46
for i,(k,n,s) in enumerate([('a','Launch A: When an avoidant loves you','launch_a'),('b','Launch B: How healthy is your relationship making you?','launch_b'),('2a','Day 3, not completed: Be honest, have you done this too?','email_2a'),('2b','Day 3, completed: Are you really asking for too much?','email_2b'),('3','Day 5, completed: You can love someone and still choose yourself','email_3')]):
    r=5+i; w.row_dimensions[r].height=30; put(w,r,1,n)
    for c,(x,fm) in enumerate([('='+mx('D',k),I),('='+mx('E',k),I),('='+mx('F',k),I),(div(f'D{r}',f'C{r}'),PC),('='+mx('H',k),I),(div(f'F{r}',f'C{r}'),PC),('='+mx('I',k),I),(div(f'H{r}',f'C{r}'),PC),(f"=COUNTIFS({SA('E')},\"{s}\")",I),('='+mx('J',k),I),(div(f'K{r}',f'C{r}'),PC),('='+mx('K',k)+'/MAX(1,B%d)'%r,PC),('='+mx('M',k),I)]): put(w,r,2+c,x,fm)
note(w,11,'Verified purchases here means: she clicked the book link in that email within the 7 days before her order, and that was her last book click. Emails that only link to the health check (Day 3, not completed) get their sales through the results page, shown on the Purchases tab.',14)

# ------------------------------------------------ PDF and sharing
p=sheet('PDF and sharing','PDF, social and shared links','Kept separate from email. No names, answers or codes are attached to PDF taps or shared links.',[46]+[15]*6)
sec(p,4,'PDF'); head(p,5,['','Count'])
for i,(a,b) in enumerate([('PDFs saved from the results page',ev('pdf_saved')),('   by email recipients',ev('pdf_saved',('C','email'))),('Phone wallpapers saved',ev('wallpaper_saved')),('Book taps inside a saved PDF (clicks, not sales)',ev('book_click_pdf')),('Share taps inside a saved PDF',ev('share_click_pdf')),('   link copied, sent or shared',ev('share_done_pdf')),('Returned to the health check from a PDF',ev('viewed',('D','pdf'))),('Visits from links shared out of a PDF',ev('viewed',('D','shared_pdf'))),('Share taps on the results page',ev('share_web')),('Visits from links shared on the results page',ev('viewed',('D','shared_web'))),('Verified buyers who had saved a PDF before buying',f"COUNTIFS({SA('H')},\"yes\")")]): put(p,6+i,1,a); put(p,6+i,2,'='+b,I)
note(p,17,'Saving a PDF before buying does not prove the PDF caused the sale. Stan Store does not pass on where a buyer came from, so a sale from a PDF tap cannot be confirmed.',7)
sec(p,19,'Where health check visitors come from'); head(p,20,['Source','Visits','Started','Completed','Completion rate','PDFs saved','New subscribers'])
for i,(a,k,q) in enumerate([('This campaign’s emails','C','email'),('TikTok','D','tiktok'),('Instagram','D','instagram'),('Facebook','D','facebook'),('YouTube','D','youtube'),('Saved PDF','C','pdf'),('Shared links','C','shared'),('Your website and other websites','C','website'),('Forwarded emails and expired codes','C','email_forwarded'),('Direct or unknown','C','direct')]):
    r=21+i; put(p,r,1,a); [put(p,r,2+j,'='+ev(e,(k,q)),I) for j,e in enumerate(['viewed','started','completed'])]; put(p,r,5,div(f'D{r}',f'C{r}'),PC); put(p,r,6,'='+ev('pdf_saved',(k,q)),I); put(p,r,7,f"=COUNTIFS({SU('C' if k=='C' else 'B')},\"{q}\",{SU('D')},\"new\",{SU('E')},\"production\")",I)
put(p,31,1,'Total',bold=True)
for c in 'BCDFG': put(p,31,'ABCDEFG'.index(c)+1,f'=SUM({c}21:{c}30)',I,True)
put(p,31,5,div('D31','C31'),PC,True)
put(p,32,1,'Check: visits not listed above',color=MUTED); put(p,32,2,'='+ev('viewed')+'-B31',I,color=MUTED)

# ------------------------------------------------ Purchases
q=sheet('Purchases','Verified purchases','Confirmed Stan Store orders for The Bare Minimum since launch.',[58,14,14,14,14])
head(q,4,['Last tracked book click before she bought','Purchases','Revenue','% of purchases'])
for i,(a,k) in enumerate([('Launch email A','launch_a'),('Launch email B','launch_b'),('Day 3 email, completed','email_2b'),('Day 5 email','email_3'),('Health check results page','results_page'),('On the campaign list, no tracked book click in 7 days','recipient_no_click'),('Not on the campaign list (social, PDF, shared link or other: unknown)','not_matched')]):
    r=5+i; put(q,r,1,a); put(q,r,2,f"=COUNTIFS({SA('E')},\"{k}\")",I); put(q,r,3,f"=SUMIFS({SA('B')},{SA('E')},\"{k}\")",GBP); put(q,r,4,div(f'B{r}','B$12'),PC)
put(q,12,1,'Total',bold=True); put(q,12,2,'=SUM(B5:B11)',I,True); put(q,12,3,'=SUM(C5:C11)',GBP,True); put(q,12,4,'=SUM(D5:D11)',PC,True)
put(q,13,1,'Check: orders in the log minus the total above (should be 0)',color=MUTED); put(q,13,2,f"=COUNT({SA('B')})-B12",I,color=MUTED)
sec(q,15,'Clicks are not sales'); head(q,16,['','Count'])
for i,(a,b) in enumerate([('Book clicks in emails',"=SUM('Emails'!H5:H9)"),('Book clicks on the results page','='+ev('book_click_results')),('Book taps inside PDFs','='+ev('book_click_pdf')),('All checkout clicks','=SUM(B17:B19)'),('Verified purchases','=B12'),('Purchases per 100 checkout clicks','=IF(B20=0,0,100*B21/B20)')]): put(q,17+i,1,a); put(q,17+i,2,b,'0.0' if i==5 else I)
note(q,24,'A woman who clicks an email with one address and pays with another shows as "Not on the campaign list". Refunds are not detected automatically. Order times can be up to five minutes late.',5)

# ------------------------------------------------ Checks
k=sheet('Tracking checks','Is the tracking working?','Simulated = tested with made-up visitors. Live = tested with your own address after the tracking script is installed.',[62,26,40])
head(k,4,['System check (updates itself)','Result','Last updated'])
for i,(a,b) in enumerate([('Website tracking','website tracking'),('MailerLite email figures','email'),('MailerLite link clicks','clicks'),('Completions sent to MailerLite','completions'),('Stan Store orders','sales'),('Mode','environment'),('Last refresh','last refresh')]):
    for c,col in ((2,'B'),(3,'C')): put(k,5+i,c,f'=IFERROR(INDEX(\'Data status\'!${col}$2:${col}$40,MATCH("{b}",\'Data status\'!$A$2:$A$40,0)),"Not connected yet")')
    put(k,5+i,1,a)
head(k,13,['End-to-end test','Simulated','Live'])
TESTS=['Email link opens the health check and records A or B','Health check steps counted once each','Completion moves her from the Day 3 reminder to the Day 3 book email','Late completion still gets the Day 5 email','PDF saved, and its three links counted separately from email','Shared link opens the public page with no personal code','Optional sign-up adds her, and never re-adds a do-not-contact address','Stan order recorded, matched and credited to her last book click','Buyer removed from every later campaign email','Book buyer enters the existing onboarding with feedback and review email','Unsubscribed and bounced contacts left out']
for i,t in enumerate(TESTS): put(k,14+i,1,t); put(k,14+i,2,'Passed' if i!=9 else 'Existing, working'); put(k,14+i,3,'To do before launch' if i!=9 else '26 Dec order enrolled')
k.conditional_formatting.add('B5:C24',FormulaRule(formula=['OR(LEFT(B5,7)="problem",B5="Not connected yet",B5="To do before launch")'],font=Font(color='9B2C2C',bold=True)))

for t,h in DATA.items():
    z=wb.create_sheet(t); head(z,1,h); z.freeze_panes='A2'; z.sheet_properties.tabColor='B4B9B2'
    for i in range(len(h)): z.column_dimensions[L(i+1)].width=22
wb['Data status'].append(['launch','not launched','']); wb['Data status'].append(['last refresh','Not connected yet','']); wb['Data status'].append(['environment','Not connected yet',''])
if len(sys.argv)>2:
    fx=json.load(open(sys.argv[2])); wb['Data status'].delete_rows(2,9)
    for t,rs in fx.items():
        for r in rs: wb[t].append(r)
for s in wb.worksheets[:6]: s.freeze_panes='A5' if s.title!='Dashboard' else 'A4'; s.sheet_properties.tabColor=BRASS; s.page_setup.orientation='landscape'; s.page_setup.fitToWidth=1; s.page_setup.fitToHeight=0; s.sheet_properties.pageSetUpPr.fitToPage=True
wb.save(sys.argv[1])
