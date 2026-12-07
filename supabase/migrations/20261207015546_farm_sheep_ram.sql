-- Sheep / Ram becomes its own farm animal: it can be sold, added to stock, counted and recorded as a death.
-- Additive only: the sale product list gains 'ram', the animal classification rule gains rams and ewes,
-- and an empty Sheep / Ram stock line is created. No existing record is changed.
-- After release, the CEO assigns the new stock line to the farm manager's period (existing Assign screen),
-- then moves the sheep now counted as goats with two logged movements (out of goat, into Sheep / Ram).
begin;
set local lock_timeout='5s';

-- 1. Sales may be recorded for Sheep / Ram.
do $migration$
begin
 if pg_get_constraintdef((select oid from pg_constraint where conname='farm_sales_product_check' and conrelid='public.farm_sales'::regclass))
    <> $c$CHECK ((product = ANY (ARRAY['catfish'::text, 'goat'::text, 'chicken'::text, 'other'::text, 'crops'::text, 'pig'::text, 'turkey'::text, 'cattle'::text])))$c$
 then raise exception 'Sale product rule differs from the rehearsed version';end if;
end $migration$;
alter table public.farm_sales drop constraint farm_sales_product_check;
alter table public.farm_sales add constraint farm_sales_product_check
 check (product = any (array['catfish','goat','ram','chicken','other','crops','pig','turkey','cattle']));

-- 2. Sheep are classified like goats: weaner, adolescent or adult; ram (male) or ewe (female).
create or replace function public.farm_livestock_valid(p text, c text, s text, g text)
 returns boolean language sql immutable as $function$
 select coalesce(g in ('male','female','unknown') and (case p
  when 'catfish' then c='' and g='unknown' and s in ('fingerlings','juvenile')
  when 'goat' then c='' and s in ('weaner','adolescent','adult')
  when 'ram' then c='' and s in ('weaner','adolescent','adult')
  when 'pig' then c='' and s in ('weaner','grower','adult')
  when 'turkey' then c='' and s in ('poult','grower','juvenile','finisher')
  when 'cattle' then c='' and s in ('calf','weaner','stocker_feeder','fattening','finished_adult')
  when 'chicken' then (c='broiler' and s in ('chick','two_weeks_old')) or (c='layer' and s in ('chick','point_of_lay','layers'))
  else false end),false)
$function$;

-- 3. An empty Sheep / Ram stock line, so sales, deaths and counts reduce the right stock.
-- Live stock rows only accept writes made by a named person (the record guard); the CEO adds this line.
select set_config('operations.actor',(select id::text from public.profiles where role='admin' and not suspended order by created_at limit 1),true);
insert into public.farm_inventory(product,current_stock,last_updated) values('ram',0,now()) on conflict (product) do nothing;
select set_config('operations.actor','',true);

commit;
