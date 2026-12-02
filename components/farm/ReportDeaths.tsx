"use client";
// Deaths written in daily reports, and whether each is in the mortality record yet.
// New pond, sty, goat, ram and cattle reports are added automatically; poultry pens need chickens or turkeys chosen.
import { useCallback, useEffect, useRef, useState } from "react";
import { useManagerFetch } from "@/contexts/ManagerPeriodContext";
import { areaTitle, reportArea } from "@/lib/farm-report-areas";
import { farmProductLabel } from "@/lib/farm-products";

export type ReportDeath = { report_id: string; date: string; area: string; deaths: number; product: string | null; manager: string | null; can_add: boolean; added: boolean; added_quantity: number | null; reversed: boolean };
const areaName = (key: string) => { const a = reportArea(key); return a ? areaTitle(a) : key; };

export function useReportDeaths(from?: string, to?: string) {
  const fetcher = useManagerFetch();
  const [rows, setRows] = useState<ReportDeath[] | null>(null), [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams(); if (from) q.set("from", from); if (to) q.set("to", to);
      const response = await fetcher("/api/farm/report-deaths" + (q.size ? "?" + q : ""), { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(body?.reports)) throw Error(body?.error || "Deaths from daily reports could not be loaded.");
      setRows(body.reports); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Deaths from daily reports could not be loaded."); }
  }, [fetcher, from, to]);
  useEffect(() => { void load(); }, [load]);
  return { rows, error, load };
}

export function ReportDeaths({ from, to, onAdded }: { from?: string; to?: string; onAdded?: () => void }) {
  const fetcher = useManagerFetch();
  const { rows, error, load } = useReportDeaths(from, to);
  const pending = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null), [message, setMessage] = useState(""), [failed, setFailed] = useState("");
  async function add(row: ReportDeath, product: string | null) {
    const key = row.report_id + ":" + (product || ""), requestId = pending.current[key] ||= crypto.randomUUID();
    setBusy(row.report_id); setFailed(""); setMessage("");
    try {
      const response = await fetcher("/api/farm/report-deaths", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report_id: row.report_id, product, request_id: requestId }) });
      const body = await response.json().catch(() => ({}));
      if (response.status >= 500) throw Error(body.error || "Not saved. Press the button again.");
      delete pending.current[key];
      if (!response.ok) { setFailed(body.error || "Not added."); return; }
      setMessage(row.deaths + " added to mortality."); await load(); onAdded?.();
      window.dispatchEvent(new Event("farm-records-synced"));
    } catch (e) { setFailed(e instanceof Error ? e.message : "Not saved. Press the button again."); }
    finally { setBusy(null); }
  }
  if (error) return <p role="alert" className="text-sm text-red-700">{error} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p>;
  if (!rows) return null;
  const waiting = rows.filter(r => !r.added);
  return <section className="space-y-3 rounded-xl border bg-white p-4" aria-label="Deaths from daily reports">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">Deaths from daily reports</h3>
      <span className={"text-sm " + (waiting.length ? "font-semibold text-amber-800" : "text-slate-600")}>{waiting.length ? waiting.reduce((n, r) => n + Number(r.deaths), 0) + " not in the mortality record yet" : "All in the mortality record"}</span></div>
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
    {failed && <p role="alert" className="text-sm text-red-700">{failed}</p>}
    {rows.length === 0 ? <p className="text-sm text-slate-600">No deaths written in daily reports for these dates.</p> :
    <ul className="divide-y text-sm">{rows.map(r => <li key={r.report_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="min-w-0"><b>{r.deaths}</b> · {areaName(r.area)}{r.product ? " · " + farmProductLabel(r.product) : ""}<span className="block text-xs text-slate-600">{r.date}{r.manager ? " · Daily report by " + r.manager : ""}</span></span>
      {r.added ? (!r.reversed && Number(r.added_quantity) !== Number(r.deaths) ? <span className="text-xs font-semibold text-amber-800">Report now says {r.deaths}; {r.added_quantity} in mortality. Correct the mortality entry.</span> : <span className="text-xs font-semibold text-emerald-800">{r.reversed ? "Added, then corrected" : "In the mortality record"}</span>)
        : !r.can_add ? <span className="text-xs text-slate-600">Not added yet</span>
        : r.product ? <button disabled={busy === r.report_id} onClick={() => void add(r, null)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">{busy === r.report_id ? "Adding…" : "Add to mortality"}</button>
        : <span className="flex flex-wrap gap-2">{["chicken", "turkey"].map(p => <button key={p} disabled={busy === r.report_id} onClick={() => void add(r, p)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">Add as {farmProductLabel(p).toLowerCase()}</button>)}</span>}
    </li>)}</ul>}
    <p className="text-xs text-slate-600">New reports with deaths in a pond, sty, goats, ram or cattle are added to mortality automatically. Older reports and poultry pens are added here, once each.</p>
  </section>;
}
