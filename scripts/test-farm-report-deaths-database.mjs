import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite} from '../tests/helpers/manager-db.mjs';
// Deaths from daily reports reach the mortality record once; Bimbo accepts a daily head count through the logged count approval.
const db=await managerDatabase();let checks=0;const eq=(a,b,m)=>{m?assert.deepEqual(a,b,m):assert.deepEqual(a,b);checks++};
const json=v=>JSON.stringify(v);
const rejects=async(fn,code,m)=>{await assert.rejects(fn,e=>{if(e.code!==code)console.error(e);return e.code===code;},m);checks++;};
const today=await scalar(db,"select (now() at time zone 'Africa/Lagos')::date::text");
const yesterday=await scalar(db,"select ((now() at time zone 'Africa/Lagos')::date-1)::text");
const report=(actor,area,observations,date=today)=>scalar(db,'select farm_daily_report_submit($1,$2::jsonb,$3)',[actor,json({report_date:date,sections:{template_version:3,area,observations},decision_required:false}),crypto.randomUUID()]);
const addDeaths=(actor,id,product=null,retry=crypto.randomUUID())=>scalar(db,'select farm_report_deaths_write($1,$2,$3,$4)',[actor,id,product,retry]);
const readDeaths=actor=>scalar(db,'select farm_report_deaths_read($1,null,null)',[actor]);
const accept=(actor,payload,retry=crypto.randomUUID())=>scalar(db,'select farm_accept_daily_count($1,$2::jsonb,$3)',[actor,json(payload),retry]);
const stock=product=>scalar(db,'select current_stock::int from farm_inventory where product=$1',[product]);
const reportId=r=>r.id||r.report?.id||r.data?.id;
try{
 await periodWrite(db,ids.admin,'activate');
 const period=await scalar(db,"select id from manager_periods where manager_id=$1 and business='farm'",[ids.farm]);
 for(const [product,quantity] of [['catfish',500],['chicken',40]]){
  await scalar(db,"select farm_v2_write($1,'inventory_transaction','create',$2::jsonb,null,null,$3)",[ids.admin,json({date:yesterday,product,action:'add',quantity}),crypto.randomUUID()]);
  const id=await scalar(db,'select id from farm_inventory where product=$1',[product]);
  await periodWrite(db,ids.admin,'assign',{period_id:period,assets:[{resource:'farm_inventory',record_id:id}]});
 }
 const before=await scalar(db,"select jsonb_agg(to_jsonb(t) order by id)::text from farm_inventory_transactions t");

 // A pond report with deaths shows as not yet added.
 const pond=reportId(await report(ids.farm,'farm1_pond1',{animal_count:480,deaths:5}));assert.ok(pond,'report id');
 let list=(await readDeaths(ids.farm)).reports;eq(list.length,1);eq(list[0].added,false);eq(list[0].product,'catfish');eq(list[0].can_add,true);

 // Added once: the stock goes down by the deaths and the mortality record has them.
 const retry=crypto.randomUUID();
 const added=await addDeaths(ids.farm,pond,null,retry);eq(added.status,'added');eq(added.quantity,5);
 eq(await stock('catfish'),495);
 eq(await scalar(db,"select sum(quantity)::int from farm_inventory_transactions where action='mortality' and product='catfish'"),5);
 eq((await addDeaths(ids.farm,pond,null,retry)).transaction_id,added.transaction_id,'A retry is the same entry');
 eq((await addDeaths(ids.admin,pond)).status,'already_added','Never counted twice');
 eq(await stock('catfish'),495);
 list=(await readDeaths(ids.admin)).reports;eq(list[0].added,true);eq(list[0].added_quantity,5);

 // Another manager cannot add someone else's report.
 const other='00000000-0000-4000-8000-0000000000a1';
 await db.query('insert into auth.users(id) values($1)',[other]);await db.query("insert into profiles(id,role,name) values($1,'manager','Tony')",[other]);
 const pen=reportId(await report(ids.farm,'poultry_a',{deaths:2,eggs:10}));
 await rejects(()=>addDeaths(other,pen,'chicken'),'42501','Not his report');
 eq((await readDeaths(other)).reports.length,0,'Managers only see their own reports');

 // A poultry pen needs chickens or turkeys chosen.
 await rejects(()=>addDeaths(ids.farm,pen),'22023','Choose chickens or turkeys');
 eq((await addDeaths(ids.admin,pen,'chicken')).product,'chicken');eq(await stock('chicken'),38);

 // Bimbo accepts a daily head count. Anything recorded after the count date is allowed for.
 const catfishId=await scalar(db,"select id from farm_inventory where product='catfish'");
 await rejects(()=>accept(ids.farm,{stock_id:catfishId,count_date:yesterday,quantity:450}),'42501','Only Bimbo accepts');
 const key=crypto.randomUUID();
 const accepted=await accept(ids.admin,{stock_id:catfishId,count_date:yesterday,quantity:450},key);
 eq(accepted.status,'accepted');eq(Number(accepted.quantity),445,'450 counted yesterday, 5 died today');
 eq(await stock('catfish'),445);
 eq(Number((await accept(ids.admin,{stock_id:catfishId,count_date:yesterday,quantity:450},key)).quantity),445,'A retry does not post again');
 eq(await stock('catfish'),445);
 const decision=await scalar(db,'select decision from farm_stock_count_decisions d join farm_stock_counts c on c.id=d.count_id where c.asset_id=$1',[catfishId]);eq(decision,'approve');
 // Same-day count needs nothing added.
 eq(Number((await accept(ids.admin,{stock_id:catfishId,count_date:today,quantity:440})).quantity),440);eq(await stock('catfish'),440);
 await rejects(()=>accept(ids.admin,{stock_id:catfishId,count_date:today,quantity:2.5}),'22023','Whole counts only');
 eq(Number((await accept(ids.admin,{stock_id:catfishId,count_date:yesterday,quantity:450})).quantity),445,'Earlier count corrections are not farm movements');eq(await stock('catfish'),445);

 // Earlier movements are untouched; every change is a new logged row.
 const after=JSON.parse(await scalar(db,"select jsonb_agg(to_jsonb(t) order by id)::text from farm_inventory_transactions t"));
 for(const row of JSON.parse(before))eq(after.find(r=>r.id===row.id),row);
 console.log(`PASS ${checks} daily report deaths and count checks: added once to mortality, retries, privacy, poultry choice, Bimbo accepts a count allowing later deaths, history untouched`);
}finally{await db.close?.();}
