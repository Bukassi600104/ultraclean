import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
// Browser checks: the combined stock total, a daily count against the stock record with "Accept this count",
// and the "Deaths from daily reports" list with Add to mortality.
const require=createRequire(import.meta.url);
const {chromium,expect}=require('@playwright/test');
const {build}=await import(pathToFileURL(path.join(tmpdir(),'primefield-v2-test-runtime/node_modules/esbuild/lib/main.js')));
const overview={from:'2026-11-26',to:'2026-12-02',today:'2026-12-02',stockTotal:3715,
 produce:[{label:'Catfish',amount:3700,unit:'fish',stockId:'11111111-1111-4111-8111-111111111111',product:'catfish',dailyCount:{quantity:5780,date:'2026-11-25',parts:[{label:'Catfish · Farm 1 · Pond 1',quantity:431,date:'2026-11-24',reportId:'r1'},{label:'Catfish · Farm 2 · Tarpaulin Vat 2',quantity:5349,date:'2026-11-25',reportId:'r2'}]}},
  {label:'Goat',amount:11,unit:'animals',stockId:'22222222-2222-4222-8222-222222222222',product:'goat',dailyCount:{quantity:9,date:'2026-11-30',parts:[{label:'Goats',quantity:9,date:'2026-11-30',reportId:'r3'}]}},
  {label:'Turkey',amount:4,unit:'birds',stockId:'33333333-3333-4333-8333-333333333333',product:'turkey'}],
 livestockCount:null,pondCounts:[{id:'r1',label:'Farm 1 · Pond 1',date:'2026-11-24',quantity:431},{id:'r2',label:'Farm 2 · Tarpaulin Vat 2',date:'2026-11-25',quantity:5349}],feed:[{label:'Catfish feed · local',amount:49,unit:'bags',usableKg:null}],feedTypesComplete:true,
 mortality:{total:0,products:[]},deathsOnEndDate:0,sales:'0',collected:'0',expenses:'0',funds:'0',debt:'0',requestCount:0,purchaseCount:0,purchaseAmount:'0',todayReportsAvailable:true,dailyReports:[],logs:[]};
const app=`import React from 'react';import {createRoot} from 'react-dom/client';
import {FarmOverviewPanels} from './components/manager/FarmOverviewPanels';import {ReportDeaths} from './components/farm/ReportDeaths';
const view=new URLSearchParams(location.search).get('view'),data=${JSON.stringify(overview)};
if(view==='paired') data.produce.push({product:'ram',label:'Sheep / Ram',stockId:'ram',amount:0,unit:'animals',dailyCount:{quantity:2,date:'2026-11-30',parts:[{reportId:'r4'}]}});
createRoot(document.getElementById('root')).render(view==='deaths'?<ReportDeaths/>:<FarmOverviewPanels data={data} alerts={[]} link={p=>'/x/'+p} supervisor={view==='manager'} canAccept={true}/>);`;
const mock=(filter,contents)=>({name:'m'+filter,setup(b){b.onResolve({filter},a=>({path:a.path,namespace:'mock'+filter}));b.onLoad({filter:/.*/,namespace:'mock'+filter},()=>({contents,loader:'js',resolveDir:process.cwd()}));}});
const bundle=await build({stdin:{contents:app,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',alias:{'@':process.cwd()},define:{'process.env.NODE_ENV':'"development"'},
 plugins:[mock(/^next\/link$/,'import React from "react";export default function Link(p){return React.createElement("a",p,p.children)}'),
  mock(/contexts\/ManagerPeriodContext$/,'export function useManagerFetch(){return fetch.bind(window);}')]});
let state;
const reset=()=>{state={writes:[],failNext:0,reports:[
 {report_id:'a1',date:'2026-11-29',area:'farm1_pond1',deaths:5,product:'catfish',manager:'Emmanuel',can_add:true,added:false,added_quantity:null,reversed:false},
 {report_id:'a2',date:'2026-11-28',area:'poultry_a',deaths:2,product:null,manager:'Emmanuel',can_add:true,added:false,added_quantity:null,reversed:false},
 {report_id:'a3',date:'2026-11-17',area:'farm2_vat1',deaths:3,product:'catfish',manager:'Emmanuel',can_add:true,added:true,added_quantity:3,reversed:false}]};};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');let body='';for await(const c of req)body+=c;
 const json=(s,d)=>{res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(d));};
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text);}
 if(url.pathname==='/api/farm/report-deaths'){
  if(req.method==='GET')return json(200,{reports:state.reports});
  const b=JSON.parse(body);state.writes.push(b);if(state.failNext){state.failNext--;return json(503,{error:'Mortality is temporarily unavailable'});}
  const r=state.reports.find(x=>x.report_id===b.report_id);r.added=true;r.added_quantity=r.deaths;r.product=r.product||b.product;return json(201,{data:{status:'added'}});
 }
 if(url.pathname==='/api/farm/accept-count'){const b=JSON.parse(body);state.writes.push(b);return json(201,{data:{status:'accepted',quantity:b.payload.quantity}});}
 res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><main id="root"></main><script src="/bundle.js"></script>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();let checks=0;const ok=()=>checks++;
async function open(view,width){const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`${origin}/?view=${view}`);page.errors=errors;return page;}
try{
 for(const width of [375,1440]){
  // Overview: one combined number; the breakdown shows each animal with its daily count.
  reset();let page=await open('admin',width);
  await expect(page.getByRole('link',{name:/Current recorded stock/})).toContainText('3,715');ok();
  assert.equal(await page.getByText(/5,780/).count(),0,'Old mixed pond totals are suppressed');ok();
  await page.getByText('Counts from daily reports').click();
  await page.getByText(/Pond 1 · 431 counted · 24 Nov/).waitFor();await page.getByText(/Vat 2 · 5,349 counted · 25 Nov/).waitFor();ok();
  await page.getByText(/Daily report count 9/).waitFor();
  assert.equal(await page.getByRole('button',{name:'Accept this count'}).count(),1,'Only where the count differs');ok();
  await page.getByRole('button',{name:'Accept this count'}).click();
  await page.getByText(/Set the Goat stock record from this count of 9/).waitFor();
  await page.getByRole('button',{name:'Accept this count'}).click();
  await page.getByText('Goat stock record is now 9.').waitFor();ok();
  const w=state.writes.at(-1);assert.deepEqual(w.payload,{stock_id:'22222222-2222-4222-8222-222222222222',count_date:'2026-11-30',quantity:9});ok();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'No sideways scrolling');ok();
  assert.deepEqual(page.errors,[]);await page.close();

  // A manager sees the counts but cannot accept them.
  page=await open('manager',width);await page.getByText(/Daily report count 9/).waitFor();
  assert.equal(await page.getByRole('button',{name:'Accept this count'}).count(),0);ok();
  assert.deepEqual(page.errors,[]);await page.close();

  page=await open('paired',width);
  await page.getByRole('link',{name:'Review animal types'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Accept this count'}).count(),0,'Equal and opposite differences require one paired review');ok();
  assert.deepEqual(page.errors,[]);await page.close();
  // Deaths from daily reports.
  reset();page=await open('deaths',width);
  await page.getByText('7 not in the mortality record yet').waitFor();ok();
  await page.getByText('In the mortality record',{exact:true}).first().waitFor();
  state.failNext=1;await page.getByRole('button',{name:'Add to mortality'}).click();await page.getByText('Mortality is temporarily unavailable').waitFor();
  await page.getByRole('button',{name:'Add to mortality'}).click();await page.getByText('5 added to mortality.').waitFor();
  const adds=state.writes.filter(x=>x.report_id==='a1');assert.equal(adds.length,2);assert.equal(adds[0].request_id,adds[1].request_id,'A retry keeps its identity');ok();
  await page.getByRole('button',{name:'Add as turkey'}).click();await page.getByText('All in the mortality record').waitFor();
  assert.equal(state.writes.at(-1).product,'turkey');ok();
  assert.deepEqual(page.errors,[]);await page.close();
 }
 console.log(`PASS ${checks} stock and mortality screen checks at 375px and 1440px: combined stock total, daily count against the stock record, Accept this count (Bimbo only), deaths from daily reports added once with safe retry, poultry choice`);
}finally{await browser.close();server.close();}
