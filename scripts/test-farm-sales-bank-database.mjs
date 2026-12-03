import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite} from '../tests/helpers/manager-db.mjs';
// Sales money into the bank, the duplicate CEO holder, the daily sales statement and the close-out list, on an isolated copy.
const db=await managerDatabase();let checks=0;const eq=(a,b,m)=>{m?assert.deepEqual(a,b,m):assert.deepEqual(a,b);checks++};
const rejects=async(fn,code,m)=>{await assert.rejects(fn,e=>{if(e.code!==code)console.error(e);return e.code===code;},m);checks++;};
const write=(actor,op,payload,id=crypto.randomUUID())=>scalar(db,'select farm_sales_money_write($1,$2,$3::jsonb,$4::uuid)',[actor,op,JSON.stringify(payload),id]);
const read=(actor,from=null,to=null)=>scalar(db,'select farm_sales_money_read($1,$2::date,$3::date)',[actor,from,to]);
const farm=(actor,kind,payload,reason=null)=>scalar(db,'select farm_v2_write($1,$2,$3,$4::jsonb,$5::uuid,$6,$7::uuid)',[actor,kind,'create',JSON.stringify(payload),null,reason,crypto.randomUUID()]);
const holder=async(actor,name)=>(await read(actor)).holders.find(h=>h.name===name);
try{
 await periodWrite(db,ids.admin,'activate');
 const manager='00000000-0000-4000-8000-000000000095',otherCeo='00000000-0000-4000-8000-000000000096';
 await db.query('insert into auth.users(id) values($1),($2)',[manager,otherCeo]);
 await db.query("insert into profiles(id,role,name) values($1,'manager','Emmanuel')",[manager]);
 await db.query("insert into profiles(id,role,name) values($1,'admin',null)",[otherCeo]);
 const period=await periodWrite(db,ids.admin,'provision',{manager_id:manager,business:'farm',starts_on:'2026-10-26'});await db.query("update manager_periods set status='active' where id=$1",[period.id]);
 const sale=(actor,amount,receiver,date='2026-10-28',reason=null)=>farm(actor,'sale',{date,product:'other',other_product_name:'Catfish',quantity:1,unit_price:amount,pricing_basis:'per_unit',cash_receiver:receiver,...(actor===manager?{}:{manager_period_id:period.id})},reason);

 // Sales cash held by the manager, and sales recorded under two CEO logins.
 await sale(manager,24100,{type:'farm_supervisor',period_id:period.id});
 await sale(ids.admin,50000,{type:'ceo',profile_id:ids.admin},'2026-10-28','Confirmed sale');
 await sale(otherCeo,187000,{type:'self'},'2026-10-28','Confirmed sale');
 const before=await scalar(db,"select jsonb_agg(jsonb_build_array(id,amount) order by id)::text from operations_cash_postings");
 eq(Number((await holder(manager,'Emmanuel')).balance),24100.00);
 eq((await read(manager)).holders.length,1,'The manager sees only his own sales cash');eq((await read(manager)).closeout,null);

 // The manager pays part into the bank; no more than he holds; retries do not double.
 const dep=crypto.randomUUID();
 const first=await write(manager,'deposit',{amount:'20000',date:'2026-10-29',note:'Bank teller'},dep);eq(first.status,'deposited');
 eq((await write(manager,'deposit',{amount:'20000',date:'2026-10-29',note:'Bank teller'},dep)).event_id,first.event_id,'A retry is not deposited twice');
 eq(Number((await holder(manager,'Emmanuel')).balance),4100.00);
 await rejects(()=>write(manager,'deposit',{amount:'5000',date:'2026-10-29'}),'23514','Cannot deposit more than he holds');
 await rejects(()=>write(manager,'deposit',{amount:'100',date:'2026-10-27'}),'23514','Cannot deposit money before it was received');
 await rejects(()=>write(manager,'move_to_me',{amount:'1',date:'2026-10-29'}),'42501');
 await rejects(()=>write(manager,'deposit',{amount:'1',date:'2099-01-01'}),'22023');
 const bank=(await read(ids.admin)).holders.find(h=>h.is_bank);eq(bank.name,'Primefield Account');eq(Number(bank.balance),20000);

 // Bimbo closes out the rest of the manager's cash, and moves the duplicate CEO holder's money to herself.
 const em=await holder(ids.admin,'Emmanuel');await write(ids.admin,'deposit',{source_account_id:em.id,amount:'4100',date:'2026-10-30',note:'Old sales cash'});
 eq(Number((await holder(ids.admin,'Emmanuel')).balance),0);
 const dup=(await read(ids.admin)).holders.find(h=>h.is_other_ceo);eq(Number(dup.balance),187000.00);
 await rejects(()=>write(ids.admin,'move_to_me',{source_account_id:em.id,amount:'1',date:'2026-10-30'}),'42501','Only another CEO holder can be moved');
 await write(ids.admin,'move_to_me',{source_account_id:dup.id,amount:'187000',date:'2026-10-30'});
 const after=await read(ids.admin);
 eq(Number(after.holders.find(h=>h.is_other_ceo).balance),0);
 eq(Number(after.holders.find(h=>h.holder_type==='ceo'&&!h.is_other_ceo).balance),237000.00);
 eq(Number(after.holders.find(h=>h.is_bank).balance),24100);
 // Total sales money is unchanged by moves: 24,100 + 50,000 + 187,000.
 eq(after.holders.reduce((s,h)=>s+Number(h.balance),0),261100);

 // Statement entries: sales in, deposits and the move, by date.
 const kinds=after.entries.map(e=>e.kind);eq(['sale','deposit','moved'].every(k=>kinds.includes(k)),true);
 eq((await read(ids.admin,'2026-10-29','2026-10-29')).entries.every(e=>e.date==='2026-10-29'),true);

 // Close-out list shows stuck expenses and unconfirmed transfers.
 await db.query("select farm_feed_stock_write($1,'starting','{\"date\":\"2026-10-26\",\"feed_type\":\"fish\",\"feed_source\":\"local\",\"bags\":0}',null,null,$2::uuid)",[manager,crypto.randomUUID()]);
 const stuck=await farm(manager,'expense',{date:'2026-10-29',category:'equipment',amount:4000,paid_to:'Engineer',expense_source:'bimbo_transfer',payment_method:'cash',notes:'Service charge'});eq(stuck.status,'pending_funding');
 await scalar(db,'select operations_cash_write($1,$2,$3::jsonb,$4::uuid)',[ids.admin,'fund',JSON.stringify({business:'farm',currency:'NGN',date:'2026-10-29',amount:'35000',recipient:{type:'manager',period_id:period.id},notes:'Transport'}),crypto.randomUUID()]);
 const close=(await read(ids.admin)).closeout;
 eq(close.pending_expenses.map(p=>[p.amount,p.paid_to,p.manager]),[['4000','Engineer','Emmanuel']]);
 eq(close.unconfirmed_transfers.map(t=>t.amount),['35000']);

 // Sales and Procurement only receives sale money and pays it into the bank; it sees only its own.
 const sp='00000000-0000-4000-8000-000000000097';await db.query('insert into auth.users(id) values($1)',[sp]);
 await scalar(db,'select procurement_account_provision($1,$2,$3)',[ids.admin,sp,'']);
 eq((await read(sp)).holders,[],'Nothing held yet');
 await sale(manager,30000,{type:'farm_destination',destination:'sales_and_procurement'},'2026-10-30');
 let spHolders=(await read(sp)).holders;eq(spHolders.map(h=>[h.name,Number(h.balance)]),[['Sales and Procurement',30000]]);
 eq((await read(sp)).closeout,null,'No CEO close-out list');
 eq((await read(manager)).holders.some(h=>h.name==='Sales and Procurement'),false,'A manager does not see it');
 await rejects(()=>write(sp,'deposit',{amount:'30000.01',date:'2026-10-30'}),'23514','No more than it holds');
 await rejects(()=>write(sp,'deposit',{source_account_id:em.id,amount:'1',date:'2026-10-30'}),'42501','Not money held by someone else');
 await rejects(()=>write(sp,'move_to_me',{amount:'1',date:'2026-10-30'}),'42501');
 const spDep=crypto.randomUUID();
 eq((await write(sp,'deposit',{amount:'30000',date:'2026-10-30',note:'Teller 12'},spDep)).status,'deposited');
 eq((await write(sp,'deposit',{amount:'30000',date:'2026-10-30',note:'Teller 12'},spDep)).status,'deposited','A retry is not deposited twice');
 eq(Number((await read(sp)).holders[0].balance),0);
 eq(Number((await read(ids.admin)).holders.find(h=>h.is_bank).balance),54100,'The bank has it');

 // Nothing earlier was changed: every original posting is still there with the same amount, and every event balances.
 eq(await scalar(db,"select jsonb_agg(jsonb_build_array(id,amount) order by id)::text from operations_cash_postings where id in (select (value->>0)::uuid from jsonb_array_elements($1::jsonb))",[before]),before);
 eq(await scalar(db,"select count(*)::int from (select event_id from operations_cash_postings group by event_id having sum(amount)<>0) x"),0);
 await rejects(()=>read(ids.property),'42501');
 console.log(`PASS ${checks} sales money checks: manager, Sales and Procurement and CEO bank deposits, no over-deposit or early deposit, retries, duplicate CEO holder moved, totals unchanged, statement by day, close-out list, history untouched`);
}finally{await db.close();}
