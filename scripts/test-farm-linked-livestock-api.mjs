import assert from "node:assert/strict";
import {typescriptLoader} from "../tests/helpers/load-typescript.mjs";

const id=crypto.randomUUID(), calls=[];
let role="admin", mode="admin_all";
const scope=()=>({actorId:id,mode,periodId:mode==="admin_all"?null:id});
const db={rpc:async(name,args)=>{calls.push({name,args});return {data:{rows:[{id}]},error:null};}};
const load=typescriptLoader({
  "@/lib/auth":{requireManager:async()=>({id,role}),requireAdmin:async()=>({id,role})},
  "@/lib/supabase/server":{createServerClient:()=>db},
  "@/lib/manager-read-api":{requestManagerScope:async()=>scope(),managerReadError:()=>Response.json({error:"Forbidden"},{status:403})},
  "@/lib/manager-write-api":{withManagerWrite:async(r,b,fn)=>fn(scope()),managerRpc:(d,n,a)=>d.rpc(n,a)}
});
const corrections=load("app/api/farm/livestock/reclassify/route.ts");
const sales=load("app/api/farm/sales/route.ts");
const groups=load("app/api/farm/livestock/groups/route.ts");
const {batchWriteSchema}=load("lib/farm-batches.ts");
assert.equal(batchWriteSchema.safeParse({operation:"batch",request_id:id,payload:{name:"Herd",kind:"herd",product:"ram",site_id:id}}).success,true);
const request=body=>new Request("http://localhost/api/farm/",{method:"POST",body:JSON.stringify(body)});
const adjustment={request_id:id,from:"goat",quantity:1,expected_goat:8,expected_ram:0,reason:"Verified in pen"};
const sale={product:"ram",date:"2026-01-01",quantity:1,unit_price:30000,credit:false,
  amount_received:"30000",customer_id:id,request_id:id,payment_date:"2026-01-01",
  previous_removal_id:id,previous_sale_confirmed:true,cash_receiver:{type:"farm_destination",destination:"primefield_account"}};
assert.equal((await groups.POST(request({operation:"allocate",product:"ram",date:sale.date,quantity:1,request_id:id,
  classification:{chicken_type:"",growth_stage:"adult",sex:"male"},reason:"Checked"}))).status,200);
assert.equal((await corrections.GET(request({}))).status,200);
assert.equal(calls.at(-1).name,"farm_unmatched_sheep_removals");
assert.equal((await corrections.POST(request(adjustment))).status,200);
assert.equal(calls.at(-1).name,"farm_link_livestock");
assert.equal(calls.at(-1).args.p_actor,id);
assert.equal(calls.at(-1).args.p_operation,"reclassify");
for (const patch of [{from:"rammer"},{expected_ram:undefined},{quantity:1.1},{reason:" "},{actor_id:id}])
  assert.equal((await corrections.POST(request({...adjustment,...patch}))).status,400);
assert.equal((await sales.POST(request([sale]))).status,201);
assert.equal(calls.at(-1).args.p_payload.pricing_basis,"per_head");
assert.equal(calls.at(-1).args.p_operation,"sale");
const length=calls.length;
for (const patch of [{amount_received:undefined},{unit_price:0},{customer_id:undefined},{previous_removal_id:undefined},{previous_sale_confirmed:undefined},{cash_receiver:undefined},{product:"goat"},{quantity:1.1},{stock_group_id:id}])
  assert.equal((await sales.POST(request([{...sale,...patch}]))).status,400);
assert.equal((await sales.POST(request([sale,sale]))).status,400);
mode="personal";
assert.equal((await sales.POST(request([sale]))).status,403);
role="manager";
assert.equal((await corrections.GET(request({}))).status,403);
assert.equal((await corrections.POST(request(adjustment))).status,403);
assert.equal((await sales.POST(request([sale]))).status,403);
assert.equal(calls.length,length);
console.log("PASS linked livestock API: stock categories, permissions, explicit receipt details, single-row invoices, validation");
