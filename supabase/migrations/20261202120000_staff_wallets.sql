-- Farm wallets: one wallet per farm manager and for the Procurement Manager, on the existing cash ledger.
-- Farm only: property and content staff have no wallet.
-- Additive only. No existing record, balance, account or posting is changed or moved.
-- Wallets start fresh (opening cash is declared by the holder; older balances stay as history).
-- Adds the Procurement Manager role. Rollback: keep the tables and events (append-only history).
begin;

-- 1. Procurement Manager role (same additive pattern as the support roles).
do $$ declare c record;found_role boolean:=false;begin
 for c in select conname,pg_get_expr(conbin,conrelid) expression from pg_constraint where conrelid='profiles'::regclass and contype='c' and conkey=array[(select attnum from pg_attribute where attrelid='profiles'::regclass and attname='role')] loop
  found_role:=true;execute format('alter table profiles drop constraint %I',c.conname);execute format('alter table profiles add constraint %I check((%s) or role=''procurement_manager'')',c.conname,c.expression);
 end loop;
 if not found_role then raise exception 'Expected profile role constraint missing; inspect before release';end if;
end $$;

-- 2. A wallet is a holder on the existing cash ledger.
do $$ declare c record;found_holder boolean:=false;begin
 for c in select conname,pg_get_expr(conbin,conrelid) expression from pg_constraint where conrelid='operations_cash_accounts'::regclass and contype='c' and pg_get_expr(conbin,conrelid) like '%holder_type%custodian%' and pg_get_expr(conbin,conrelid) not like '%period_id%' loop
  found_holder:=true;execute format('alter table operations_cash_accounts drop constraint %I',c.conname);execute format('alter table operations_cash_accounts add constraint %I check((%s) or holder_type=''wallet'')',c.conname,c.expression);
 end loop;
 if not found_holder then raise exception 'Expected cash holder constraint missing; inspect before release';end if;
end $$;

create table public.staff_wallets(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references profiles(id),
 business text not null check(business='farm'),currency text not null check(currency~'^[A-Z]{3}$'),
 account_id uuid not null unique references operations_cash_accounts(id),
 onboarded_at timestamptz,opening_amount numeric check(opening_amount is null or (opening_amount>=0 and scale(opening_amount)<=2)),
 created_by uuid not null references profiles(id),created_at timestamptz not null default now(),
 unique(owner_id,business,currency)
);
create table public.staff_wallet_spends(
 id uuid primary key default gen_random_uuid(),wallet_id uuid not null references staff_wallets(id),
 spend_date date not null,amount numeric not null check(amount>0 and amount<=9999999999999999.99 and scale(amount)<=2),
 what_for text not null check(length(trim(what_for)) between 1 and 300),paid_to text check(paid_to is null or length(paid_to)<=200),
 notes text check(notes is null or length(notes)<=2000),created_by uuid not null references profiles(id),created_at timestamptz not null default now()
);
create table public.staff_wallet_requests(
 id uuid primary key default gen_random_uuid(),wallet_id uuid not null references staff_wallets(id),
 amount numeric not null check(amount>0 and amount<=9999999999999999.99 and scale(amount)<=2),note text check(note is null or length(note)<=2000),
 status text not null default 'open' check(status in ('open','sent','declined','cancelled')),
 created_by uuid not null references profiles(id),created_at timestamptz not null default now(),
 decided_by uuid references profiles(id),decided_at timestamptz,decision_note text check(decision_note is null or length(decision_note)<=2000),
 event_id uuid references operations_cash_events(id)
);
create index staff_wallet_requests_open on staff_wallet_requests(status,created_at);
create index staff_wallet_spends_wallet on staff_wallet_spends(wallet_id,spend_date);
create trigger staff_wallet_spends_immutable before update or delete on staff_wallet_spends for each row execute function farm_activity_immutable();
do $$ declare t text;begin
 foreach t in array array['staff_wallets','staff_wallet_spends','staff_wallet_requests'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
  execute format('grant select on public.%I to service_role',t);
 end loop;
end $$;

create function operations_private.wallet_owner_business(p_role text) returns text language sql immutable as $$
 select case when p_role in ('manager','procurement_manager') then 'farm' end
$$;

-- Finds or opens a wallet. Its ledger account is the 'wallet' holder for the owner.
create function operations_private.wallet_open(p_actor uuid,p_owner uuid,p_business text,p_currency text) returns staff_wallets
language plpgsql security definer set search_path=public,pg_temp as $$
declare w staff_wallets;person profiles;account uuid;
begin
 select * into w from staff_wallets where owner_id=p_owner and business=p_business and currency=p_currency;
 if found then return w;end if;
 select * into person from profiles where id=p_owner and not suspended;
 if person.id is null or operations_private.wallet_owner_business(person.role) is distinct from p_business then raise exception using errcode='42501',message='Choose an active staff member of this business';end if;
 if p_currency!~'^[A-Z]{3}$' or (p_business='farm' and p_currency<>'NGN') then raise exception using errcode='22023',message='Choose the business currency';end if;
 insert into operations_cash_accounts(business,currency,bucket,holder_type,holder_ref,name,created_by)
  values(p_business,p_currency,'owner','wallet',p_owner::text,coalesce(person.name,'Staff')||' wallet',p_actor) on conflict do nothing;
 select id into account from operations_cash_accounts where business=p_business and currency=p_currency and bucket='owner' and holder_type='wallet' and holder_ref=p_owner::text;
 insert into staff_wallets(owner_id,business,currency,account_id,created_by) values(p_owner,p_business,p_currency,account,p_actor) on conflict do nothing;
 select * into w from staff_wallets where owner_id=p_owner and business=p_business and currency=p_currency;
 return w;
end $$;

-- The wallet that pays a staff member's own new expense, when they have set one up.
create function operations_private.staff_wallet_payer(p_actor uuid,p_business text,p_kind text,p_operation text,p_payload jsonb) returns uuid
language sql stable security definer set search_path=public,pg_temp as $$
 select w.account_id from staff_wallets w join profiles p on p.id=w.owner_id
 where p_operation='create' and p_kind in ('expense','feed') and jsonb_typeof(p_payload)='object'
  and not (p_payload ?| array['cash_payer_account_id','cash_payer_review'])
  and w.owner_id=p_actor and p.role<>'admin' and w.business=p_business and w.onboarded_at is not null
  and w.currency=case when p_business='farm' then 'NGN' else coalesce(p_payload->>'currency','') end
  and not (p_business='farm' and p_kind='expense' and p_payload->>'expense_source'='sales_cash')
  and coalesce(p_payload->>'cash_bucket','owner')='owner'
$$;

-- 3. A staff member may pay their own expense from their own wallet (no review needed).
do $$ declare d text;old_text text:='or account.holder_type<>''manager'' or account.period_id is distinct from p_period) then raise exception using errcode=''P0F01''';
begin
 d:=pg_get_functiondef('operations_private.business_cash_effect(uuid,text,text,text,jsonb,jsonb,uuid,text)'::regprocedure);
 if position(old_text in d)=0 or position(old_text in substr(d,position(old_text in d)+1))>0 then raise exception 'Expected payer rule not found once in business_cash_effect; inspect before release';end if;
 execute replace(d,old_text,'or ((account.holder_type<>''manager'' or account.period_id is distinct from p_period) and not (account.holder_type=''wallet'' and account.holder_ref=p_actor::text))) then raise exception using errcode=''P0F01''');
end $$;

-- 4. Own expenses use the wallet automatically, and a wallet can never go below zero.
-- The wallet is added only where the payment is made, so retry checks still see the original entry.
do $$ declare d text;n integer;
 meta_old text:='cash_metadata:=(';
 meta_new text:='cash_metadata:=(operations_private.staff_wallet_payer(p_actor,business_name,p_kind,p_operation,p_payload) is not null) or (';
 effect_old text:='effect:=operations_private.business_cash_effect(p_actor,p_writer,p_kind,p_operation,result,p_payload,';
 effect_new text:='effect:=operations_private.business_cash_effect(p_actor,p_writer,p_kind,p_operation,result,p_payload||case when operations_private.staff_wallet_payer(p_actor,business_name,p_kind,p_operation,p_payload) is null then ''{}''::jsonb else jsonb_build_object(''cash_payer_account_id'',operations_private.staff_wallet_payer(p_actor,business_name,p_kind,p_operation,p_payload)) end,';
 short_old text:='exception when sqlstate ''P0F01'' then';
 short_new text:='exception when sqlstate ''P0F01'' then
   if operations_private.staff_wallet_payer(p_actor,business_name,p_kind,p_operation,p_payload) is not null then raise exception using errcode=''23514'',message=''Not enough money in the wallet on this date. Use Request funds, then record this expense again.'';end if;';
begin
 d:=pg_get_functiondef('operations_private.business_cash_write(text,uuid,text,text,jsonb,uuid,text,uuid)'::regprocedure);
 foreach n in array array[1,2,3] loop
  if (array_length(string_to_array(d,case n when 1 then meta_old when 2 then effect_old else short_old end),1)-1)<>1 then
   raise exception 'Expected text % not found once in business_cash_write; inspect before release',n;end if;
 end loop;
 execute replace(replace(replace(d,meta_old,meta_new),effect_old,effect_new),short_old,short_new);
end $$;

-- 5. Wallet actions. Every action is idempotent by retry identifier and recorded on the ledger.
create function public.staff_wallet_write(p_actor uuid,p_operation text,p_payload jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare actor_row profiles;w staff_wallets;target_wallet staff_wallets;r manager_write_receipts;fp text;result jsonb;d date;amount numeric;
 event_uuid uuid:=gen_random_uuid();source_id uuid;target_id uuid;fund jsonb;spend staff_wallet_spends;req staff_wallet_requests;business_name text;currency_name text;
 saved_actor text:=current_setting('operations.actor',true);saved_period text:=current_setting('operations.period',true);saved_bridge text:=current_setting('operations.cash_transfer_bridge',true);
begin
 select * into actor_row from profiles where id=p_actor and not suspended;
 if actor_row.id is null then raise exception using errcode='42501',message='Sign in again to use the wallet';end if;
 if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>20000 then raise exception using errcode='22023',message='Valid wallet values and a retry identifier are required';end if;
 if p_operation not in ('onboard','send','give','receive_handover','spend','request','cancel_request','decline_request') then raise exception using errcode='22023',message='Choose a wallet action';end if;
 fp:=encode(sha256(convert_to(jsonb_build_array('staff_wallet',p_operation,p_payload)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text||p_request_id::text,0));
 select * into r from manager_write_receipts where actor_id=p_actor and request_id=p_request_id;
 if found then if r.fingerprint<>fp then raise exception using errcode='23514',message='This retry belongs to a different wallet entry';end if;return r.result;end if;
 if p_operation not in ('request','cancel_request','decline_request') then
  amount:=(p_payload->>'amount')::numeric;d:=coalesce((p_payload->>'date')::date,(now() at time zone 'Africa/Lagos')::date);
  if d>(now() at time zone 'Africa/Lagos')::date then raise exception using errcode='22023',message='The date cannot be later than today';end if;
  if amount is null or amount<0 or amount>9999999999999999.99 or scale(amount)>2 or (amount=0 and p_operation<>'onboard') then raise exception using errcode='22023',message='Enter an amount of money, up to 2 decimal places';end if;
 end if;
 if length(coalesce(p_payload->>'note',''))>2000 then raise exception using errcode='22023',message='Keep the note under 2,000 characters';end if;
 perform set_config('operations.actor',p_actor::text,true);perform set_config('operations.period','',true);

 if p_operation='onboard' then
  business_name:=operations_private.wallet_owner_business(actor_row.role);
  if business_name is null then raise exception using errcode='42501',message='Wallets are for farm staff only';end if;
  currency_name:=case when business_name='farm' then 'NGN' else coalesce(nullif(p_payload->>'currency',''),'NGN') end;
  perform pg_advisory_xact_lock(hashtextextended('operations-cash:'||business_name||':'||currency_name||':owner',0));
  w:=operations_private.wallet_open(p_actor,p_actor,business_name,currency_name);
  if w.onboarded_at is not null then raise exception using errcode='23514',message='This wallet is already set up';end if;
  if amount>0 then
   source_id:=operations_private.cash_account(p_actor,business_name,currency_name,'owner','outside','opening','Opening cash declared');
   insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,actor_id,notes,resource,record_id)
    values(event_uuid,business_name,currency_name,'owner','fund','fund',amount,d,source_id,w.account_id,p_actor,'Opening cash declared by '||coalesce(actor_row.name,'staff'),'staff_wallets',w.id);
   perform operations_private.cash_move(event_uuid,source_id,w.account_id,amount,d,event_uuid,null);
  end if;
  update staff_wallets set onboarded_at=now(),opening_amount=amount where id=w.id returning * into w;
  result:=jsonb_build_object('status','ready','wallet_id',w.id,'opening_amount',amount::text);

 elsif p_operation='send' then
  if actor_row.role<>'admin' then raise exception using errcode='42501',message='Only Bimbo can send money to a wallet';end if;
  select * into target_wallet from staff_wallets where id=(p_payload->>'wallet_id')::uuid;
  if target_wallet.id is null then
   business_name:=coalesce(p_payload->>'business','');currency_name:=case when business_name='farm' then 'NGN' else coalesce(nullif(p_payload->>'currency',''),'NGN') end;
   target_wallet:=operations_private.wallet_open(p_actor,(p_payload->>'owner_id')::uuid,business_name,currency_name);
  end if;
  if not exists(select 1 from profiles where id=target_wallet.owner_id and not suspended) then raise exception using errcode='42501',message='This person''s account is suspended';end if;
  perform pg_advisory_xact_lock(hashtextextended('operations-cash:'||target_wallet.business||':'||target_wallet.currency||':owner',0));
  source_id:=operations_private.cash_account(p_actor,target_wallet.business,target_wallet.currency,'owner','outside','external','External owner funding');
  if target_wallet.business='farm' then
   -- Money sent to a farm wallet is also farm funding, so farm and wallet totals agree.
   perform set_config('operations.cash_transfer_bridge','1',true);
   fund:=farm_v2_write(p_actor,'fund','create',jsonb_build_object('date',d,'amount',amount,'notes',coalesce(nullif(p_payload->>'note',''),'Sent to wallet')),null,null,md5(p_request_id::text||':wallet-funding')::uuid);
   perform set_config('operations.cash_transfer_bridge',coalesce(saved_bridge,''),true);
   perform set_config('operations.actor',p_actor::text,true);perform set_config('operations.period','',true);
  end if;
  insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,actor_id,notes,fund_transfer_id,resource,record_id)
   values(event_uuid,target_wallet.business,target_wallet.currency,'owner','fund','fund',amount,d,source_id,target_wallet.account_id,p_actor,coalesce(nullif(p_payload->>'note',''),'Sent by Bimbo'),(fund->>'id')::uuid,'staff_wallets',target_wallet.id);
  perform operations_private.cash_move(event_uuid,source_id,target_wallet.account_id,amount,d,event_uuid,null);
  if p_payload->>'request_id' is not null then
   update staff_wallet_requests set status='sent',decided_by=p_actor,decided_at=now(),event_id=event_uuid where id=(p_payload->>'request_id')::uuid and wallet_id=target_wallet.id and status='open' returning * into req;
   if req.id is null then raise exception using errcode='40001',message='This fund request was already handled. Refresh the wallet';end if;
  end if;
  result:=jsonb_build_object('status','sent','wallet_id',target_wallet.id,'event_id',event_uuid,'amount',amount::text);

 elsif p_operation in ('give','spend','receive_handover') then
  select * into w from staff_wallets where owner_id=p_actor and business=operations_private.wallet_owner_business(actor_row.role) and currency=coalesce(nullif(p_payload->>'currency',''),'NGN');
  if w.id is null or w.onboarded_at is null then raise exception using errcode='42501',message='Set up your wallet first';end if;
  perform pg_advisory_xact_lock(hashtextextended('operations-cash:'||w.business||':'||w.currency||':owner',0));
  if p_operation='give' then
   if actor_row.role<>'procurement_manager' then raise exception using errcode='42501',message='Only the Procurement Manager records money given to a manager';end if;
   select * into target_wallet from staff_wallets where id=(p_payload->>'wallet_id')::uuid and business=w.business and currency=w.currency and owner_id<>p_actor;
   if target_wallet.id is null then
    target_wallet:=operations_private.wallet_open(p_actor,(p_payload->>'owner_id')::uuid,w.business,w.currency);
   end if;
   if not exists(select 1 from profiles where id=target_wallet.owner_id and role='manager' and not suspended) then raise exception using errcode='42501',message='Choose an active farm manager';end if;
   target_id:=operations_private.cash_account(p_actor,w.business,w.currency,'owner','outside','handover:'||target_wallet.id,'Cash handed to '||(select coalesce(name,'manager') from profiles where id=target_wallet.owner_id));
   insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,actor_id,notes,resource,record_id)
    values(event_uuid,w.business,w.currency,'owner','handoff','handoff',amount,d,w.account_id,target_id,p_actor,nullif(p_payload->>'note',''),'staff_wallets',target_wallet.id);
   if operations_private.cash_available(w.account_id,d)<amount then raise exception using errcode='23514',message='Not enough money in the wallet on this date. Use Request funds first.';end if;
   perform operations_private.cash_move(event_uuid,w.account_id,target_id,amount,d,null,null);
   result:=jsonb_build_object('status','given','event_id',event_uuid,'amount',amount::text);
  elsif p_operation='receive_handover' then
   if actor_row.role<>'manager' then raise exception using errcode='42501',message='Only a farm manager records cash received from the Procurement Manager';end if;
   source_id:=operations_private.cash_account(p_actor,w.business,w.currency,'owner','outside','handover:'||w.id,'Cash handed to '||coalesce(actor_row.name,'manager'));
   insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,actor_id,notes,resource,record_id)
    values(event_uuid,w.business,w.currency,'owner','fund','fund',amount,d,source_id,w.account_id,p_actor,coalesce(nullif(p_payload->>'note',''),'Received from the Procurement Manager'),'staff_wallets',w.id);
   perform operations_private.cash_move(event_uuid,source_id,w.account_id,amount,d,event_uuid,null);
   result:=jsonb_build_object('status','received','event_id',event_uuid,'amount',amount::text);
  else
   if actor_row.role<>'procurement_manager' then raise exception using errcode='42501',message='Record this expense in Expenses. It is paid from your wallet automatically';end if;
   if length(trim(coalesce(p_payload->>'what_for',''))) not between 1 and 300 or length(coalesce(p_payload->>'paid_to',''))>200 then raise exception using errcode='22023',message='Say what the money was spent on';end if;
   if operations_private.cash_available(w.account_id,d)<amount then raise exception using errcode='23514',message='Not enough money in the wallet on this date. Use Request funds first.';end if;
   insert into staff_wallet_spends(wallet_id,spend_date,amount,what_for,paid_to,notes,created_by) values(w.id,d,amount,trim(p_payload->>'what_for'),nullif(trim(p_payload->>'paid_to'),''),nullif(p_payload->>'note',''),p_actor) returning * into spend;
   target_id:=operations_private.cash_account(p_actor,w.business,w.currency,'owner','outside','external','Outside business');
   insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,actor_id,notes,resource,record_id)
    values(event_uuid,w.business,w.currency,'owner','spend','spend',amount,d,w.account_id,target_id,p_actor,spend.what_for,'staff_wallet_spends',spend.id);
   perform operations_private.cash_move(event_uuid,w.account_id,target_id,amount,d,null,null);
   result:=jsonb_build_object('status','spent','event_id',event_uuid,'spend_id',spend.id,'amount',amount::text);
  end if;
  if exists(select 1 from operations_cash_postings p join operations_cash_accounts a on a.id=p.account_id where p.event_id=event_uuid and a.holder_type<>'outside' and operations_private.cash_available(a.id,p.operational_date)<0) then
   raise exception using errcode='23514',message='Not enough money in the wallet on this date. Use Request funds first.';end if;

 elsif p_operation='request' then
  business_name:=operations_private.wallet_owner_business(actor_row.role);
  if business_name is null then raise exception using errcode='42501',message='Wallets are for farm staff only';end if;
  w:=operations_private.wallet_open(p_actor,p_actor,business_name,case when business_name='farm' then 'NGN' else coalesce(nullif(p_payload->>'currency',''),'NGN') end);
  amount:=(p_payload->>'amount')::numeric;
  if amount is null or amount<=0 or scale(amount)>2 or amount>9999999999999999.99 then raise exception using errcode='22023',message='Enter the amount you need';end if;
  if (select count(*) from staff_wallet_requests where wallet_id=w.id and status='open')>=5 then raise exception using errcode='23514',message='You already have 5 open requests. Wait for Bimbo to answer them';end if;
  insert into staff_wallet_requests(wallet_id,amount,note,created_by) values(w.id,amount,nullif(p_payload->>'note',''),p_actor) returning * into req;
  result:=jsonb_build_object('status','requested','request_id',req.id,'amount',amount::text);

 else
  select * into req from staff_wallet_requests where id=(p_payload->>'request_id')::uuid for update;
  if req.id is null then raise exception using errcode='P0002',message='Request not found';end if;
  if p_operation='cancel_request' and req.created_by<>p_actor then raise exception using errcode='42501',message='Only the person who asked can cancel this request';end if;
  if p_operation='decline_request' and actor_row.role<>'admin' then raise exception using errcode='42501',message='Only Bimbo can decline a request';end if;
  if req.status<>'open' then raise exception using errcode='40001',message='This request was already answered. Refresh the wallet';end if;
  update staff_wallet_requests set status=case p_operation when 'cancel_request' then 'cancelled' else 'declined' end,decided_by=p_actor,decided_at=now(),decision_note=nullif(p_payload->>'note','') where id=req.id;
  result:=jsonb_build_object('status',case p_operation when 'cancel_request' then 'cancelled' else 'declined' end,'request_id',req.id);
 end if;

 insert into manager_write_receipts(actor_id,request_id,business,period_id,fingerprint,result) values(p_actor,p_request_id,coalesce(w.business,target_wallet.business,business_name,'farm'),null,fp,result);
 perform set_config('operations.actor',coalesce(saved_actor,''),true);perform set_config('operations.period',coalesce(saved_period,''),true);
 return result;
end $$;

-- 6. Wallet reading: a person sees only their own wallet; Bimbo sees every wallet.
create function public.staff_wallet_read(p_actor uuid,p_payload jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare actor_row profiles;is_admin boolean;from_date date;to_date date;result jsonb;
begin
 select * into actor_row from profiles where id=p_actor and not suspended;
 if actor_row.id is null then raise exception using errcode='42501',message='Sign in again to use the wallet';end if;
 is_admin:=actor_row.role='admin';
 if not is_admin and operations_private.wallet_owner_business(actor_row.role) is null then raise exception using errcode='42501',message='Wallets are for farm staff only';end if;
 from_date:=coalesce(nullif(p_payload->>'from','')::date,'2000-01-01');to_date:=coalesce(nullif(p_payload->>'to','')::date,(now() at time zone 'Africa/Lagos')::date);
 with wallets as (
  select w.*,p.name owner_name,p.role owner_role,p.suspended owner_suspended from staff_wallets w join profiles p on p.id=w.owner_id
  where (is_admin and (p_payload->>'wallet_id' is null or w.id=(p_payload->>'wallet_id')::uuid)) or w.owner_id=p_actor
 ), moves as (
  select e.id,e.event_date,e.recorded_at,e.operation,e.notes,e.resource,e.record_id,e.actor_id,e.fund_transfer_id,po.account_id,po.amount,w.id wallet_id,
   src.holder_type src_type,src.holder_ref src_ref,tgt.holder_type tgt_type,tgt.holder_ref tgt_ref
  from operations_cash_postings po join wallets w on w.account_id=po.account_id join operations_cash_events e on e.id=po.event_id
  join operations_cash_accounts src on src.id=e.source_account_id join operations_cash_accounts tgt on tgt.id=e.target_account_id
 ), entries as (
  select m.wallet_id,m.id event_id,m.event_date,m.recorded_at,sum(m.amount) amount,
   case when m.src_ref='opening' then 'opening'
    when m.src_ref='external' then 'from_bimbo'
    when m.src_ref like 'handover:%' then 'from_procurement'
    when m.tgt_ref like 'handover:%' then 'to_manager'
    when m.operation='void' or bool_or(m.amount<0) and m.tgt_type<>'outside' then 'correction'
    when m.tgt_ref='external' then 'spent' else 'other' end kind,
   coalesce(min(sws.what_for),min(fe.item_name),min(fe.category),min(m.notes)) description,
   coalesce(min(sws.paid_to),min(fe.paid_to)) paid_to,min(m.resource) resource,min(m.record_id::text) record_id,
   min(actor.name) recorded_by,min(m.notes) note
  from moves m left join staff_wallet_spends sws on m.resource='staff_wallet_spends' and sws.id=m.record_id
   left join farm_expenses fe on m.resource='farm_expenses' and fe.id=m.record_id
   left join profiles actor on actor.id=m.actor_id
  group by m.wallet_id,m.id,m.event_date,m.recorded_at,m.src_type,m.src_ref,m.tgt_type,m.tgt_ref,m.operation
 )
 select jsonb_build_object(
  'is_admin',is_admin,'from',from_date,'to',to_date,
  'wallets',coalesce((select jsonb_agg(jsonb_build_object(
    'id',w.id,'owner_id',w.owner_id,'owner_name',coalesce(w.owner_name,'Staff'),'owner_role',w.owner_role,'owner_suspended',w.owner_suspended,'business',w.business,'currency',w.currency,
    'onboarded',w.onboarded_at is not null,'onboarded_at',w.onboarded_at,'opening_amount',w.opening_amount::text,
    'balance',(select coalesce(sum(amount),0) from operations_cash_postings where account_id=w.account_id)::text,
    'received',(select coalesce(sum(amount),0) from entries e where e.wallet_id=w.id and e.kind in ('from_bimbo','from_procurement') and e.event_date between from_date and to_date)::text,
    'sent_by_bimbo',(select coalesce(sum(amount),0) from entries e where e.wallet_id=w.id and e.kind='from_bimbo' and e.event_date between from_date and to_date)::text,
    'spent',(select coalesce(-sum(amount),0) from entries e where e.wallet_id=w.id and e.kind='spent' and e.event_date between from_date and to_date)::text,
    'given',(select coalesce(-sum(amount),0) from entries e where e.wallet_id=w.id and e.kind='to_manager' and e.event_date between from_date and to_date)::text,
    'open_requests',(select count(*) from staff_wallet_requests q where q.wallet_id=w.id and q.status='open'))
   order by w.owner_name,w.business,w.currency) from wallets w),'[]'),
  'entries',coalesce((select jsonb_agg(jsonb_build_object('wallet_id',e.wallet_id,'event_id',e.event_id,'date',e.event_date,'recorded_at',e.recorded_at,'amount',e.amount::text,'kind',e.kind,
    'description',e.description,'paid_to',e.paid_to,'resource',e.resource,'record_id',e.record_id,'recorded_by',e.recorded_by,'note',e.note) order by e.event_date desc,e.recorded_at desc)
   from entries e where e.event_date between from_date and to_date),'[]'),
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'wallet_id',q.wallet_id,'owner_name',w.owner_name,'amount',q.amount::text,'note',q.note,'status',q.status,'created_at',q.created_at,'decided_at',q.decided_at,'decision_note',q.decision_note) order by q.created_at desc)
   from staff_wallet_requests q join wallets w on w.id=q.wallet_id where q.status='open' or q.created_at>=now()-interval '60 days'),'[]'),
  -- Cash the Procurement Manager handed over that the manager has not recorded (or the reverse).
  'handover_gaps',case when is_admin then coalesce((select jsonb_agg(jsonb_build_object('wallet_id',w.id,'owner_name',w.owner_name,'difference',b.balance::text))
   from wallets w join lateral (select coalesce(sum(po.amount),0) balance from operations_cash_accounts a join operations_cash_postings po on po.account_id=a.id where a.holder_type='outside' and a.holder_ref='handover:'||w.id) b on true where b.balance<>0),'[]') else '[]'::jsonb end,
  'managers',case when actor_row.role='procurement_manager' then coalesce((select jsonb_agg(jsonb_build_object('owner_id',p.id,'name',coalesce(p.name,'Farm manager')) order by p.name) from profiles p where p.role='manager' and not p.suspended),'[]') else '[]'::jsonb end,
  'staff',case when is_admin then coalesce((select jsonb_agg(jsonb_build_object('owner_id',p.id,'name',coalesce(p.name,'Staff'),'role',p.role,'business',operations_private.wallet_owner_business(p.role)) order by p.name) from profiles p where operations_private.wallet_owner_business(p.role) is not null and not p.suspended),'[]') else '[]'::jsonb end
 ) into result;
 return result;
end $$;

create function public.procurement_account_provision(p_actor uuid,p_id uuid,p_name text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare saved profiles;
begin
 if not exists(select 1 from profiles where id=p_actor and role='admin' and not suspended) or p_id=p_actor then raise exception using errcode='42501',message='CEO access required';end if;
 if exists(select 1 from profiles where id=p_id and role<>'procurement_manager') then raise exception using errcode='23514',message='This login already belongs to another account';end if;
 insert into profiles(id,role,name,suspended) values(p_id,'procurement_manager',coalesce(nullif(trim(p_name),''),'Procurement Manager'),false)
  on conflict(id) do update set role='procurement_manager',name=excluded.name,suspended=false returning * into saved;
 perform operations_private.wallet_open(p_actor,p_id,'farm','NGN');
 return to_jsonb(saved);
end $$;

revoke all on function public.staff_wallet_write(uuid,text,jsonb,uuid),public.staff_wallet_read(uuid,jsonb),public.procurement_account_provision(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.staff_wallet_write(uuid,text,jsonb,uuid),public.staff_wallet_read(uuid,jsonb),public.procurement_account_provision(uuid,uuid,text) to service_role;
revoke all on function operations_private.wallet_open(uuid,uuid,text,text),operations_private.staff_wallet_payer(uuid,text,text,text,jsonb),operations_private.wallet_owner_business(text) from public,anon,authenticated;
commit;
