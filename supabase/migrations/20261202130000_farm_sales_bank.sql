-- Farm sales money: paid into the bank (Primefield Account) and logged, a daily statement, and a close-out list.
-- Additive only. No existing record, balance, account or posting is changed: every move is a new ledger event.
-- The bank is the existing "Primefield Account" sales holder (same key as the sale form's payment destination).
begin;

create function operations_private.farm_bank_account(p_actor uuid) returns uuid
language sql security definer set search_path=public,pg_temp as $$
 select operations_private.cash_account(p_actor,'farm','NGN','sales','custodian','primefield account','Primefield Account')
$$;

-- deposit: sales money a person holds is paid into the bank.
--   A farm manager deposits only the sales cash he holds in his own active period.
--   Sales and Procurement deposits only the sale money paid to "Sales and Procurement".
--   The CEO can record a deposit from any sales holder (for example old cash with a manager).
-- move_to_me: Bimbo moves sales money recorded under another CEO login into her own (the duplicate CEO holder).
create function public.farm_sales_money_write(p_actor uuid,p_operation text,p_payload jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare actor_row profiles;source operations_cash_accounts;target_id uuid;r manager_write_receipts;fp text;d date;amount numeric;result jsonb;c jsonb;
 event_uuid uuid:=gen_random_uuid();period uuid;
 saved_actor text:=current_setting('operations.actor',true);saved_period text:=current_setting('operations.period',true);
begin
 select * into actor_row from profiles where id=p_actor and not suspended;
 if actor_row.id is null or actor_row.role not in ('admin','manager','procurement_manager') then raise exception using errcode='42501',message='Only the CEO, a farm manager or Sales and Procurement can record this';end if;
 if p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>20000 then raise exception using errcode='22023',message='Valid values and a retry identifier are required';end if;
 if p_operation not in ('deposit','move_to_me') then raise exception using errcode='22023',message='Choose what happened to the sales money';end if;
 if length(coalesce(p_payload->>'note',''))>2000 then raise exception using errcode='22023',message='Keep the note under 2,000 characters';end if;
 fp:=encode(sha256(convert_to(jsonb_build_array('farm_sales_money',p_operation,p_payload)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_actor::text||p_request_id::text,0));
 select * into r from manager_write_receipts where actor_id=p_actor and request_id=p_request_id;
 if found then if r.fingerprint<>fp then raise exception using errcode='23514',message='This retry belongs to a different entry';end if;return r.result;end if;
 d:=(p_payload->>'date')::date;amount:=(p_payload->>'amount')::numeric;
 if d is null or d>(now() at time zone 'Africa/Lagos')::date then raise exception using errcode='22023',message='Enter the actual date, no later than today';end if;
 if amount is null or amount<=0 or amount>9999999999999999.99 or scale(amount)>2 then raise exception using errcode='22023',message='Enter an amount of money, up to 2 decimal places';end if;
 if actor_row.role='manager' then
  if p_operation<>'deposit' then raise exception using errcode='42501',message='Only the CEO can do this';end if;
  c:=manager_context(p_actor,'farm',null);period:=(c->>'periodId')::uuid;
  if c->>'status'<>'active' or period is null then raise exception using errcode='42501',message='Use your active farm work period';end if;
  select * into source from operations_cash_accounts where business='farm' and currency='NGN' and bucket='sales' and holder_type='manager' and period_id=period;
  if source.id is null or (p_payload->>'source_account_id' is not null and (p_payload->>'source_account_id')::uuid<>source.id) then raise exception using errcode='42501',message='You have no sales money recorded with you';end if;
 elsif actor_row.role='procurement_manager' then
  if p_operation<>'deposit' then raise exception using errcode='42501',message='Only the CEO can do this';end if;
  select * into source from operations_cash_accounts where business='farm' and currency='NGN' and bucket='sales' and holder_type='custodian' and holder_ref='sales and procurement';
  if source.id is null or (p_payload->>'source_account_id' is not null and (p_payload->>'source_account_id')::uuid<>source.id) then raise exception using errcode='42501',message='You have no sales money recorded with you';end if;
  period:=null;
 else
  select * into source from operations_cash_accounts where id=(p_payload->>'source_account_id')::uuid;
  if source.id is null or (source.business,source.currency,source.bucket)<>('farm','NGN','sales') or source.holder_type in ('outside','awaiting') then raise exception using errcode='42501',message='Choose who holds the sales money';end if;
  if p_operation='move_to_me' and (source.holder_type<>'ceo' or source.holder_ref=p_actor::text) then raise exception using errcode='42501',message='Choose sales money recorded under another CEO login';end if;
  period:=source.period_id;
 end if;
 perform farm_v2_lock_date(d,actor_row.role='admin',coalesce(nullif(p_payload->>'note',''),'Sales money paid into the bank'));
 perform pg_advisory_xact_lock(hashtextextended('operations-cash:farm:NGN:sales',0));
 perform set_config('operations.actor',p_actor::text,true);perform set_config('operations.period',coalesce(period::text,''),true);
 target_id:=case when p_operation='deposit' then operations_private.farm_bank_account(p_actor)
  else operations_private.cash_account(p_actor,'farm','NGN','sales','ceo',p_actor::text,coalesce(actor_row.name,'CEO')) end;
 if target_id=source.id then raise exception using errcode='22023',message='This money is already in the bank';end if;
 perform 1 from operations_cash_accounts where id in (source.id,target_id) order by id for update;
 if operations_private.cash_available(source.id,d)<amount then raise exception using errcode='23514',message='This is more than the sales money held on that date';end if;
 insert into operations_cash_events(id,business,currency,bucket,operation,cash_kind,amount,event_date,source_account_id,target_account_id,period_id,actor_id,notes,resource)
  values(event_uuid,'farm','NGN','sales','handoff','handoff',amount,d,source.id,target_id,period,p_actor,coalesce(nullif(p_payload->>'note',''),case when p_operation='deposit' then 'Paid into the bank' else 'Moved to the main CEO account' end),'farm_sales_money');
 perform operations_private.cash_move(event_uuid,source.id,target_id,amount,d,null,null);
 if operations_private.cash_available(source.id,d)<0 then raise exception using errcode='23514',message='This is more than the sales money held on that date';end if;
 result:=jsonb_build_object('status',case when p_operation='deposit' then 'deposited' else 'moved' end,'event_id',event_uuid,'amount',amount::text);
 insert into manager_write_receipts(actor_id,request_id,business,period_id,fingerprint,result) values(p_actor,p_request_id,'farm',case when actor_row.role='manager' then period end,fp,result);
 perform set_config('operations.actor',coalesce(saved_actor,''),true);perform set_config('operations.period',coalesce(saved_period,''),true);
 return result;
end $$;

-- Sales money statement: who holds sales money, every movement by day, and (for Bimbo) the close-out list.
create function public.farm_sales_money_read(p_actor uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare actor_row profiles;is_admin boolean;own_period uuid;from_date date:=coalesce(p_from,'2000-01-01');to_date date:=coalesce(p_to,(now() at time zone 'Africa/Lagos')::date);result jsonb;
begin
 select * into actor_row from profiles where id=p_actor and not suspended;
 if actor_row.id is null or actor_row.role not in ('admin','manager','procurement_manager') then raise exception using errcode='42501',message='Only the CEO, a farm manager or Sales and Procurement can see this';end if;
 is_admin:=actor_row.role='admin';
 if actor_row.role='manager' then select id into own_period from manager_periods where manager_id=p_actor and business='farm' and mode='personal' and status='active' and ended_at is null order by starts_on desc limit 1;end if;
 with holders as (
  select a.* from operations_cash_accounts a where a.business='farm' and a.currency='NGN' and a.bucket='sales' and a.holder_type not in ('outside')
   and (is_admin or (actor_row.role='manager' and a.holder_type='manager' and a.period_id=own_period)
    or (actor_row.role='procurement_manager' and a.holder_type='custodian' and a.holder_ref='sales and procurement'))
 ), moves as (
  select e.id,e.event_date,e.recorded_at,e.operation,e.cash_kind,e.notes,e.resource,e.record_id,po.account_id,sum(po.amount) amount,src.holder_type src_type,tgt.holder_type tgt_type,tgt.name tgt_name,src.name src_name,actor.name actor_name
  from operations_cash_postings po join holders h on h.id=po.account_id join operations_cash_events e on e.id=po.event_id
  join operations_cash_accounts src on src.id=e.source_account_id join operations_cash_accounts tgt on tgt.id=e.target_account_id left join profiles actor on actor.id=e.actor_id
  group by e.id,po.account_id,src.holder_type,tgt.holder_type,tgt.name,src.name,actor.name
 )
 select jsonb_build_object('is_admin',is_admin,'from',from_date,'to',to_date,
  'holders',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'name',h.name,'holder_type',h.holder_type,'is_bank',h.holder_type='custodian' and h.holder_ref='primefield account',
    'is_other_ceo',h.holder_type='ceo' and h.holder_ref<>p_actor::text,'balance',(select coalesce(sum(amount),0) from operations_cash_postings where account_id=h.id)::text,
    'received',(select coalesce(sum(m.amount),0) from moves m where m.account_id=h.id and m.amount>0 and m.event_date between from_date and to_date)::text,
    'paid_out',(select coalesce(-sum(m.amount),0) from moves m where m.account_id=h.id and m.amount<0 and m.event_date between from_date and to_date)::text)
   order by (h.holder_type='custodian' and h.holder_ref='primefield account') desc,h.name) from holders h),'[]'),
  'entries',coalesce((select jsonb_agg(jsonb_build_object('event_id',m.id,'account_id',m.account_id,'date',m.event_date,'amount',m.amount::text,
    'kind',case when m.src_type='outside' and m.cash_kind='inflow' then 'sale' when m.resource='farm_sales_money' and m.tgt_type='ceo' then 'moved' when m.resource='farm_sales_money' then 'deposit'
      when m.operation in ('correct','void') then 'correction' when m.tgt_type='outside' then 'spent' else 'other' end,
    'from',m.src_name,'to',m.tgt_name,'note',m.notes,'recorded_by',m.actor_name) order by m.event_date desc,m.recorded_at desc)
   from moves m where m.event_date between from_date and to_date),'[]'),
  'closeout',case when not is_admin then null else jsonb_build_object(
   'pending_expenses',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'date',p.activity_date,'amount',p.amount::text,'kind',p.kind,'category',p.validated_record->>'category',
     'paid_to',p.validated_record->>'paid_to','description',coalesce(nullif(p.validated_record->>'item_name',''),p.validated_record->>'notes'),'manager',pr.name,'period_id',p.period_id) order by p.activity_date)
    from manager_pending_expenses p left join profiles pr on pr.id=p.requested_by where p.business='farm' and p.status='pending'),'[]'),
   'unconfirmed_transfers',coalesce((select jsonb_agg(jsonb_build_object('event_id',e.id,'date',e.event_date,'amount',bal.balance::text,'note',e.notes,'manager',a.name) order by e.event_date)
    from operations_cash_accounts a join operations_cash_events e on e.target_account_id=a.id and e.corrects_id is null
    join lateral (select coalesce(sum(amount),0) balance from operations_cash_postings where account_id=a.id) bal on bal.balance>0
    where a.business='farm' and a.holder_type='awaiting'),'[]'),
   'open_purchases',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'date',p.date,'total',p.total::text,'supplier',p.supplier,'description',p.description,'status',p.status) order by p.date)
    from farm_purchases p where p.status='approved' and not exists(select 1 from farm_purchase_payments pp where pp.purchase_id=p.id and pp.voided_at is null)),'[]')
  ) end
 ) into result;
 return result;
end $$;

revoke all on function public.farm_sales_money_write(uuid,text,jsonb,uuid),public.farm_sales_money_read(uuid,date,date) from public,anon,authenticated;
grant execute on function public.farm_sales_money_write(uuid,text,jsonb,uuid),public.farm_sales_money_read(uuid,date,date) to service_role;
revoke all on function operations_private.farm_bank_account(uuid) from public,anon,authenticated;
commit;
