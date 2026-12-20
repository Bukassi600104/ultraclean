import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import type { FarmOverview } from '@/lib/farm-overview';
import type { FarmAlert } from '@/lib/farm-summary';
import { formatExactCurrency, sumMoney } from '@/lib/money';
import { farmProductLabel } from '@/lib/farm-products';
import { areaTitle, reportArea } from '@/lib/farm-report-areas';
import { useReportDeaths } from '@/components/farm/ReportDeaths';
import { FishCycles } from '@/components/farm/FishCycles';

const card = 'min-w-0 rounded-xl border border-[#d5ded3] bg-white p-4 sm:p-5';
const heading = 'text-lg font-bold tracking-tight text-[#192d22]';
const action = 'inline-flex min-h-11 items-center text-sm font-semibold text-[#24583f] underline-offset-4 hover:underline';
const count = (value: number) => value.toLocaleString('en-NG', {maximumFractionDigits: 8});
const money = (value: string | number) => formatExactCurrency(value, 'NGN').replace('NGN ', '₦').replace(/\.00$/, '');
export const overviewDate = (date: string) => {
  const day = new Date(date+'T12:00:00Z');
  return Number.isFinite(day.getTime()) ? new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}).format(day) : 'Choose a date';
};

export function FarmOverviewPanels({data, alerts, link, supervisor=false, canAccept=false}: {
  data: FarmOverview; alerts: FarmAlert[]; link: (path: string) => string; supervisor?: boolean; canAccept?: boolean;
}) {
  const recordedAnimals = data.produce.filter(p => ['animals', 'birds'].includes(p.unit) && p.amount != null);
  const counted = data.feed.filter(f => f.amount != null);
  const missing = data.feed.length - counted.length;
  const [requestsOnly,setRequestsOnly]=useState(false);
  const funding=alerts.filter(alert=>alert.funding);
  const attention=alerts.filter(alert=>!alert.funding);
  const decisions=alerts.filter(alert=>alert.decision);
  const visibleAlerts=requestsOnly?decisions:attention;
  const catfish = data.produce.find(row => row.unit === 'fish');
  const livestock = data.livestockCount;
  const stockSummary = [
    catfish?.amount == null ? null : count(catfish.amount) + ' fish',
    recordedAnimals.length ? count(recordedAnimals.reduce((total, row) => total + Number(row.amount), 0)) + ' livestock & birds' : null,
  ].filter(Boolean).join(' · ') || 'Not recorded';
  const mortalityLink = (from: string, to: string) => link(
    (supervisor ? 'mortality?' : 'inventory?tab=mortality&') + new URLSearchParams({from, to}) + '#mortality-log',
  );
  const tiles = [
    {label:'Current recorded stock', value:data.stockTotal==null?'Not recorded':count(data.stockTotal), note:(data.stockTotal==null?'':stockSummary+' · ')+'Tap for each animal', href:'#produce-quantities'},
    {label:'Feed in store', value:counted.length?count(counted.reduce((n,f)=>n+Number(f.amount),0)):missing?'Count needed':data.feedTypesComplete?'No feed recorded':'Unavailable', note:(counted.length&&missing?'Bags counted · '+missing+(missing===1?' type needs':' types need')+' a count':'Unopened bags')+' · '+count(data.feedUsed??0)+(data.feedUsed===1?' bag':' bags')+' opened'+(data.from===data.to?' on '+overviewDate(data.to):' since '+overviewDate(data.from))+' · Tap for each type', href:'#feed-quantities'},
    {label:'Mortality', value:count(data.mortality.total), note:(data.from===data.to?'Recorded on '+overviewDate(data.to):'Recorded since '+overviewDate(data.from)+' · '+count(data.deathsOnEndDate)+(data.to===data.today?' today':' on '+overviewDate(data.to))), href:mortalityLink(data.from, data.to)},
    {label:'Sales', value:money(data.sales), note:money(data.collected)+' received', href:link('sales')},
    {label:'Expenses', value:money(sumMoney([data.expenses,data.expensesAwaitingFunding??'0'])), note:(data.expensesAwaitingFundingCount?money(data.expenses)+' confirmed · '+money(data.expensesAwaitingFunding)+' waiting for funding confirmation':'Money spent')+' · '+(data.from===data.to?overviewDate(data.to):'since '+overviewDate(data.from)), href:link('expenses')},
    {label:'Customer debt', value:money(data.debt), note:'Outstanding on '+overviewDate(data.to), href:link('credit')},
    {label:'Requests / purchases', value:count(data.requestCount+data.purchaseCount), note:data.requestCount+' requests · '+data.purchaseCount+' purchases awaiting a decision'+(data.purchaseCount?' · '+money(data.purchaseAmount):''), href:decisions.length===1?link(decisions[0].href):decisions.length?'#overview-attention':link('operational-requests')},
  ];
  const todayRows = [...data.dailyReports.map(r=>{
    const area=reportArea(r.area);
    return {id:r.id,title:area?areaTitle(area):'Daily report',status:r.status,detail:r.detail,path:'daily-reports?report_id='+r.id};
  }),...data.logs];
  const renderAlert=(a:FarmAlert)=><Link href={link(a.href)} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border-l-4 border-l-amber-600 bg-[#f1f4ee] px-3 py-2 hover:bg-[#e7eee4]">
    <span className="min-w-0 flex-1 basis-40"><strong className="block break-words text-sm">{a.title}</strong><span className="block break-words text-sm text-[#455749]">{a.detail}</span></span>
    <span className="text-sm font-semibold text-emerald-900">{a.action}</span>
  </Link>;
  return <section className="min-w-0 space-y-4 text-[#203328]" aria-label="Farm at a glance">
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#cfdacd] bg-[#d9e2d8] sm:grid-cols-4 xl:grid-cols-7">
      {tiles.map(t=><a key={t.label} href={t.href} onClick={t.href==='#overview-attention'?()=>setRequestsOnly(true):undefined} className="min-w-0 bg-white px-3.5 py-4 hover:bg-[#f4f8f2] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700">
        <span className="block text-sm font-semibold text-[#526355]">{t.label}</span>
        <strong className="my-1.5 block break-words text-2xl font-bold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere]">{t.value}</strong>
        <span className="block text-xs leading-5 text-[#455749]">{t.note}</span>
      </a>)}
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
      <section id="overview-attention" className={card+' scroll-mt-28'}>
        <div className="flex items-center justify-between gap-2"><h3 className={heading}>Needs your attention</h3><span className="text-sm text-slate-600">{visibleAlerts.length} {visibleAlerts.length===1?'item':'items'}</span></div>
        {requestsOnly&&<button type="button" className={action} onClick={()=>setRequestsOnly(false)}>Show all attention items</button>}
        {visibleAlerts.length?<PreviewRows rows={visibleAlerts} render={renderAlert}/>:<p className="mt-3 text-sm text-[#455749]">Nothing needs attention in this view.</p>}
        <div className="mt-2 flex flex-wrap gap-x-4"><Link href={link('operational-requests')} className={action}>View requests</Link><Link href={link('purchases')} className={action}>View purchases</Link></div>
      </section>
      {funding.length>0&&<details className={card} id="overview-funding">
        <summary className="min-h-11 cursor-pointer content-center font-bold">Funding to confirm <span className="ml-2 text-sm font-normal text-[#455749]">{funding.length} {funding.length===1?'expense':'expenses'}</span></summary>
        <PreviewRows rows={funding} render={renderAlert}/>
      </details>}
      </div>
      <section className={card}>
        <div className="flex items-center justify-between gap-2"><h3 className={heading}>Today’s records</h3><Link className={action} href={link('today?date='+data.today)}>All logs</Link></div>
        <p className="text-xs text-[#526355]">{overviewDate(data.today)} · Nigeria</p>
        {todayRows.length?<PreviewRows rows={todayRows} render={r=><Link className="flex min-h-12 items-center justify-between gap-3 border-b border-[#dde4d9] py-2 hover:underline" href={link(r.path)}><span className="min-w-0 break-words text-sm"><strong>{r.title}</strong>{r.detail&&<span className="block text-[#455749]">{r.detail}</span>}</span><span className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold '+(r.status==='Due today'?'bg-amber-100 text-amber-950':'bg-[#e0eee1] text-[#24583f]')}>{r.status}</span></Link>}/>:data.todayReportsAvailable?<p className="mt-3 text-sm text-[#455749]">No logs submitted today.</p>:null}
        {!data.todayReportsAvailable&&<Link className={action} href={link('daily-reports')}>Daily report list unavailable here. Open reports</Link>}
      </section>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section id="produce-quantities" className={card+' scroll-mt-28'}>
        <div className="flex items-center justify-between gap-2"><h3 className={heading}>Produce on hand</h3><Link className={action} href={link('stores?view=animals')}>{supervisor?'Record animal count':'Review or correct counts'}</Link></div>
        {!supervisor && canAccept && <Link className={action} href={link('history#corrections')}>Review correction requests</Link>}
        <p className="text-xs text-[#526355]">Current recorded stock · {overviewDate(data.today)}</p>
        <QuantityList rows={data.produce} empty="No produce inventory recorded in this view." stockLink={id=>link('stores?view=animals#stock-'+encodeURIComponent(id))} supervisor={supervisor} canAccept={canAccept && !supervisor}/>
        {catfish && <FishCycles supervisor={supervisor} data={data.fishCycles} />}
        <div className="flex flex-wrap gap-x-4">
          <Link className={action} href={link('inventory')}>View inventory</Link>
          {supervisor && <Link className={action} href={link('stock')}>Add stock</Link>}
        </div>
        {(livestock || !!data.pondCounts?.length) && <details className="mt-3 rounded-lg bg-[#f1f4ee] px-3 pb-2 text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Counts from daily reports</summary>
          <p className="text-[#455749]">Each count covers the area and date shown. Use a physical count to check the whole stock.</p>
          {livestock && <div className="mt-2">
            <h4 className="font-semibold">{count(livestock.quantity)} land animals counted on {overviewDate(livestock.date)}</h4>
            <ul className="flex flex-wrap gap-x-4">{livestock.readings.map(row => <li key={row.area}><Link className={action} href={link('daily-reports?report_id=' + encodeURIComponent(row.id))}>{row.label} {count(row.quantity)}</Link></li>)}</ul>
          </div>}
          {!!data.pondCounts?.length && <div className="mt-2">
            <h4 className="font-semibold">Last count for each pond and vat</h4>
            <ul>{data.pondCounts.map(row => <li key={row.id}><Link className={action} href={link('daily-reports?report_id=' + encodeURIComponent(row.id))}>{row.label} · {count(row.quantity)} counted · {overviewDate(row.date)}</Link></li>)}</ul>
          </div>}
        </details>}
        <details className="mt-3 border-t text-sm text-[#455749]">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Mortality in selected period</summary>
          <p>{count(data.mortality.total)} recorded {data.mortality.total===1?'death':'deaths'} · {overviewDate(data.from)} to {overviewDate(data.to)}</p>
          <p>{data.mortality.products.map(m=>farmProductLabel(m.product)+' '+count(m.quantity)).join(' · ')}</p>
          <PendingReportDeaths from={data.from} to={data.to}/>
          <Link className={action} href={mortalityLink(data.from, data.to)}>View mortality records for this period</Link>
        </details>
      </section>
      <section id="feed-quantities" className={card+' scroll-mt-28'}>
        <div className="flex items-center justify-between gap-2"><h3 className={heading}>Feed by type</h3><Link className={action} href={link('feed-stock')}>Feed inventory</Link></div>
        <p className="text-xs text-[#526355]">Unopened bags in store · bags opened {data.from===data.to?'on '+overviewDate(data.to):overviewDate(data.from)+' to '+overviewDate(data.to)}</p>
        {data.feed.length?<dl className="mt-2 divide-y divide-[#dde4d9]">{data.feed.map(row=><div key={row.label} className="flex min-h-10 flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
          <dt className="break-words capitalize">{row.label}</dt>
          <dd className="text-right font-bold tabular-nums">{row.amount===null?'Count needed':count(row.amount)+' bags'}{row.usableKg!=null&&<small className="ml-2 font-normal">({String(row.usableKg)} kg estimated usable)</small>}</dd>
          <dd className="w-full text-xs text-[#455749]">{count(row.fedBags??0)} {row.fedBags===1?'bag':'bags'} opened for feeding in this period</dd>
        </div>)}</dl>:<p className="mt-3 text-sm text-[#455749]">{data.feedTypesComplete?'No feed inventory recorded in this view.':'Feed history unavailable.'}</p>}
        <p className="mt-2 text-xs text-[#455749]">Bags in store go down when a bag is recorded as opened in Feed inventory.</p>
        {!data.feedTypesComplete&&data.feed.length>0&&<p className="mt-2 text-sm text-amber-900">Some feed types could not be loaded. Open feed inventory to check.</p>}
      </section>
    </div>
    <aside className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d5ded3] px-4 py-2 text-sm"><strong>Offers</strong><span className="text-[#455749]">Details to follow</span></aside>
  </section>;
}

function PreviewRows<T extends {id:string}>({rows,render}:{rows:T[];render:(row:T)=>ReactNode}) {
  const list=(entries:T[])=><ul className="mt-2 space-y-1.5">{entries.map(row=><li key={row.id}>{render(row)}</li>)}</ul>;
  return <>{list(rows.slice(0,4))}{rows.length>4&&<details><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-emerald-900">Show {rows.length-4} more</summary>{list(rows.slice(4))}</details>}</>;
}

function QuantityList({rows,empty,stockLink,supervisor,canAccept=false}:{rows:FarmOverview['produce'];empty:string;stockLink?:(id:string)=>string;supervisor?:boolean;canAccept?:boolean}) {
  const goat = rows.find(row => row.product === 'goat');
  const sheep = rows.find(row => row.product === 'ram');
  const checkType = goat?.dailyCount && sheep?.dailyCount && goat.amount != null && sheep.amount != null
    && goat.dailyCount.date === sheep.dailyCount.date && goat.dailyCount.quantity !== goat.amount
    && goat.dailyCount.quantity + sheep.dailyCount.quantity === goat.amount + sheep.amount;
  return rows.length?<dl className="mt-2 divide-y divide-[#dde4d9]">{rows.map(row=><div key={row.label} className="flex min-h-10 flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm"><dt className="break-words capitalize">{row.label}</dt><dd className="text-right font-bold tabular-nums">{row.amount===null?'Count needed':count(row.amount)+' '+row.unit}{'usableKg' in row&&row.usableKg!=null&&<small className="ml-2 font-normal">({String(row.usableKg)} kg estimated usable)</small>}</dd>
    {stockLink&&row.stockId&&['animals','birds','fish'].includes(row.unit)&&<dd className="flex w-full flex-wrap items-center justify-between gap-x-2 text-xs text-[#455749]">
      <span>{row.lastCount?'Last counted '+count(row.lastCount.quantity)+' · '+overviewDate(row.lastCount.date)+' · '+row.lastCount.status:'Physical count not yet recorded'}</span>
      <Link className={action} href={stockLink(row.stockId)}>{supervisor?'Count ':'Review '}{row.label}</Link>
    </dd>}
    {row.dailyCount&&row.amount!=null&&['goat','ram','cattle'].includes(row.product ?? '')&&row.dailyCount.parts.length===1&&<dd className="w-full text-xs text-[#455749]">
      <span>Daily report count {count(row.dailyCount.quantity)} · {overviewDate(row.dailyCount.date)}{row.dailyCount.quantity===row.amount?' · matches the stock record':<strong className="text-amber-800"> · {row.dailyCount.quantity>row.amount?'+':'−'}{count(Math.abs(row.dailyCount.quantity-row.amount))} against the stock record</strong>}</span>
      {checkType && row.product === 'goat' && <span className="block font-medium text-amber-900">
        The total for goats and sheep matches. Check which animals were counted as goats.
        {canAccept ? <Link href="/dashboard/farm/inventory#animal-types" className={action}>Review animal types</Link> : ' Ask the MD/Owner to review the animal types.'}
      </span>}
      {canAccept&&!(checkType&&(row.product==='goat'||row.product==='ram'))&&row.stockId&&row.dailyCount.quantity!==row.amount&&(!row.lastCount||(row.lastCount.status==='Approved'&&row.lastCount.date<row.dailyCount.date))&&<AcceptCount key={row.dailyCount.parts[0].reportId} stockId={row.stockId} label={row.label} quantity={row.dailyCount.quantity} date={row.dailyCount.date}/>}
    </dd>}
  </div>)}</dl>:<p className="mt-3 text-sm text-[#455749]">{empty}</p>;
}

/** Bimbo sets the stock record from a daily report count. It is saved as a logged count and approval; nothing earlier changes. */
function AcceptCount({stockId,label,quantity,date}:{stockId:string;label:string;quantity:number;date:string}) {
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState('');
  const requestId=useRef<string|null>(null);
  async function accept(){
    requestId.current??=crypto.randomUUID();setBusy(true);setError('');
    try{
      const response=await fetch('/api/farm/accept-count',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload:{stock_id:stockId,count_date:date,quantity},request_id:requestId.current})});
      const body=await response.json().catch(()=>({}));
      if(response.status>=500)throw Error(body.error||'Not saved. Press Accept again.');
      if(!response.ok){requestId.current=null;setError(body.error||'This count was not accepted.');return;}
      if(body.data?.status!=='accepted'||body.data.quantity==null||!Number.isSafeInteger(Number(body.data.quantity)))throw Error('The result could not be confirmed. Retry this count.');
      requestId.current=null;
      setDone(label+' stock record is now '+count(Number(body.data?.quantity))+'.');setOpen(false);
      window.dispatchEvent(new Event('farm-records-synced'));
    }catch(e){setError(e instanceof Error?e.message:'Not saved. Press Accept again.');}
    finally{setBusy(false);}
  }
  if(done)return <p role="status" className="mt-1 font-semibold text-emerald-900">{done}</p>;
  return <span className="mt-1 block">
    {!open?<button type="button" className={action} onClick={()=>{setError('');setOpen(true);}}>Accept this count</button>:
    <span className="block rounded-lg bg-[#f1f4ee] p-3">
      <span className="block">Set the {label} stock record from this count of {count(quantity)} on {overviewDate(date)}? Anything recorded after that day is allowed for. The change is logged and earlier records stay as they are.</span>
      <span className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={()=>void accept()} className="min-h-11 rounded-lg bg-[#295e40] px-4 text-sm font-bold text-white disabled:opacity-50">{busy?'Saving…':'Accept this count'}</button><button type="button" disabled={busy} onClick={()=>setOpen(false)} className="min-h-11 rounded-lg border border-[#bdcdbd] bg-white px-4 text-sm font-semibold">Cancel</button></span>
    </span>}
    {error&&<span role="alert" className="mt-1 block text-red-700">{error}</span>}
  </span>;
}

function PendingReportDeaths({from,to}:{from:string;to:string}) {
  const {rows,error,load}=useReportDeaths(from,to);
  if (error) return <p role="alert">Daily reports unavailable. <button type="button" onClick={()=>void load()} className={action}>Try again</button></p>;
  const waiting=(rows??[]).filter(r=>!r.added||r.overlap||r.late_posting||(!r.reversed&&Number(r.added_quantity)!==Number(r.deaths)));
  return waiting.length>0?<p className="font-semibold text-amber-800">Review {count(waiting.length)} {waiting.length===1?'daily report':'daily reports'} against the mortality record before counting any further deaths.</p>:null;
}
