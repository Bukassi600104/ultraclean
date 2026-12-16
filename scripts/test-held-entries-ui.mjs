import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
// Reproduces the supervisor's phone on 16 Dec 2026: a mortality entry held because its photo was gone from
// the phone, a health note dated before the work period, and the mortality draft still pointing at the held
// entry. Before the fix the whole mortality form stayed disabled. Uses the real layout, mortality form,
// sync hook, saved-entry storage and photo picker in a real browser.
const require=createRequire(import.meta.url);
const {chromium}=require('@playwright/test');
const {build}=await import(pathToFileURL(path.join(tmpdir(),'primefield-v2-test-runtime/node_modules/esbuild/lib/main.js')));
const identity={actorId:'a1',business:'farm',periodId:'p1'},owner='farm:a1:p1';
const app=`import React from 'react';import {createRoot} from 'react-dom/client';
import ManagerLayout from './app/(manager)/manager/layout';import MortalityPage from './app/(manager)/manager/mortality/page';
createRoot(document.getElementById('root')).render(<ManagerLayout><MortalityPage/></ManagerLayout>);`;
const mock=(filter,contents)=>({name:'m'+filter,setup(b){b.onResolve({filter},a=>({path:a.path,namespace:'mock'+filter}));b.onLoad({filter:/.*/,namespace:'mock'+filter},()=>({contents,loader:'js',resolveDir:process.cwd()}));}});
const none='export const InventoryActivity=()=>null,FarmBatchPicker=()=>null,LivestockGroupPicker=()=>null,ManagerSidebar=()=>null,FarmMobileNav=()=>null,FarmLogFollowups=()=>null,ReportDeaths=()=>null,PrepareFarmOfflineWorkspace=()=>null;';
const bundle=await build({stdin:{contents:app,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',alias:{'@':process.cwd()},define:{'process.env.NODE_ENV':'"development"'},
 plugins:[mock(/^next\/link$/,'import React from "react";export default function Link(p){return React.createElement("a",p,p.children)}'),
  mock(/^next\/navigation$/,'export const usePathname=()=>"/manager/mortality";export const useRouter=()=>({push:p=>{window.__pushed=p;}});'),
  mock(/hooks\/useSmartBack$/,'export const useSmartBack=()=>null;export const NavigationTrail=()=>null;'),
  mock(/components\/manager\/ManagerHandover$/,'export const ManagerHandoverGate=p=>p.children;'),
  mock(/contexts\/ManagerPeriodContext$/,`const id=${JSON.stringify(identity)},scope={status:'active',periodId:'p1',mode:'personal',actorId:'a1',managerId:'a1'};
   export const ManagerPeriodProvider=p=>p.children;export const useQueueIdentity=()=>id;export const useManagerPeriod=()=>scope;const send=(...a)=>fetch(...a);export const useManagerFetch=()=>send;`),
  mock(/components\/(manager\/(InventoryActivity|FarmBatchPicker|LivestockGroupPicker|ManagerSidebar|FarmMobileNav|FarmLogFollowups)|farm\/ReportDeaths|offline\/PrepareFarmOfflineWorkspace)$/,none)]});
let writes=[];
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');let body='';for await(const c of req)body+=c;
 const json=(s,d)=>{res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(d));};
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text);}
 if(url.pathname==='/api/operations/funding-status')return json(200,{status:'pending'});
 if(url.pathname==='/api/farm/evidence'){writes.push({path:url.pathname});return json(201,{data:{id:'e-'+writes.length,status:'uploaded'}});}
 if(url.pathname==='/api/farm/inventory/transaction'&&req.method==='POST'){const b=JSON.parse(body);writes.push({path:url.pathname,body:b,request:req.headers['x-request-id']});return json(201,{id:'tx-1',...b});}
 res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><main id="root"></main><script src="/bundle.js"></script>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();let checks=0;const ok=()=>checks++;
const R1='11111111-1111-4111-8111-111111111111',R2='22222222-2222-4222-8222-222222222222',R3='33333333-3333-4333-8333-333333333333';
const held=(n,item)=>({key:`farm_pending_${owner}:${n}`,value:{id:`farm_pending_${owner}:${n}`,identity,createdAt:'2026-11-28T15:54:45.062Z',...item}});
const seed=[
 held('m',{endpoint:'/api/farm/inventory/transaction',requestId:R1,mediaIds:[owner+':gone'],conflict:'A supporting photo is missing on this device. Keep this record for review.',
  data:{request_id:R1,product:'catfish',stock_group_id:null,action:'mortality',quantity:1,date:'2026-12-11',reason:'Unknown'}}),
 held('h',{endpoint:'/api/farm/health',requestId:R2,conflict:'Choose a date in the supervisor’s work period',data:{request_id:R2,operation:'note',payload:{date:'2026-11-20',title:'Weak fish',details:'Pond 2'}}}),
 held('f',{endpoint:'/api/farm/expenses',requestId:R3,fundingReview:true,conflict:'Saved for the CEO to confirm funding',data:{request_id:R3,date:'2026-12-10',amount:5000,category:'transport'}}),
];
const draft={date:'2026-12-11',product:'catfish',stockGroup:'',batchId:'',quantity:'1',cause:'',notes:'',mediaIds:[owner+':gone'],requestId:R1};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P8z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==','base64');
async function open(width){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(([seed,draft,owner])=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');for(const s of seed)localStorage.setItem(s.key,JSON.stringify(s.value));localStorage.setItem('farm-mortality-draft:'+owner,JSON.stringify(draft));},[seed,draft,owner]);
 await page.goto(origin+'/');page.errors=errors;return page;
}
const pending=page=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('farm_pending_')).sort());
try{
 for(const width of [375,1440]){
  writes=[];const page=await open(width);
  await page.getByText('3 saved entries need review').click();
  // The form is usable straight away: the held 11 Dec entry no longer locks it.
  await page.locator('#mortality-quantity').waitFor();
  assert.equal(await page.locator('#mortality-quantity').isEnabled(),true,'Mortality form must not be locked by a held entry');
  assert.equal(await page.locator('#mortality-quantity').inputValue(),'','Form starts a fresh entry');
  assert.notEqual(await page.locator('#mortality-date').inputValue(),'2026-12-11','Held entry date is not reused in the fresh form');ok();
  assert.equal(await page.evaluate(o=>localStorage.getItem('farm-mortality-draft:'+o),owner),null,'Stale draft pointing at the held entry is cleared');ok();
  // Health note shows its real date and a remove action; funding review has neither remove nor enter-again.
  await page.getByText('Health entry · 2026-11-20').waitFor();ok();
  assert.equal(await page.getByRole('button',{name:'Remove from this phone'}).count(),1,'Only the health note can be removed; funding review and the photo case cannot');ok();
  assert.equal(await page.getByRole('button',{name:'Enter again with a new photo'}).count(),1);ok();
  // Enter again: the held entry moves into the form with its details, under a new retry identifier.
  await page.getByRole('button',{name:'Enter again with a new photo'}).click();
  await page.waitForFunction(()=>document.querySelector('#mortality-date')?.value==='2026-12-11');
  assert.equal(await page.locator('#mortality-quantity').inputValue(),'1');
  assert.equal(await page.evaluate(()=>window.__pushed),'/manager/mortality');ok();
  assert.deepEqual(await pending(page),[`farm_pending_${owner}:f`,`farm_pending_${owner}:h`],'Mortality entry left the queue');
  const archived=await page.evaluate(o=>JSON.parse(localStorage.getItem('farm_discarded_farm_pending_'+o+':m')),owner);
  assert.equal(archived.requestId,R1);assert.equal(archived.discardReason,'Entered again with a new photo');ok();
  // Without a photo the form still refuses, as before.
  await page.getByRole('button',{name:'Record Mortality'}).click();
  assert.equal(writes.filter(w=>w.path==='/api/farm/inventory/transaction').length,0);ok();
  // Add a new photo and send: one record, new identifier, photo attached.
  await page.getByLabel('Add a photo').setInputFiles({name:'fish.png',mimeType:'image/png',buffer:png});
  await page.getByText('Saved on phone').waitFor();
  await page.getByRole('checkbox').first().isChecked().then(v=>assert.equal(v,true));
  await page.getByRole('button',{name:'Record Mortality'}).click();
  await page.waitForFunction(()=>!document.querySelector('#mortality-quantity')?.value);
  const sent=writes.filter(w=>w.path==='/api/farm/inventory/transaction');
  assert.equal(sent.length,1);assert.notEqual(sent[0].body.request_id,R1,'New retry identifier');assert.equal(sent[0].request,sent[0].body.request_id);
  assert.equal(sent[0].body.date,'2026-12-11');assert.equal(sent[0].body.quantity,1);assert.equal(sent[0].body.action,'mortality');assert.equal(sent[0].body.evidence_ids.length,1);ok();
  // Remove the health note: confirmed, archived, gone from the list; the funding review stays.
  await page.getByText('2 saved entries need review').waitFor();
  await page.getByRole('button',{name:'Remove from this phone'}).click();
  await page.getByText('1 saved entry needs review').waitFor();
  assert.deepEqual(await pending(page),[`farm_pending_${owner}:f`]);
  assert.equal(await page.evaluate(o=>JSON.parse(localStorage.getItem('farm_discarded_farm_pending_'+o+':h')).discardReason,owner),'Removed by the supervisor');ok();
  assert.deepEqual(page.errors,[]);ok();
  await page.close();
 }
 console.log(`PASS ${checks} held-entry checks at 375px and 1440px: mortality form never locked by a held entry, stale draft cleared, enter again with a new photo under a new identifier, remove with a recovery copy, funding reviews untouched`);
}finally{await browser.close();server.close();}
