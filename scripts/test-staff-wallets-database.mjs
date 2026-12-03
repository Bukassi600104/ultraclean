import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite} from '../tests/helpers/manager-db.mjs';
// Farm wallets (farm managers and Sales and Procurement) on an isolated copy: balances, no going below zero, privacy, retries, handover check.
const db=await managerDatabase();let checks=0;const eq=(a,b,m)=>{m?assert.deepEqual(a,b,m):assert.deepEqual(a,b);checks++};
const wallet=(actor,op,payload,id=crypto.randomUUID())=>scalar(db,'select staff_wallet_write($1,$2,$3::jsonb,$4::uuid)',[actor,op,JSON.stringify(payload),id]);
const read=(actor,payload={})=>scalar(db,'select staff_wallet_read($1,$2::jsonb)',[actor,JSON.stringify(payload)]);
const farm=(actor,kind,payload,id=crypto.randomUUID())=>scalar(db,'select farm_v2_write($1,$2,$3,$4::jsonb,$5::uuid,$6,$7::uuid)',[actor,kind,'create',JSON.stringify(payload),null,null,id]);
const cash=(actor,op,payload,id=crypto.randomUUID())=>scalar(db,'select operations_cash_write($1,$2,$3::jsonb,$4::uuid)',[actor,op,JSON.stringify({business:'farm',currency:'NGN',...payload}),id]);
const rejects=async(fn,code,m)=>{await assert.rejects(fn,e=>{if(e.code!==code)console.error(e);return e.code===code;},m);checks++;};
const balanceOf=async(actor)=>(await read(actor)).wallets[0]?.balance;
try{
 await periodWrite(db,ids.admin,'activate');
 const manager='00000000-0000-4000-8000-000000000091',other='00000000-0000-4000-8000-000000000092',pm='00000000-0000-4000-8000-000000000093';
 for(const [id,name] of [[manager,'Emmanuel'],[other,'Tony']]){await db.query('insert into auth.users(id) values($1)',[id]);await db.query("insert into profiles(id,role,name) values($1,'manager',$2)",[id,name]);
  const period=await periodWrite(db,ids.admin,'provision',{manager_id:id,business:'farm',starts_on:'2026-10-26'});await db.query("update manager_periods set status='active' where id=$1",[period.id]);}
 await scalar(db,"select farm_feed_stock_write($1,'starting','{\"date\":\"2026-10-26\",\"feed_type\":\"fish\",\"feed_source\":\"local\",\"bags\":0}',null,null,$2::uuid)",[manager,crypto.randomUUID()]);

 // Older cash records stay exactly as they were.
 const legacy=await cash(ids.admin,'fund',{date:'2026-10-26',amount:'500000',recipient:{type:'custodian',name:'Procurement'},confirmed_receipt:true});
 const before=await scalar(db,"select jsonb_agg(jsonb_build_array(id,amount) order by id)::text from operations_cash_postings");

 // Procurement Manager login, created by Bimbo, with no personal name needed.
 await db.query('insert into auth.users(id) values($1)',[pm]);
 const pmProfile=await scalar(db,'select procurement_account_provision($1,$2,$3)',[ids.admin,pm,'']);eq(pmProfile.name,'Sales and Procurement');eq(pmProfile.role,'procurement_manager');
 await rejects(()=>scalar(db,'select procurement_account_provision($1,$2,$3)',[manager,crypto.randomUUID(),'x']),'42501','Only Bimbo creates the login');

 // Onboarding: cash at hand, or nothing.
 const setup=crypto.randomUUID();
 const ready=await wallet(manager,'onboard',{amount:'50000',date:'2026-10-26'},setup);eq(ready.status,'ready');
 eq((await wallet(manager,'onboard',{amount:'50000',date:'2026-10-26'},setup)).wallet_id,ready.wallet_id,'A retried setup is the same setup');
 await rejects(()=>wallet(manager,'onboard',{amount:'0',date:'2026-10-26'}),'23514','A wallet is set up once');
 eq(await balanceOf(manager),'50000');
 await wallet(pm,'onboard',{amount:'0',date:'2026-10-26'});eq(await balanceOf(pm),'0');
 await rejects(()=>wallet(pm,'spend',{amount:'1',date:'2026-10-27',what_for:'Nails'}),'23514','An empty wallet cannot spend');

 // A manager's own expense is paid from the wallet automatically.
 const expense={date:'2026-10-27',category:'labor',amount:20000,expense_source:'bimbo_transfer',payment_method:'cash',paid_to:'Labourers',notes:'Weeding'};
 const spent=await farm(manager,'expense',expense);eq(spent.status===undefined||spent.status!=='pending_funding',true);
 eq(await balanceOf(manager),'30000');
 eq(await scalar(db,'select count(*)::int from farm_expenses'),1);

 // Not enough money: refused clearly, nothing left waiting, no lock.
 await rejects(()=>farm(manager,'expense',{...expense,amount:40000}),'23514','Overspending is refused');
 eq(await scalar(db,'select count(*)::int from manager_pending_expenses'),0);
 eq(await balanceOf(manager),'30000');
 // A retry after a refusal works once funded.
 const retryId=crypto.randomUUID();await rejects(()=>farm(manager,'expense',{...expense,amount:40000,notes:'Fuel'},retryId),'23514');

 // Request funds goes to Bimbo.
 const asked=await wallet(manager,'request',{amount:'60000',note:'Generator repair'});eq(asked.status,'requested');
 eq((await read(ids.admin)).requests.filter(r=>r.status==='open').length,1);

 // Bimbo sends money: credited immediately and counted as farm funding.
 const fundsBefore=await scalar(db,'select count(*)::int from farm_fund_transfers');
 const sendId=crypto.randomUUID();
 const sent=await wallet(ids.admin,'send',{wallet_id:ready.wallet_id,amount:'60000',date:'2026-10-27',request_id:asked.request_id,note:'Generator'},sendId);eq(sent.status,'sent');
 eq((await wallet(ids.admin,'send',{wallet_id:ready.wallet_id,amount:'60000',date:'2026-10-27',request_id:asked.request_id,note:'Generator'},sendId)).event_id,sent.event_id,'A retried send is not paid twice');
 eq(await balanceOf(manager),'90000');
 eq(await scalar(db,'select count(*)::int from farm_fund_transfers'),fundsBefore+1);
 eq(await scalar(db,'select amount::text from farm_fund_transfers order by created_at desc limit 1'),'60000');
 eq((await read(manager)).requests[0].status,'sent');
 await rejects(()=>wallet(manager,'send',{wallet_id:ready.wallet_id,amount:'1',date:'2026-10-27'}),'42501','Only Bimbo sends money');
 await farm(manager,'expense',{...expense,amount:40000,notes:'Fuel'},retryId);eq(await balanceOf(manager),'50000');

 // Wallet money is checked on the date: no spending money before it arrived.
 await rejects(()=>farm(manager,'expense',{...expense,date:'2026-10-26',amount:35000}),'23514','Money that arrived later cannot pay an earlier expense');

 // Procurement Manager gives cash to a manager; the manager records receiving it.
 await wallet(ids.admin,'send',{wallet_id:(await read(pm)).wallets[0].id,amount:'200000',date:'2026-10-27'});
 eq(await balanceOf(pm),'200000');
 await wallet(pm,'give',{wallet_id:ready.wallet_id,amount:'70000',date:'2026-10-28'});eq(await balanceOf(pm),'130000');
 let gaps=(await read(ids.admin)).handover_gaps;eq(gaps.length,1);eq(gaps[0].difference,'70000');
 await wallet(manager,'receive_handover',{amount:'65000',date:'2026-10-28'});
 gaps=(await read(ids.admin)).handover_gaps;eq(gaps[0].difference,'5000','Bimbo sees the ₦5,000 that does not match');
 await wallet(manager,'receive_handover',{amount:'5000',date:'2026-10-28'});eq((await read(ids.admin)).handover_gaps.length,0);
 eq(await balanceOf(manager),'120000');
 await rejects(()=>wallet(pm,'give',{wallet_id:ready.wallet_id,amount:'999999',date:'2026-10-28'}),'23514','The PM cannot give more than he has');
 await rejects(()=>wallet(manager,'give',{wallet_id:ready.wallet_id,amount:'1',date:'2026-10-28'}),'42501','Managers do not hand money to each other');

 // Procurement Manager spends.
 const pmSpend=await wallet(pm,'spend',{amount:'10000',date:'2026-10-28',what_for:'Fish feed transport',paid_to:'Driver'});eq(pmSpend.status,'spent');
 eq(await balanceOf(pm),'120000');
 await rejects(()=>wallet(manager,'spend',{amount:'1',date:'2026-10-28',what_for:'x'}),'42501','Managers record expenses in Expenses');
 await rejects(()=>wallet(pm,'spend',{amount:'1',date:'2099-01-01',what_for:'x'}),'22023','No future dates');

 // Privacy: each person sees only their own wallet; Bimbo sees all.
 const mine=await read(manager);eq(mine.wallets.length,1);eq(mine.wallets[0].owner_id,manager);eq(mine.entries.every(e=>e.wallet_id===ready.wallet_id),true);eq(mine.handover_gaps,[]);
 eq((await read(other)).wallets.length,0,'Another manager cannot see Emmanuel’s wallet');
 const pmView=await read(pm);eq(pmView.wallets.length,1);eq(['Emmanuel','Tony'].every(n=>pmView.managers.some(m=>m.name===n)),true);
 eq((await read(ids.admin)).wallets.length,2);
 await rejects(()=>read(ids.suspended),'42501','A suspended login cannot read wallets');await rejects(()=>read(ids.property),'42501','Property has no wallet');await rejects(()=>read(ids.content),'42501','Content has no wallet');await rejects(()=>wallet(ids.property,'onboard',{amount:'0',date:'2026-10-26'}),'42501','Property staff cannot start a wallet');await rejects(()=>wallet(ids.admin,'send',{owner_id:ids.content,business:'content',amount:'1',date:'2026-10-27'}),'42501','Bimbo cannot open a content wallet');

 // Statement totals add up.
 const m=(await read(ids.admin,{wallet_id:ready.wallet_id})).wallets[0];
 eq([m.received,m.sent_by_bimbo,m.spent,m.balance],['130000','60000','60000','120000']);
 eq(Number(m.opening_amount)+Number(m.received)-Number(m.spent),Number(m.balance));
 const kinds=(await read(manager)).entries.map(e=>e.kind).sort();eq(kinds,['from_bimbo','from_procurement','from_procurement','opening','spent','spent']);

 // Requests: cancel own, Bimbo declines; answered once only.
 const r2=await wallet(other,'request',{amount:'5000'});await rejects(()=>wallet(manager,'cancel_request',{request_id:r2.request_id}),'42501');
 await wallet(ids.admin,'decline_request',{request_id:r2.request_id,note:'See the PM'});await rejects(()=>wallet(other,'cancel_request',{request_id:r2.request_id}),'40001');

 // Every wallet event balances and no staff wallet is below zero; older records untouched.
 eq(await scalar(db,"select count(*)::int from (select event_id from operations_cash_postings group by event_id having sum(amount)<>0) x"),0);
 eq(await scalar(db,"select count(*)::int from operations_cash_accounts a where holder_type='wallet' and (select coalesce(sum(amount),0) from operations_cash_postings where account_id=a.id)<0"),0);
 eq(await scalar(db,"select jsonb_agg(jsonb_build_array(id,amount) order by id)::text from operations_cash_postings where id in (select (value->>0)::uuid from jsonb_array_elements($1::jsonb))",[before]),before);
 eq(await scalar(db,'select coalesce(sum(amount),0)::text from operations_cash_postings where account_id=$1',[legacy.data.target_account_id]),'500000');

 // Without a wallet, the old way still works (Tony has no wallet set up).
 await scalar(db,"select farm_feed_stock_write($1,'starting','{\"date\":\"2026-10-26\",\"feed_type\":\"pig\",\"feed_source\":\"local\",\"bags\":0}',null,null,$2::uuid)",[other,crypto.randomUUID()]).catch(()=>null);
 const old=await farm(other,'expense',{...expense,amount:1000});eq(old.status,'pending_funding','Without a wallet the expense waits for Bimbo as before');
 console.log(`PASS ${checks} staff wallet checks: setup, Bimbo sends, own expenses paid from the wallet, no going below zero, PM handover and mismatch, PM spends, requests, privacy, retries, old records unchanged`);
}finally{await db.close();}
