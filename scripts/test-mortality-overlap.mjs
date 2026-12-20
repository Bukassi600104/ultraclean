import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { managerDatabase, ids, scalar, periodWrite } from '../tests/helpers/manager-db.mjs';

// Disposable local Postgres only. Exercise the public writers including evidence and retry checks.
const db = await managerDatabase();
const query = (sql, ...args) => scalar(db, 'select ' + sql, args);
const today = await query("(now() at time zone 'Africa/Lagos')::date::text");
const yesterday = await query("((now() at time zone 'Africa/Lagos')::date-1)::text");
const stock = () => query("current_stock::int from farm_inventory where product='catfish'");
const reports = async actor => (await query('farm_report_deaths_read($1,null,null)', actor)).reports;
const report = async (area, deaths, date=today) => {
  const r = await query('farm_daily_report_submit($1,$2::jsonb,$3)',ids.farm,JSON.stringify({
    report_date:date,sections:{template_version:3,area,observations:{deaths}},decision_required:false
  }),randomUUID());
  return r.id || r.report?.id || r.data?.id;
};
const add = (id, retry=randomUUID()) => query('farm_report_deaths_write($1,$2,null,$3)',ids.farm,id,retry);
const manual = async (quantity, date=today) => {
  const key = randomUUID(), proof = randomUUID();
  const photo = await query("farm_evidence_write($1,'reserve',$2::jsonb,$3)",ids.farm,JSON.stringify({
    sha256:key.replaceAll('-','').repeat(2),bytes:100,mime:'image/jpeg',activity_date:date,target_resource:'farm_inventory_transactions'
  }),proof);
  await query("farm_evidence_write($1,'uploaded',$2::jsonb,$3)",ids.farm,JSON.stringify({id:photo.id}),proof);
  const body = JSON.stringify({product:'catfish',action:'mortality',date,quantity,reason:'Test',evidence_ids:[photo.id]});
  return (reviewed=null) => reviewed
    ? query('farm_separate_deaths_write($1,$2::jsonb,$3::uuid[],$4)',ids.farm,body,reviewed,key)
    : query("farm_v2_write($1,'inventory_transaction','create',$2::jsonb,null,null,$3)",ids.farm,body,key);
};
const decide = (id, count, link, reviewed, actor=ids.admin) =>
  query("farm_review_report_deaths($1,$2,'catfish',$3,$4,$5::uuid[],$6)",actor,id,randomUUID(),link,reviewed,count);
const conflict = fn => assert.rejects(fn, e => {
  if (e.code !== 'P0409') throw e;
  return true;
});
try {
  await periodWrite(db,ids.admin,'activate');
  const period=await query("id from manager_periods where manager_id=$1 and business='farm'",ids.farm);
  await query("farm_v2_write($1,'inventory_transaction','create',$2::jsonb,null,null,$3)",ids.admin,
    JSON.stringify({date:yesterday,product:'catfish',action:'add',quantity:500}),randomUUID());
  const inventory=await query("id from farm_inventory where product='catfish'");
  await periodWrite(db,ids.admin,'assign',{period_id:period,assets:[{resource:'farm_inventory',record_id:inventory}]});
  const before=await query("jsonb_agg(to_jsonb(t)) from farm_inventory_transactions t");

  const first=await report('farm1_pond1',4);
  const tx=(await add(first)).transaction_id;
  await assert.rejects(()=>query("farm_report_deaths_write($1,$2,null,$3)",randomUUID(),first,randomUUID()),{code:"42501"});
  const post=await manual(4);
  await conflict(()=>post());
  await conflict(()=>post([randomUUID()]));
  assert.equal(await stock(),496);
  await post([tx]);
  await post([tx]);
  assert.equal(await stock(),492);
  assert.equal((await reports(ids.admin))[0].overlap,false);
  assert.equal(await query('count(*)::int from farm_distinct_deaths'),1);

  const earlier=await manual(3,yesterday);
  await earlier();
  const pond=await report('farm1_pond2',3,yesterday);
  await conflict(()=>add(pond));
  assert.equal(await stock(),489);
  const pending=(await reports(ids.admin)).find(r=>r.report_id===pond);
  assert.equal(pending.overlap,true);
  assert.equal(pending.added,false);
  assert.equal(pending.matches.length,1);
  const existing=pending.matches[0].id;
  assert.deepEqual((await reports(ids.farm)).find(r=>r.report_id===pond).matches,[]);
  await assert.rejects(()=>decide(pond,3,existing,[existing],ids.farm),{code:'42501'});
  await conflict(()=>decide(pond,4,existing,[existing]));
  await conflict(()=>decide(pond,3,tx,[tx]));
  assert.equal((await decide(pond,3,existing,[existing])).status,'linked');
  assert.equal((await decide(pond,3,null,[existing])).status,'already_added');
  assert.equal((await add(pond)).status,'already_added');
  assert.equal(await stock(),489);

  const separate=await report('farm2_vat1',5);
  await conflict(()=>add(separate));
  const match=(await reports(ids.admin)).find(r=>r.report_id===separate).matches[0];
  await conflict(()=>decide(separate,5,match.id,[match.id]));
  await conflict(()=>decide(separate,5,null,[randomUUID()]));
  assert.equal((await decide(separate,5,null,[match.id])).status,'added');
  assert.equal((await decide(separate,5,null,[match.id])).status,'already_added');
  assert.equal(await stock(),484);
  assert.equal((await reports(ids.admin)).some(r=>r.overlap),false);
  const older=await report('farm2_vat2',2,yesterday);
  const declined=await query("farm_store_write($1,'count',$2::jsonb,null,$3)",ids.admin,
    JSON.stringify({date:today,resource:'animals',stock_id:inventory,quantity:485,unit:'animals'}),randomUUID());
  await query("farm_store_write($1,'decide_count',$2::jsonb,$3,$4)",ids.admin,
    JSON.stringify({decision:'decline',reason:'Not verified'}),declined.id,randomUUID());
  assert.equal((await reports(ids.admin)).find(r=>r.report_id===older).prior_count,false);
  const count=await query("farm_store_write($1,'count',$2::jsonb,null,$3)",ids.admin,
    JSON.stringify({date:today,resource:'animals',stock_id:inventory,quantity:484,unit:'animals'}),randomUUID());
  await query("farm_store_write($1,'decide_count',$2::jsonb,$3,$4)",ids.admin,
    JSON.stringify({decision:'approve',reason:'Verified count'}),count.id,randomUUID());
  assert.equal((await reports(ids.admin)).find(r=>r.report_id===older).prior_count,true);
  await conflict(()=>add(older));
  const late=await manual(2,yesterday);
  await conflict(()=>late([existing]));
  assert.equal(await stock(),484);
  assert.deepEqual(await query("jsonb_agg(to_jsonb(t)) from farm_inventory_transactions t where action='add'"),before);
  const correct=(id,quantity)=>query("farm_v2_write($1,'inventory_transaction','update',$2::jsonb,$3,$4,$5)",
    ids.admin,JSON.stringify({date:today,quantity}),id,"Verify reported mortality",randomUUID());
  await correct(tx,3);
  const changed=(await reports(ids.admin)).find(r=>r.report_id===first);
  assert.equal(changed.reversed,false);
  assert.equal(changed.added_quantity,3);
  assert.notEqual(changed.transaction_id,tx);
  assert.equal(changed.late_posting,false);
  assert.equal(await query("count(*)::int from operations_private.other_deaths('catfish',$1,false,null) where id=$2",today,changed.transaction_id),1);
  await correct(changed.transaction_id,0);
  assert.equal((await reports(ids.admin)).find(r=>r.report_id===first).reversed,true);
  assert.equal(await stock(),488);
  console.log('PASS mortality safeguards: both entry orders, replay, private evidence, exact match, distinct losses, changed or stale input, approved count cutoff, no duplicate deduction');
} catch (e) {
  console.error(e.message,e.code,e.where,e.stack?.slice(0,600));process.exitCode=1;
} finally { await db.close(); }
