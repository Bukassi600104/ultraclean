import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
// Browser checks for the farm wallet, Sales and Procurement wallet, Bimbo's Wallet, the sales cash card and the close-out list.
const require=createRequire(import.meta.url);
const {chromium,expect}=require('@playwright/test');
const {build}=await import(pathToFileURL(path.join(tmpdir(),'primefield-v2-test-runtime/node_modules/esbuild/lib/main.js')));
const manager='40000000-0000-4000-8000-000000000001',pm='40000000-0000-4000-8000-000000000002';
const app=`import React from 'react';import {createRoot} from 'react-dom/client';
import {StaffWalletPanel} from './components/wallet/StaffWalletPanel';import {CeoWallet} from './components/wallet/CeoWallet';
import {ManagerSalesCash} from './components/wallet/SalesMoney';import {FarmMoneyCard} from './components/wallet/FarmMoneyCard';import {FarmMoneyTiles} from './components/wallet/FarmWalletLine';import {CloseOutList} from './components/wallet/CeoSalesMoney';
const view=new URLSearchParams(location.search).get('view');
createRoot(document.getElementById('root')).render(view==='manager'?<StaffWalletPanel role="manager"/>:view==='pm'?<StaffWalletPanel role="procurement_manager"/>:view==='ceo'?<CeoWallet/>:view==='sales'?<ManagerSalesCash/>:view==='card'?<FarmMoneyCard/>:view==='tiles'?<FarmMoneyTiles/>:<CloseOutList/>);`;
const bundle=await build({stdin:{contents:app,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',alias:{'@':process.cwd()},define:{'process.env.NODE_ENV':'"development"'},
 plugins:[{name:'mocks',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'import React from "react";export default function Link(p){return React.createElement("a",p,p.children)}',loader:'js',resolveDir:process.cwd()}));}}]});

let state;
function reset(){state={writes:[],failNext:0,
 wallets:{[manager]:{id:'w1',owner_id:manager,owner_name:'Emmanuel',owner_role:'manager',owner_suspended:false,business:'farm',currency:'NGN',onboarded:false,onboarded_at:null,opening_amount:null,balance:'0',received:'0',sent_by_bimbo:'0',spent:'0',given:'0',open_requests:0},
  [pm]:{id:'w2',owner_id:pm,owner_name:'Sales and Procurement',owner_role:'procurement_manager',owner_suspended:false,business:'farm',currency:'NGN',onboarded:true,onboarded_at:'2026-11-30',opening_amount:'0',balance:'0',received:'0',sent_by_bimbo:'0',spent:'0',given:'0',open_requests:0}},
 requests:[],holders:[{id:'h1',name:'Emmanuel',holder_type:'manager',is_bank:false,is_other_ceo:false,balance:'24100.00',received:'0',paid_out:'0'},{id:'h2',name:'CEO',holder_type:'ceo',is_bank:false,is_other_ceo:true,balance:'187000.00',received:'0',paid_out:'0'}]};}
reset();
const walletBody=(who)=>{const all=Object.values(state.wallets),own=who==='admin'?all:all.filter(w=>w.owner_id===who);
 return {is_admin:who==='admin',from:'2000-01-01',to:'2026-12-02',wallets:own,entries:[],requests:state.requests.filter(r=>who==='admin'||own.some(w=>w.id===r.wallet_id)),handover_gaps:who==='admin'?[{wallet_id:'w1',owner_name:'Emmanuel',difference:'5000'}]:[],managers:who===pm?[{owner_id:manager,name:'Emmanuel'}]:[],staff:who==='admin'?[{owner_id:manager,name:'Emmanuel',role:'manager',business:'farm'},{owner_id:pm,name:'Sales and Procurement',role:'procurement_manager',business:'farm'}]:[]};};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x'),who=req.headers['x-who'];let body='';for await(const c of req)body+=c;
 const json=(s,d)=>{res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(d));};
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text);}
 if(url.pathname==='/api/wallet'){
  if(req.method==='GET')return json(200,walletBody(who));
  const b=JSON.parse(body);state.writes.push(b);if(state.failNext){state.failNext--;return json(503,{error:'The wallet is unavailable. Please try again.'});}
  if(b.operation==='onboard'){const w=state.wallets[who];w.onboarded=true;w.balance=b.payload.amount;return json(201,{status:'ready'});}
  if(b.operation==='request'){state.requests.push({id:'r1',wallet_id:state.wallets[who].id,owner_name:'Emmanuel',amount:b.payload.amount,note:b.payload.note,status:'open',created_at:'2026-12-02T10:00:00Z',decided_at:null,decision_note:null});return json(201,{status:'requested'});}
  if(b.operation==='send'){const w=Object.values(state.wallets).find(x=>x.id===b.payload.wallet_id);w.balance=String(Number(w.balance)+Number(b.payload.amount));const r=state.requests.find(x=>x.id===b.payload.request_id);if(r)r.status='sent';return json(201,{status:'sent'});}
  if(b.operation==='give')return json(409,{error:'Not enough money in the wallet on this date. Use Request funds first.'});
  return json(201,{status:'ok'});
 }
 if(url.pathname==='/api/farm/sales-money'){
  if(req.method==='GET')return json(200,who==='admin'?{is_admin:true,from:'2000-01-01',to:'2026-12-02',holders:state.holders,entries:[],closeout:{pending_expenses:[{id:'p1',date:'2026-11-12',amount:'4000',kind:'expense',category:'equipment',paid_to:'Engineer',description:'Service charge(Workmanship)',manager:'Emmanuel',period_id:'x'}],unconfirmed_transfers:[{event_id:'e1',date:'2026-11-24',amount:'270000',note:'3500 Juveniles',manager:'Emmanuel Adeolu awaiting receipt'}],open_purchases:[]}}
   :{is_admin:false,from:'2000-01-01',to:'2026-12-02',holders:[state.holders[0]],entries:[],closeout:null});
  const b=JSON.parse(body);state.writes.push(b);const h=state.holders.find(x=>x.id===(b.payload.source_account_id||'h1'));
  if(Number(b.payload.amount)>Number(h.balance))return json(409,{error:'This is more than the sales money held on that date'});
  h.balance=String(Number(h.balance)-Number(b.payload.amount));return json(201,{status:'deposited'});
 }
 res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><main id="root"></main><script src="/bundle.js"></script>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();let checks=0;const ok=()=>checks++;
async function open(view,who,width){const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setExtraHTTPHeaders({'x-who':who});await page.goto(`${origin}/?view=${view}`);page.errors=errors;return page;}
try{
 for(const width of [375,1440]){
  reset();
  // Manager: onboarding, empty wallet, request funds goes to Bimbo.
  let page=await open('manager',manager,width);
  await page.getByText('Set up your wallet').waitFor();await page.getByLabel('Cash at hand (₦)').fill('0');await page.getByRole('button',{name:'Start my wallet'}).click();
  await page.getByText('Your wallet is empty. You cannot record spending until money comes in.').waitFor();ok();
  assert.equal(await page.getByRole('button',{name:'Cash received from Sales and Procurement'}).isVisible(),true);ok();
  assert.equal(await page.getByRole('button',{name:'Record money spent'}).count(),0,'Managers record spending in Expenses');ok();
  await page.getByRole('button',{name:'Request funds'}).click();await page.getByLabel('Amount (₦)').fill('60000');await page.getByLabel('What is it for?').fill('Generator repair');
  state.failNext=1;await page.getByRole('button',{name:'Send request'}).click();await page.getByText('The wallet is unavailable. Please try again.').waitFor();
  await page.getByRole('button',{name:'Send request'}).click();await page.getByText('Your request was sent to the CEO.').waitFor();
  const reqs=state.writes.filter(w=>w.operation==='request');assert.equal(reqs.length,2);assert.equal(reqs[0].request_id,reqs[1].request_id,'A retry keeps the same identifier');ok();
  await page.getByText('Waiting for the CEO').waitFor();ok();
  assert.deepEqual(page.errors,[]);await page.close();

  // Procurement Manager: empty wallet greys out giving and spending.
  page=await open('pm',pm,width);await page.getByText('Money in your wallet').waitFor();
  assert.equal(await page.getByRole('button',{name:'Gave cash to a manager'}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Record money spent'}).isDisabled(),true);ok();
  await page.close();

  // Bimbo: sends the requested money; the mismatch warning shows.
  page=await open('ceo','admin',width);await page.getByText('Emmanuel asks for ₦60,000').waitFor();
  await page.getByText('Sales and Procurement gave ₦5,000 to Emmanuel that Emmanuel has not recorded as received.').waitFor();ok();
  await page.getByRole('button',{name:'Send money'}).nth(1).click();await expect(page.getByLabel('Amount (₦)')).toHaveValue('60000');
  await page.locator('form').getByRole('button',{name:'Send money'}).click();await page.getByText('Money sent. It is in the wallet now.').waitFor();
  assert.equal(state.wallets[manager].balance,'60000');assert.equal(state.writes.find(w=>w.operation==='send').payload.request_id,'r1');ok();
  await page.getByText('No requests waiting.').waitFor();ok();
  assert.deepEqual(page.errors,[]);await page.close();

  // Manager sales cash: paid into the bank.
  page=await open('sales',manager,width);await page.getByText('Sales cash I am holding').waitFor();await page.getByText('₦24,100').waitFor();
  await page.getByRole('button',{name:'Paid into the bank'}).click();await expect(page.getByLabel('Amount paid in (₦)')).toHaveValue('24100');
  await page.getByLabel('Amount paid in (₦)').fill('30000');await page.getByRole('button',{name:'Save'}).click();await page.getByText('This is more than the sales money held on that date').waitFor();ok();
  await page.getByLabel('Amount paid in (₦)').fill('24100');await page.getByRole('button',{name:'Save'}).click();await page.getByText('Recorded: paid into the bank.').waitFor();ok();
  await page.close();

  // Close-out list.
  reset();page=await open('closeout','admin',width);
  await page.getByText('Expenses waiting for you: ₦4,000').waitFor();
  assert.match(await page.getByRole('link',{name:'Review'}).getAttribute('href'),/\/dashboard\/funds\?business=farm&funding_id=p1#funding-reviews/);ok();
  await page.getByText('Money sent but not confirmed by the manager: ₦270,000').waitFor();await page.getByText('Emmanuel Adeolu',{exact:false}).first().waitFor();ok();
  await page.getByRole('button',{name:'Move ₦187,000 to the main CEO account'}).click();await page.getByText('Moved to the main CEO account.').waitFor();
  assert.equal(state.writes.at(-1).operation,'move_to_me');assert.equal(state.writes.at(-1).payload.amount,'187000');ok();
  await page.getByRole('button',{name:'Record as paid into the bank'}).click();await page.getByRole('button',{name:'Save'}).click();await page.getByText('Recorded: paid into the bank.').waitFor();
  assert.equal(state.writes.at(-1).payload.source_account_id,'h1');ok();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false,'No sideways scrolling');ok();
  assert.deepEqual(page.errors,[]);await page.close();

  // CEO Dashboard card and admin farm overview tiles: where farm money is.
  reset();page=await open('card','admin',width);
  await page.getByRole('heading',{name:'Farm money'}).waitFor();await page.getByText('Money in farm wallets').waitFor();
  await expect(page.getByText('Sales money not in the bank').locator('xpath=..')).toContainText('₦211,100');
  await expect(page.getByText('Old items to close out').locator('xpath=..')).not.toContainText(/0/);
  assert.equal(await page.getByRole('link',{name:/Close out/}).getAttribute('href'),'/dashboard/wallet/close-out');ok();
  assert.deepEqual(page.errors,[]);await page.close();
  page=await open('tiles','admin',width);
  await page.getByText('Sales money in the bank').waitFor();
  await expect(page.getByText('Sales money not in the bank').locator('xpath=..')).toContainText('₦211,100');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);ok();
  assert.deepEqual(page.errors,[]);await page.close();
 }
 console.log(`PASS ${checks} wallet and sales money screen checks at 375px and 1440px: setup, empty wallet greyed out, request with safe retry, Bimbo sends a request, mismatch warning, bank deposit with over-amount refusal, close-out actions`);
}finally{await browser.close();server.close();}
