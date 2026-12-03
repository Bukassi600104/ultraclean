"use client";
// Bimbo's view of farm sales money: who holds it, the bank, every movement by day, and the close-out list.
import Link from "next/link";
import { useState } from "react";
import { money, type SalesEntry } from "@/lib/staff-wallet";
import { DepositForm, salesEntryTitle, useSalesMoney, useSalesMoneyAction } from "@/components/wallet/SalesMoney";

const primary = "bg-[#0BBDB2] text-white hover:bg-[#09a69c]";

/** Sales money for the chosen dates, grouped by day. */
export function SalesStatement({ from, to }: { from: string; to: string }) {
  const { data, loadError, load } = useSalesMoney(`?from=${from}&to=${to}`);
  if (loadError) return <p role="alert" className="text-red-700">{loadError} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p>;
  if (!data) return <p className="text-slate-600">Loading sales money…</p>;
  const byDay = new Map<string, SalesEntry[]>();
  for (const e of data.entries) byDay.set(e.date, [...(byDay.get(e.date) || []), e]);
  const days = Array.from(byDay.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  const sales = data.entries.filter(e => e.kind === "sale").reduce((s, e) => s + Number(e.amount), 0);
  const banked = data.entries.filter(e => e.kind === "deposit" && Number(e.amount) > 0).reduce((s, e) => s + Number(e.amount), 0);
  const bank = data.holders.find(h => h.is_bank), outside = data.holders.filter(h => !h.is_bank && Number(h.balance) !== 0);
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">Sales paid</p><p className="text-2xl font-bold text-emerald-800">{money(sales)}</p></div>
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">Paid into the bank</p><p className="text-2xl font-bold">{money(banked)}</p></div>
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">In the bank now (Primefield Account)</p><p className="text-2xl font-bold">{money(bank?.balance || 0)}</p></div>
    </div>
    {outside.length > 0 && <div className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Sales money not in the bank yet</h3><ul className="mt-2 divide-y text-sm">{outside.map(h => <li key={h.id} className="flex justify-between gap-2 py-2"><span>{h.name}</span><span className="font-semibold">{money(h.balance)}</span></li>)}</ul></div>}
    {days.length === 0 ? <p className="text-sm text-slate-600">No sales money moved in these dates.</p> : days.map(([day, list]) => <section key={day} className="rounded-xl border bg-white">
      <header className="flex flex-wrap justify-between gap-2 border-b px-4 py-3"><h3 className="font-semibold">{day}</h3></header>
      <ul className="divide-y">{list.filter(e => Number(e.amount) > 0 || e.kind === "spent" || e.kind === "correction").map(e => <li key={e.event_id + e.account_id} className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0"><p className="font-medium">{salesEntryTitle(e)}</p><p className="text-xs text-slate-600">{e.note && e.kind !== "sale" ? e.note : ""}{e.recorded_by ? (e.note && e.kind !== "sale" ? " · " : "") + "Recorded by " + e.recorded_by : ""}</p></div>
        <p className={"shrink-0 font-semibold " + (Number(e.amount) < 0 ? "text-red-700" : "")}>{money(Math.abs(Number(e.amount)))}</p>
      </li>)}</ul>
    </section>)}
  </div>;
}

/** Old items Bimbo needs to settle, each with one clear action. */
export function CloseOutList() {
  const { data, loadError, load } = useSalesMoney();
  const { send, busy, error, notice, setError } = useSalesMoneyAction(load);
  const [open, setOpen] = useState<string | null>(null);
  if (loadError) return <p role="alert" className="text-red-700">{loadError} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p>;
  if (!data?.closeout) return <p className="text-slate-600">Loading…</p>;
  const c = data.closeout;
  const stuck = c.pending_expenses.reduce((s, p) => s + Number(p.amount), 0);
  const managerCash = data.holders.filter(h => h.holder_type === "manager" && Number(h.balance) > 0);
  const otherCeo = data.holders.filter(h => h.is_other_ceo && Number(h.balance) > 0);
  const waiting = c.unconfirmed_transfers.reduce((s, t) => s + Number(t.amount), 0);
  const done = !c.pending_expenses.length && !managerCash.length && !otherCeo.length && !c.unconfirmed_transfers.length && !c.open_purchases.length;
  const card = "space-y-3 rounded-xl border bg-white p-4";
  return <div className="space-y-4">
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {error && !open && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {done && <p className="rounded-xl border bg-white p-4 text-slate-700">Nothing is left to close out.</p>}

    {c.pending_expenses.length > 0 && <section className={card}>
      <h2 className="font-semibold">Expenses waiting for you: {money(stuck)}</h2>
      <p className="text-sm text-slate-600">These were recorded by a manager but are not in the farm totals yet. Open each one and confirm who paid it, or decline it.</p>
      <ul className="divide-y text-sm">{c.pending_expenses.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span><b>{money(p.amount)}</b> · {p.paid_to || "Paid to not given"} · {p.description || p.category || p.kind}<span className="block text-xs text-slate-600">{p.date}{p.manager ? " · Recorded by " + p.manager : ""}</span></span>
        <Link className="inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold" href={`/dashboard/funds?business=farm&funding_id=${p.id}#funding-reviews`}>Review</Link>
      </li>)}</ul>
    </section>}

    {managerCash.map(h => <section key={h.id} className={card}>
      <h2 className="font-semibold">Sales cash with {h.name}: {money(h.balance)}</h2>
      <p className="text-sm text-slate-600">Sales money should be in the bank. Record it once it has been paid in.</p>
      {open === h.id ? <DepositForm max={Number(h.balance)} sourceId={h.id} onDone={() => setOpen(null)} send={send} busy={busy} error={error} title={"Paid into the bank by " + h.name} button={primary} />
        : <button className={"min-h-11 rounded-lg px-4 font-semibold " + primary} onClick={() => { setError(""); setOpen(h.id); }}>Record as paid into the bank</button>}
    </section>)}

    {otherCeo.map(h => <section key={h.id} className={card}>
      <h2 className="font-semibold">Sales money under a second CEO login: {money(h.balance)}</h2>
      <p className="text-sm text-slate-600">These sales were recorded while signed in with another CEO login (“{h.name}”). Move the money to the main CEO account so there is one CEO holder. Nothing earlier is changed; the move is logged.</p>
      <button disabled={busy} className={"min-h-11 rounded-lg px-4 font-semibold disabled:opacity-50 " + primary} onClick={() => { const today = new Date(Date.now() + 3600_000).toISOString().slice(0, 10); void send("move_to_me", { source_account_id: h.id, amount: String(Number(h.balance)), date: today, note: "Second CEO login closed out" }, "Moved to the main CEO account."); }}>Move {money(h.balance)} to the main CEO account</button>
    </section>)}

    {c.unconfirmed_transfers.length > 0 && <section className={card}>
      <h2 className="font-semibold">Money sent but not confirmed by the manager: {money(waiting)}</h2>
      <p className="text-sm text-slate-600">The manager has not pressed “Confirm receipt” for these. Until he does, he cannot use this money for expenses. Ask him to confirm them in Cash Summary on the farm app, or correct the transfer in Funds if it was not sent.</p>
      <ul className="divide-y text-sm">{c.unconfirmed_transfers.map(t => <li key={t.event_id} className="py-2"><b>{money(t.amount)}</b> · {t.note || "No note"}<span className="block text-xs text-slate-600">{t.date} · {t.manager.replace(/ awaiting receipt$/, "")}</span></li>)}</ul>
      <Link className="inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold" href="/dashboard/funds?business=farm">Open Funds</Link>
    </section>}

    {c.open_purchases.length > 0 && <section className={card}>
      <h2 className="font-semibold">Approved purchases with no payment recorded</h2>
      <ul className="divide-y text-sm">{c.open_purchases.map(p => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><b>{money(p.total)}</b> · {p.supplier || "Supplier not given"} · {p.description}<span className="block text-xs text-slate-600">{p.date}</span></span><Link className="inline-flex min-h-11 items-center rounded-lg border px-3 font-semibold" href={`/dashboard/farm/purchases?purchase_id=${p.id}`}>Open</Link></li>)}</ul>
    </section>}
  </div>;
}
