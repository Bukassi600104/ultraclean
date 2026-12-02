"use client";
import { useMemo, useState } from "react";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { lagosToday, money, roleLabel, type WalletEntry } from "@/lib/staff-wallet";
import { entryTitle, useWalletData } from "@/components/wallet/StaffWalletPanel";
import { SalesStatement } from "@/components/wallet/CeoSalesMoney";

const field = "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base";

/** Every naira into and out of the farm wallets, day by day, with who it belongs to. */
export default function WalletStatementPage() {
  const today = lagosToday();
  const [from, setFrom] = useState(today.slice(0, 8) + "01"), [to, setTo] = useState(today);
  const { data, loadError, load } = useWalletData(`?from=${from}&to=${to}`);
  const days = useMemo(() => {
    const map = new Map<string, WalletEntry[]>();
    for (const e of data?.entries || []) map.set(e.date, [...(map.get(e.date) || []), e]);
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [data]);
  const sum = (list: { amount: string }[], sign: 1 | -1) => list.reduce((s, e) => s + (Math.sign(Number(e.amount)) === sign ? Number(e.amount) : 0), 0);
  const all = data?.entries || [];
  const owner = (id: string) => data?.wallets.find(w => w.id === id);

  return <div className="space-y-6">
    <DashboardHeader title="Daily statement" subtitle="Farm sales money and farm wallets, day by day" />
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-medium">From<input type="date" max={to} className={field + " block"} value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="text-sm font-medium">To<input type="date" min={from} max={today} className={field + " block"} value={to} onChange={e => setTo(e.target.value)} /></label>
    </div>
    <h2 className="text-lg font-semibold">Sales money</h2>
    <SalesStatement from={from} to={to} />
    <h2 className="pt-2 text-lg font-semibold">Farm wallets</h2>
    {loadError && <p role="alert" className="text-red-700">{loadError} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p>}
    {!data && !loadError && <p className="text-slate-600">Loading…</p>}
    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">Money in</p><p className="text-2xl font-bold text-emerald-800">{money(sum(all, 1))}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">Money out</p><p className="text-2xl font-bold text-red-700">{money(-sum(all, -1))}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">Money in wallets now</p><p className="text-2xl font-bold">{money(data.wallets.reduce((s, w) => s + Number(w.balance), 0))}</p></div>
      </div>
      {days.length === 0 ? <p className="text-sm text-slate-600">No wallet money moved in these dates.</p> : days.map(([day, list]) => <section key={day} className="rounded-xl border bg-white">
        <header className="flex flex-wrap justify-between gap-2 border-b px-4 py-3"><h2 className="font-semibold">{day}</h2><p className="text-sm text-slate-600">In {money(sum(list, 1))} · Out {money(-sum(list, -1))}</p></header>
        <ul className="divide-y">{list.map(e => { const w = owner(e.wallet_id); return <li key={e.event_id + e.wallet_id} className="flex items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0"><p className="font-medium">{entryTitle(e)}</p><p className="text-xs text-slate-600">{w ? w.owner_name + " · " + roleLabel(w.owner_role) : ""}{e.paid_to ? " · Paid to " + e.paid_to : ""}{e.recorded_by ? " · Recorded by " + e.recorded_by : ""}</p></div>
          <p className={"shrink-0 font-semibold " + (Number(e.amount) < 0 ? "text-red-700" : "text-emerald-800")}>{Number(e.amount) > 0 ? "+" : ""}{money(e.amount)}</p>
        </li>; })}</ul>
      </section>)}
    </>}
  </div>;
}
