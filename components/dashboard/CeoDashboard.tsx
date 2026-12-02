"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {FarmControl} from './farm/FarmControl';
import {FarmMoneyCard} from "@/components/wallet/FarmMoneyCard";
import { CeoFarmLedger, dashboardDate } from "./farm/CeoFarmLedger";
import { useFarmRecordRefresh } from "@/hooks/useFarmRecordRefresh";
import { areaTitle, isAreaSections, reportArea } from "@/lib/farm-report-areas";
import {useOperationsFeature} from "@/contexts/ManagerPeriodContext";
import { BusinessFinancialCharts, businessMoney } from "./BusinessFinancialCharts";
import { LivestockInventoryBreakdown } from "@/components/manager/LivestockInventoryBreakdown";
import { ArrowUpRight, RefreshCw, Tractor, Building2, Sparkles, Radio, ChevronRight, ClipboardList, CircleCheck, Plus, CalendarDays } from "lucide-react";
import type { getCeoOverview } from "@/lib/ceo-overview";
import { farmDateToday, farmProductLabel, farmTimestamp } from "@/lib/farm-products";

type Overview = Awaited<ReturnType<typeof getCeoOverview>>;
const number = (value: unknown) => Number(value).toLocaleString();
const money = businessMoney;
const label = (value: unknown) => String(value ?? "Unknown").replaceAll("_", " ");
const panel = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_20px_-12px_rgba(15,23,42,0.18)]";
const linkStyle = "inline-flex min-h-11 min-w-11 items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 focus-visible:outline-offset-4";
function Zone({ name, subtitle, href, icon, children }: { name: string; subtitle: string; href: string; icon: ReactNode; children: ReactNode }) {
  return <section className={`${panel} p-5 sm:p-6 min-w-0`} aria-label={name}><div className="flex items-start justify-between gap-3 mb-5"><div className="flex gap-3 items-center"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">{icon}</span><div><h2 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-slate-900">{name}</h2><p className="text-base text-slate-600 mt-1">{subtitle}</p></div></div><Link className={linkStyle} href={href} aria-label={`Open ${name}`}><ArrowUpRight className="h-4 w-4" /></Link></div>{children}</section>;
}
function Metric({ title, value, note }: { title: string; value: ReactNode; note?: string }) {
  return <div className="min-w-0"><p className="text-sm text-slate-500">{title}</p><p className="font-heading text-[28px] sm:text-4xl font-bold tracking-tight mt-2 text-slate-900 break-words">{value}</p>{note && <p className="text-base text-slate-600 mt-1 leading-relaxed">{note}</p>}</div>;
}
function Unavailable({ error }: { error: string }) { return <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 leading-relaxed">{error.replace(/\s*Reference:\s*[A-Z0-9_]+$/i, "")}</p>; }
function Empty({ children }: { children: ReactNode }) { return <p className="text-base text-slate-600 py-3 leading-relaxed">{children}</p>; }
function Distribution({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return <div><h3 className="text-sm font-semibold mb-3">{title}</h3>{total ? <ul className="space-y-3">{rows.map(row => <li key={row.name}><div className="flex justify-between text-sm mb-1.5"><span className="capitalize text-slate-500">{label(row.name)}</span><strong>{number(row.count)}</strong></div><div className="h-1.5 bg-slate-100 rounded-full overflow-hidden" aria-hidden="true"><div className="h-full bg-teal-500 rounded-full" style={{ width: `${row.count / total * 100}%` }} /></div></li>)}</ul> : <Empty>No leads in this period.</Empty>}</div>;
}

export function CeoDashboard() {
 const {enabled}=useOperationsFeature();
  const today = farmDateToday();
  const [preset,setPreset] = useState("month");
  function choosePreset(value:string){setPreset(value);if(value==="custom")return;const end=farmDateToday();const start=new Date(end+"T12:00:00Z");if(value==="week")start.setUTCDate(start.getUTCDate()-start.getUTCDay());const begin=value==="month"?end.slice(0,8)+"01":value==="week"?start.toISOString().slice(0,10):end;setFrom(begin);setTo(end);void load(begin,end);}
  const [from, setFrom] = useState(today.slice(0, 8) + "01"), [to, setTo] = useState(today);
  const [data, setData] = useState<Overview | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const applied = useRef({ from, to });
  const refreshRevision = useFarmRecordRefresh();
  async function load(start = from, end = to, background = false) {
    if (background && controller.current) return;
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    const timeout = setTimeout(() => active.abort("timeout"), 25000);
    if (!background) setLoading(true);
    setError("");
    try {
      if (!start || !end || start > end) throw new Error("Choose a valid date range.");
      const range = new URLSearchParams({ from: start, to: end });
      const response = await fetch("/api/ceo/overview?" + range, { cache: "no-store", signal: active.signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Dashboard data could not be loaded.");
      if (controller.current === active && !active.signal.aborted) {
        applied.current = { from: start, to: end };
        setData(result);
      }
    } catch (fault) {
      if (controller.current === active) {
        if (!background) setData(null);
        setError(background ? "The dashboard could not refresh. The last loaded figures are shown."
          : active.signal.reason === "timeout" ? "The dashboard took too long to respond. Please retry."
          : fault instanceof Error ? fault.message : "Dashboard data could not be loaded.");
      }
    } finally {
      clearTimeout(timeout);
      if (controller.current === active) {
        controller.current = null;
        if (!background) setLoading(false);
      }
    }
  }
  useEffect(() => {
    void load();
    return () => {
      const active = controller.current;
      controller.current = null;
      active?.abort();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (refreshRevision) void load(applied.current.from, applied.current.to, true);
  }, [refreshRevision]); // eslint-disable-line react-hooks/exhaustive-deps
  const farm = data?.farm.data, content = data?.content.data, property = data?.properties.data, crm = data?.crm.data;
  const pending = data?.operations.data?.pending ?? [];
  return <div className="min-h-full bg-[#f7f8f5] text-slate-900 pb-8">
    <header className="px-4 sm:px-6 lg:px-8 pt-5 pb-4 border-b border-slate-200/70"><div className="flex flex-wrap items-center justify-between gap-4"><div className="pl-12 lg:pl-0"><p className="text-sm font-semibold tracking-[0.18em] uppercase text-teal-700 mb-1">BossBimbz · Business overview</p><h1 className="font-heading font-bold text-2xl sm:text-[32px] tracking-tight">CEO Dashboard</h1></div><button onClick={() => void load()} disabled={loading} className="flex min-h-11 gap-2 items-center text-sm font-medium px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-teal-50 disabled:opacity-50" aria-label="Refresh dashboard"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button></div></header>
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1680px] mx-auto"><div className="flex flex-wrap items-end justify-between gap-4 mb-6"><div><h2 className="font-heading text-xl font-bold">Your businesses, at a glance.</h2>{enabled===true&&<Link className={linkStyle} href="/dashboard/funds">Funds, manager records and current approvals <ArrowUpRight className="h-3.5 w-3.5"/></Link>}<p className="text-base text-slate-600 mt-1">Performance, operations and decisions in one place.</p></div><form className="flex items-end flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void load(); }}><label className="text-sm text-slate-500">Period<select aria-label="Reporting preset" value={preset} onChange={e=>choosePreset(e.target.value)} className="block border rounded-lg p-2 min-h-11 mt-1"><option value="today">Today</option><option value="week">This week</option><option value="month">This month</option><option value="custom">Custom</option></select></label><label className="text-sm text-slate-500">From<input aria-label="Period start" type="date" required value={from} onChange={event => {setPreset("custom");setFrom(event.target.value);}} className="block mt-1 rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-700 max-w-[145px] min-h-11" /></label><label className="text-sm text-slate-500">To<input aria-label="Period end" type="date" required value={to} onChange={event => {setPreset("custom");setTo(event.target.value);}} className="block mt-1 rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-700 max-w-[145px] min-h-11" /></label><button className="rounded-lg bg-teal-700 text-white px-3 py-2 text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 min-h-11" disabled={loading}>Apply</button></form></div>
      {error && <Unavailable error={error} />}
      {loading ? <div role="status" aria-label="Loading dashboard" className="grid lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] gap-6"><div className={`${panel} h-96 animate-pulse`} /><div className={`${panel} h-64 animate-pulse`} /><span className="sr-only">Loading dashboard…</span></div> : data && <>
      <p className="text-sm text-slate-500 mb-4">Reporting dates {dashboardDate(data.scope.from)} to {dashboardDate(data.scope.to)} · Updated {farmTimestamp(data.generatedAt)}</p>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]"><div className="space-y-6 min-w-0">
        <Zone name="PRIMEFIELD" subtitle="Farm performance & current stock" href={`/dashboard/farm/control?from=${data.scope.from}&to=${data.scope.to}`} icon={<Tractor className="h-5 w-5" />}>
          {enabled===true&&<FarmControl compact range={data.scope}/>}
          <section className="mt-6 border-t border-slate-200 pt-4" aria-label="Primefield farm figures">
          {data.farm.error ? <Unavailable error={data.farm.error} /> : farm && <>
            <CeoFarmLedger farm={farm} funding={data.funding} scope={data.scope} />
            <details className="mt-4 min-w-0 rounded-xl border border-slate-200 p-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Farm trends and feed stock</summary>
            <BusinessFinancialCharts title="Farm financial trends" data={{currency:"NGN",daily:farm.finance.daily??[],income_breakdown:farm.finance.sales_by_product??[],expense_breakdown:farm.finance.expenses_by_category??[]}}/>
            <LivestockInventoryBreakdown /><section aria-label="Feed inventory" className="mb-5 rounded-xl bg-teal-50/50 p-4"><h3 className="text-sm font-semibold mb-2">Feed Inventory</h3>{farm.feedError?<Unavailable error={farm.feedError}/>:farm.feed?.length?<div className="grid gap-2 sm:grid-cols-2">{farm.feed.map(row=><p className="flex flex-wrap justify-between gap-2 text-sm py-2 border-b border-teal-100" key={String(row.id)}><span className="capitalize">{row.feed_type==="fish"?"Fish":farmProductLabel(String(row.feed_type))} · {String(row.feed_source)}</span><strong>{row.initialized_at&&row.current_bags!=null?`${number(row.current_bags)} bags`:"Opening count required"}</strong></p>)}</div>:<Empty>No feed types recorded. A real opening count is required before bags can be reported.</Empty>}<Link className={linkStyle} href="/dashboard/farm/feed-stock">View feed stock & history <ArrowUpRight className="h-3.5 w-3.5"/></Link></section></details>

          </>}
          </section>
        </Zone>
        <Zone name="ULTRATIDY" subtitle="Recorded cleaning income and expenses · CAD" href={`/dashboard/ultratidy?from=${data.scope.from}&to=${data.scope.to}`} icon={<Sparkles className="h-5 w-5"/>}>
          {data.ultratidy?.error?<Unavailable error={data.ultratidy.error}/>:data.ultratidy?.data?<><div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-5"><Metric title="Recorded income" value={money(data.ultratidy.data.revenue,"CAD")}/><Metric title="Recorded expenses" value={money(data.ultratidy.data.total_expenses,"CAD")}/><Metric title="Recorded operating result" value={money(data.ultratidy.data.operational_net,"CAD")}/></div><p className="text-sm text-slate-500 mt-4">Latest income: {data.ultratidy.data.last_income_date??"None"}; latest expense: {data.ultratidy.data.last_expense_date??"None"}.</p><BusinessFinancialCharts data={data.ultratidy.data} title="Cleaning finances"/></>:<Empty>Cleaning financial data unavailable.</Empty>}
        </Zone>
        <Zone name="DBA" subtitle="Recorded academy product sales" href={`/dashboard/dba?from=${data.scope.from}&to=${data.scope.to}`} icon={<ClipboardList className="h-5 w-5"/>}>
          {data.dba?.error?<Unavailable error={data.dba.error}/>:data.dba?.data?<><div className="grid sm:grid-cols-2 gap-4"><Metric title="Recorded sales amount" value={money(data.dba.data.revenue,null)}/><Metric title="Sales recorded" value={number(data.dba.data.income_count)}/></div><p className="mt-4 text-sm text-slate-600">Currency is not recorded in this sales ledger. Costs and profit are unavailable; these sales are not combined with other currencies.</p><BusinessFinancialCharts data={data.dba.data} title="DBA recorded sales" incomeOnly/></>:<Empty>DBA sales data unavailable.</Empty>}
        </Zone>
        <div className="space-y-6">
          <Zone name="BOSSBIMZ" subtitle="Content & audience performance" href={`/dashboard/content?from=${data.scope.from}&to=${data.scope.to}`} icon={<Radio className="h-5 w-5" />}>
            {data.content.error ? <Unavailable error={data.content.error} /> : content && <><div className="grid grid-cols-2 gap-4 mb-5"><Metric title="Content published" value={number(content.published)} /><Metric title="Leads" value={number(content.leads)} /></div><div className="space-y-3">{content.accounts.length ? content.accounts.map(row => <div key={`${row.platform}:${row.account_id ?? ""}`} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-semibold capitalize">{label(row.platform)}</p><div className="grid grid-cols-2 gap-3 mt-2"><p className="text-sm text-slate-500">Followers <strong className="block mt-1 text-base text-slate-900">{row.followers == null ? "Unavailable" : number(row.followers)}</strong></p><p className="text-sm text-slate-500">Reach <strong className="block mt-1 text-base text-slate-900">{row.reach == null ? "Unavailable" : number(row.reach)}</strong></p></div><p className="text-sm text-slate-500 mt-2">Snapshot: {String(row.metric_date)} · {label(row.source)}</p></div>) : <Empty>No audience snapshots recorded. Add an account observation in Content Manager.</Empty>}</div><div className="mt-4 pt-3 border-t border-slate-100">{content.sales.length ? content.sales.map(row => <div key={row.currency} className="text-sm space-y-2 mb-3"><p className="flex justify-between gap-2"><span>Mentorship sales</span><strong>{money(row.mentorship, row.currency)}</strong></p><p className="flex justify-between gap-2"><span>Affiliate sales</span><strong>{money(row.affiliate, row.currency)}</strong></p></div>) : <Empty>No mentorship or affiliate sales in this period.</Empty>}</div></>}
            {content?.analytics?.map(row=><BusinessFinancialCharts key={row.currency} data={row} title="Content sales" incomeOnly/>)}
            {!!content?.audience_growth?.length&&<ul className="mt-4 text-sm">{content.audience_growth.map(row=><li key={`${row.platform}:${row.account_id}`} className="py-2">{String(row.platform)} followers change: {row.change===null?"Comparable baseline unavailable":number(row.change)}</li>)}</ul>}
            {!!content?.leads_by_status?.length&&<div className="mt-4"><h3 className="text-sm font-semibold">Current status of leads recorded in this period</h3>{content.leads_by_status.map(row=><p className="text-sm py-2" key={row.name}>{row.name}: {row.value}</p>)}</div>}
            {!!content?.sales_by_content?.length&&<div className="mt-4"><h3 className="text-sm font-semibold">Sales attribution by content and currency</h3>{content.sales_by_content.map(row=><p className="text-sm py-2 break-words" key={row.name}>{row.name}: {row.value.toFixed(2)}</p>)}</div>}
            <p className="text-sm text-slate-500 mt-3">Audience values are account snapshots as at the end date. Costs and full profit are not established by this ledger.</p>
          </Zone>
          <Zone name="PROPERTIES" subtitle="Rental portfolio & maintenance" href={`/dashboard/properties?from=${data.scope.from}&to=${data.scope.to}`} icon={<Building2 className="h-5 w-5" />}>
            {data.properties.error ? <Unavailable error={data.properties.error} /> : property && <><div className="grid grid-cols-2 gap-x-4 gap-y-5"><Metric title="Active properties" value={number(property.properties)} /><Metric title="Vacancies" value={number(property.vacancies)} note={`${number(property.units)} units currently recorded`} /><Metric title="Open maintenance" value={number(property.openMaintenance)} /><Metric title="Open repairs" value={number(property.openRepairs)} /></div><div className="mt-5 pt-4 border-t border-slate-100">{property.finances.length ? property.finances.map(row => <div className="text-sm space-y-2 mb-4" key={row.currency}><p className="flex justify-between gap-2"><span>Rent collected</span><strong>{money(row.rent, row.currency)}</strong></p><p className="flex justify-between gap-2"><span>Expenses</span><strong>{money(row.expenses, row.currency)}</strong></p><p className="flex justify-between gap-2 text-teal-800"><span>Net rent</span><strong>{money(row.net, row.currency)}</strong></p></div>) : <Empty>No rent or expense entries in this period.</Empty>}</div></>}
            {property&&<p className="text-sm text-slate-500 mt-4">Current occupancy: {property.occupied??0} of {property.units} total units ({property.occupancy_rate==null?"Unavailable":property.occupancy_rate.toFixed(1)+"%"}). Includes unavailable units in the denominator. Historical occupancy and overdue rent are unavailable without authoritative schedules.</p>}
            {property?.analytics?.map(row=><BusinessFinancialCharts key={row.currency} data={row} title="Property cash flow"/>)}
          </Zone>
        </div>

        <section className={`${panel} p-5 sm:p-6`} aria-label="CRM activity"><div className="flex justify-between gap-3 mb-4"><h2 className="font-heading font-bold text-xl">Recent leads</h2><Link href="/dashboard/leads" className={linkStyle}>View CRM <ArrowUpRight className="h-3.5 w-3.5" /></Link></div>{data.crm.error ? <Unavailable error={data.crm.error} /> : crm && <><div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-500 mb-4"><p><strong className="text-slate-800">{number(crm.leads)}</strong> leads in period</p><p><strong className="text-slate-800">{number(crm.publishedPosts)}</strong> published posts</p><p><strong className="text-slate-800">{number(crm.dbaSalesCount)}</strong> DBA sales in period</p></div><div className="grid sm:grid-cols-2 gap-6 mb-5 pb-5 border-b border-slate-100"><Distribution title="Leads by status" rows={crm.leadsByStatus} /><Distribution title="Leads by business" rows={crm.leadsByBusiness} /></div>{crm.recentLeads.length ? <div className="divide-y divide-slate-100">{crm.recentLeads.map(row => <Link key={String(row.id)} href={`/dashboard/leads/${row.id}`} className="flex justify-between items-center gap-3 py-3 hover:text-teal-700"><div className="min-w-0"><p className="text-sm font-medium break-words">{String(row.name)}</p><p className="text-base text-slate-600 mt-1 break-words">{label(row.business)} · {label(row.service)}</p></div><span className="text-sm rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 shrink-0">{label(row.status)}</span></Link>)}</div> : <Empty>No leads yet. Customer inquiries will appear here.</Empty>}</>}</section>
      </div>
      <aside className="space-y-6 min-w-0" aria-label="Decisions and activity">
        {enabled===true&&<FarmMoneyCard/>}
        <section className={`${panel} overflow-hidden`}><div className="bg-[#211f30] text-white p-5"><p className="text-sm uppercase tracking-[0.16em] text-white/70">Primefield operations</p><div className="flex justify-between items-center gap-3 mt-2"><h2 className="font-heading text-xl font-bold">Decision desk</h2><ClipboardList className="h-5 w-5 text-primary" /></div><p className="text-sm mt-2 text-white/70 leading-relaxed">Review requests, record your decision and follow through.</p></div><div className="p-5">{data.operations.error ? <Unavailable error={data.operations.error} /> : <>{pending.length ? <div className="space-y-4">{pending.slice(0, 5).map(row => <Link key={String(row.id)} href={`/dashboard/farm/operational-requests?request_id=${String(row.id)}`} className="block group"><div className="flex justify-between gap-2 text-sm text-slate-500"><span className="uppercase tracking-wider">{label(row.category)}</span><span className={row.status === "pending" ? "text-amber-700" : "text-teal-700"}>{row.status === "pending" ? "Decision needed" : "Follow-up"}</span></div><p className="text-sm font-medium mt-1 leading-relaxed line-clamp-3 break-words group-hover:text-teal-700">{String(row.description)}</p>{row.action_taken&&<p className="mt-2 break-words text-sm text-slate-600">{String(row.action_taken)}</p>}<p className="text-base text-slate-600 mt-1 break-all">Submitted by {String(row.requester_name??"Name not recorded")} · {typeof row.created_at==="string"?farmTimestamp(row.created_at):dashboardDate(row.request_date)}</p>{row.report_id&&<span className="text-sm mt-1 text-teal-700">Linked daily report</span>}</Link>)}</div> : <div className="py-3"><CircleCheck className="h-6 w-6 text-teal-600 mb-3" /><p className="text-sm font-medium">No outstanding requests</p><p className="text-base text-slate-600 mt-1 leading-relaxed">New requests will appear here when the farm manager submits them.</p></div>}<Link className={`${linkStyle} mt-5`} href="/dashboard/farm/operational-requests">View all requests <ArrowUpRight className="h-3.5 w-3.5" /></Link></>}</div></section>
        <section className={panel + " p-5"}>
          <h2 className="mb-4 font-heading text-xl font-bold">Latest farm reports</h2>
          {data.operations.error ? <Unavailable error={data.operations.error} /> : data.operations.data?.recentReports.length ?
            <ul className="divide-y divide-slate-100">{data.operations.data.recentReports.map(row => {
              const area = isAreaSections(row.sections) ? reportArea(row.sections.area) : undefined;
              const reviewed = Boolean(row.reviewed_at);
              const title = area ? areaTitle(area) : "Farm report";
              return <li key={String(row.id)}>
                <Link href={"/dashboard/farm/daily-reports?report_id=" + encodeURIComponent(String(row.id))}
                  className="flex min-h-11 items-center justify-between gap-3 py-3 hover:text-teal-800">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{title}</p>
                    <p className="text-sm text-slate-600">{dashboardDate(row.report_date)}</p>
                    {!area && typeof row.submitted_at === "string" && <p className="text-xs text-slate-600">Submitted {farmTimestamp(row.submitted_at)}</p>}
                    <p className={"mt-1 text-sm font-medium " + (reviewed ? "text-emerald-800" : "text-amber-800")}>{reviewed ? "Reviewed" : "Awaiting review"}</p>
                  </div>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </li>;
            })}</ul> : <Empty>No submitted reports yet.</Empty>}
          <Link className={linkStyle + " mt-2"} href="/dashboard/farm/daily-reports">Report history <ArrowUpRight className="h-3.5 w-3.5" /></Link>
        </section>
        <section className={`${panel} p-5`}><h2 className="font-heading text-xl font-bold mb-3">Quick actions</h2><div className="space-y-1">{[{href:"/dashboard/leads?new=true",title:"Add Lead",icon:Plus},{href:"/dashboard/blog/new",title:"New Blog Post",icon:Plus},{href:"/dashboard/appointments",title:"View Appointments",icon:CalendarDays},{href:"/dashboard/dba/products/new",title:"Add DBA Product",icon:Plus}].map(action => <Link key={action.href} href={action.href} className="flex min-h-11 gap-3 items-center py-3 text-sm font-medium hover:text-teal-700"><action.icon className="h-4 w-4 text-slate-400" />{action.title}<ChevronRight className="h-3.5 w-3.5 ml-auto text-slate-400" /></Link>)}</div>{crm && <p className="text-sm mt-3 pt-3 border-t border-slate-100 text-slate-500">{number(crm.pendingAppointments)} pending appointments</p>}</section>
      </aside></div></>}
    </div>
  </div>;
}
