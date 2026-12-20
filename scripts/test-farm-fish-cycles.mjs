import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite,asRole} from '../tests/helpers/manager-db.mjs';

// Isolated migration database only. Every count and account below is synthetic.
const db=await managerDatabase();
const uuid=()=>crypto.randomUUID();
const query=(sql,...args)=>scalar(db,'select '+sql,args);
const configure=(op,payload)=>query('farm_batch_write($1,$2,$3::jsonb,$4)',ids.admin,op,JSON.stringify(payload),uuid());
const read=(actor=ids.admin)=>query("farm_store_read($1,null,(now() at time zone 'Africa/Lagos')::date)->'fish_cycles'",actor);
const stock=()=>query("current_stock::int from farm_inventory where product='catfish'");
const report=async (area,date)=>{
 const result=await query('farm_daily_report_submit($1,$2::jsonb,$3)',ids.farm,JSON.stringify({
   report_date:date,sections:{template_version:3,area,observations:{deaths:2}},decision_required:false
 }),uuid());
 return result.id||result.report?.id||result.data?.id;
};
const post=(id,actor=ids.farm)=>query('farm_report_deaths_write($1,$2,null,$3)',actor,id,uuid());
const sale=(batch_id,date,quantity)=>query("farm_v2_write($1,'sale','create',$2::jsonb,null,null,$3)",ids.admin,
 JSON.stringify({product:'catfish',date,quantity,weight_kg:10,unit_price:2000,pricing_basis:'per_kg',batch_id}),uuid());
const allocate=(batch_id,date,quantity)=>configure('allocate',{batch_id,date,quantity,reason:'Checked physical count'});
const resolve=(key,date)=>query('operations_private.fish_report_batch($1,$2)',key,date);
const blocked=fn=>assert.rejects(fn,e=>e.code==='23514');
try{
 const [today,d1,d2,d3,d4,d5]=await query("array_agg(((now() at time zone 'Africa/Lagos')::date-i)::text order by i) from generate_series(0,5) i");
 const stockId=uuid();
 await db.query("insert into farm_inventory(id,product,current_stock) values($1,'catfish',150)",[stockId]);
 await periodWrite(db,ids.admin,'activate');
 const period=await query("id from manager_periods where manager_id=$1 and business='farm'",ids.farm);
 const assign=(resource,record_id)=>periodWrite(db,ids.admin,'assign',{period_id:period,assets:[{resource,record_id}]});
 await assign('farm_inventory',stockId);
 assert.deepEqual(await read(),{unallocated:150,units:[]});
 assert.equal(await resolve('farm1_pond1',today),null);
 const farm1=await configure('site',{name:'Farm 1'});
 const farm2=await configure('site',{name:'Farm 2'});
 const group=(site,name)=>configure('batch',{site_id:site.id,name,kind:'pond',product:'catfish'});
 const pond=await group(farm1,'Pond 1'), vat=await group(farm2,'Tarpaulin Vat 1');
 await assign('farm_batches',pond.id);
 await blocked(()=>resolve('farm1_pond1',today));
 await allocate(pond.id,d5,20);
 await allocate(vat.id,d5,30);
 assert.equal(await stock(),150,'Allocating already recorded stock cannot increase farm stock');
 assert.equal(await resolve('farm2_vat1',today),vat.id);
 await sale(pond.id,d4,20);
 await blocked(()=>resolve('farm1_pond1',d5));
 await allocate(pond.id,d2,60);
 await blocked(()=>resolve('farm1_pond1',d5));
 await blocked(()=>resolve('farm1_pond1',d3));
 await blocked(()=>sale(pond.id,d3,1));
 await blocked(()=>allocate(pond.id,d5,1));
 await blocked(()=>resolve('farm1_pond2',today));
 assert.equal(await resolve('farm1_pond1',d2),pond.id);
 await configure('transfer',{batch_id:pond.id,to_batch_id:vat.id,date:d1,quantity:5,reason:'Confirmed transfer'});
 const sale1=await sale(pond.id,d1,10);
 await query("farm_v2_write($1,'sale','void',$2::jsonb,$3,'Incorrect duplicate sale',$4)",ids.admin,JSON.stringify({expected_revision:0}),sale1.id,uuid());
 await sale(pond.id,today,7);
 const reportId=await report('farm1_pond1',today);
 assert.equal((await post(reportId)).status,'added');
 assert.equal((await post(reportId)).status,'already_added');
 assert.equal(await stock(),121);
 const owner=await read(), manager=await read(ids.farm);
 assert.equal(owner.unallocated,40);
 assert.equal(manager.unallocated,null);
 assert.equal(manager.units.length,1);
 const [first,second]=owner.units;
 assert.deepEqual(manager.units[0],first);
 assert.equal(first.area,'farm1_pond1');
 assert.deepEqual(first.cycles,[
   {start:d2,end:null,opening:60,added:0,deaths:2,sold:7,removed:5,remaining:46,check:false},
   {start:d5,end:d4,opening:20,added:0,deaths:0,sold:20,removed:0,remaining:0,check:false},
 ]);
 assert.equal(second.area,'farm2_vat1');
 assert.equal(second.cycles[0].added,5);
 assert.equal(second.cycles[0].remaining,35);
 const peer=uuid();
 await db.query('insert into auth.users(id) values($1)',[peer]);
 await db.query("insert into profiles(id,role,name) values($1,'manager','Isolated handover')",[peer]);
 const next=await periodWrite(db,ids.admin,'provision',{manager_id:peer,business:'farm',starts_on:today});
 await periodWrite(db,ids.admin,'assign',{period_id:next.id,assets:[{resource:'farm_batches',record_id:pond.id}]});
 const handover=await query("handover_write($1,'get')",peer);
 const confirm=handover.steps.flatMap(s=>s.items).map(item=>({itemId:item.itemId,version:item.version,status:'confirmed'}));
 await query("handover_write($1,'finalize',$2,$3::jsonb,$4)",peer,handover.sessionId,JSON.stringify(confirm),uuid());
 const own=await read(peer);
 assert.equal(own.units.length,1);
 assert.deepEqual(own.units[0].cycles,[{
   start:null,end:null,opening:null,added:null,deaths:null,sold:null,removed:null,remaining:46,check:false,
 }],'An incoming supervisor sees the assigned balance without the former supervisor’s history');
 await assert.rejects(()=>asRole(db,'authenticated',peer,()=>resolve('farm1_pond1',today)),e=>e.code==='42501');
 const tooOld=await report('farm1_pond1',d3);
 await blocked(()=>post(tooOld,ids.admin));
 assert.equal(await stock(),121);
 // A later transfer in does not invalidate a sale covered by the earlier balance.
 await blocked(()=>sale(vat.id,d2,31));
 await sale(vat.id,d2,2);
 assert.equal((await read()).units[1].cycles[0].remaining,33);
 await sale(vat.id,today,33);
 await allocate(vat.id,today,8);
 await blocked(()=>resolve('farm2_vat1',today));
 await group(farm1,'POND 1');
 await blocked(()=>resolve('farm1_pond1',today));
 await blocked(()=>resolve('farm2_vat9',today));
 assert.equal(await stock(),86,'Read and rejection paths cannot change stock');
 console.log('PASS fish cycles: no setup, scoped balances, closed and reopened groups, transfers, sales, void, daily deaths, retries, stale dates, same-day turnover and ambiguous groups');
} catch(e){console.error(e.message,e.where || e.stack,e.query);process.exitCode=1;} finally {await db.close();}
