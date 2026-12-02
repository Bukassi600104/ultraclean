"use client";
// CEO Dashboard: where farm money is right now, at a glance.
import Link from "next/link";
import { ArrowUpRight, Wallet } from "lucide-react";
import { money } from "@/lib/staff-wallet";
import { useWalletData } from "@/components/wallet/StaffWalletPanel";
import { useSalesMoney } from "@/components/wallet/SalesMoney";

const panel = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_20px_-12px_rgba(15,23,42,0.18)]";
const linkStyle = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900";

export function FarmMoneyCard() {
  const wallets = useWalletData(), sales = useSalesMoney();
  const w = wallets.data, s = sales.data;
  const inWallets = (w?.wallets || []).reduce((sum, x) => sum + Number(x.balance), 0);
  const waiting = (w?.requests || []).filter(r => r.status === "open").length;
  const bank = s?.holders.find(h => h.is_bank);
  const notBanked = (s?.holders || []).filter(h => !h.is_bank).reduce((sum, h) => sum + Number(h.balance), 0);
  const c = s?.closeout;
  const toClose = c ? c.pending_expenses.length + c.unconfirmed_transfers.length + c.open_purchases.length + (s?.holders || []).filter(h => (h.holder_type === "manager" || h.is_other_ceo) && Number(h.balance) > 0).length : 0;
  const row = (label: string, value: string, warn = false) => <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0"><span className="text-sm text-slate-600">{label}</span><strong className={warn ? "text-amber-700" : "text-slate-900"}>{value}</strong></div>;
  return <section className={panel + " p-5"} aria-label="Farm money">
    <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-heading text-xl font-bold">Farm money</h2><Wallet aria-hidden="true" className="h-5 w-5 text-teal-700" /></div>
    {(wallets.loadError || sales.loadError) && <p role="alert" className="text-sm text-amber-900">Some farm money figures could not be loaded.</p>}
    {!w && !s && !wallets.loadError && !sales.loadError ? <p className="text-sm text-slate-600">Loading…</p> : <div>
      {w && row("Money in farm wallets", money(inWallets))}
      {w && row("Requests for money", String(waiting), waiting > 0)}
      {s && row("Sales money in the bank", money(bank?.balance || 0))}
      {s && row("Sales money not in the bank", money(notBanked), notBanked > 0)}
      {s && row("Old items to close out", String(toClose), toClose > 0)}
    </div>}
    <div className="mt-2 flex flex-wrap gap-x-4"><Link className={linkStyle} href="/dashboard/wallet">Wallet <ArrowUpRight className="h-3.5 w-3.5" /></Link><Link className={linkStyle} href="/dashboard/wallet/statement">Daily statement <ArrowUpRight className="h-3.5 w-3.5" /></Link>{toClose > 0 && <Link className={linkStyle} href="/dashboard/wallet/close-out">Close out <ArrowUpRight className="h-3.5 w-3.5" /></Link>}</div>
  </section>;
}
