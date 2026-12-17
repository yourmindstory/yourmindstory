const {chromium}=require('/opt/npm-tools/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path'),A=require('assert');
const root=path.join(__dirname,'..');http.createServer((q,r)=>{let p=path.join(root,q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{r.writeHead(e?404:200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'image/jpeg'});r.end(d)})}).listen(8141);
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});let n=0;
for(const [w,h] of [[360,740],[390,844],[1280,900]])for(const seg of ['ashley','bailey','bailey_hesitant','charlie'])for(const m of [1,3,7,11,13,14,15])for(const on of [true,false]){
 const ans={},K=['quiet_the_alarm','break_the_pull','restore_self_trust','return_to_you'];for(let k=0;k<4;k++)ans['q'+(2*k+1)]=ans['q'+(2*k+2)]=(m>>k&1)?2:0;const q=K.filter((_,i)=>m>>i&1);
 const prod=q.length===1?'single_'+q[0]:q.length===2?'pair_'+q.join('__'):'return_to_yourself';
 const x=await b.newContext({viewport:{width:w,height:h}}),pg=await x.newPage(),ev=[],er=[];pg.on('pageerror',e=>er.push(e.message));
 await pg.route(u=>!u.href.startsWith('http://localhost:8141'),async rt=>{if(!rt.request().url().includes('script.google.com'))return rt.abort();const d=JSON.parse(rt.request().postData());
  if(d.action==='result')return rt.fulfill({json:{ok:true,recommendation_version:'stage_matched_v1',product:prod,price:117,items:ans,qualifying:q,first_name:'T',q9:'still_in_it',q11:'peace_of_mind',q12:seg,q13:['cost','nothing_will_work','ready','time'][n%4],submission_id:'sub_12345678'}});
  if(d.events){ev.push(...d.events);return rt.fulfill({json:{ok:true,results:d.events.map(e=>({ok:true,event_id:e.event_id}))}})}rt.fulfill({json:{ok:true}})});
 await pg.goto('http://localhost:8141/consultation/results/?ymstest=on'+(on?'&offers=3':'')+'&r=r_'+'a'.repeat(32));const rv=pg.getByRole('button',{name:'So what should I do?'});await rv.waitFor();
 A(!/£/.test(await pg.locator('#mount').innerText()));await rv.click();await pg.waitForTimeout(80);
 const cards=await pg.$$eval('#mount .choice',c=>c.map(s=>({n:s.querySelector('h3').innerText,p:s.querySelector('.price').innerText,h:s.querySelector('a').href.split('/p/')[1],t:s.innerText,pr:s.classList.contains('primary')})));
 if(!on||q.length<3)A.equal(cards.length,0);
 else{A.deepEqual(cards.map(c=>c.p),['£497','£117','£87']);A.deepEqual(cards.map(c=>c.h),['return-to-yourself-one-to-one','return-to-yourself-eli637kx','return-to-yourself-self-guided']);A.deepEqual(cards.map(c=>c.pr),[false,true,false]);
  A.deepEqual(cards.map(c=>/guarantee/.test(c.t)),[false,true,true]);A.deepEqual(cards.map(c=>/community/.test(c.t)),[true,true,false]);A.deepEqual(cards.map(c=>/live group/.test(c.t)),[true,true,false]);A.deepEqual(cards.map(c=>/one-to-one Cog/.test(c.t)),[true,false,false]);for(const c of cards)A(/Workbook/.test(c.t)&&/Weekly Progress/.test(c.t)&&/Emergency Reset/.test(c.t));
  if(seg==='ashley'&&m===15){for(const s of ['.choice .price','.choice a'])for(let i=0;i<3;i++){await pg.locator('#mount '+s).nth(i).evaluate(e=>e.scrollIntoView({block:'center'}));await pg.waitForTimeout(1250);}
   await pg.evaluate(()=>document.querySelectorAll('a[data-cta]').forEach(a=>a.addEventListener('click',e=>e.preventDefault())));for(let i=0;i<3;i++)await pg.locator('#mount .choice a').nth(i).click();await pg.waitForTimeout(300);
   for(const k of ['price_view','purchase_button_view','cta_click'])A.deepEqual([...new Set(ev.filter(e=>e.event_name===k&&/^offer_/.test(e.props.cta_placement)).map(e=>e.props.product+':'+e.props.value_gbp+':'+e.props.cta_placement))].sort(),['return_to_yourself:117:offer_117','return_to_yourself_one_to_one:497:offer_497','return_to_yourself_self_guided:87:offer_87'],k);
   await pg.evaluate(()=>scrollTo(0,0));await pg.screenshot({path:`/tmp/three${w}.png`,fullPage:true});}}
 A.deepEqual(er,[]);A(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+w);n++;await x.close();}
console.log(n+' three-offer checks passed');await b.close();process.exit()})().catch(e=>{console.error(e);process.exit(1)});
