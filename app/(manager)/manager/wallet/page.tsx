"use client";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { StaffWalletPanel } from "@/components/wallet/StaffWalletPanel";

export default function ManagerWalletPage() {
  const { profile } = useAuth();
  if (!profile) return <p className="mx-auto max-w-lg px-4 text-slate-600">Loading your wallet…</p>;
  if (profile.role === "admin") return <div className="mx-auto max-w-lg space-y-3 px-4"><p className="text-slate-700">Each manager sees only their own wallet here. You can see every wallet on the CEO Dashboard.</p><Link href="https://leads.ultratidycleaning.com/dashboard/wallet" className="inline-flex min-h-11 items-center rounded-lg bg-emerald-800 px-4 font-semibold text-white">Open Wallet on the CEO Dashboard</Link></div>;
  return <div className="mx-auto max-w-lg px-4 pb-24"><StaffWalletPanel role="manager" /></div>;
}
