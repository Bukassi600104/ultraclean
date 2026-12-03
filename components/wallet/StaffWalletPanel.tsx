"use client";
// The farm wallet screen, for farm managers and Sales and Procurement. Property and content have no wallet.
// Only the signed-in person's own wallet is shown. Money requests go to the CEO only.
import { useCallback, useEffect, useRef, useState } from "react";
import { lagosToday, money, requestStatusLabel, walletKindLabel, type WalletData, type WalletEntry, type WalletOperation } from "@/lib/staff-wallet";

type Tone = "farm" | "teal";
const tones = {
  farm: { button: "bg-emerald-800 text-white hover:bg-emerald-900", soft: "bg-emerald-50 text-emerald-900", link: "text-emerald-800" },
  teal: { button: "bg-teal-700 text-white hover:bg-teal-800", soft: "bg-teal-50 text-teal-900", link: "text-teal-800" },
};
const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";

/** Sends one wallet action. The same retry identifier is kept until the server gives a clear answer, so nothing is recorded twice. */
export function useWalletAction(onDone: () => void) {
  const pending = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const send = useCallback(async (operation: WalletOperation, payload: Record<string, unknown>, success: string) => {
    const key = operation + JSON.stringify(payload);
    const requestId = pending.current[key] ||= crypto.randomUUID();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/wallet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, payload, request_id: requestId }) });
      const data = await response.json().catch(() => ({}));
      if (response.status >= 500) throw Error(data.error || "The wallet is unavailable. Your entry is kept; press the button again.");
      delete pending.current[key];
      if (!response.ok) { setError(data.error || "This was not saved."); return false; }
      setNotice(success); onDone(); return true;
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No connection. Your entry is kept; press the button again when you are online.");
      return false;
    } finally { setBusy(false); }
  }, [onDone]);
  return { send, busy, error, notice, setError };
}

/** Loads wallet data and keeps it current: refreshes every 30 seconds and when the page comes back into view. */
export function useWalletData(query = "", enabled = true) {
  const [data, setData] = useState<WalletData | null>(null), [loadError, setLoadError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet" + query, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body.error || "The wallet could not be loaded.");
      if (!Array.isArray(body?.wallets) || !Array.isArray(body?.entries) || !Array.isArray(body?.requests)) throw Error("The wallet could not be loaded. Please try again.");
      setData({ handover_gaps: [], managers: [], staff: [], ...body }); setLoadError("");
    } catch (e) { setLoadError(e instanceof Error ? e.message : "The wallet could not be loaded."); }
  }, [query]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000);
    const focus = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", focus); window.addEventListener("focus", focus);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", focus); window.removeEventListener("focus", focus); };
  }, [load, enabled]);
  return { data, loadError, load };
}

export function entryTitle(entry: WalletEntry) {
  if (entry.kind === "spent") return entry.description ? "Spent on " + entry.description : "Spent";
  if (entry.kind === "to_manager") return entry.description && entry.description !== "Cash handed over" ? "Cash given to a manager · " + entry.description : "Cash given to a manager";
  return walletKindLabel[entry.kind];
}

export function WalletHistory({ entries, currency }: { entries: WalletEntry[]; currency: string }) {
  if (!entries.length) return <p className="text-sm text-slate-600">No money in or out yet.</p>;
  return <ul className="divide-y rounded-xl border bg-white">{entries.map(e => <li key={e.event_id + e.wallet_id} className="flex items-start justify-between gap-3 px-4 py-3">
    <div className="min-w-0"><p className="font-medium text-slate-900">{entryTitle(e)}</p><p className="text-xs text-slate-600">{e.date}{e.paid_to ? " · Paid to " + e.paid_to : ""}{e.note && e.kind !== "spent" && !walletKindLabel[e.kind].startsWith(e.note) ? " · " + e.note : ""}</p></div>
    <p className={"shrink-0 font-semibold " + (Number(e.amount) < 0 ? "text-red-700" : "text-emerald-800")}>{Number(e.amount) > 0 ? "+" : ""}{money(e.amount, currency)}</p>
  </li>)}</ul>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-semibold text-slate-900">{title}</h2>{children}</section>;
}

export function StaffWalletPanel({ role, tone = "farm" }: { role: "manager" | "procurement_manager"; tone?: Tone }) {
  const t = tones[tone];
  const { data, loadError, load } = useWalletData();
  const { send, busy, error, notice } = useWalletAction(load);
  const [form, setForm] = useState<string | null>(null);
  const [amount, setAmount] = useState(""), [date, setDate] = useState(lagosToday()), [note, setNote] = useState(""), [whatFor, setWhatFor] = useState(""), [paidTo, setPaidTo] = useState(""), [target, setTarget] = useState("");
  const open = (name: string | null) => { setForm(name); setAmount(""); setNote(""); setWhatFor(""); setPaidTo(""); setTarget(""); setDate(lagosToday()); };

  if (!data) return <div className="space-y-3">{loadError ? <p role="alert" className="text-red-700">{loadError} <button className={"font-semibold underline " + t.link} onClick={() => void load()}>Try again</button></p> : <p className="text-slate-600">Loading your wallet…</p>}</div>;
  const wallet = data.wallets[0];
  const currency = wallet?.currency || "NGN";

  if (!wallet || !wallet.onboarded) return <Section title="Set up your wallet">
    <p className="text-sm text-slate-700">Your wallet shows the business money you hold. How much business cash do you have at hand right now? Enter 0 if none.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void send("onboard", { amount: amount || "0", date }, "Your wallet is ready."); }}>
      <label className="block text-sm font-medium">Cash at hand (₦)<input className={field} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" /></label>
      <label className="block text-sm font-medium">Date<input type="date" max={lagosToday()} className={field} value={date} onChange={e => setDate(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className={"min-h-11 w-full rounded-lg px-4 font-semibold disabled:opacity-50 " + t.button}>{busy ? "Saving…" : "Start my wallet"}</button>
    </form>
  </Section>;

  const balance = Number(wallet.balance), empty = balance <= 0;
  const myRequests = data.requests.filter(r => r.wallet_id === wallet.id);
  const submit = (operation: WalletOperation, payload: Record<string, unknown>, success: string) => async (e: React.FormEvent) => { e.preventDefault(); if (await send(operation, payload, success)) open(null); };
  const amountField = <label className="block text-sm font-medium">Amount (₦)<input required className={field} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} /></label>;
  const dateField = <label className="block text-sm font-medium">Date<input type="date" required max={lagosToday()} className={field} value={date} onChange={e => setDate(e.target.value)} /></label>;
  const noteField = (label = "Note (optional)") => <label className="block text-sm font-medium">{label}<textarea className={field + " py-2"} rows={2} value={note} onChange={e => setNote(e.target.value)} /></label>;
  const actions = (label: string) => <div className="flex gap-2"><button disabled={busy} className={"min-h-11 flex-1 rounded-lg px-4 font-semibold disabled:opacity-50 " + t.button}>{busy ? "Saving…" : label}</button><button type="button" onClick={() => open(null)} className="min-h-11 rounded-lg border px-4">Cancel</button></div>;
  const canSpend = role === "procurement_manager";

  return <div className="space-y-4">
    <section className={"rounded-xl p-5 " + t.soft}>
      <p className="text-sm font-medium">Money in your wallet</p>
      <p className="text-3xl font-bold">{money(wallet.balance, currency)}</p>
      <p className="mt-1 text-xs">Received {money(wallet.received, currency)} · Spent {money(wallet.spent, currency)}{Number(wallet.given) > 0 ? " · Given to managers " + money(wallet.given, currency) : ""}</p>
      {empty && <p className="mt-2 text-sm font-semibold">Your wallet is empty. You cannot record spending until money comes in.</p>}
    </section>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {error && !form && <p role="alert" className="text-sm text-red-700">{error}</p>}

    {!form && <div className="grid gap-2 sm:grid-cols-2">
      {role === "manager" && <button onClick={() => open("receive")} className="min-h-11 rounded-lg border bg-white px-4 font-semibold">Cash received from Sales and Procurement</button>}
      {role === "procurement_manager" && <button disabled={empty} onClick={() => open("give")} className="min-h-11 rounded-lg border bg-white px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-40">Gave cash to a manager</button>}
      {canSpend && <button disabled={empty} onClick={() => open("spend")} className="min-h-11 rounded-lg border bg-white px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-40">Record money spent</button>}
      <button onClick={() => open("request")} className={"min-h-11 rounded-lg px-4 font-semibold " + (empty ? t.button : "border bg-white")}>Request funds</button>
    </div>}
    {!canSpend && !form && <p className="text-xs text-slate-600">Expenses you record are paid from this wallet automatically.</p>}

    {form === "request" && <Section title="Request funds from the CEO"><form className="space-y-3" onSubmit={submit("request", { amount, note }, "Your request was sent to the CEO.")}>{amountField}{noteField("What is it for?")}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{actions("Send request")}</form></Section>}
    {form === "receive" && <Section title="Cash received from Sales and Procurement"><form className="space-y-3" onSubmit={submit("receive_handover", { amount, date, note }, "Cash received is recorded.")}>{amountField}{dateField}{noteField()}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{actions("Save")}</form></Section>}
    {form === "give" && <Section title="Gave cash to a manager"><form className="space-y-3" onSubmit={submit("give", { owner_id: target, amount, date, note }, "Cash given is recorded.")}>
      <label className="block text-sm font-medium">Manager<select required className={field} value={target} onChange={e => setTarget(e.target.value)}><option value="">Choose the manager</option>{data.managers.map(m => <option key={m.owner_id} value={m.owner_id}>{m.name}</option>)}</select></label>
      {amountField}{dateField}{noteField()}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{actions("Save")}</form></Section>}
    {form === "spend" && <Section title="Record money spent"><form className="space-y-3" onSubmit={submit("spend", { amount, date, what_for: whatFor, paid_to: paidTo, note }, "Spending is recorded.")}>
      <label className="block text-sm font-medium">What was it for?<input required maxLength={300} className={field} value={whatFor} onChange={e => setWhatFor(e.target.value)} placeholder="For example: fish feed transport" /></label>
      <label className="block text-sm font-medium">Paid to (optional)<input maxLength={200} className={field} value={paidTo} onChange={e => setPaidTo(e.target.value)} /></label>
      {amountField}{dateField}{noteField()}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{actions("Save")}</form></Section>}

    {myRequests.length > 0 && <Section title="My requests"><ul className="divide-y">{myRequests.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span>{money(r.amount, currency)}{r.note ? " · " + r.note : ""}<span className="block text-xs text-slate-600">{requestStatusLabel[r.status]}{r.decision_note ? " · " + r.decision_note : ""}</span></span>
      {r.status === "open" && <button disabled={busy} onClick={() => void send("cancel_request", { request_id: r.id }, "Request cancelled.")} className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50">Cancel request</button>}
    </li>)}</ul></Section>}

    <Section title="Money in and out"><WalletHistory entries={data.entries} currency={currency} /></Section>
  </div>;
}
