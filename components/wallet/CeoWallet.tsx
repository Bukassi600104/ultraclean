"use client";
// Bimbo's view of the farm wallets: every wallet, money requests, Send money, and the handover check.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { lagosToday, money, requestStatusLabel, roleLabel, type WalletData } from "@/lib/staff-wallet";
import { WalletHistory, useWalletAction, useWalletData } from "@/components/wallet/StaffWalletPanel";

const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";
const primary = "min-h-11 rounded-lg bg-[#0BBDB2] px-4 font-semibold text-white hover:bg-[#09a69c] disabled:opacity-50";
type Preset = { owner_id?: string; amount?: string; request_id?: string };

function SendMoney({ data, preset, onClose, send, busy, error }: { data: WalletData; preset: Preset; onClose: () => void; send: ReturnType<typeof useWalletAction>["send"]; busy: boolean; error: string }) {
  const [owner, setOwner] = useState(preset.owner_id || ""), [amount, setAmount] = useState(preset.amount || ""), [date, setDate] = useState(lagosToday()), [note, setNote] = useState("");
  const wallet = data.wallets.find(w => w.owner_id === owner);
  return <form className="space-y-3 rounded-xl border bg-white p-4" onSubmit={async e => {
    e.preventDefault();
    const payload = { ...(wallet ? { wallet_id: wallet.id } : { owner_id: owner, business: "farm" }), amount, date, note, ...(preset.request_id ? { request_id: preset.request_id } : {}) };
    if (await send("send", payload, "Money sent. It is in the wallet now.")) onClose();
  }}>
    <h2 className="font-semibold">Send money to a wallet</h2>
    <label className="block text-sm font-medium">Send to<select required disabled={!!preset.request_id} className={field} value={owner} onChange={e => setOwner(e.target.value)}><option value="">Choose the person</option>{data.staff.map(s => <option key={s.owner_id} value={s.owner_id}>{s.name} · {roleLabel(s.role)}</option>)}</select></label>
    <label className="block text-sm font-medium">Amount (₦)<input required inputMode="decimal" className={field} value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} /></label>
    <label className="block text-sm font-medium">Date sent<input type="date" required max={lagosToday()} className={field} value={date} onChange={e => setDate(e.target.value)} /></label>
    <label className="block text-sm font-medium">Note (optional)<input className={field} value={note} onChange={e => setNote(e.target.value)} /></label>
    <p className="text-xs text-slate-600">The money shows in the wallet straight away and counts as farm funding.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-2"><button disabled={busy} className={primary}>{busy ? "Sending…" : "Send money"}</button><button type="button" onClick={onClose} className="min-h-11 rounded-lg border px-4">Cancel</button></div>
  </form>;
}

export function CeoWallet() {
  const { data, loadError, load } = useWalletData();
  const { send, busy, error, notice, setError } = useWalletAction(load);
  const [sending, setSending] = useState<Preset | null>(null);
  const [openWallet, setOpenWallet] = useState<string | null>(null);
  const [declining, setDeclining] = useState<string | null>(null), [reason, setReason] = useState("");
  const total = useMemo(() => (data?.wallets || []).reduce((sum, w) => sum + Number(w.balance), 0), [data]);
  if (!data) return loadError ? <p role="alert" className="text-red-700">{loadError} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p> : <p className="text-slate-600">Loading wallets…</p>;
  const waiting = data.requests.filter(r => r.status === "open");
  const walletOf = (walletId: string) => data.wallets.find(w => w.id === walletId);
  const startSend = (preset: Preset) => { setError(""); setSending(preset); };

  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><CardContent className="p-4"><p className="text-sm text-slate-600">Money in all farm wallets</p><p className="text-2xl font-bold">{money(total)}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-sm text-slate-600">Requests waiting for you</p><p className="text-2xl font-bold">{waiting.length}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-sm text-slate-600">Cash handovers that do not match</p><p className={"text-2xl font-bold " + (data.handover_gaps.length ? "text-amber-700" : "")}>{data.handover_gaps.length}</p></CardContent></Card>
    </div>
    <div className="flex flex-wrap gap-2"><button className={primary} onClick={() => startSend({})}>Send money</button><Link href="/dashboard/wallet/statement" className="inline-flex min-h-11 items-center rounded-lg border bg-white px-4 font-semibold">Daily statement</Link><Link href="/dashboard/wallet/close-out" className="inline-flex min-h-11 items-center rounded-lg border bg-white px-4 font-semibold">Old items to close out</Link></div>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {error && !sending && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {sending && <SendMoney key={JSON.stringify(sending)} data={data} preset={sending} onClose={() => setSending(null)} send={send} busy={busy} error={error} />}

    {data.handover_gaps.length > 0 && <section className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h2 className="font-semibold text-amber-900">Cash from Procurement Manager does not match</h2>
      <ul className="space-y-1 text-sm text-amber-900">{data.handover_gaps.map(g => <li key={g.wallet_id}>{Number(g.difference) > 0
        ? <>The Procurement Manager gave <b>{money(g.difference)}</b> to {g.owner_name} that {g.owner_name} has not recorded as received.</>
        : <>{g.owner_name} recorded <b>{money(-Number(g.difference))}</b> more than the Procurement Manager recorded giving.</>}</li>)}</ul>
    </section>}

    <section className="space-y-2"><h2 className="text-lg font-semibold">Requests for money</h2>
      {waiting.length === 0 ? <p className="text-sm text-slate-600">No requests waiting.</p> : <ul className="space-y-2">{waiting.map(r => { const w = walletOf(r.wallet_id); return <li key={r.id} className="rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{r.owner_name} asks for {money(r.amount)}</p><p className="text-sm text-slate-600">{r.note || "No note"} · {r.created_at.slice(0, 10)}{w ? " · Wallet now " + money(w.balance) : ""}</p></div>
          <div className="flex gap-2"><button className={primary} disabled={busy} onClick={() => startSend({ owner_id: w?.owner_id, amount: r.amount, request_id: r.id })}>Send money</button><button disabled={busy} className="min-h-11 rounded-lg border px-3" onClick={() => { setDeclining(r.id); setReason(""); }}>Decline</button></div></div>
        {declining === r.id && <form className="mt-3 flex flex-wrap gap-2" onSubmit={async e => { e.preventDefault(); if (await send("decline_request", { request_id: r.id, note: reason }, "Request declined.")) setDeclining(null); }}><input className={field + " flex-1"} placeholder="Reason (optional)" value={reason} onChange={e => setReason(e.target.value)} /><button disabled={busy} className="min-h-11 rounded-lg border border-red-300 px-3 text-red-800">Decline request</button></form>}
      </li>; })}</ul>}
    </section>

    <section className="space-y-2"><h2 className="text-lg font-semibold">Wallets</h2>
      {data.wallets.length === 0 ? <p className="text-sm text-slate-600">No wallets yet. A wallet starts when a farm manager or the Procurement Manager opens it, or when you send them money.</p> :
      <ul className="space-y-2">{data.wallets.map(w => <li key={w.id} className="rounded-xl border bg-white">
        <button className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" aria-expanded={openWallet === w.id} onClick={() => setOpenWallet(openWallet === w.id ? null : w.id)}>
          <span><span className="font-semibold">{w.owner_name}</span> <span className="text-sm text-slate-600">· {roleLabel(w.owner_role)}{w.owner_suspended ? " · account suspended" : ""}{!w.onboarded ? " · not set up yet" : ""}</span>
            <span className="block text-xs text-slate-600">Received {money(w.received)} · Spent {money(w.spent)}{Number(w.given) > 0 ? " · Given to managers " + money(w.given) : ""}{w.open_requests ? " · " + w.open_requests + " request waiting" : ""}</span></span>
          <span className={"text-xl font-bold " + (Number(w.balance) <= 0 ? "text-slate-500" : "")}>{money(w.balance)}</span>
        </button>
        {openWallet === w.id && <div className="space-y-3 border-t p-4">
          <button className={primary} onClick={() => startSend({ owner_id: w.owner_id })}>Send money to {w.owner_name}</button>
          <WalletHistory entries={data.entries.filter(e => e.wallet_id === w.id)} currency={w.currency} />
        </div>}
      </li>)}</ul>}
    </section>

    {data.requests.some(r => r.status !== "open") && <details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-semibold">Answered requests (last 60 days)</summary>
      <ul className="mt-2 divide-y text-sm">{data.requests.filter(r => r.status !== "open").map(r => <li key={r.id} className="py-2">{r.owner_name} · {money(r.amount)} · {requestStatusLabel[r.status]}{r.decision_note ? " · " + r.decision_note : ""}</li>)}</ul></details>}
  </div>;
}
