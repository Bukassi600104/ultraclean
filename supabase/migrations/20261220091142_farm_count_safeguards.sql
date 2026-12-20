begin;
-- farm mortality review
-- All new deductions use the existing stock writer. Review links below never change a stock movement.
set local lock_timeout = '5s';

create table public.farm_distinct_deaths (
  transaction_id uuid not null references public.farm_inventory_transactions(id),
  compared_with uuid not null references public.farm_inventory_transactions(id),
  confirmed_by uuid not null references public.profiles(id),
  confirmed_at timestamptz not null default now(),
  primary key(transaction_id, compared_with),
  check (transaction_id <> compared_with)
);
alter table public.farm_distinct_deaths enable row level security;
revoke all on public.farm_distinct_deaths from public, anon, authenticated, service_role;

create function operations_private.last_animal_count(p_product text)
returns date language sql stable set search_path=public,pg_temp as $$
  select max(c.date) from farm_stock_counts c
  join farm_stock_count_decisions d on d.count_id=c.id and d.decision='approve'
  join farm_inventory i on i.id=c.asset_id
  where c.resource='animals' and i.product=p_product
$$;
revoke all on function operations_private.last_animal_count(text) from public,anon,authenticated,service_role;

-- A corrected report movement remains a report movement. Follow its replacement
-- chain, including changes of date or product, and stop at a correction to zero.
create view operations_private.active_report_mortality with (security_invoker=true) as
  with recursive links(report_id,transaction_id) as (
    select report_id,transaction_id from farm_report_deaths
    union
    select l.report_id,t.id from links l join farm_inventory_transactions t
      on t.correction_of=l.transaction_id and t.correction_role='replacement' and t.action='mortality'
  )
  select l.report_id,t.id,t.date,t.product,t.quantity,t.created_at
    from links l join farm_inventory_transactions t on t.id=l.transaction_id
    where not exists(select 1 from farm_inventory_transactions r where r.correction_of=t.id and r.correction_role='reversal');
revoke all on operations_private.active_report_mortality from public,anon,authenticated,service_role;

-- The normal report writer must check ownership before a retry returns any details.
do $patch$
declare d text:=pg_get_functiondef('public.farm_report_deaths_write(uuid,uuid,text,uuid)'::regprocedure);
  anchor text:='select * into posted from farm_report_deaths where report_id=p_report;';
begin
  if strpos(d,anchor)=0 then raise exception 'Report mortality retry contract changed';end if;
  execute replace(d,anchor,$new$if not is_admin and not exists(
    select 1 from farm_daily_reports r0 join profiles p on p.id=r0.manager_id
    where r0.id=p_report and r0.manager_id=p_actor and p.role='manager' and not p.suspended
  ) then raise exception using errcode='42501',message='Only the supervisor who wrote the report or the MD/Owner can record these deaths.';end if;
  $new$||anchor);
end $patch$;

-- Only compare across sources. Two ponds on one day may independently report losses.
create function operations_private.other_deaths(p_product text,p_date date,p_from_report boolean,p_exclude uuid)
returns setof public.farm_inventory_transactions language sql stable set search_path=public,pg_temp as $$
  select t.* from farm_inventory_transactions t
  where t.action='mortality' and t.date=p_date and t.product=p_product and t.id is distinct from p_exclude
    and not exists(select 1 from farm_inventory_transactions rev where rev.correction_of=t.id and rev.correction_role='reversal')
    and p_from_report <> exists(select 1 from operations_private.active_report_mortality d where d.id=t.id)
    and not exists(select 1 from farm_distinct_deaths r where
      (r.transaction_id=t.id and r.compared_with=p_exclude) or (r.transaction_id=p_exclude and r.compared_with=t.id))
$$;
revoke all on function operations_private.other_deaths(text,date,boolean,uuid) from public,anon,authenticated,service_role;

-- A match may be historical. Inspect its original batch instead of requiring it
-- still to be active, and never link an assigned loss to a different pond.
create function operations_private.mortality_batch_matches(p_batch uuid,p_area text,p_product text)
returns boolean language plpgsql stable set search_path=public,pg_temp as $$
begin
  if p_product<>'catfish' or p_batch is null then return true;end if;
  if to_regprocedure('operations_private.fish_area(text,text)') is null then return false;end if;
  return exists(select 1 from farm_batches b join farm_sites s on s.id=b.site_id
    where b.id=p_batch and b.kind='pond' and operations_private.fish_area(s.name,b.name)=p_area);
end $$;
revoke all on function operations_private.mortality_batch_matches(uuid,text,text) from public,anon,authenticated,service_role;

-- The normal inventory writer already serializes the product balance. Keep that lock through
-- the report link, so a second writer waking up sees the first deduction and its source.
create function operations_private.guard_mortality_sources()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  from_report boolean := nullif(current_setting('farm.report_deaths',true),'') is not null;
  seen uuid[] := nullif(current_setting('farm.reviewed_deaths',true),'')::uuid[];
  matches uuid[];
  cutoff date;
begin
  perform 1 from farm_inventory where product=new.product for update;
  cutoff := operations_private.last_animal_count(new.product);
  if new.date < cutoff then
    raise exception using errcode='P0409',message='These deaths predate an approved count. Ask the CEO to review the earlier stock record.';
  end if;
  select array_agg(t.id order by t.id) into matches
    from operations_private.other_deaths(new.product,new.date,from_report,new.id) t;
  if matches is distinct from seen then
    raise exception using errcode='P0409',message=case when from_report
      then 'A mortality entry already exists for this animal and date. Ask the CEO to check Deaths from daily reports.'
      else 'Check Deaths from daily reports for this animal and date. Only enter separate deaths here.' end;
  end if;
  if matches is not null then
    insert into farm_distinct_deaths(transaction_id,compared_with,confirmed_by)
      select new.id,comparison,new.created_by from unnest(matches) comparison;
  end if;
  return new;
end $$;
revoke all on function operations_private.guard_mortality_sources() from public,anon,authenticated,service_role;
create trigger farm_check_mortality_sources after insert on public.farm_inventory_transactions
  for each row when (new.action='mortality' and new.correction_role is null)
  execute function operations_private.guard_mortality_sources();

-- A manager may confirm a separate manual entry only against the exact list they reviewed.
-- The underlying writer still enforces access, dates, photo evidence, stock and idempotency.
create function public.farm_separate_deaths_write(p_actor uuid,p_payload jsonb,p_reviewed uuid[],p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if p_request_id is null or p_payload->>'action' is distinct from 'mortality' or coalesce(cardinality(p_reviewed),0)=0 then
    raise exception using errcode='22023',message='Check the mortality entry and the daily reports again.';
  end if;
  perform set_config('farm.reviewed_deaths',array(select unnest(p_reviewed) order by 1)::text,true);
  result:=farm_v2_write(p_actor,'inventory_transaction','create',p_payload,null,null,p_request_id);
  perform set_config('farm.reviewed_deaths','',true);
  return result;
end $$;
revoke all on function public.farm_separate_deaths_write(uuid,jsonb,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.farm_separate_deaths_write(uuid,jsonb,uuid[],uuid) to service_role;

-- A pending report with a manual entry is a CEO decision. Link an exact match without
-- deducting stock again, or explicitly post separate losses through the original writer.
create function public.farm_review_report_deaths(p_actor uuid,p_report uuid,p_product text,p_request uuid,
  p_link uuid,p_reviewed uuid[],p_expected integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  r farm_daily_reports;
  existing farm_report_deaths;
  animal text;
  area_key text;
  result jsonb;
  candidate farm_inventory_transactions;
begin
  if not exists(select 1 from profiles where id=p_actor and role='admin' and not suspended) then
    raise exception using errcode='42501',message='Only the CEO can review overlapping mortality entries.';
  end if;
  if p_request is null or p_report is null or p_expected is null or p_expected<=0 then
    raise exception using errcode='22023',message='Choose the report and review the number of deaths.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('farm-report-deaths:'||p_report::text,0));
  select * into existing from farm_report_deaths where report_id=p_report;
  if found then return to_jsonb(existing)||jsonb_build_object('status','already_added');end if;
  select * into r from farm_daily_reports where id=p_report and status='submitted'
    and sections->'template_version'='3'::jsonb for update;
  if r.id is null or r.sections#>'{observations,deaths}' is distinct from to_jsonb(p_expected) then
    raise exception using errcode='P0409',message='The report changed. Refresh and review the number of deaths.';
  end if;
  area_key:=r.sections->>'area';
  animal:=operations_private.report_area_product(area_key);
  if animal is null and area_key ~ '^poultry_[a-z]$' and p_product in ('chicken','turkey') then animal:=p_product;end if;
  if animal is null or animal is distinct from p_product then
    raise exception using errcode='22023',message='Check which animal was reported.';
  end if;
  if p_link is not null then
    perform pg_advisory_xact_lock(hashtextextended('primefield-v2-writes',0));
    perform 1 from farm_inventory where product=animal for update;
    select * into candidate from operations_private.other_deaths(animal,r.report_date,true,null) t
      where t.id=p_link and t.id=any(p_reviewed) and t.quantity=p_expected
        and operations_private.mortality_batch_matches(t.batch_id,area_key,animal);
    if not found then
      raise exception using errcode='P0409',message='This entry no longer matches. Refresh and check the mortality record.';
    end if;
    insert into farm_report_deaths(report_id,area,product,quantity,report_date,transaction_id,actor_id)
      values(r.id,area_key,animal,p_expected,r.report_date,candidate.id,p_actor) returning * into existing;
    return to_jsonb(existing)||jsonb_build_object('status','linked');
  end if;
  if coalesce(cardinality(p_reviewed),0)=0 then raise exception using errcode='22023',message='Review the existing deaths first.';end if;
  perform set_config('farm.reviewed_deaths',array(select unnest(p_reviewed) order by 1)::text,true);
  result:=farm_report_deaths_write(p_actor,p_report,animal,p_request);
  perform set_config('farm.reviewed_deaths','',true);
  return result;
end $$;
revoke all on function public.farm_review_report_deaths(uuid,uuid,text,uuid,uuid,uuid[],integer) from public,anon,authenticated;
grant execute on function public.farm_review_report_deaths(uuid,uuid,text,uuid,uuid,uuid[],integer) to service_role;

-- Keep the existing read scope. Only the CEO receives details of other people's manual entries.
alter function public.farm_report_deaths_read(uuid,date,date) rename to farm_report_deaths_before_review;
revoke all on function public.farm_report_deaths_before_review(uuid,date,date) from public,anon,authenticated,service_role;
create function public.farm_report_deaths_read(p_actor uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  original jsonb:=farm_report_deaths_before_review(p_actor,p_from,p_to);
  is_ceo boolean:=exists(select 1 from profiles where id=p_actor and role='admin' and not suspended);
begin
  return jsonb_build_object('reports',coalesce((
    select jsonb_agg(item || jsonb_build_object(
      'can_review',is_ceo,
      'prior_count',coalesce(operations_private.last_animal_count(item->>'product')>(item->>'date')::date,false),
      'prior_products',case when item->>'product' is null then
        array(select p from unnest(array['chicken','turkey']) p where operations_private.last_animal_count(p)>(item->>'date')::date)
        else array[]::text[] end,
      'overlap',jsonb_array_length(comparisons)>0,
      'matches',case when is_ceo then comparisons else '[]'::jsonb end
    ) order by ord)
    from jsonb_array_elements(original->'reports') with ordinality entries(raw_item,ord)
    left join operations_private.active_report_mortality active on active.report_id=(raw_item->>'report_id')::uuid
    cross join lateral (select case when active.id is null then raw_item
      else raw_item || jsonb_build_object('transaction_id',active.id,'added_date',active.date,
        'product',active.product,'added_quantity',active.quantity,'reversed',false,
        'late_posting',exists(select 1 from farm_stock_counts c
          join farm_stock_count_decisions d on d.count_id=c.id and d.decision='approve'
          join farm_inventory i on i.id=c.asset_id and i.product=active.product
          where c.resource='animals' and c.date>active.date and d.created_at<active.created_at))
      end as item) effective
    cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'product',t.product,'quantity',t.quantity,
        'entered',t.created_at,'reason',t.reason,'batch',s.name||' · '||b.name,
        'can_link',operations_private.mortality_batch_matches(t.batch_id,item->>'area',t.product)
        ) order by t.id),'[]'::jsonb) as comparisons
      from unnest(case when item->>'product' is null then array['chicken','turkey'] else array[item->>'product'] end) animal
      cross join lateral operations_private.other_deaths(animal,coalesce(item->>'added_date',item->>'date')::date,true,(item->>'transaction_id')::uuid) t
      left join farm_batches b on b.id=t.batch_id
      left join farm_sites s on s.id=b.site_id
      where not (item->>'reversed')::boolean
    ) checked
  ),'[]'::jsonb));
end $$;
revoke all on function public.farm_report_deaths_read(uuid,date,date) from public,anon,authenticated;
grant execute on function public.farm_report_deaths_read(uuid,date,date) to service_role;

-- farm link livestock
-- Empty until an authorised owner confirms an individual correction. No backfill.
set local lock_timeout = '5s';

-- The sale, death and inventory ledgers already accept 'ram'. Extend the named herd list to match.
do $guard$
begin
  if pg_get_constraintdef((select oid from pg_constraint where conname='farm_batches_product_check'
       and conrelid='public.farm_batches'::regclass)) is distinct from
     $check$CHECK ((product = ANY (ARRAY['catfish'::text, 'chicken'::text, 'turkey'::text, 'pig'::text, 'goat'::text, 'cattle'::text])))$check$
  then raise exception 'Unexpected batch type constraint. Review the current list before extending it'; end if;
end $guard$;
alter table public.farm_batches drop constraint farm_batches_product_check;
alter table public.farm_batches add constraint farm_batches_product_check
  check(product in ('catfish','chicken','turkey','pig','goat','ram','cattle'));

create table operations_private.farm_livestock_links (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  request_id uuid not null,
  operation text not null check (operation in ('reclassify','sale')),
  fingerprint text not null,
  removal_id uuid not null unique references public.farm_inventory_transactions(id),
  addition_id uuid not null unique references public.farm_inventory_transactions(id),
  sale_id uuid unique references public.farm_sales(id),
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique(actor_id,request_id),
  check ((operation='sale')=(sale_id is not null))
);
alter table operations_private.farm_livestock_links enable row level security;
revoke all on operations_private.farm_livestock_links from public,anon,authenticated,service_role;

-- Never present a death, automatic sale, reversed movement or arbitrary stock shortage as a sale.
create function public.farm_unmatched_sheep_removals(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not exists(select 1 from profiles where id=p_actor and role='admin' and not suspended) then
    raise exception using errcode='42501',message='Only the MD/Owner can review earlier removals';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'product',t.product,'date',t.date,
    'quantity',t.quantity,'reason',t.reason,'notes',t.notes) order by t.date desc,t.id),'[]'::jsonb)
    from farm_inventory_transactions t
    where t.product in ('goat','ram') and t.action='remove' and t.sale_id is null
      and t.correction_of is null and t.correction_role is null and t.batch_id is null and t.stock_group_id is null
      and t.quantity > 0 and t.quantity=trunc(t.quantity)
      and (t.product='ram' or concat_ws(' ',t.reason,t.notes) ~* '\m(rams?|sheep|ewes?)\M')
      and concat_ws(' ',t.reason,t.notes) ~* '\m(sold|sale)\M'
      and not exists(select 1 from farm_inventory_transactions r where r.correction_of=t.id)
      and not exists(select 1 from operations_private.farm_livestock_links l where l.removal_id=t.id));
end $$;

-- Both halves of a move, or a historical offset and the ordinary invoiced sale, commit together.
create function public.farm_link_livestock(p_actor uuid,p_operation text,p_payload jsonb,p_request uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  prior operations_private.farm_livestock_links;
  fp text := md5(jsonb_build_array(p_operation,p_payload)::text);
  d date := (now() at time zone 'Africa/Lagos')::date;
  q numeric := (p_payload->>'quantity')::numeric;
  goats numeric; sheep numeric; delta numeric := 0;
  source_product text := p_payload->>'from'; target_product text;
  why text := btrim(p_payload->>'reason');
  original jsonb; movement jsonb; result jsonb; item jsonb;
  removal uuid; addition uuid; sale uuid; customer uuid;
  price numeric; paid numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('manager-period-provisioning',0));
  if not exists(select 1 from profiles where id=p_actor and role='admin' and not suspended)
     or p_payload->>'manager_period_id' is not null then
    raise exception using errcode='42501',message='Open the whole farm as MD/Owner to make this correction';
  end if;
  if p_request is null or p_operation is null or p_operation not in ('reclassify','sale')
     or jsonb_typeof(p_payload) is distinct from 'object' or q is null or q<=0 or q<>trunc(q) or q>2147483647 then
    raise exception using errcode='22023',message='Choose a whole number of animals and a valid correction';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('primefield-v2-writes',0));
  select * into prior from operations_private.farm_livestock_links where actor_id=p_actor and request_id=p_request;
  if found then
    if prior.fingerprint<>fp then raise exception using errcode='P0409',message='That confirmation belongs to another correction'; end if;
    return prior.result;
  end if;
  select current_stock into goats from farm_inventory where product='goat' for update;
  select current_stock into sheep from farm_inventory where product='ram' for update;
  if goats is null or sheep is null then raise exception using errcode='P0409',message='Check both animal stock lines first'; end if;
  if p_operation='reclassify' then
    if source_product is null or source_product not in ('goat','ram') or nullif(why,'') is null or length(why)>500 then
      raise exception using errcode='22023',message='Choose the original animal type and enter a reason';
    end if;
    if goats is distinct from (p_payload->>'expected_goat')::numeric or sheep is distinct from (p_payload->>'expected_ram')::numeric then
      raise exception using errcode='P0409',message='Stock changed. Refresh inventory and check both counts first';
    end if;
    target_product := case source_product when 'goat' then 'ram' else 'goat' end;
    delta := case source_product when 'goat' then q else -q end;
    why := 'Animal type correction: '||source_product||' to '||target_product||'. '||why;
    movement := farm_v2_write(p_actor,'inventory_transaction','create',jsonb_build_object(
      'date',d,'product',source_product,'action','remove','quantity',q,'reason',why),null,why,md5(p_request::text||':species-out')::uuid);
    removal := (movement->>'id')::uuid;
  else
    removal := (p_payload->>'previous_removal_id')::uuid;
    select value into original from jsonb_array_elements(public.farm_unmatched_sheep_removals(p_actor)) where (value->>'id')::uuid=removal;
    if original is null then
      raise exception using errcode='P0409',message='This earlier removal is unavailable or already matched. Check sales before continuing';
    end if;
    d := (p_payload->>'date')::date;
    customer := (p_payload->>'customer_id')::uuid;
    price := (p_payload->>'unit_price')::numeric;
    paid := (p_payload->>'amount_received')::numeric;
    if d is null or d>(original->>'date')::date or customer is null or q<>(original->>'quantity')::numeric
       or p_payload->>'product' is distinct from 'ram' or p_payload->>'pricing_basis' is distinct from 'per_head'
       or p_payload->'previous_sale_confirmed' is distinct from 'true'::jsonb
       or p_payload->>'batch_id' is not null or p_payload->>'stock_group_id' is not null or p_payload->>'classification' is not null
       or price is null or price<=0 or scale(price)>2 or paid is null or paid<0 or paid>q*price or scale(paid)>2
       or (p_payload->>'credit')::boolean is distinct from (paid<q*price)
       or (paid>0 and (p_payload->>'cash_receiver' is null or p_payload->>'payment_date' is null)) then
      raise exception using errcode='22023',message='Check the earlier removal, actual sale date, customer, price and amount received';
    end if;
    if exists(select 1 from farm_sales s left join farm_invoices i on i.sale_id=s.id
              where s.product in ('goat','ram') and s.date=d and s.voided_at is null and s.quantity=q
                and (s.total_amount=q*price or i.customer_id=customer))
       or (paid>0 and exists(select 1 from farm_customer_receipts r where r.customer_id=customer and r.voided_at is null
                 and r.date=(p_payload->>'payment_date')::date and r.amount=paid)) then
      raise exception using errcode='P0409',message='A similar sale or payment already exists. Check the customer history first';
    end if;
    target_product := 'ram';
    why := 'Offset earlier stock removal '||removal::text||' for one linked sheep sale';
  end if;
  movement := farm_v2_write(p_actor,'inventory_transaction','create',jsonb_build_object(
    'date',d,'product',target_product,'action','add','quantity',q,'reason',why),null,why,md5(p_request::text||':species-in')::uuid);
  addition := (movement->>'id')::uuid;
  if p_operation='sale' then
    item := p_payload-'previous_removal_id'-'previous_sale_confirmed';
    result := farm_credit_write(p_actor,'invoice_batch',jsonb_build_object('rows',jsonb_build_array(item)),null,p_request);
    sale := (result#>>'{rows,0,id}')::uuid;
    if not exists(select 1 from farm_sales s join farm_invoices i on i.sale_id=s.id
      where s.id=sale and s.product='ram' and s.quantity=q and s.total_amount=q*price and i.customer_id=customer) then
      raise exception using errcode='P0409',message='The linked invoice could not be verified. Nothing was saved';
    end if;
  else
    result := jsonb_build_object('id',p_request,'goat',goats-delta,'ram',sheep+delta);
  end if;
  if (select current_stock from farm_inventory where product='goat') is distinct from goats-delta
    or (select current_stock from farm_inventory where product='ram') is distinct from sheep+delta then
    raise exception using errcode='P0409',message='Counts did not balance. No changes were saved';
  end if;
  insert into operations_private.farm_livestock_links(actor_id,request_id,operation,fingerprint,removal_id,addition_id,sale_id,result)
    values(p_actor,p_request,p_operation,fp,removal,addition,sale,result);
  return result;
end $$;

-- A one-sided stock correction would unbalance a pair or deduct a matched animal again.
create function operations_private.guard_livestock_pair() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists(select 1 from operations_private.farm_livestock_links
      where removal_id=new.correction_of or addition_id=new.correction_of or sale_id=new.sale_id) then
    raise exception using errcode='P0409',message='This stock movement is linked. Correct the animal type as a pair or review its linked sale';
  end if;
  return new;
end $$;
create trigger farm_guard_livestock_pair before insert on public.farm_inventory_transactions
  for each row when (new.correction_of is not null) execute function operations_private.guard_livestock_pair();

revoke all on function public.farm_unmatched_sheep_removals(uuid),public.farm_link_livestock(uuid,text,jsonb,uuid),operations_private.guard_livestock_pair() from public,anon,authenticated,service_role;
grant execute on function public.farm_unmatched_sheep_removals(uuid),public.farm_link_livestock(uuid,text,jsonb,uuid) to service_role;

-- farm fish cycles
-- A pond is a named catfish batch. Existing stock, observations, sales and mortality
-- are never imported or edited here. A cycle starts only with an actual movement.
set local lock_timeout='5s';
set local statement_timeout='60s';

create function operations_private.fish_area(p_site text,p_name text) returns text
language sql immutable strict set search_path=public,pg_temp as $$
 select case
   when lower(trim(p_site))='farm 1' and lower(trim(p_name)) ~ '^pond [1-4]$'
    then 'farm1_pond'||right(trim(p_name),1)
   when lower(trim(p_site))='farm 2' and lower(trim(p_name)) ~ '^(tarpaulin )?vat [1-3]$'
    then 'farm2_vat'||right(trim(p_name),1)
 end
$$;

-- Net corrections before finding zero balances. A voided sale and its reversal
-- must not make a pond appear to have emptied and been restocked.
create function operations_private.fish_batch_cycles(p_batch uuid,p_date date)
returns table (seq bigint,started date,ended date,opening numeric,added numeric,
               deaths numeric,sold numeric,removed numeric,remaining numeric,needs_check boolean)
language sql stable set search_path=public,pg_temp as $$
 with effective as (
  select m.date,m.created_at,m.id,m.quantity,t.action,
    sum(m.quantity) over (order by m.date,m.created_at,m.id rows unbounded preceding) as running
  from farm_batch_movements m
  left join farm_inventory_transactions t on t.id=m.transaction_id
  where m.batch_id=p_batch and m.date<=p_date
   and t.correction_role is distinct from 'reversal'
   and not exists(select 1 from farm_inventory_transactions r
     where r.correction_of=t.id and r.correction_role='reversal')
 ), numbered as (
  select e.*,
    count(*) filter(where running=quantity) over(order by date,created_at,id rows unbounded preceding) as cycle
  from effective e
 )
 select cycle,min(date),case when sum(quantity)=0 then max(date) end,
   coalesce(sum(quantity) filter(where running=quantity and quantity>0),0),
   coalesce(sum(quantity) filter(where running<>quantity and quantity>0),0),
   -coalesce(sum(quantity) filter(where quantity<0 and action='mortality'),0),
   -coalesce(sum(quantity) filter(where quantity<0 and action='sale'),0),
   -coalesce(sum(quantity) filter(where quantity<0 and coalesce(action,'') not in ('sale','mortality')),0),
   sum(quantity),bool_or(running<0)
 from numbered group by cycle
$$;

create function operations_private.fish_cycles(p_actor uuid,p_period uuid,p_date date) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare c jsonb:=manager_context(p_actor,'farm',p_period);
  since date:=case when c->>'mode'='personal' then (c->>'startsOn')::date end;
  units jsonb; unallocated numeric;
begin
 select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'site',s.name,'name',b.name,
    'area',case when b.kind='pond' then operations_private.fish_area(s.name,b.name) end,
    'cycles',(
      select coalesce(jsonb_agg(jsonb_build_object(
       'start',case when visible then started end,'end',ended,
       'opening',case when visible then opening end,'added',case when visible then added end,
       'deaths',case when visible then deaths end,'sold',case when visible then sold end,
       'removed',case when visible then removed end,'remaining',remaining,
       'check',needs_check or (b.archived_at is not null and remaining<>0)
      ) order by seq desc),'[]'::jsonb)
      from operations_private.fish_batch_cycles(b.id,p_date) x
      cross join lateral (select since is null or x.started>=since as visible) v
      where x.ended is null or since is null or x.started>=since
    )
  ) order by s.name,b.name,b.id),'[]'::jsonb) into units
 from farm_batches b join farm_sites s on s.id=b.site_id
 where b.product='catfish' and operations_private.record_visible(p_actor,'farm_batches',to_jsonb(b),(c->>'periodId')::uuid);
 -- Unallocated stock is a whole-farm balance. Never infer it from a filtered view.
 if c->>'mode'='admin_all' and p_date=(now() at time zone 'Africa/Lagos')::date then
  select i.current_stock - coalesce((select sum(m.quantity) from farm_batch_movements m
   join farm_batches b on b.id=m.batch_id where b.product=i.product),0)
  into unallocated from farm_inventory i where i.product='catfish';
 end if;
 return jsonb_build_object('units',units,'unallocated',unallocated);
end $$;

-- Only a unique current pond can take deaths from a named Daily Report. If no
-- named fish batch has ever been set up, keep the original unallocated workflow.
create function operations_private.fish_report_batch(p_area text,p_date date) returns uuid
language plpgsql stable set search_path=public,pg_temp as $$
declare ids uuid[]; current_cycle record; today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if not exists(select 1 from farm_batches where product='catfish') then return null; end if;
 if p_area is null or p_area !~ '^(farm1_pond[1-4]|farm2_vat[1-3])$' then
  raise exception using errcode='23514',message='Choose the correct fish pond or vat before recording deaths.';
 end if;
 select array_agg(b.id) into ids
 from farm_batches b join farm_sites s on s.id=b.site_id
 where b.product='catfish' and b.kind='pond' and b.archived_at is null
   and operations_private.fish_area(s.name,b.name)=p_area;
 if cardinality(ids) is distinct from 1 then
  raise exception using errcode='23514',message='Check the farm and pond or vat in Sites and batches. Exactly one active catfish group must match the report.';
 end if;
 select x.*,lag(x.ended) over (order by x.seq) as previous_end into current_cycle
 from operations_private.fish_batch_cycles(ids[1],today) x order by x.seq desc limit 1;
 if p_date is null or p_date>today or current_cycle.started is null or current_cycle.needs_check
    or current_cycle.remaining<=0 or p_date<current_cycle.started or p_date<=current_cycle.previous_end then
  raise exception using errcode='23514',message='This report does not clearly belong to the current pond or vat cycle. Check the stocking date and balance before recording deaths.';
 end if;
 return ids[1];
end $$;

-- A new deduction must be supported by the selected group on the date it happened.
-- Keep corrections in the existing audited writer. Do not consume a later restock.
create function operations_private.fish_movement_guard() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare active_cycle record;
begin
 if not exists(select 1 from farm_batches where id=new.batch_id and product='catfish') or
    exists(select 1 from farm_inventory_transactions where id=new.transaction_id and correction_role is not null)
 then return new; end if;
 select x.*,lag(x.ended) over (order by x.seq) as previous_end into active_cycle
 from operations_private.fish_batch_cycles(new.batch_id,'infinity'::date) x order by x.seq desc limit 1;
 if new.quantity>0 then
  if new.date<coalesce(active_cycle.ended,active_cycle.previous_end) then
   raise exception using errcode='23514',message='This date falls in an earlier pond or vat cycle. Check the stocking date.';
  end if;
  return new;
 end if;
 if active_cycle.started is null or active_cycle.remaining<=0 or active_cycle.needs_check
    or new.date<active_cycle.started
    -- At the end of the transaction day and before each later movement, the
    -- balance must still cover this deduction. A later delivery is not by
    -- itself a reason to reject a sale from existing stock.
    or exists(
      select 1 from (
       select active_cycle.remaining - sum(m.quantity) over(
          order by m.date desc,m.created_at desc,m.id desc rows unbounded preceding
       ) as before_movement
       from farm_batch_movements m
       left join farm_inventory_transactions t on t.id=m.transaction_id
       where m.batch_id=new.batch_id and m.date>new.date
         and t.correction_role is distinct from 'reversal'
         and not exists(select 1 from farm_inventory_transactions r where r.correction_of=t.id and r.correction_role='reversal')
      ) later where later.before_movement + new.quantity < 0
    )
 then
  raise exception using errcode='23514',message='Check the date and stock in this pond or vat. A deduction cannot use fish from a later stocking.';
 end if;
 return new;
end $$;
create trigger fish_movement_guard before insert on farm_batch_movements
 for each row execute function operations_private.fish_movement_guard();

-- Reuse both portals' scoped store read and the single idempotent report writer.
do $patch$
declare d text; anchor text;
begin
 d:=pg_get_functiondef('public.farm_store_read(uuid,uuid,date)'::regprocedure);
 anchor:=$old$'area_observations',operations_private.area_observations($old$;
 if strpos(d,anchor)=0 then raise exception 'Farm store read contract changed'; end if;
 execute replace(d,anchor,$new$'fish_cycles',operations_private.fish_cycles(p_actor,(c->>'periodId')::uuid,p_date),
  $new$||anchor);
 d:=pg_get_functiondef('public.farm_report_deaths_write(uuid,uuid,text,uuid)'::regprocedure);
 anchor:=$old$perform set_config('farm.report_deaths',r.id::text,true);$old$;
 if strpos(d,anchor)=0 then raise exception 'Daily report mortality locking changed'; end if;
 d:=replace(d,anchor,$new$if v_product='catfish' then
   perform pg_advisory_xact_lock(hashtextextended('manager-period-provisioning',0));
   perform pg_advisory_xact_lock(hashtextextended('primefield-v2-writes',0));
  end if;
  $new$||anchor);
 anchor:=$old$jsonb_build_object('date',r.report_date,'product',v_product,'action','mortality',$old$;
 if strpos(d,anchor)=0 then raise exception 'Daily report mortality write contract changed'; end if;
 execute replace(d,anchor,$new$case when v_product='catfish' then
    jsonb_strip_nulls(jsonb_build_object('batch_id',operations_private.fish_report_batch(v_area,r.report_date)))
   else '{}'::jsonb end || $new$||anchor);
end $patch$;

revoke all on function operations_private.fish_area(text,text),
 operations_private.fish_batch_cycles(uuid,date),operations_private.fish_cycles(uuid,uuid,date),
 operations_private.fish_report_batch(text,date),operations_private.fish_movement_guard()
 from public,anon,authenticated,service_role;

-- farm count safeguards
-- Preserve successful receipts. New approvals must match a current single-area observation.
set local lock_timeout='5s';
do $patch$
declare d text:=pg_get_functiondef('public.farm_accept_daily_count(uuid,jsonb,uuid)'::regprocedure);
 anchor text:=$old$select coalesce(sum(case when action='add' then quantity else -quantity end),0) into after_count$old$;
begin
 if strpos(d,anchor)=0 then raise exception 'Count acceptance contract changed'; end if;
 execute replace(d,anchor,$new$
 if s.product not in ('goat','ram','cattle') then
   raise exception using errcode='P0409',message='An area report cannot replace the whole stock. Record a full physical count.';
 end if;
 declare current_report farm_daily_reports;
 begin
   select * into current_report from farm_daily_reports r
   where r.status='submitted' and r.report_date<=today and r.sections->'template_version'='3'::jsonb
     and r.sections->>'area'=case s.product when 'goat' then 'goats' else s.product end
     and r.sections->'observations'?'animal_count'
   order by r.report_date desc,r.created_at desc,r.id limit 1 for share;
   if current_report.report_date is distinct from count_date or
      current_report.sections#>'{observations,animal_count}' is distinct from to_jsonb(counted) or
      exists(select 1 from farm_stock_counts c left join farm_stock_count_decisions d on d.count_id=c.id
        where c.asset_id=s.id and c.resource='animals' and d.decision is distinct from 'decline'
        and (c.date>=count_date or d.id is null)) or
      exists(select 1 from farm_inventory_transactions t where t.product=s.product and t.date<=count_date
        and t.created_at>coalesce(current_report.submitted_at,current_report.created_at)) then
     raise exception using errcode='P0409',message='The count or stock has changed. Review physical counts before making a correction.';
   end if;
   if s.product in ('goat','ram') and counted<>s.current_stock and exists(
     select 1 from farm_inventory other
     join lateral (
       select r.report_date,r.sections#>'{observations,animal_count}' as qty from farm_daily_reports r
       where r.status='submitted' and r.report_date<=today and r.sections->'template_version'='3'::jsonb
        and r.sections->>'area'=case other.product when 'goat' then 'goats' else 'ram' end
        and r.sections->'observations'?'animal_count'
       order by r.report_date desc,r.created_at desc,r.id limit 1
     ) partner on partner.report_date=count_date
     where other.product=case s.product when 'goat' then 'ram' else 'goat' end
       and partner.qty=to_jsonb(other.current_stock+s.current_stock-counted)
   ) then
     raise exception using errcode='P0409',message='The goat and sheep total matches. Review both animal types together in Inventory.';
   end if;
 end;
 $new$||anchor);
end $patch$;

-- Stale inventory requests remain readable and can be declined. A fresh count is
-- required instead of applying an old target after an approved stocktake.
create function operations_private.guard_old_stock_request() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if exists(select 1 from farm_stock_counts c join farm_stock_count_decisions d on d.count_id=c.id
    where c.resource='animals' and c.asset_id=old.record_id and d.decision='approve' and d.created_at>old.requested_at)
 then raise exception using errcode='P0409',message='A physical count was approved after this request. Review that count and record a fresh correction if needed.';
 end if;
 return new;
end $$;
revoke all on function operations_private.guard_old_stock_request() from public,anon,authenticated,service_role;
create trigger guard_old_stock_request before update of status on public.farm_correction_requests
 for each row when (old.record_type='inventory' and old.status='pending' and new.status='applied')
 execute function operations_private.guard_old_stock_request();
commit;
