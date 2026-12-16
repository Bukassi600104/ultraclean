// Real React components in an isolated browser; no live database or auth calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {readFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url),{chromium}=require('@playwright/test');
const {build}=await import(pathToFileURL(path.join(os.tmpdir(),'primefield-v2-test-runtime/node_modules/esbuild/lib/main.js')));
const source=`import React from 'react';import {createRoot} from 'react-dom/client';import {ManagerPeriodProvider} from './contexts/ManagerPeriodContext';import {FarmDailyReports,FarmOperationalRequests} from './components/manager/FarmOperations';import DailyPage from './app/(manager)/manager/daily-report/page';import TodayPage from './app/(manager)/manager/today/page';const q=new URL(location.href).searchParams;const Page=q.get('screen')==='requests'?FarmOperationalRequests:FarmDailyReports;createRoot(document.getElementById('root')).render(<ManagerPeriodProvider business="farm">{location.pathname.endsWith('/today')?<TodayPage/>:location.pathname.endsWith('/daily-report')?<DailyPage searchParams={Object.fromEntries(q)}/>:<Page admin={q.get('admin')==='yes'} historyOnly={q.get('history')==='yes'||location.pathname.endsWith('/daily-report/history')}/>}</ManagerPeriodProvider>);`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',alias:{'@':process.cwd()},define:{'process.env.NODE_ENV':'"development"'},plugins:[{name:'isolated-auth-next',setup(builder){builder.onResolve({filter:/^(next\/(link|navigation)|@\/contexts\/AuthContext)$/},args=>({path:args.path,namespace:'mock'}));builder.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/navigation'?'export const usePathname=()=>location.pathname;':args.path==='next/link'?`import React from 'react';export default function Link({children,...props}){return React.createElement('a',props,children);}`:`export const useAuth=()=>({profile:{id:'00000000-0000-4000-8000-000000000001',role:'manager',name:'Bimbo'}});`,loader:'js',resolveDir:process.cwd()}));}}]});
const artifacts=mkdtempSync(path.join(os.tmpdir(),'bossbimbz-farm-ui-')),cssPath=path.join(artifacts,'styles.css');
execFileSync(process.execPath,[require.resolve('tailwindcss/lib/cli.js'),'-i','app/globals.css','-o',cssPath],{stdio:'pipe'});
const styles=readFileSync(cssPath,'utf8');
const server=http.createServer((req,res)=>{if(req.url.startsWith('/bundle.js')){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);}else if(req.url.startsWith('/styles.css')){res.setHeader('Content-Type','text/css');res.end(styles);}else{res.setHeader('Content-Type','text/html');res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root" class="p-4"></div><script src="/bundle.js"></script></body></html>');}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:390,height:844}});
const faults=[],calls=[];page.on('pageerror',error=>faults.push(error.message));
const id='00000000-0000-4000-8000-000000000001';let report=null,request=null,failRequest=false,failSubmit=false,invalidDraftAck=false,statusMode='unknown';const receipts=new Map();
await page.route('**/api/operations/manager-context*',route=>route.fulfill({json:{actorId:id,managerId:id,business:'farm',mode:'legacy',status:'active',periodId:null,featureEnabled:true}}));
await page.route('**/api/farm/**',async route=>{const req=route.request(),url=new URL(req.url()),isReport=url.pathname.includes('daily-reports'),method=req.method(),body=req.postDataJSON()??{};calls.push({method,body,requestId:req.headers()['x-request-id'],path:url.pathname,search:url.search});
  if(url.pathname.endsWith('/submission-status')){await route.fulfill({status:statusMode==='failed'?503:200,json:statusMode==='confirmed'?{status:'confirmed',record_id:id}:statusMode==='failed'?{error:'Confirmation unavailable. Please retry.'}:{status:'unknown'}});return;}
  if(url.pathname.includes('evidence')||url.pathname.includes('discussion')){await route.fulfill({json:{data:[]}});return;}
  if(url.pathname.includes('feed-stock')){await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:[{id,daily_feed_id:id,purchase_id:id,bags_delta:2,kind:"received",activity_date:url.searchParams.get("date"),recorded_at:"2026-11-02T10:00:00Z",actor_name:"Recorded manager"},{id:"20000000-0000-4000-8000-000000000001",bags_delta:null,bags:3,kind:"problem",activity_date:url.searchParams.get("date"),recorded_at:"2026-11-02T10:00:00Z",actor_name:null}],total:2})});return;}
  if(url.pathname.endsWith('/daily-reports/submit')&&failSubmit){await route.abort('failed');return;}
  const retryId=req.headers()['x-request-id'];if(method!=='GET'&&receipts.has(retryId)){await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(receipts.get(retryId))});return;}
  let result;
  if(method==='GET'){result={data:(isReport?report:request)?[isReport?report:request]:[],total:(isReport?report:request)?1:0};}
  else if(isReport){if(method==='POST')report={...body,id,manager_id:id,revision:0,status:url.pathname.endsWith('/submit')?'submitted':'draft',reviewed_at:null};else report={...report,...body,revision:report.revision+1,...(body.operation==='submit'?{status:'submitted',submitted_at:new Date().toISOString()}:{}),...(body.operation==='review'?{reviewed_at:new Date().toISOString(),reviewed_by:id,reviewer:{id,name:'Bimbo'}}: {})};result={data:report};}
  else{if(method==='POST')request={...body,id,requested_by:id,revision:0,status:'pending',ceo_response:null,resolution:null};else request={...request,...body,revision:request.revision+1,status:{approve:'approved',decline:'declined',resolve:'resolved'}[body.operation]??request.status};result={data:request};}
  if(method!=='GET')receipts.set(retryId,result);
  if(invalidDraftAck&&url.pathname.endsWith('/daily-reports')&&method==='POST'){invalidDraftAck=false;await route.fulfill({status:201,json:{}});return;}
  if(!isReport&&method==='POST'&&failRequest){failRequest=false;await route.abort('failed');return;}
  if(isReport&&body.operation==='submit'&&failSubmit){failSubmit=false;await route.abort('failed');return;}
  await route.fulfill({status:method==='POST'?201:200,contentType:'application/json',body:JSON.stringify(result)});
});
let checks=0;
try{
 if(!process.argv.includes('--locations-only')){
  await page.goto(origin);await page.getByLabel('Pond 1 Water Quality',{exact:true}).waitFor();assert.equal(await page.getByLabel('Tarpaulin Vat 3 Feed',{exact:true}).isVisible(),false);await page.getByRole('button',{name:'All sections',exact:true}).click();checks++;for(const label of ['Pond 1 Water Quality','Tarpaulin Vat 3 Feed','Goats','Ram','Cattle','Piggery','Poultry','Workers present','Tasks completed'])assert.equal(await page.getByLabel(label,{exact:true}).count(),1);checks+=5;
  await page.getByLabel('Pond 1 Water Quality',{exact:true}).fill('Fish healthy');await page.getByLabel('Issues',{exact:true}).fill('Pump needs repair');await page.getByLabel('Request category',{exact:true}).selectOption('repair');await page.getByRole('checkbox').check();await page.reload();await page.getByLabel('Pond 1 Water Quality',{exact:true}).waitFor();await page.getByRole('button',{name:'All sections',exact:true}).click();assert.equal(await page.getByLabel('Pond 1 Water Quality',{exact:true}).inputValue(),'Fish healthy');checks++;
  for(const pond of [1,2,3,4])for(const field of ['Water Quality','Mortality','Feed','General Remarks']){assert.equal(await page.getByLabel(`Pond ${pond} ${field}`,{exact:true}).count(),1);checks++;}
  for(const vat of [1,2,3])for(const field of ['Water Quality','Mortality','Feed','General Remarks']){assert.equal(await page.getByLabel(`Tarpaulin Vat ${vat} ${field}`,{exact:true}).count(),1);checks++;}
  await page.getByRole('button',{name:'Add affected animal',exact:true}).click();await page.getByLabel('Animal/group 1',{exact:true}).fill('Goats');await page.getByLabel('Quantity affected 1',{exact:true}).fill('2');await page.getByRole('button',{name:'Add affected animal',exact:true}).click();await page.getByLabel('Animal/group 2',{exact:true}).fill('Poultry');assert.equal(await page.getByLabel('Animal/group 2',{exact:true}).inputValue(),'Poultry');checks++;
  for(const width of [375,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);checks++;}
  assert.equal(await page.getByRole('link',{name:'Record new bags opened in Daily Feed'}).getAttribute('href'),'/daily-feed');checks++;
  await page.getByLabel('Farm 1 Water issue',{exact:true}).fill('Water check completed');await page.getByLabel('Farm 2 Pump status',{exact:true}).fill('Working');checks+=2;
  failSubmit=true;await page.getByRole('button',{name:'Save and submit',exact:true}).click();await page.getByText('Saved on this device. Waiting to send.',{exact:false}).waitFor();
  const queuedBefore=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('farm_pending_')).map(k=>JSON.parse(localStorage.getItem(k))));assert.equal(queuedBefore.length,1);assert.equal(queuedBefore[0].data.sections.farm1.pond1.water_quality,'Fish healthy');
  failSubmit=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));await page.getByText('Sent. The server confirmed your report.',{exact:true}).waitFor();
  const submissions=calls.filter(call=>call.path.endsWith('/daily-reports/submit'));assert.ok(submissions.length>=2);assert.equal(new Set(submissions.map(call=>call.requestId)).size,1);assert.equal(await page.getByLabel('Pond 1 Water Quality',{exact:true}).count(),0);assert.equal(await page.getByText('Fish healthy',{exact:true}).count(),1);checks+=4;
  await page.goto(origin+'/?history=yes');await page.getByRole('button',{name:/Whole farm report/}).click();assert.equal(await page.getByRole('button',{name:'Save draft',exact:true}).count(),0);checks++;
  await page.goto(origin+'/?admin=yes');await page.getByRole('button',{name:/Whole farm report/}).click();assert.equal(await page.getByRole('link',{name:'Daily Feed',exact:true}).getAttribute('href'),'/dashboard/farm/daily-feed');assert.equal(await page.getByRole('link',{name:'Feed Inventory',exact:true}).getAttribute('href'),'/dashboard/farm/feed-stock');checks+=2;assert.equal(await page.getByRole('button',{name:'Mark reviewed',exact:true}).isEnabled(),true);
  assert.equal(await page.getByLabel('Reason for changing this review').count(),0);
  await page.getByLabel('Review note',{exact:true}).fill('Reviewed the pond and pump situation');
  await page.getByRole('button',{name:'Mark reviewed',exact:true}).click();await page.getByText('Review saved.',{exact:true}).waitFor();assert.equal(await page.getByLabel('Report date',{exact:true}).count(),0);assert.equal(await page.getByRole('checkbox').count(),0);await page.getByText('Report details',{exact:true}).click();await page.getByText('Bimbo',{exact:true}).waitFor();await page.getByText('Report details',{exact:true}).click();checks+=3;assert.equal(report.sections.farm1.water_issue,'Water check completed');assert.equal(report.sections.farm2.pump_status,'Working');checks+=2;assert.equal(report.sections.template_version,2);assert.equal(report.sections.livestock.sick_animals.length,2);assert.equal(calls.filter(call=>call.path.includes('feed-stock')&&call.method!=='GET').length,0);checks+=3;assert.equal(report.review_note,'Reviewed the pond and pump situation');assert.equal(calls.filter(call=>call.body.operation==='review').at(-1).body.reason,'Daily log reviewed');checks+=4;
  await page.goto(origin+'/?screen=requests');await page.getByRole('button',{name:'New request',exact:true}).click();await page.getByLabel('What do you need?').fill('Replacement pump');await page.getByLabel('When needed',{exact:true}).fill(await page.getByLabel('Request date',{exact:true}).inputValue());await page.getByLabel('Why needed',{exact:true}).fill('Restore the water supply');assert.equal(await page.getByLabel('Take a photo',{exact:true}).count(),0);assert.equal(await page.getByLabel('Add a photo',{exact:true}).count(),0);failRequest=true;await page.getByRole('button',{name:'Submit request',exact:true}).click();await page.getByText('Saved on this device. Waiting to send.',{exact:false}).first().waitFor();await page.reload();await page.getByText('Sent. The server confirmed your request.',{exact:true}).waitFor();const creates=calls.filter(call=>call.method==='POST'&&call.path.includes('operational-requests'));assert.ok(creates.length>=2);assert.equal(creates.at(-1).body.request_details.why_needed,'Restore the water supply');assert.deepEqual(creates.at(-1).body.request_details.items,[]);assert.equal(new Set(creates.map(call=>call.requestId)).size,1);checks+=5;
  await page.goto(origin+'/?screen=requests&admin=yes');await page.getByRole('button',{name:/pending/}).click();assert.equal(await page.getByRole('button',{name:'Approve',exact:true}).isEnabled(),true);await page.getByRole('button',{name:'Approve',exact:true}).click();for(const width of [375,390,768,1440]){await page.setViewportSize({width,height:900});const box=await page.getByRole('dialog').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);checks++;}await page.getByLabel('Decision note',{exact:true}).fill('Restore water supply');await page.getByRole('button',{name:'Confirm decision',exact:true}).click();await page.getByRole('button',{name:'Mark as done',exact:true}).waitFor();assert.equal(request.ceo_response,'Restore water supply');assert.equal(request.reason,request.ceo_response);await page.getByRole('button',{name:'Mark as done',exact:true}).click();await page.getByLabel('Decision note',{exact:true}).fill('Pump installed');await page.getByRole('button',{name:'Confirm decision',exact:true}).click();await page.getByText('Resolution:',{exact:true}).waitFor();assert.equal(request.status,'resolved');assert.equal(request.resolution,'Pump installed');checks+=4;const resolved=request;request={...request,status:'approved',resolution:null,resolved_at:null,request_details:{...(request.request_details||{}),purchase_category:'equipment'}};await page.goto(origin+`/?screen=requests&admin=yes&request_id=${id}`);await page.getByText('Next step: choose who buys this.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Mark as bought and done',exact:true}).count(),0,'Purchase requests are finished in Purchases, not here');assert.equal(await page.getByRole('button',{name:'Mark as done',exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Purchases',exact:true}).getAttribute('href'),'/dashboard/farm/purchases#request-'+id);request=resolved;checks+=3;
  for(const width of [375,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(artifacts,`requests-${width}.png`),fullPage:true});checks++;}
  await page.goto(origin+'/?admin=yes');await page.getByRole('button',{name:/Whole farm report/}).click();for(const width of [375,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(artifacts,`report-${width}.png`),fullPage:true});checks++;}
  await page.goto(origin+'/?screen=requests');await page.getByRole('button',{name:'New request',exact:true}).click();await page.getByLabel('What do you need?').fill('Storage unavailable test');await page.getByLabel('When needed',{exact:true}).fill(await page.getByLabel('Request date',{exact:true}).inputValue());await page.getByLabel('Why needed',{exact:true}).fill('Restore the water supply');const postsBefore=calls.filter(call=>call.method==='POST').length;await page.evaluate(()=>{window.savedSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('Quota exceeded');};});await page.getByRole('button',{name:'Submit request',exact:true}).click();await page.getByRole('alert').last().waitFor();assert.equal(calls.filter(call=>call.method==='POST').length,postsBefore);assert.equal(await page.getByLabel('What do you need?').inputValue(),'Storage unavailable test');await page.evaluate(()=>{Storage.prototype.setItem=window.savedSetItem;});checks+=2;
  report={...report,sections:{farm1:{pond1:'Original legacy pond note',pond2:'',pond3:'',pond4:'',water_issue:''},farm2:{vat1:'Legacy vat note',vat2:'',vat3:'',mortality:'',water_issue:'',pump_status:''},livestock:{goats:'Original goats',ram:'',cattle:'',piggery:'',poultry:'',mortality:'',sick_animals:'Two sick goats reported historically',feed:'',water:''},crops:{report:''},people:{supervisor:'',tasks_completed:''},problems:{issues:'',action_taken:'',request_category:'other'}}};await page.goto(origin+`/?admin=yes&report_id=${id}`);await page.getByText('Original legacy pond note',{exact:true}).waitFor();assert.equal(await page.getByText('Two sick goats reported historically',{exact:true}).count(),1);assert.equal(await page.getByLabel('Pond 1',{exact:true}).count(),0);assert.ok(calls.some(call=>call.method==='GET'&&call.search.includes('id='+id)));checks+=4;
  request={...request,report_id:id,action_taken:'Temporary pump stopped',decision_at:'2026-11-02T10:00:00Z',decision_by:id,decider:{id,name:'Bimbo'}};await page.goto(origin+`/?screen=requests&admin=yes&request_id=${id}`);await page.getByRole('link',{name:'View originating daily report'}).waitFor();assert.equal(await page.getByRole('link',{name:'View originating daily report'}).getAttribute('href'),`/dashboard/farm/daily-reports?report_id=${id}`);await page.getByText('Temporary pump stopped',{exact:false}).waitFor();await page.getByText('Bimbo',{exact:true}).waitFor();checks+=3;
  assert.doesNotMatch(await page.locator('body').innerText(),/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);checks++;await page.goto(origin+'/?history=yes');await page.getByRole('button',{name:/Whole farm report/}).click();await page.getByText('View feed records already entered today',{exact:true}).click();await page.getByText(/Linked to daily feeding/).waitFor();assert.doesNotMatch(await page.locator('body').innerText(),/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);assert.match(await page.locator('body').innerText(),/Bags received: \+2 bags/);assert.match(await page.locator('body').innerText(),/Physical count for review: 3 bags counted/);checks+=3;
  // Recovery tests use real components and storage, with all network effects isolated above.
  const reportKey=`primefield-report-draft:${id}:period:legacy`,requestKey=`primefield-request-draft:${id}:period:legacy`,retryKey=`primefield-operation-retry:${id}:daily-reports:period:legacy`;
  const originalDraft=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),reportKey);
  assert.ok(originalDraft?.form);checks++;
  await page.evaluate(key=>localStorage.removeItem(key),reportKey);await page.goto(origin);await page.getByLabel('Pond 1 Water Quality',{exact:true}).fill('Lost acknowledgement review');
  invalidDraftAck=true;const lostStart=calls.length;await page.getByRole('button',{name:'Save draft',exact:true}).click();await page.getByText(/The server response could not confirm this entry/).waitFor();assert.equal(await page.getByRole('button',{name:'Save draft',exact:true}).isDisabled(),true);await page.getByRole('button',{name:'Retry saved submission'}).click();await page.getByText('Saved submission confirmed.',{exact:true}).waitFor();const lostCalls=calls.slice(lostStart).filter(c=>c.method==='POST');assert.equal(lostCalls.length,2);assert.equal(new Set(lostCalls.map(c=>c.requestId)).size,1);checks+=3;
  await page.getByRole('button',{name:'New report',exact:true}).click();await page.getByLabel('Pond 1 Water Quality',{exact:true}).fill('Keep accepted retry until cleanup');
  await page.evaluate(key=>{window.savedRemoveItem=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k===key){Storage.prototype.removeItem=window.savedRemoveItem;throw Error('Acknowledgement cleanup failed');}return window.savedRemoveItem.call(this,k);};},retryKey);
  const cleanupStart=calls.length;await page.getByRole('button',{name:'Save draft',exact:true}).click();await page.getByText(/The server confirmed this entry, but this device could not save the confirmation/).waitFor();const retryBytes=await page.evaluate(key=>localStorage.getItem(key),retryKey);assert.ok(retryBytes);await page.getByRole('button',{name:'Retry saved submission'}).click();await page.getByText('Saved submission confirmed.',{exact:true}).waitFor();const cleanupCalls=calls.slice(cleanupStart).filter(c=>c.method==='POST');assert.equal(cleanupCalls.length,2);assert.equal(new Set(cleanupCalls.map(c=>c.requestId)).size,1);assert.equal(await page.evaluate(key=>localStorage.getItem(key),retryKey),null);checks+=4;
  for(const raw of ['{broken','{}',JSON.stringify({id,key:'{}'}),JSON.stringify({id,key:JSON.stringify({id,payload:{operation:'review',revision:'broken',reason:'Review',review_note:'Reviewed'}})})]){
    await page.evaluate(([key,value])=>localStorage.setItem(key,value),[retryKey,raw]);const before=calls.filter(c=>c.method!=='GET').length;
    await page.goto(origin+'/?admin=yes');await page.getByText(/Saved information could not be read safely/).waitFor();assert.equal(await page.getByRole('button',{name:'Try again'}).isDisabled(),true);assert.equal(await page.evaluate(key=>localStorage.getItem(key),retryKey),raw);assert.equal(calls.filter(c=>c.method!=='GET').length,before);
    // Bimbo is never locked out: cancelling the unreadable review clears it and the page works again.
    await page.getByRole('button',{name:'Cancel it and continue'}).click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),retryKey),null);assert.equal(await page.getByRole('button',{name:'Try again'}).count(),0);assert.equal(calls.filter(c=>c.method!=='GET').length,before);checks+=6;
  }
  await page.evaluate(key=>localStorage.removeItem(key),retryKey);
  for(const raw of ['{broken','{}',JSON.stringify({...originalDraft,form:{...originalDraft.form,sections:[]}}),JSON.stringify({...originalDraft,mediaIds:{bad:true}})]){
    await page.evaluate(([key,value])=>localStorage.setItem(key,value),[reportKey,raw]);await page.goto(origin);await page.getByText(/Saved information could not be read safely/).waitFor();assert.equal(await page.getByRole('button',{name:'Save and submit',exact:true}).count(),0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),reportKey),raw);checks+=2;
  }
  await page.evaluate(key=>localStorage.removeItem(key),reportKey);
  for(const raw of ['{broken','{}',JSON.stringify({date:{bad:true},category:'repair',description:'Keep this original'})]){
    await page.evaluate(([key,value])=>localStorage.setItem(key,value),[requestKey,raw]);await page.goto(origin+'/?screen=requests');await page.getByText(/Saved information could not be read safely/).waitFor();assert.equal(await page.getByRole('button',{name:'New request',exact:true}).isDisabled(),true);assert.equal(await page.evaluate(key=>localStorage.getItem(key),requestKey),raw);checks+=2;
  }
  await page.evaluate(key=>localStorage.removeItem(key),requestKey);
  const queuedId='10000000-0000-4000-8000-000000000090',brokenKey=`farm_pending_farm:${id}:legacy:10000000-0000-4000-8000-000000000091`;
  await page.evaluate(([key,draft,qid,qkey])=>{localStorage.setItem(key,JSON.stringify({...draft,selected:null,queuedRequest:qid,requestId:qid}));localStorage.setItem(qkey,'{broken');},[reportKey,originalDraft,queuedId,brokenKey]);
  const beforeRecovery=calls.filter(c=>c.method!=='GET').length;
  await page.goto(origin);await page.getByRole('button',{name:'Check saved submission status'}).waitFor();assert.equal(await page.getByText('Sent. The server confirmed your report.',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'New report',exact:true}).isDisabled(),true);checks+=2;
  await page.getByRole('button',{name:'Check saved submission status'}).click();await page.getByText('Saved on this device. This entry needs attention.',{exact:true}).waitFor();assert.equal(await page.evaluate(key=>localStorage.getItem(key),brokenKey),'{broken');checks++;
  statusMode='failed';await page.getByRole('button',{name:'Check saved submission status'}).click();await page.getByText('Confirmation unavailable. Please retry.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'New report',exact:true}).isDisabled(),true);checks++;
  statusMode='confirmed';await page.getByRole('button',{name:'Check saved submission status'}).click();await page.getByText('Sent. The server confirmed your report.',{exact:true}).waitFor();assert.equal(calls.filter(c=>c.method!=='GET').length,beforeRecovery);assert.equal(await page.getByRole('button',{name:'New report',exact:true}).isEnabled(),true);assert.equal(await page.evaluate(key=>localStorage.getItem(key),brokenKey),'{broken');checks+=3;
  await page.reload();await page.getByText('Sent. The server confirmed your report.',{exact:true}).waitFor();checks++;
  await page.evaluate(([rkey,qkey,dkey,qid])=>{localStorage.removeItem(rkey);localStorage.removeItem(qkey);localStorage.setItem(dkey,JSON.stringify({date:'2026-11-02',category:'repair',description:'Unconfirmed saved request',requestId:qid,queuedRequest:qid}));},[reportKey,brokenKey,requestKey,'20000000-0000-4000-8000-000000000090']);
  statusMode='unknown';await page.goto(origin+'/?screen=requests');await page.getByRole('button',{name:'Check saved submission status'}).waitFor();await page.getByRole('button',{name:'New request',exact:true}).click();assert.equal(await page.getByLabel('What do you need?').inputValue(),'Unconfirmed saved request');assert.equal(await page.getByRole('button',{name:'Submit request',exact:true}).isDisabled(),true);assert.equal(await page.getByText('Sent. The server confirmed your request.',{exact:true}).count(),0);checks+=3;
  await page.getByRole('button',{name:'Close and keep draft'}).click();statusMode='confirmed';await page.getByRole('button',{name:'Check saved submission status'}).click();await page.getByText('Sent. The server confirmed your request.',{exact:true}).waitFor();await page.getByRole('button',{name:'New request',exact:true}).click();assert.equal(await page.getByLabel('What do you need?').inputValue(),'');checks++;
 }
  // Use the supervisor's normal navigation with no stock groups in the database.
  const countPosts=()=>calls.filter(call=>call.path.endsWith('/daily-reports/submit')&&call.method==='POST').length;
  if(page.url()==='about:blank')await page.goto(origin+'/daily-report');
  await page.evaluate(()=>localStorage.clear());report=null;
  await page.route('**/api/farm/batch-records?**',r=>r.fulfill({json:{batches:[],records:[]}}));
  await page.goto(origin+'/daily-report');
  await page.getByText('Catfish',{exact:true}).click();
  for(const area of ['Pond 1','Pond 2','Pond 3','Pond 4','Tarpaulin Vat 1','Tarpaulin Vat 2','Tarpaulin Vat 3'])await page.getByText(area,{exact:true}).waitFor();
  await page.getByText('Piggery',{exact:true}).click();for(const n of [1,2,3,4])await page.getByText('Sty '+n,{exact:true}).waitFor();
  await page.getByText('Poultry',{exact:true}).click();
  for(const letter of ['A','B','C','D'])await page.getByText('Pen '+letter,{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(artifacts,'location-selector-mobile.png'),fullPage:true});
  await page.getByRole('link',{name:'Log Poultry · Pen D'}).click();
  assert.equal(await page.getByLabel('Feed size',{exact:true}).count(),0);
  await page.getByLabel('Animals counted',{exact:true}).fill('0');await page.getByLabel('Eggs collected',{exact:true}).fill('17');await page.getByLabel('Deaths observed',{exact:true}).fill('0');await page.getByLabel('Notes',{exact:true}).fill('Nest checked');
  await page.reload();await page.getByLabel('Notes',{exact:true}).waitFor();assert.equal(await page.getByLabel('Animals counted',{exact:true}).inputValue(),'0');assert.equal(await page.getByLabel('Notes',{exact:true}).inputValue(),'Nest checked');
  for(const width of [375,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await page.screenshot({path:path.join(artifacts,'location-form-desktop.png'),fullPage:true});
  const proof='30000000-0000-4000-8000-000000000007';
  const photo=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=8;canvas.height=8;canvas.getContext('2d').fillRect(0,0,8,8);return canvas.toDataURL('image/png');});
  await page.route('**/api/farm/evidence**',r=>{const req=r.request(),url=new URL(req.url());return r.fulfill({json:req.method()==='POST'?{data:{id:proof,status:'uploaded'}}:url.searchParams.has('id')?{id:proof,url:photo}:{data:report?.evidence_ids?.includes(proof)?[{id:proof}]:[]}});});
  await page.getByLabel('Add a photo',{exact:true}).setInputFiles({name:'pen-check.png',mimeType:'image/png',buffer:Buffer.from(photo.split(',')[1],'base64')});
  await page.getByText(/Photo 1 .* Saved on phone/).waitFor();
  const beforeArea=countPosts();failSubmit=true;await page.getByRole('button',{name:'Send location log'}).click();
  await page.getByText('Saved on this device. Waiting to send.',{exact:true}).waitFor();failSubmit=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText('Sent. The server confirmed your report.',{exact:true}).waitFor();
  assert.deepEqual(report.sections,{template_version:3,area:'poultry_d',observations:{animal_count:0,eggs:17,deaths:0,notes:'Nest checked'}});assert.ok(countPosts()>beforeArea);assert.deepEqual(report.evidence_ids,[proof]);
  await page.goto(origin+'/daily-report');await page.getByText('Poultry',{exact:true}).click();await page.getByRole('link',{name:/View Poultry · Pen D/}).click();await page.getByText('Nest checked',{exact:true}).first().waitFor();
  await page.goto(origin+'/?admin=yes');await page.getByRole('button',{name:'Enlarge photo 1'}).click();await page.getByRole('img',{name:'Enlarged report photo'}).waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Mark reviewed',exact:true}).click();await page.getByText('Review saved.',{exact:true}).waitFor();assert.equal(report.review_note,'Reviewed');
  await page.route('**/api/farm/batch-records?**',r=>r.fulfill({json:{batches:[{id,name:'Pond 1',site_name:'Farm 1',product:'catfish',kind:'pond',quantity_exact:'40'}],records:[]}}));
  await page.goto(origin+'/daily-report');await page.getByText('Catfish',{exact:true}).first().click();await page.getByRole('button',{name:'Log stock group',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByLabel('Feed consumed (kg)').waitFor();assert.equal(await page.getByRole('link',{name:'Log Catfish · Farm 1 · Pond 1',exact:true}).count(),0);
  for(const prefix of ['', '/manager']){
    await page.goto(origin+prefix+'/today');assert.equal(await page.getByRole('link',{name:'Whole farm report'}).getAttribute('href'),prefix+'/daily-report?whole=1');
    await page.getByText('Poultry',{exact:true}).click();const sent=page.getByRole('link',{name:/View Poultry · Pen D/});await sent.waitFor();
    assert.equal(new URL(await sent.getAttribute('href'),origin).pathname,prefix+'/daily-report/history');
    const newLog=page.getByRole('link',{name:'Log Poultry · Pen B'});assert.equal(new URL(await newLog.getAttribute('href'),origin).pathname,prefix+'/daily-report');await newLog.click();
    assert.equal(await page.getByRole('link',{name:'Choose another area'}).getAttribute('href'),prefix+'/daily-report');
    assert.equal(await page.getByRole('link',{name:'View report history'}).getAttribute('href'),prefix+'/daily-report/history');
  }
  // Check the real catfish location form and the original payload after reconnecting.
  const poultryReport=report;
  await page.setViewportSize({width:375,height:844});
  await page.goto(origin+'/daily-report');
  await page.getByText('Catfish',{exact:true}).first().click();
  await page.getByRole('link',{name:'Log Catfish · Farm 2 · Tarpaulin Vat 2',exact:true}).click();
  const feedSize=page.getByLabel('Feed size',{exact:true});
  await feedSize.waitFor();
  assert.deepEqual(await feedSize.locator('option').allTextContents(),['Choose feed size','2 mm','3 mm','4 mm','6 mm','9 mm']);
  await feedSize.selectOption('9');
  await page.getByLabel('Feed used (kg)',{exact:true}).fill('0');
  await page.getByRole('button',{name:'Send location log'}).click();
  await page.getByRole('alert').filter({hasText:'Clear the feed size when no feed was used.'}).waitFor();
  await page.getByLabel('Feed used (kg)',{exact:true}).fill('');
  await page.reload();await feedSize.waitFor();assert.equal(await feedSize.inputValue(),'9');
  const firstAttempt=calls.length;
  failSubmit=true;await page.getByRole('button',{name:'Send location log'}).click();
  await page.getByText('Saved on this device. Waiting to send.',{exact:true}).waitFor();
  await page.reload();
  await page.getByText('Saved on this device. Waiting to send.',{exact:true}).waitFor();
  failSubmit=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.getByText('Sent. The server confirmed your report.',{exact:true}).waitFor();
  const feedAttempts=calls.slice(firstAttempt).filter(call=>call.path==='/api/farm/daily-reports/submit'&&call.method==='POST');
  assert.ok(feedAttempts.length>=2);
  for(const attempt of feedAttempts){assert.equal(attempt.requestId,feedAttempts[0].requestId);assert.deepEqual(attempt.body,feedAttempts[0].body);}
  assert.deepEqual(report.sections.observations,{feed_size_mm:9});
  await page.goto(origin+'/daily-report/history?report_id='+report.id);
  await page.getByText('9 mm',{exact:true}).first().waitFor();
  for(const width of [375,1440]){
    await page.setViewportSize({width,height:844});
    await page.goto(origin+'/?admin=yes');
    await page.getByText('9 mm',{exact:true}).first().waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  await page.getByRole('button',{name:'Mark reviewed',exact:true}).click();
  await page.getByText('Review saved.',{exact:true}).waitFor();
  assert.equal(report.sections.observations.feed_size_mm,9);
  report=poultryReport;
  const shown=['10000000-0000-4000-8000-000000000051','10000000-0000-4000-8000-000000000052'].map((key,index)=>({...report,id:key,reviewed_at:null,review_note:null,revision:1,sections:{template_version:3,area:index?'poultry_b':'poultry_a',observations:{eggs:index}}}));
  const reviews=[];
  await page.route('**/api/farm/daily-reports**',async r=>{
    if(r.request().method()==='GET'){await r.fulfill({json:{data:shown,total:shown.length}});return;}
    const row=shown.find(row=>r.request().url().endsWith(row.id));reviews.push(row.id);
    if(row===shown[1]){await r.fulfill({status:409,json:{error:'This report changed. Refresh the records.'}});return;}
    Object.assign(row,{reviewed_at:new Date().toISOString(),review_note:'Reviewed',revision:2});await r.fulfill({json:{data:row}});
  });
  await page.goto(origin+'/?admin=yes');await page.getByRole('button',{name:'Mark shown as reviewed'}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.deepEqual(reviews,[]);
  await page.getByRole('button',{name:'Mark shown as reviewed'}).click();await page.getByRole('button',{name:'Confirm reviews'}).click();
  await page.getByText('1 of 2 reports marked as reviewed.',{exact:false}).waitFor();assert.deepEqual(reviews,shown.map(r=>r.id));assert.equal(shown[1].reviewed_at,null);
  checks+=42;
  // A foreground refresh used to unmount a question while its sender was typing or retrying.
  const threadId=shown[1].id,thread=[],attempts=[];
  let failMessage=true;
  await page.route('**/api/farm/record-messages**',async route=>{
    const request=route.request();
    if(request.method()==='GET')return route.fulfill({json:{data:thread}});
    const payload=request.postDataJSON();attempts.push(payload);
    if(failMessage){failMessage=false;return route.abort('failed');}
    const message={...payload,id:payload.request_id,actor_id:id,created_at:'2026-11-12T10:00:00Z'};
    thread.push(message);return route.fulfill({status:201,json:{data:message}});
  });
  await page.goto(origin+'/?admin=yes');
  const row=page.getByRole('article').filter({hasText:'Pen B'});
  await row.getByRole('button',{name:'Questions',exact:true}).click();
  const discussion=page.getByRole('dialog',{name:'Discuss this record'});
  const text='Did the afternoon count include the second collection?';
  await discussion.getByLabel('Message',{exact:true}).fill(text);
  let releaseRefresh;
  await page.route('**/api/farm/daily-reports**',async route=>{
    await new Promise(resolve=>{releaseRefresh=resolve;});
    await route.fulfill({json:{data:shown,total:shown.length}});
  });
  const refresh=page.waitForRequest(r=>r.method()==='GET'&&r.url().includes('/api/farm/daily-reports'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await refresh;
  try{
    await discussion.getByRole('button',{name:'Send message'}).click({timeout:2500});
    await discussion.getByRole('button',{name:'Retry message'}).waitFor({timeout:2500});
    assert.equal(await discussion.getByLabel('Message',{exact:true}).inputValue(),text);
  }finally{releaseRefresh?.();}
  await discussion.getByRole('button',{name:'Retry message'}).click();
  await discussion.getByText(text,{exact:true}).waitFor();
  assert.equal(await discussion.isVisible(),true);
  assert.equal(attempts.length,2);assert.equal(attempts[0].request_id,attempts[1].request_id);
  assert.equal(thread.length,1);assert.equal(thread[0].record_id,threadId);
  await discussion.getByRole('button',{name:'Close',exact:true}).click();
  checks+=6;
  // The existing MD instruction can be opened and answered from a different app session.
  const task=thread[0];
  Object.assign(task,{is_followup:true,can_complete:true,completed_at:null});
  await page.unroute('**/api/farm/daily-reports**');
  await page.route('**/api/farm/daily-reports**',r=>r.fulfill({json:{data:shown.filter(row=>row.id===threadId),total:1}}));
  const completions=[];
  await page.route('**/api/farm/log-followups',route=>{
    const payload=route.request().postDataJSON();completions.push(payload);
    assert.equal(payload.message_id,task.id);
    Object.assign(task,{can_complete:false,completed_at:'2026-11-12T14:00:00Z'});
    return route.fulfill({json:{data:{message_id:task.id,completed_at:task.completed_at}}});
  });
  await page.goto(origin+'/daily-report/history?report_id='+threadId+'&message_id='+task.id);
  await discussion.getByText('Supervisor to do',{exact:true}).waitFor();
  assert.equal(await discussion.locator('article:focus').innerText().then(t=>t.includes(text)),true);
  await discussion.getByLabel('Message',{exact:true}).fill('Checked at the original location.');
  await discussion.getByRole('button',{name:'Send message',exact:true}).click();
  await discussion.getByText('Checked at the original location.',{exact:true}).waitFor();
  assert.equal(thread.at(-1).reply_to,task.id);assert.equal(thread.at(-1).record_id,threadId);
  assert.equal(completions.length,0);
  await discussion.getByRole('button',{name:'Mark done',exact:true}).click();
  await discussion.getByText(/^Marked done /).waitFor();assert.equal(completions.length,1);
  await discussion.getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(new URL(page.url()).searchParams.has('message_id'),false);
  const fresh=page.waitForResponse(r=>r.url().includes('/api/farm/daily-reports'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await fresh;
  assert.equal(await discussion.count(),0);
  checks+=8;
  // CEO's direct report link saves the exact same-day log and keeps the note on conflicts.
  const fishLog={...shown[0],id:'10000000-0000-4000-8000-000000000057',report_date:'2026-11-21',
    submitted_at:'2026-11-21T10:00:00Z',reviewed_at:null,review_note:null,revision:1,
    sections:{template_version:3,area:'farm1_pond1',observations:{animal_count:432,notes:'Received fish today'}}};
  const otherLog={...shown[1],report_date:fishLog.report_date,submitted_at:'2026-11-21T09:00:00Z'};
  let loseReviewResponse=true;
  const reviewAttempts=[],savedReviews=new Map();
  await page.unroute('**/api/farm/daily-reports**');
  await page.route('**/api/farm/daily-reports**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()==='GET'){const rows=[fishLog,otherLog].filter(row=>!url.searchParams.has('id')||url.searchParams.get('id')===row.id);return route.fulfill({json:{data:rows,total:rows.length}});}
    const body=req.postDataJSON(),key=req.headers()['x-request-id'];
    assert.ok(url.pathname.endsWith('/'+fishLog.id));
    reviewAttempts.push({body,key});
    if(savedReviews.has(key))return route.fulfill({json:{data:savedReviews.get(key)}});
    if(body.revision!==fishLog.revision)return route.fulfill({status:409,json:{error:'Record changed; refresh'}});
    Object.assign(fishLog,{reviewed_at:'2026-11-21T12:00:00Z',review_note:body.review_note,revision:fishLog.revision+1});
    savedReviews.set(key,{...fishLog});
    if(loseReviewResponse){loseReviewResponse=false;return route.abort('failed');}
    return route.fulfill({json:{data:fishLog}});
  });
  await page.goto(origin+'/?admin=yes');
  await page.getByRole('button',{name:/Catfish.*Pond 1.*2026-11-21/}).waitFor();
  await page.getByRole('button',{name:/Poultry.*Pen B.*2026-11-21/}).waitFor();
  await page.goto(origin+'/?admin=yes&report_id='+fishLog.id);
  await page.getByRole('heading',{name:/Catfish.*Pond 1/}).waitFor();
  const reviewPanel=page.getByRole('region',{name:'Report review'});
  const reviewNote=reviewPanel.getByLabel('Review note',{exact:true});
  const reviewReason=reviewPanel.getByLabel('Reason for changing this review');
  assert.equal(await reviewPanel.getByRole('button',{name:'Mark reviewed'}).isEnabled(),true);
  assert.equal(await reviewReason.count(),0);
  assert.equal(await page.getByRole('link',{name:'View stock movements'}).getAttribute('href'),'/dashboard/farm/inventory?tab=transactions');
  await reviewNote.fill('Noted');
  Object.assign(fishLog,{reviewed_at:'2026-11-21T11:45:00Z',review_note:'Reviewed on another device',revision:2});
  await reviewPanel.getByRole('button',{name:'Mark reviewed'}).click();
  await page.getByText('This report changed. Check the latest review before saving.',{exact:true}).waitFor();
  await reviewPanel.getByRole('button',{name:'Save review changes'}).waitFor();
  assert.equal(await reviewNote.inputValue(),'Noted');
  assert.equal(await reviewPanel.getByRole('button',{name:'Save review changes'}).isDisabled(),true);
  await reviewReason.fill('Confirm the handover summary');
  await page.evaluate(()=>{window.reviewEvents=0;window.addEventListener('farm-records-synced',()=>window.reviewEvents++);});
  await reviewPanel.getByRole('button',{name:'Save review changes'}).click();
  await page.getByRole('button',{name:'Try again'}).waitFor();
  assert.equal(await reviewNote.inputValue(),'Noted');
  await page.getByRole('button',{name:'Try again'}).click();
  await page.getByText('Saved submission confirmed.',{exact:true}).waitFor();
  assert.deepEqual(reviewAttempts.map(a=>a.body.revision),[1,2,2]);
  assert.equal(reviewAttempts[0].body.reason,'Daily log reviewed');
  assert.deepEqual(reviewAttempts[1],reviewAttempts[2]);
  assert.equal(fishLog.review_note,'Noted');
  assert.equal(otherLog.reviewed_at,null);
  assert.equal(await page.evaluate(()=>window.reviewEvents),1);
  Object.assign(fishLog,{review_note:'Verified at the pond',revision:4});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByText('Report details',{exact:true}).click();
  await page.getByText('Verified at the pond',{exact:true}).waitFor();
  await page.goto(origin+'/daily-report/history?report_id='+fishLog.id);
  await page.locator('span[aria-live="polite"]').filter({hasText:/^Reviewed$/}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Record a stock addition'}).getAttribute('href'),'/stock?report_id='+fishLog.id+'&product=catfish');
  assert.equal(await page.getByRole('button',{name:'Mark reviewed'}).count(),0);
  checks+=16;
  const creditId='00000000-0000-4000-8000-000000001033';
  const creditRequest={id:creditId,request_date:'2026-11-12',category:'other',description:'Approve credit terms for the recorded customer',requested_by:id,status:'pending',revision:0,request_details:{needed_on:'2026-11-12',why_needed:'Part payment',items:[],credit_customer_id:id}};
  let decisionBody;
  await page.route('**/api/farm/operational-requests**',r=>{
    if(r.request().method()==='GET')return r.fulfill({json:{data:[creditRequest],total:1}});
    decisionBody=r.request().postDataJSON();Object.assign(creditRequest,{status:'approved',revision:1,ceo_response:decisionBody.ceo_response});
    return r.fulfill({json:{data:creditRequest}});
  });
  await page.goto(origin+'/?screen=requests&admin=yes');
  await page.getByRole('button',{name:/Approve credit terms for the recorded customer/}).click();
  await page.getByRole('button',{name:'Approve',exact:true}).click();
  const approval=page.getByRole('dialog');
  await approval.getByLabel('Decision note',{exact:true}).fill('Approved for the agreed payment period');
  assert.equal(await approval.getByRole('button',{name:'Confirm decision'}).isDisabled(),true);
  await approval.getByLabel('Approved credit terms (days)',{exact:true}).fill('14');
  await approval.getByRole('button',{name:'Confirm decision'}).click();
  await page.getByText('Decision saved. The manager can see your response.',{exact:true}).waitFor();
  assert.equal(decisionBody.credit_days,14);assert.equal(decisionBody.operation,'approve');checks+=3;
  assert.deepEqual(faults,[]);checks++;console.log(`PASS: ${checks} actual farm React/browser checks with project Tailwind CSS: report fields, per-location logging, scoped drafts, photos, confirmed reviews, retry safety and responsive layouts. Screenshots: ${artifacts}`);
}catch(error){
  console.error(error);
  const body=await page.locator('body').innerText({timeout:1500}).catch(()=>undefined);
  console.error({faults,body});throw error;
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
