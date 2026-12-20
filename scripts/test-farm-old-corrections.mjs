import assert from 'node:assert/strict';
import {typescriptLoader} from '../tests/helpers/load-typescript.mjs';

const id=crypto.randomUUID();
let role='admin', countReads=0;
const pending={record_id:id,record_type:'inventory',status:'pending',requested_at:'2026-09-05T00:00:00Z',requested_by:id};
const rows=[pending,{...pending,requested_at:'2026-09-20T00:00:00Z'},{...pending,status:'declined'}];
const db={from(table){
 const chain={
  select(){return chain;},order(){return chain;},range(){return chain;},eq(){return chain;},
  in(){
   assert.equal(table,'farm_stock_counts');countReads++;
   return {data:[{asset_id:id,date:'2026-09-10',decision:{decision:'approve',created_at:'2026-09-10T12:00:00Z'}}]};
  },
  maybeSingle(){return {data:table==='profiles'?{name:'Supervisor'}:{id,product:'catfish'}};},
  then(resolve){assert.equal(table,'farm_correction_requests');resolve({data:rows,count:3});}
 };
 return chain;
}};
const api=typescriptLoader({
 '@/lib/auth':{requireManager:async()=>({id,role})},
 '@/lib/manager-write-api':{},
 '@/lib/manager-read-api':{managerReadResponse:async()=>null},
 '@/lib/supabase/server':{createServerClient:()=>db}
})('app/api/farm/corrections/route.ts');
const list=async()=>{
 const result=await api.GET({nextUrl:new URL('https://localhost/api/farm/corrections')});
 assert.equal(result.status,200);
 return (await result.json()).data.map(row=>row.newer_count_date);
};
assert.deepEqual(await list(),['2026-09-10',null,null]);
role='manager';
assert.deepEqual(await list(),[null,null,null]);
assert.equal(countReads,1);
console.log('PASS old, recent and declined corrections, supervisor scope');
