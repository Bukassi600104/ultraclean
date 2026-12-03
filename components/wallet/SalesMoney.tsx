"use client";
// Farm sales money: sales cash a manager holds is paid into the bank (Primefield Account) and logged.
import { useCallback, useEffect, useRef, useState } from "react";
import { lagosToday, money, salesKindLabel, type SalesEntry, type SalesMoneyData } from "@/lib/staff-wallet";

const field = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";

export function useSalesMoney(query = "", enabled = true) {
  const [data, setData] = useState<SalesMoneyData | null>(null), [loadError, setLoadError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/farm/sales-money" + query, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(body.error || "Sales money could not be loaded.");
      if (!Array.isArray(body?.holders) || !Array.isArray(body?.entries)) throw Error("Sales money could not be loaded. Please try again.");
      setData(body); setLoadError("");
    } catch (e) { setLoadError(e instanceof Error ? e.message : "Sales money could not be loaded."); }
  }, [query]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000);
    const focus = () => { if (document.visibilityState === "visible") void load(); };
    window.addEventListener("focus", focus); window.addEventListener("operations-cash-updated", focus);
    return () => { clearInterval(timer); window.removeEventListener("focus", focus); window.removeEventListener("operations-cash-updated", focus); };
  }, [load, enabled]);
  return { data, loadError, load };
}

/** Sends one sales money action; keeps the same retry identifier until the server gives a clear answer. */
export function useSalesMoneyAction(onDone: () => void) {
  const pending = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const send = useCallback(async (operation: "deposit" | "move_to_me", payload: Record<string, unknown>, success: string) => {
    const key = operation + JSON.stringify(payload), requestId = pending.current[key] ||= crypto.randomUUID();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/farm/sales-money", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, payload, request_id: requestId }) });
      const data = await response.json().catch(() => ({}));
      if (response.status >= 500) throw Error(data.error || "Not saved. Press the button again.");
      delete pending.current[key];
      if (!response.ok) { setError(data.error || "This was not saved."); return false; }
      setNotice(success); onDone(); window.dispatchEvent(new Event("operations-cash-updated")); return true;
    } catch (e) { setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No connection. Press the button again when you are online."); return false; }
    finally { setBusy(false); }
  }, [onDone]);
  return { send, busy, error, notice, setError };
}

export function DepositForm({ max, sourceId, onDone, send, busy, error, title = "Paid into the bank", button = "bg-emerald-800 text-white" }: { max: number; sourceId?: string; onDone: () => void; send: ReturnType<typeof useSalesMoneyAction>["send"]; busy: boolean; error: string; title?: string; button?: string }) {
  const [amount, setAmount] = useState(String(max)), [date, setDate] = useState(lagosToday()), [note, setNote] = useState("");
  return <form className="space-y-3" onSubmit={async e => { e.preventDefault(); if (await send("deposit", { amount, date, note: note || undefined, ...(sourceId ? { source_account_id: sourceId } : {}) }, "Recorded: paid into the bank.")) onDone(); }}>
    <h3 className="font-semibold">{title}</h3>
    <label className="block text-sm font-medium">Amount paid in (₦)<input required inputMode="decimal" className={field} value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} /></label>
    <label className="block text-sm font-medium">Date paid in<input type="date" required max={lagosToday()} className={field} value={date} onChange={e => setDate(e.target.value)} /></label>
    <label className="block text-sm font-medium">Note (optional)<input className={field} value={note} onChange={e => setNote(e.target.value)} placeholder="For example: teller number" /></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-2"><button disabled={busy} className={"min-h-11 flex-1 rounded-lg px-4 font-semibold disabled:opacity-50 " + button}>{busy ? "Saving…" : "Save"}</button><button type="button" onClick={onDone} className="min-h-11 rounded-lg border px-4">Cancel</button></div>
  </form>;
}

/** Farm manager or Sales and Procurement: the sales cash they are holding, and a button to record paying it into the bank. */
export function ManagerSalesCash() {
  const { data, load } = useSalesMoney();
  const { send, busy, error, notice } = useSalesMoneyAction(load);
  const [open, setOpen] = useState(false);
  const mine = data?.holders[0];
  if (!data || data.is_admin || !mine) return null;
  const held = Number(mine.balance);
  return <section className="space-y-3 rounded-xl border bg-white p-4">
    <p className="text-sm font-medium text-slate-600">Sales cash I am holding</p>
    <p className="text-2xl font-bold">{money(mine.balance)}</p>
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {held > 0 && !open && <><p className="text-sm text-slate-700">Sales money goes to the bank. Record it when you pay it in.</p><button onClick={() => setOpen(true)} className="min-h-11 w-full rounded-lg bg-emerald-800 px-4 font-semibold text-white">Paid into the bank</button></>}
    {open && <DepositForm max={held} onDone={() => setOpen(false)} send={send} busy={busy} error={error} />}
  </section>;
}

export function salesEntryTitle(e: SalesEntry) {
  if (e.kind === "deposit") return "Paid into the bank" + (e.from ? " by " + e.from : "");
  if (e.kind === "sale") return "Sale paid to " + e.to;
  return salesKindLabel[e.kind];
}
