"use client";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CeoWallet } from "@/components/wallet/CeoWallet";
export default function WalletPage() {
  return <div className="space-y-6"><DashboardHeader title="Wallet" subtitle="Farm managers and the Procurement Manager" /><CeoWallet /></div>;
}
