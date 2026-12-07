-- Phase 5: deaths written in daily reports reach the mortality record, and Bimbo can accept a daily report
-- head count as the stock record. Both post through the existing logged paths (a mortality movement,
-- a physical count plus Bimbo's approval). Nothing earlier is changed.
begin;
set local lock_timeout='5s';

-- A death taken from a submitted daily report is supported by that report, so it needs no separate photo.
-- Only farm_report_deaths_write sets this flag, inside its own transaction.
do $migration$
declare f record;d text;needle text:=$n$p_payload->>'action'='mortality' and (jsonb_typeof(p_payload->'evidence_ids') is distinct from 'array'$n$;found_one boolean:=false;
begin
 for f in select p.oid::regprocedure as sig from pg_proc p where p.prosrc like '%Add a photo before sending a new mortality record%' loop
  d:=replace(pg_get_functiondef(f.sig),chr(13),'');
  if strpos(d,needle)=0 then raise exception 'Mortality photo rule differs from the rehearsed version';end if;
  execute replace(d,needle,$r$p_payload->>'action'='mortality' and coalesce(current_setting('farm.report_deaths',true),'')='' and (jsonb_typeof(p_payload->'evidence_ids') is distinct from 'array'$r$);
  found_one:=true;
 end loop;
 if not found_one then raise exception 'Mortality photo rule not found';end if;
end $migration$;

-- One mortality movement per daily report, so a death is never counted twice.
create table public.farm_report_deaths(
 report_id uuid primary key references public.farm_daily_reports(id),
 area text not null,
 product text not null check(product in ('catfish','chicken','turkey','goat','ram','pig','cattle')),
 quantity integer not null check(quantity>0),
 report_date date not null,
 transaction_id uuid not null references public.farm_inventory_transactions(id),
 actor_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
alter table public.farm_report_deaths enable row level security;
revoke all on public.farm_report_deaths from public,anon,authenticated;
grant select on public.farm_report_deaths to service_role;
create policy farm_report_deaths_service_read on public.farm_report_deaths for select to service_role using(true);

-- Which stock a report area belongs to. Poultry pens hold chickens or turkeys, so a person chooses.
create function operations_private.report_area_product(p_area text) returns text
language sql immutable set search_path=pg_temp as $$
 select case when p_area ~ '^(farm1_pond|farm2_vat)[0-9]+$' then 'catfish'
  when p_area ~ '^piggery_[0-9]+$' then 'pig'
  when p_area='goats' then 'goat' when p_area='ram' then 'ram' when p_area='cattle' then 'cattle' end
$$;
revoke all on function operations_private.report_area_product(text) from public,anon,authenticated,service_role;

create function public.farm_report_deaths_write(p_actor uuid,p_report uuid,p_product text,p_request uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r farm_daily_reports;posted farm_report_deaths;is_admin boolean;v_area text;v_product text;v_deaths numeric;movement jsonb;tx uuid;
begin
 if p_request is null or p_report is null then raise exception using errcode='22023',message='Choose the daily report';end if;
 is_admin:=exists(select 1 from profiles where id=p_actor and role='admin' and not suspended);
 perform pg_advisory_xact_lock(hashtextextended('farm-report-deaths:'||p_report::text,0));
 select * into posted from farm_report_deaths where report_id=p_report;
 if found then return to_jsonb(posted)||jsonb_build_object('status','already_added');end if;
 select * into r from farm_daily_reports where id=p_report;
 if r.id is null or r.status<>'submitted' or r.sections->'template_version' is distinct from '3'::jsonb then
  raise exception using errcode='P0002',message='Daily report not found';end if;
 if not is_admin and r.manager_id is distinct from p_actor then
  raise exception using errcode='42501',message='Only the manager who wrote this report, or the CEO, can add its deaths';end if;
 v_area:=r.sections->>'area';
 v_deaths:=case when jsonb_typeof(r.sections->'observations'->'deaths')='number' then (r.sections->'observations'->>'deaths')::numeric end;
 if v_deaths is null or v_deaths<=0 or v_deaths<>trunc(v_deaths) then raise exception using errcode='23514',message='This report has no deaths to add';end if;
 v_product:=operations_private.report_area_product(v_area);
 if v_product is null then
  if v_area ~ '^poultry_[a-z]$' and p_product in ('chicken','turkey') then v_product:=p_product;
  else raise exception using errcode='22023',message='Choose chickens or turkeys for this pen';end if;
 elsif p_product is not null and p_product<>v_product then raise exception using errcode='22023',message='This report belongs to '||v_product;end if;
 perform set_config('farm.report_deaths',r.id::text,true);
 movement:=farm_v2_write(p_actor,'inventory_transaction','create',
  jsonb_build_object('date',r.report_date,'product',v_product,'action','mortality','quantity',v_deaths,'notes','From daily report ('||v_area||')'),
  null,null,md5(p_request::text||':report-deaths')::uuid);
 perform set_config('farm.report_deaths','',true);
 tx:=coalesce((movement->>'id')::uuid,(movement->'record'->>'id')::uuid,(movement->'data'->>'id')::uuid);
 if tx is null then
  select id into tx from farm_inventory_transactions where action='mortality' and product=v_product and date=r.report_date and quantity=v_deaths and created_by=p_actor order by created_at desc limit 1;
 end if;
 insert into farm_report_deaths(report_id,area,product,quantity,report_date,transaction_id,actor_id)
 values(r.id,v_area,v_product,v_deaths::integer,r.report_date,tx,p_actor) returning * into posted;
 return to_jsonb(posted)||jsonb_build_object('status','added');
end $$;
revoke all on function public.farm_report_deaths_write(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.farm_report_deaths_write(uuid,uuid,text,uuid) to service_role;

-- Deaths written in daily reports, with whether each is in the mortality record yet.
create function public.farm_report_deaths_read(p_actor uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare is_admin boolean;
begin
 is_admin:=exists(select 1 from profiles where id=p_actor and role='admin' and not suspended);
 if not is_admin and not exists(select 1 from profiles where id=p_actor and role in ('manager','farm_vet','farm_accountant') and not suspended) then
  raise exception using errcode='42501',message='Farm access required';end if;
 return jsonb_build_object('reports',coalesce((select jsonb_agg(jsonb_build_object(
   'report_id',r.id,'date',r.report_date,'area',r.sections->>'area','deaths',(r.sections->'observations'->>'deaths')::numeric,
   'product',coalesce(d.product,operations_private.report_area_product(r.sections->>'area')),'manager',p.name,
   'can_add',is_admin or r.manager_id=p_actor,
   'added',d.report_id is not null,'added_quantity',d.quantity,'transaction_id',d.transaction_id,
   'reversed',d.transaction_id is not null and exists(select 1 from farm_inventory_transactions u where u.correction_of=d.transaction_id and u.correction_role='reversal'))
  order by r.report_date desc,r.created_at desc,r.id)
  from farm_daily_reports r left join farm_report_deaths d on d.report_id=r.id left join profiles p on p.id=r.manager_id
  where r.status='submitted' and r.sections->'template_version'='3'::jsonb
   and jsonb_typeof(r.sections->'observations'->'deaths')='number' and (r.sections->'observations'->>'deaths')::numeric>0
   and (p_from is null or r.report_date>=p_from) and (p_to is null or r.report_date<=p_to)
   and (is_admin or r.manager_id=p_actor)),'[]'::jsonb));
end $$;
revoke all on function public.farm_report_deaths_read(uuid,date,date) from public,anon,authenticated;
grant execute on function public.farm_report_deaths_read(uuid,date,date) to service_role;

-- Bimbo accepts a daily report head count. It is recorded as a physical count on the count date's terms
-- (anything recorded after that date is allowed for) and approved in the same step, through the existing
-- count approval, so the change is logged against the stock record.
-- A retried "Accept this count" returns the first answer instead of counting again.
create table public.farm_accept_count_receipts(
 actor_id uuid not null references public.profiles(id),request_id uuid not null,fingerprint text not null,result jsonb not null,
 created_at timestamptz not null default now(),primary key(actor_id,request_id));
alter table public.farm_accept_count_receipts enable row level security;
revoke all on public.farm_accept_count_receipts from public,anon,authenticated;
grant select on public.farm_accept_count_receipts to service_role;
create policy farm_accept_count_receipts_service_read on public.farm_accept_count_receipts for select to service_role using(true);

create function public.farm_accept_daily_count(p_actor uuid,p_payload jsonb,p_request uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s farm_inventory;receipt farm_accept_count_receipts;fp text;result jsonb;count_date date;counted numeric;after_count numeric;target numeric;today date;observed jsonb;decided jsonb;note text;
begin
 if not exists(select 1 from profiles where id=p_actor and role='admin' and not suspended) then
  raise exception using errcode='42501',message='Only the CEO can accept a count';end if;
 if p_request is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception using errcode='22023',message='Count details required';end if;
 fp:=md5(p_payload::text);
 perform pg_advisory_xact_lock(hashtextextended('primefield-v2-writes',0));
 select * into receipt from farm_accept_count_receipts where actor_id=p_actor and request_id=p_request;
 if found then
  if receipt.fingerprint<>fp then raise exception using errcode='23514',message='This retry belongs to another count';end if;
  return receipt.result;
 end if;
 today:=(now() at time zone 'Africa/Lagos')::date;
 count_date:=(p_payload->>'count_date')::date;counted:=(p_payload->>'quantity')::numeric;
 if count_date is null or count_date>today then raise exception using errcode='22023',message='Choose the date of the count';end if;
 if counted is null or counted<0 or counted<>trunc(counted) then raise exception using errcode='22023',message='Enter a whole count';end if;
 select * into s from farm_inventory where id=(p_payload->>'stock_id')::uuid;
 if s.id is null then raise exception using errcode='P0002',message='Stock not found';end if;
 select coalesce(sum(case when action='add' then quantity else -quantity end),0) into after_count
 from farm_inventory_transactions t where t.product=s.product and t.date>count_date
  -- leave out the stock corrections made by earlier approved counts; they are not farm movements
  and not exists(select 1 from farm_stock_count_decisions d where d.adjustment_resource='farm_inventory' and d.created_at=t.created_at);
 target:=counted+after_count;
 if target<0 then raise exception using errcode='23514',message='More was recorded after this count than it holds. Ask for a fresh count';end if;
 note:=coalesce(nullif(trim(p_payload->>'note'),''),'Daily report count of '||counted||' on '||count_date)
  ||case when after_count<>0 then ' (allowing '||after_count||' recorded after that date)' else '' end;
 observed:=farm_store_write(p_actor,'count',jsonb_build_object('date',today,'resource','animals','stock_id',s.id,'quantity',target,'unit','animals','notes',note),
  null,md5(p_request::text||':accept-count')::uuid);
 decided:=farm_store_write(p_actor,'decide_count',jsonb_build_object('decision','approve','reason','Accepted daily report count. '||note),
  (observed->>'id')::uuid,md5(p_request::text||':accept-decision')::uuid);
 result:=jsonb_build_object('status','accepted','product',s.product,'quantity',target,'count_id',observed->>'id');
 insert into farm_accept_count_receipts(actor_id,request_id,fingerprint,result) values(p_actor,p_request,fp,result);
 return result;
end $$;
revoke all on function public.farm_accept_daily_count(uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.farm_accept_daily_count(uuid,jsonb,uuid) to service_role;

commit;
