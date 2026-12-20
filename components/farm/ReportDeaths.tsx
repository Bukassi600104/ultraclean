"use client";
// Deaths written in daily reports, and whether each is in the mortality record yet.
// New pond, sty, goat, ram and cattle reports are added automatically; poultry pens need chickens or turkeys chosen.
import { useCallback, useEffect, useRef, useState } from "react";
import { useManagerFetch } from "@/contexts/ManagerPeriodContext";
import { areaTitle, reportArea } from "@/lib/farm-report-areas";
import { farmProductLabel } from "@/lib/farm-products";

type Match = { id: string; product: string; quantity: number; entered: string; reason: string | null; batch?: string | null; can_link?: boolean };
type Review = { product: string; expected: number; reviewed: string[]; link: string | null };
export type ReportDeath = {
  report_id: string; date: string; area: string; deaths: number; product: string | null; manager: string | null;
  can_add: boolean; added: boolean; added_quantity: number | null; reversed: boolean;
  added_date?: string; late_posting?: boolean; transaction_id?: string | null; overlap?: boolean; can_review?: boolean; prior_count?: boolean; prior_products?: string[]; matches?: Match[];
};
const areaName = (key: string) => { const a = reportArea(key); return a ? areaTitle(a) : key; };

export function useReportDeaths(from?: string, to?: string) {
  const fetcher = useManagerFetch();
  const [rows, setRows] = useState<ReportDeath[] | null>(null), [error, setError] = useState("");
  const sequence = useRef({ ticket: 0 });
  const load = useCallback(async () => {
    const ticket = ++sequence.current.ticket;
    try {
      const q = new URLSearchParams(); if (from) q.set("from", from); if (to) q.set("to", to);
      const response = await fetcher("/api/farm/report-deaths" + (q.size ? "?" + q : ""), { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(body?.reports)) throw Error(body?.error || "Deaths from daily reports could not be loaded.");
      if (ticket === sequence.current.ticket) { setRows(body.reports); setError(""); }
    } catch (e) { if (ticket === sequence.current.ticket) setError(e instanceof Error ? e.message : "Deaths from daily reports could not be loaded."); }
  }, [fetcher, from, to]);
  useEffect(() => {
    const requests = sequence.current;
    const refresh = () => { void load(); };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("farm-records-synced", refresh);
    return () => {
      requests.ticket++;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("farm-records-synced", refresh);
    };
  }, [load]);
  return { rows, error, load };
}

export function ReportDeaths({ from, to, onAdded, onRows }: { from?: string; to?: string; onAdded?: () => void; onRows?: (rows: ReportDeath[]) => void }) {
  const fetcher = useManagerFetch();
  const { rows, error, load } = useReportDeaths(from, to);
  const pending = useRef<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null), [message, setMessage] = useState(""), [failed, setFailed] = useState("");
  useEffect(() => { if (rows) onRows?.(rows); }, [rows, onRows]);
  async function add(row: ReportDeath, product: string | null, review?: Review) {
    if (review && !window.confirm(review.link
      ? "Are these the same deaths? This links the records without deducting stock again."
      : "Are these separate deaths? This will deduct " + row.deaths + " more from stock.")) return;
    const key = JSON.stringify([row.report_id, product, review]), requestId = pending.current[key] ||= crypto.randomUUID();
    setBusy(row.report_id); setFailed(""); setMessage("");
    try {
      const response = await fetcher("/api/farm/report-deaths", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report_id: row.report_id, product, request_id: requestId, review }) });
      const body = await response.json().catch(() => ({}));
      if (response.status >= 500) throw Error(body.error || "Not saved. Press the button again.");
      if (response.ok && !["linked", "already_added", "added"].includes(body.data?.status)) {
        throw Error("Save not confirmed. Check the mortality record before trying again.");
      }
      delete pending.current[key];
      if (!response.ok) { setFailed(body.error || "Not added."); await load(); return; }
      const status = body.data?.status;
      setMessage(status === "linked" ? "Linked to the existing entry. Stock is unchanged." :
        status === "already_added" ? "Already recorded. Nothing was deducted again." : row.deaths + " added to mortality.");
      onAdded?.();
      window.dispatchEvent(new Event("farm-records-synced"));
    } catch (e) { setFailed(e instanceof Error ? e.message : "Not saved. Press the button again."); }
    finally { setBusy(null); }
  }
  if (error) return <p role="alert" className="text-sm text-red-700">{error} <button className="font-semibold underline" onClick={() => void load()}>Try again</button></p>;
  if (!rows) return null;
  const waiting = rows.filter(r => !r.added);
  const reviewCount = rows.filter(r => !r.added || r.overlap || r.late_posting ||
    (!r.reversed && Number(r.added_quantity) !== Number(r.deaths))).length;
  return <section className="space-y-3 rounded-xl border bg-white p-4" aria-label="Deaths from daily reports">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">Deaths from daily reports</h3>
      <span className={"text-sm " + (reviewCount ? "font-semibold text-amber-800" : "text-slate-600")}>{reviewCount > waiting.length || waiting.some(r => r.overlap || r.prior_count || r.prior_products?.length) ? reviewCount + (reviewCount === 1 ? " report to check" : " reports to check") : waiting.length ? waiting.reduce((n, r) => n + Number(r.deaths), 0) + " not in the mortality record yet" : "All in the mortality record"}</span></div>
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
    {failed && <p role="alert" className="text-sm text-red-700">{failed}</p>}
    {rows.length === 0 ? <p className="text-sm text-slate-600">No deaths written in daily reports for these dates.</p> :
    <ul className="divide-y text-sm">{rows.map(r => <li key={r.report_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="min-w-0"><b>{r.deaths}</b> · {areaName(r.area)}{r.product ? " · " + farmProductLabel(r.product) : ""}<span className="block text-xs text-slate-600">{r.date}{r.manager ? " · Daily report by " + r.manager : ""}</span></span>
      {r.added ? (!r.reversed && Number(r.added_quantity) !== Number(r.deaths) ? <span className="text-xs font-semibold text-amber-800">The report shows {r.deaths} deaths and the mortality record shows {r.added_quantity}. Check both before making a correction.</span> : <span className="text-xs font-semibold text-emerald-800">{r.reversed ? "Added, then corrected" : "In the mortality record"}</span>)
        : r.overlap || r.prior_count ? null
        : !r.can_add ? <span className="text-xs text-slate-600">Not added yet</span>
        : r.product ? <button disabled={busy === r.report_id} onClick={() => void add(r, null)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">{busy === r.report_id ? "Adding…" : "Add to mortality"}</button>
        : <span className="flex flex-wrap gap-2">{["chicken", "turkey"].map(p => r.prior_products?.includes(p)
          ? <span key={p} className="text-xs text-amber-800">{farmProductLabel(p)} already has a newer approved count.</span>
          : <button key={p} disabled={busy === r.report_id} onClick={() => void add(r, p)} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">Add as {farmProductLabel(p).toLowerCase()}</button>)}</span>}
      {r.added_date && r.added_date !== r.date && <p className="w-full text-xs">Mortality date corrected to {r.added_date}.</p>}
      {r.late_posting && <p className="w-full text-sm text-amber-900">These deaths were entered after a newer count was approved. Check whether that count already included them.</p>}
      {!r.reversed && (r.overlap || (!r.added && r.prior_count)) && <div className="w-full space-y-2 rounded-lg bg-amber-50 p-3 text-amber-950">
        {r.overlap && <p>{r.added ? "A manual entry exists for the same date. Check both records before making any correction." :
          "There is a manual mortality entry for this date. The MD/Owner needs to check for a double count."}</p>}
        {!r.added && r.prior_count && <p>An approved count is more recent. Check the earlier records without deducting these deaths from current stock.</p>}
        {r.can_review && (r.product ? [r.product] : ["chicken", "turkey"]).map(product => {
          const matches = (r.matches || []).filter(m => m.product === product);
          const review = { product, expected: r.deaths, reviewed: matches.map(m => m.id) };
          const choice = r.product ? null : product;
          return <div key={product} className="space-y-1">
            {matches.map(m => <div key={m.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words">{farmProductLabel(product)} · {m.quantity} · {m.batch ? m.batch + " · " : ""}{m.reason || "No cause recorded"} · {new Date(m.entered).toLocaleTimeString("en-GB", { timeZone: "Africa/Lagos" })} WAT</span>
              {!r.added && r.can_add && m.can_link !== false && Number(m.quantity) === Number(r.deaths) && <button disabled={!!busy} onClick={() => void add(r, choice, { ...review, link: m.id })} className="min-h-11 rounded-lg border bg-white px-3 font-semibold disabled:opacity-50">Same deaths · link only</button>}
            </div>)}
            {!r.added && r.prior_products?.includes(product) && <p>{farmProductLabel(product)} already has a newer approved count.</p>}
            {!r.added && r.can_add && !r.prior_count && !r.prior_products?.includes(product) && <button disabled={!!busy} onClick={() => void add(r, choice, matches.length ? { ...review, link: null } : undefined)} className="min-h-11 rounded-lg border bg-white px-3 font-semibold disabled:opacity-50">
              {matches.length ? "Separate deaths · deduct " + r.deaths : "Add as"} {farmProductLabel(product).toLowerCase()}
            </button>}
          </div>;
        })}
      </div>}
    </li>)}</ul>}
    <p className="text-xs text-slate-600">New deaths usually update stock automatically. Check poultry, older reports and possible duplicates here.</p>
  </section>;
}
