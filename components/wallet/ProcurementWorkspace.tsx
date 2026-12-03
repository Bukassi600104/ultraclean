"use client";
import { MessageBimbo } from "@/components/MessageBimbo";
import { useAuth } from "@/contexts/AuthContext";
import { StaffWalletPanel } from "@/components/wallet/StaffWalletPanel";
import { ManagerSalesCash } from "@/components/wallet/SalesMoney";

/** The Sales and Procurement app: one screen with the wallet (buying for the farm) and the sale money it holds for the bank. Kept simple on purpose. */
export function ProcurementWorkspace() {
  const { signOut } = useAuth();
  return <main className="min-h-screen bg-[#f3f6ef] text-slate-950"><div className="mx-auto max-w-lg space-y-5 p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">Primefield Farm</p><h1 className="text-2xl font-bold">Sales and Procurement wallet</h1></div><button className="min-h-11 rounded-lg border bg-white px-3 text-sm font-semibold" onClick={() => void signOut()}>Sign out</button></header>
    <div className="text-emerald-900"><MessageBimbo /></div>
    <StaffWalletPanel role="procurement_manager" />
    <ManagerSalesCash />
  </div></main>;
}
