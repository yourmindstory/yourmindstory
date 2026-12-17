// Stage 13: order logging, matching, retries and per-offer reporting with a stand-in inbox, sheet and MailerLite.
const vm=require('vm'),fs=require('fs'),A=require('assert'),cr=require('crypto');
const P={V5_ML_ENABLED:'true',V5_PP_ENABLED:'true',V5_ENV:'production',ML_API_KEY:'x',V5_STAGE_MATCHED:'true'};
const iso=m=>new Date(Date.now()-m*60000).toISOString();
let book={},mails=[],subs={},calls=[],failWhen=null,query='';
function sheet(name,H){const rows=[H];return {getName:()=>name,rows,getLastRow:()=>rows.length,getLastColumn:()=>H.length,appendRow:r=>rows.push(r),getRange:(r,c,n=1,w=1)=>({getValues:()=>rows.slice(r-1,r-1+n).map(x=>x.slice(c-1,c-1+w)),setValue:v=>{rows[r-1][c-1]=v},setValues:v=>v.forEach((x,i)=>{rows[r-1+i]=x}),setNumberFormat(){return this}})}}
const msg=(id,prod,amt,email,min,name='Ann Lee')=>({getId:()=>id,getSubject:()=>'Purchase Confirmation @Yourmindstory: '+prod,getPlainBody:()=>`| ${prod} | £${amt} |\n| Purchase Details: Name: *${name}* Email: *${email}* Amount: *£${amt}* |`,getDate:()=>new Date(Date.now()-min*60000)});
const c=vm.createContext({console,Logger:{log(){}},Session:{},ContentService:{},MailApp:{getRemainingDailyQuota:()=>9},LockService:{},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>P[k]||null})},
 Utilities:{DigestAlgorithm:{},computeDigest:(a,s)=>[...cr.createHash('sha256').update(s).digest()].map(b=>b>127?b-256:b),formatDate:(d,z,f)=>f==='yyyy-MM-dd'?d.toISOString().slice(0,10):d.toISOString(),sleep(){},getUuid:()=>cr.randomUUID()},
 GmailApp:{search:q=>{query=q;return /newer_than:\d+d$/.test(q)?mails.map(m=>({getMessages:()=>[m]})):[]},getMessageById:id=>mails.find(m=>m.getId()===id)},
 UrlFetchApp:{fetch:(u,o)=>{const path=u.split('/api/')[1],call=o.method+' '+path;calls.push(call);const R=(code,b)=>({getResponseCode:()=>code,getContentText:()=>JSON.stringify(b||{})});if(failWhen&&failWhen(call))return R(500);
  let m;if(o.method==='get'&&(m=/^subscribers\/(.+)$/.exec(path))){const s=subs[decodeURIComponent(m[1])];return s?R(200,{data:s}):R(404)}
  if(call==='post subscribers'){const b=JSON.parse(o.payload);subs[b.email]={id:'s'+Object.keys(subs).length,status:'active',groups:[],fields:b.fields||{},email:b.email};return R(200,{data:subs[b.email]})}
  if(m=/^subscribers\/(s\d+)\/groups\/(\d+)$/.exec(path)){const s=Object.values(subs).find(x=>x.id===m[1]);if(o.method==='post'){if(!s.groups.some(g=>g.id===m[2]))s.groups.push({id:m[2]})}else s.groups=s.groups.filter(g=>g.id!==m[2]);return R(200)}
  if(o.method==='put'&&(m=/^subscribers\/(s\d+)$/.exec(path))){Object.assign(Object.values(subs).find(x=>x.id===m[1]).fields,JSON.parse(o.payload).fields);return R(200)}return R(200)}}});
for(const f of ['Modules','Templates','Code','Email'])vm.runInContext(fs.readFileSync((f==='Email'&&process.env.EMAIL||__dirname+'/'+f+'.gs'),'utf8'),c);
c.v5Book_=()=>({getSheetByName:n=>book[n]});vm.runInContext('v5Book_=this.v5Book_',c);
const T=vm.runInContext('V5_TABS',c),H=vm.runInContext('V5_HEADERS',c),PP=vm.runInContext('V5_ML.PP',c);
function reset(){book={};for(const k of Object.keys(T))book[T[k]]=sheet(T[k],H[T[k]].slice());mails=[];subs={};calls=[];failWhen=null}
const add=(tab,o)=>book[tab].rows.push(H[tab].map(h=>o[h]===undefined?'':o[h]));
const sale=i=>Object.fromEntries(H[T.SALES].map((h,k)=>[h,book[T.SALES].rows[i+1][k]]));

let n=0;const ok=s=>{n++;console.log('PASS',s)};
const C=Date.parse('2026-12-17T20:17:55Z'),at=m=>new Date(C+m*60000).toISOString(),sha=e=>cr.createHash('sha256').update(e).digest('hex');
let id=0;const ev=(j,name,m,o={})=>add(T.EVENTS,Object.assign({event_id:'e'+(++id),received_utc:at(m),client_ts_utc:at(m),journey_id:j,event_name:name,is_test:false},o));
const ans={four:[3,3,3,3,3,3,3,3],pair:[3,3,3,3,0,0,0,0],low:[0,0,0,0,0,0,0,0]},prod={four:'return_to_yourself',pair:'pair_quiet_the_alarm__break_the_pull',low:'bare_minimum'};
const resp=(sub,j,email,m,kind,o={})=>add(T.RESPONSES,Object.assign({submission_id:sub,received_utc:at(m),journey_id:j,email,first_name:sub,is_test:false,consent_marketing:true,q12:'ashley',recommended_product:prod[kind]},Object.fromEntries(ans[kind].map((v,i)=>['q'+(i+1),v])),o));
const jr=(j,m)=>add(T.JOURNEYS,{journey_id:j,first_seen_utc:at(m)}),mail=(sub,st)=>add(T.EMAIL,{event_id:'m'+sub,received_utc:at(5),submission_id:sub,status:st,is_test:false});
const order=(i,p,a,email,m,o={})=>add(T.SALES,Object.assign({event_id:'s'+i,received_utc:at(m),provider:'stan',product:p,amount:a,email_sha256:sha(email),is_test:false,status:'ok'},o));
const txt=h=>h.replace(/<\/(div|p|h\d|td)>/g,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\n+/g,'\n').replace(/(\S+)\n(started|finished|clicked buy|bought|revenue)\n/g,'$1$2\n');
const v6=()=>{const r=c.v5BuildReport_();const x=r.html.split('V5 consultation report');return {r,t:txt(x[0]),old:txt(x[1])}};
const has=(t,...w)=>w.forEach(x=>A(t.includes(x),'missing: '+x+'\n'+t));
if(process.env.DUMP){ // same pre-cutoff data through either build
 reset();P.V5_REPORT_FROM=at(-9000);jr('o1',-500);ev('o1','landing_view',-500);ev('o1','quiz_start',-499);ev('o1','result_render',-480);ev('o1','cta_click',-470,{product:'return_to_yourself',cta_placement:'offer_117'});resp('old1','o1','o1@x.com',-481,'four');mail('old1','email0');order(1,'Return to Yourself with Group Sessions',117,'o1@x.com',-460);ev('o2','quiz_start',-300);
 const r=c.v5BuildReport_();process.stdout.write(txt(r.html.split('V5 consultation report')[1]).replace(/Report time:[^\n]*/,'').replace('Everything since 8 December, for comparison. Mixes older versions and includes the V6 women.\n',''));process.exit()}
P.V5_REPORT_FROM=at(-9000);
reset();let x=v6();has(x.t,'0started','0finished','0 of 50 finished','Nobody new has finished yet');A.equal(x.r.subject,'V6 consultation: 0 finished, 0 clicked buy, 0 bought');ok('empty start reads zero everywhere');
// full journey, all three offers
const full=(j,m)=>{jr(j,m);ev(j,'landing_view',m);ev(j,'quiz_view',m+.1);for(let q=1;q<=13;q++){ev(j,'question_view',m+q*.1,{question_number:q});if(q===1)ev(j,'quiz_start',m+.11,{question_number:1});ev(j,'question_answer',m+q*.1+.05,{question_number:q})}ev(j,'contact_view',m+2)};
const result=(j,m)=>{ev(j,'result_render',m,{product:'return_to_yourself'});ev(j,'reveal_view',m+.1);ev(j,'reveal_click',m+.2);ev(j,'recommendation_view',m+.3);for(const [p,pl] of [['return_to_yourself_one_to_one','offer_497'],['return_to_yourself','offer_117'],['return_to_yourself_self_guided','offer_87']]){ev(j,'price_view',m+.4,{product:p,cta_placement:pl});ev(j,'purchase_button_view',m+.4,{product:p,cta_placement:pl})}};
reset();full('n1',10);resp('Nina','n1','nina@x.com',13,'four');ev('n1','submit_success',13);result('n1',13.2);ev('n1','cta_click',14,{product:'return_to_yourself_self_guided',cta_placement:'offer_87'});ev('n1','cta_click',14.2,{product:'return_to_yourself_self_guided',cta_placement:'offer_87'});ev('n1','price_view',13.9,{product:'return_to_yourself',cta_placement:'sticky'});mail('Nina','email0');order(1,'Return to Yourself: Self-Guided Hypnotherapy Sessions',87,'nina@x.com',16);
x=v6();has(x.t,'1started','1finished','1clicked buy','1bought','£87revenue','1 × Saw question 13, 1 answered it','1 × Saw her result','0 × Result failed to load','1 × Tapped it','Three-offer choice: 1 saw at least one price, 1 clicked at least one.','£117\n'.trim(),'1 recommended the three-offer choice, 1 saw the price, 1 saw the button, 0 clicked, 0 bought','Self-Guided Hypnotherapy Sessions - £871 saw the price, 1 saw the button, 1 clicked, 1 bought (£87.00)','CLICKED BUY: Return to Yourself: Self-Guided Hypnotherapy Sessions - £87 (£87 card)','Bought: YES','Q1 ','Saw the price (£497 card)');
A(!/Not counted in V6/.test(x.t));has(x.old,'1 since the V6 start is in the V6 section');A(!/Bought: YES/.test(x.old));ok('one full journey: every step, all three offers counted once, order credited, timeline shown once');
// exclusions
reset();jr('p1',-5);ev('p1','landing_view',-5);resp('Pre','p1','pre@x.com',4,'four');order(1,'Return to Yourself with Group Sessions',117,'pre@x.com',6);           // arrived before cutoff
jr('p2',-900);resp('Old','p2','old@x.com',-880,'pair');jr('p3',3);ev('p3','landing_view',3);ev('p3','cta_click',5,{product:'return_to_yourself'});resp('OldAgain','p3','OLD@x.com',4,'four');order(2,'Quiet the Alarm',37,'old@x.com',30); // same woman, new visit
order(3,'Break the Pull',37,'nobody@x.com',31);order(4,'The Bare Minimum',4.99,'old@x.com',-60);order(5,'Quiet the Alarm',37,'yourmindstory.co.uk+v5a@gmail.com',32,{is_test:true});
jr('t1',5);ev('t1','landing_view',5);ev('t1','price_view',6,{product:'return_to_yourself'});resp('Tester','t1','yourmindstory.co.uk+v5a@gmail.com',7,'four',{is_test:true});jr('t2',5);ev('t2','landing_view',5);ev('t2','cta_click',6,{is_test:true});
x=v6();has(x.t,'0started','0finished','0clicked buy','0bought','£0revenue','2 women who had visited or finished before V6 finished again','2 orders from women who finished before V6: £154.00','1 order with no matching consultation: £37.00','0 × Opened the consultation page','Quiet the Alarm - £370 recommended, 0 saw the price, 0 saw the button, 0 clicked, 0 bought (£0.00). Plus 1 order not from V6');ok('older women, their orders, unmatched orders and tests are kept out of V6 and listed apart');
// no cookies, repeat go, bad consent, failed result, delayed sale, pre-finish order
reset();jr('c1',5);ev('c1','submit_success',5);resp('Cara','c1','cara@x.com',5,'pair',{consent_marketing:false});mail('Cara','email0');order(1,'Quiet the Alarm → Break the Pull',74,'cara@x.com',60*24*20);
full('d1',5);resp('Dee','d1','dee@x.com',8,'low');ev('d1','result_render',8.1,{detail:'error=timeout'});jr('d2',20);ev('d2','landing_view',20);resp('Dee2','d2','dee@x.com',22,'four');ev('d2','cta_click',23,{product:'return_to_yourself'});
jr('l1',30);ev('l1','quiz_start',30);ev('l1','question_view',30,{question_number:4});ev('l2','landing_view',31);resp('Dee','d1','dee@x.com',8,'low');
x=v6();has(x.t,'3started','2finished','1clicked buy','1bought','£74revenue','1 repeat go by the same woman','1 more woman finished without accepting cookies, so her other steps are unknown','1 × Result failed to load','1 got the marketing version without opting in','from not known (cookies not accepted)','Her result failed to load',"haven't finished: 1",'1 × Last seen at question 4','2 × Opened the consultation page','Quiet the Alarm & Break the Pull - £741 recommended, 0 saw the price, 0 saw the button, 0 clicked, 1 bought (£74.00)','£3700 per 100');ok('no-cookie finishers, repeat goes, failed results, late sales and non-finishers');
// wrong recommendation flagged; refund mark
reset();jr('w',1);resp('Wen','w','wen@x.com',2,'four',{recommended_product:'bare_minimum'});order(1,'The Bare Minimum',4.99,'wen@x.com',9,{status:'ok;refunded'});x=v6();has(x.t,'1 recommendation does not match her answers','£4.99 refunded','except £4.99 already marked');ok('wrong recommendation and marked refunds are flagged');
// counters
const S=T.STEPS,E=T.ENTRY;reset();for(const [d,k,v] of [['2026-12-16','landing',90],['2026-12-17','landing',15],['2026-12-17','q1',4],['2026-12-17','q2',1],['2026-12-17','buy_click',2],['2026-12-18','landing',7],['2026-12-18','q2',9]])add(S,{date:d,step:k,count:v});add(E,{date:'2026-12-17',source:'instagram',visits:2});add(E,{date:'2026-12-16',source:'tiktok',visits:9});
x=v6();has(x.t,'11 × Opened the consultation page','0 × Saw question 1\n','Unknown × Reached question 2','2 × Clicked a buy button','2 × yourmindstory.co.uk/instagram');A(!/tiktok/.test(x.t));ok('cookie-free counters use the change since the snapshot; a reset shows as unknown');
// checkpoint + fault isolation
reset();for(let i=0;i<50;i++){jr('k'+i,1+i);resp('K'+i,'k'+i,'k'+i+'@x.com',2+i,'four')}has(v6().t,'50 of 100 finished consultations needed before the second review');
const keep=vm.runInContext('v6Report_',c);vm.runInContext('v6Report_=function(){throw new Error("x")}',c);x=v6();has(x.t,'could not be built');has(x.old,'50 finished'.replace('50 finished','finished'));ok('review points move on; a V6 fault never stops the old report');
console.log(n+' V6 checks passed');
