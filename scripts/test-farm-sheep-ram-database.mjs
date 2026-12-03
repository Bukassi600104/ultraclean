import assert from 'node:assert/strict';
import {managerDatabase,ids,scalar,periodWrite} from '../tests/helpers/manager-db.mjs';
// Sheep / Ram is its own animal: an empty stock line exists, sheep move out of goat stock with logged movements,
// a ram sale and a ram pen death reduce the Sheep / Ram stock only, and goat records are untouched.
const db=await managerDatabase();let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++};
const json=v=>JSON.stringify(v);
const v2=(actor,kind,op,payload)=>scalar(db,'select farm_v2_write($1,$2,$3,$4::jsonb,null,null,$5)',[actor,kind,op,json(payload),crypto.randomUUID()]);
const stock=product=>scalar(db,'select current_stock::int from farm_inventory where product=$1',[product]);
const today=await scalar(db,"select (now() at time zone 'Africa/Lagos')::date::text");
const yesterday=await scalar(db,"select ((now() at time zone 'Africa/Lagos')::date-1)::text");
try{
 // The migration adds an empty Sheep / Ram stock line.
 eq(await stock('ram'),0,'Sheep / Ram starts empty');
 await periodWrite(db,ids.admin,'activate');
 const period=await scalar(db,"select id from manager_periods where manager_id=$1 and business='farm'",[ids.farm]);
 await v2(ids.admin,'inventory_transaction','create',{date:yesterday,product:'goat',action:'add',quantity:11,notes:'2 ram and 6 goat'});
 for(const product of ['goat','ram']){
  const id=await scalar(db,'select id from farm_inventory where product=$1',[product]);
  await periodWrite(db,ids.admin,'assign',{period_id:period,assets:[{resource:'farm_inventory',record_id:id}]});
 }
 const goatBefore=await scalar(db,"select jsonb_agg(to_jsonb(t) order by id)::text from farm_inventory_transactions t where product='goat'");

 // The CEO moves 2 sheep out of goat stock: two logged movements, nothing earlier edited.
 await v2(ids.admin,'inventory_transaction','create',{date:today,product:'goat',action:'remove',quantity:2,reason:'Sheep moved to Sheep / Ram stock',notes:'Sheep were counted as goats'});
 await v2(ids.admin,'inventory_transaction','create',{date:today,product:'ram',action:'add',quantity:2,notes:'Sheep moved from goat stock'});
 eq(await stock('goat'),9);eq(await stock('ram'),2);
 const goatAfter=JSON.parse(await scalar(db,"select jsonb_agg(to_jsonb(t) order by id)::text from farm_inventory_transactions t where product='goat'"));
 for(const row of JSON.parse(goatBefore))eq(goatAfter.find(r=>r.id===row.id),row,'Earlier goat records unchanged');

 // A ram sale is allowed, and it comes off Sheep / Ram stock only.
 const sale=await scalar(db,'select farm_v2_write($1,$2,$3,$4::jsonb,null,$5,$6)',[ids.admin,'sale','create',json({date:yesterday,customer_name:'Victoria',product:'ram',quantity:1,unit_price:150000,pricing_basis:'per_head',cash_receiver:{type:'ceo',profile_id:ids.admin},manager_period_id:period}),'Confirmed sale',crypto.randomUUID()]);
 assert.ok(sale,'sale saved');checks++;
 eq(await scalar(db,"select count(*)::int from farm_sales where product='ram'"),1);
 eq(await stock('ram'),1,'Sold ram leaves Sheep / Ram stock');eq(await stock('goat'),9,'Goat stock unchanged by a ram sale');

 // A death written in the ram pen's daily report goes to Sheep / Ram mortality.
 const report=await scalar(db,'select farm_daily_report_submit($1,$2::jsonb,$3)',[ids.farm,json({report_date:today,sections:{template_version:3,area:'ram',observations:{animal_count:0,deaths:1}},decision_required:false}),crypto.randomUUID()]);
 const reportId=report.id||report.report?.id||report.data?.id;
 const added=await scalar(db,'select farm_report_deaths_write($1,$2,null,$3)',[ids.farm,reportId,crypto.randomUUID()]);
 eq(added.product,'ram');eq(await stock('ram'),0);eq(await stock('goat'),9);

 // Rams and ewes are classified like goats; other products are unchanged.
 eq(await scalar(db,"select farm_livestock_valid('ram','','adult','male')"),true);
 eq(await scalar(db,"select farm_livestock_valid('ram','','calf','female')"),false);
 eq(await scalar(db,"select farm_livestock_valid('goat','','adult','female')"),true);
 console.log(`PASS ${checks} Sheep / Ram checks: empty stock line, logged move out of goat stock, ram sale and ram pen death reduce Sheep / Ram only, earlier goat records untouched, rams and ewes classified`);
}finally{await db.close?.();}
