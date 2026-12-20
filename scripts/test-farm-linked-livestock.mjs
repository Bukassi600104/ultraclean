import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite,asRole} from '../tests/helpers/manager-db.mjs';

const db=await managerDatabase();
const id=()=>crypto.randomUUID();
const call=(sql,args=[])=>scalar(db,sql,args);
const tx=(payload,operation='create',target=null)=>call("select farm_v2_write($1,'inventory_transaction',$2,$3::jsonb,$4,'Verified correction',$5)",[ids.admin,operation,payload,target,id()]);
const candidates=()=>call("select farm_unmatched_sheep_removals($1)",[ids.admin]);
const link=(operation,payload,key=id(),actor=ids.admin)=>call("select farm_link_livestock($1,$2,$3::jsonb,$4)",[actor,operation,payload,key]);
const assertCounts=async (goats,rams)=>assert.deepEqual(await call("select jsonb_object_agg(product,current_stock) from farm_inventory where product in ('goat','ram')"),{goat:goats,ram:rams});
const counts=()=>call("select jsonb_build_array((select count(*) from farm_sales),(select count(*) from farm_invoices),(select count(*) from farm_customer_receipts),(select count(*) from farm_inventory_transactions))");
try {
  await periodWrite(db,ids.admin,'activate');
  const today=await call("select (now() at time zone 'Africa/Lagos')::date::text");
  const before=await call("select ((now() at time zone 'Africa/Lagos')::date-2)::text");
  await tx({date:before,product:'goat',action:'add',quantity:8});
  const old=await tx({date:today,product:'goat',action:'remove',quantity:1,reason:'1 ram sold'});
  const original=await call('select to_jsonb(t) from farm_inventory_transactions t where id=$1',[old.id]);
  assert.deepEqual((await candidates()).map(row=>row.id),[old.id]);
  await asRole(db,'authenticated',ids.farm,async()=>assert.rejects(candidates,/permission denied/));
  const period=await call("select id from manager_periods where manager_id=$1 and business='farm'",[ids.farm]);
  const ramStock=await call("select id from farm_inventory where product='ram'");
  const assignedRam=()=>call("select current_stock::int from farm_inventory i where product='ram' and operations_private.record_visible($1,'farm_inventory',to_jsonb(i),$2)",[ids.farm,period]);
  assert.equal(await call("select operations_private.record_visible($1,'farm_inventory',to_jsonb(i),$2) is true from farm_inventory i where product='ram'",[ids.farm,period]),false);
  await periodWrite(db,ids.admin,'assign',{period_id:period,assets:[{resource:'farm_inventory',record_id:ramStock}]});
  assert.equal(await assignedRam(),0);
  const change={from:'goat',quantity:1,expected_goat:7,expected_ram:0,reason:'Owner checked the pen'};
  await assert.rejects(link('reclassify',change,id(),ids.farm),/MD\/Owner/);
  const retry=id(), moved=await link('reclassify',change,retry);
  assert.deepEqual(await link('reclassify',change,retry),moved);
  await assert.rejects(link('reclassify',{...change,quantity:2},retry),/another correction/);
  await assert.rejects(link('reclassify',change),/Stock changed/);
  await assertCounts(6,1);
  assert.equal(await assignedRam(),1,'Authorised supervisor sees the same corrected balance');
  assert.deepEqual(await counts(),[0,0,0,4]);
  const pair=await call("select addition_id from operations_private.farm_livestock_links where request_id=$1",[retry]);
  await assert.rejects(tx({quantity:2,date:today},'update',pair),/linked/);
  await assertCounts(6,1);

  const customer=await call("select farm_credit_write($1,'customer',$2::jsonb,null,$3)",[ids.admin,{name:'Isolated customer'},id()]);
  const sale={previous_removal_id:old.id,previous_sale_confirmed:true,customer_id:customer.id,
    date:before,product:'ram',quantity:1,unit_price:250000,pricing_basis:'per_head',credit:false,
    amount_received:'250000.00',payment_date:today,cash_receiver:{type:'farm_destination',destination:'primefield_account'},payment_method:'transfer'};
  for (const patch of [{previous_removal_id:pair},{previous_sale_confirmed:false},{unit_price:0},{quantity:2},
    {amount_received:undefined},{customer_id:undefined},{cash_receiver:undefined},{product:'goat'},{manager_period_id:id()}])
      await assert.rejects(link('sale',{...sale,...patch}));
  await assert.rejects(link('sale',sale,id(),ids.farm),/MD\/Owner/);
  await assert.rejects(link('sale',{...sale,credit:true,amount_received:'0'}),/terms/);
  await assertCounts(6,1);
  assert.deepEqual(await counts(),[0,0,0,4],'failure rolls back the offset');
  const saleKey=id(), saved=await link('sale',sale,saleKey);
  assert.equal(saved.rows[0].total_amount,250000);
  assert.deepEqual(await link('sale',sale,saleKey),saved);
  await assert.rejects(link('sale',sale),/already matched/);
  await assert.rejects(tx({quantity:2,date:today},'update',old.id),/linked/);
  assert.deepEqual(await candidates(),[]);
  assert.deepEqual(await counts(),[1,1,1,6]);
  assert.equal(await call("select amount::int from farm_customer_receipts"),250000);
  assert.deepEqual(await call('select to_jsonb(t) from farm_inventory_transactions t where id=$1',[old.id]),original);
  await assertCounts(6,1);
  const amend=(op,payload)=>call("select farm_v2_write($1,'sale',$2,$3::jsonb,$4,'Checked invoice',$5)",
    [ids.admin,op,{expected_revision:0,...payload},saved.rows[0].id,id()]);
  await assert.rejects(amend('update',{quantity:2}),/linked/);
  await assertCounts(6,1);
  assert.equal(await call("select quantity::int from farm_sales where id=$1",[saved.rows[0].id]),1);
  const second=await tx({date:today,product:'goat',action:'remove',quantity:1,reason:'Sheep sale'});
  await assert.rejects(link('sale',{...sale,previous_removal_id:second.id}),/already exists/);
  await tx({date:today,quantity:1},'update',second.id);
  assert.deepEqual(await candidates(),[]);
  const batch=(op,payload)=>call("select farm_batch_write($1,$2,$3::jsonb,$4)",[ids.admin,op,payload,id()]);
  const site=await batch('site',{name:'Test farm'});
  const herd=await batch('batch',{site_id:site.id,product:'ram',kind:'herd',name:'Test herd'});
  await batch('allocate',{batch_id:herd.id,quantity:1,date:today,reason:'Confirmed herd'});
  const saleKey2=id();
  const regular=await call("select farm_v2_write($1,'sale','create',$2::jsonb,null,null,$3)",[ids.admin,
    {product:'ram',date:today,batch_id:herd.id,quantity:1,unit_price:60000,pricing_basis:'per_head'},saleKey2]);
  assert.equal(regular.batch_id,herd.id);
  await assertCounts(5,0);
  await call("select farm_v2_write($1,'sale','void',$2::jsonb,$3,'Test order reversed',$4)",[ids.admin,{expected_revision:0},regular.id,id()]);
  await assertCounts(5,1);
  console.log('PASS linked livestock: owner permissions, stale counts, pairing, retry, prior removal, date, cash, credit rollback, duplicate sale and stock protection');
} catch (e) {
  console.error(e.code,e.message,e.where); process.exitCode=1;
} finally {await db.close();}
