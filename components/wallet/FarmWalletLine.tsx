"use client";
// Shown on the farm manager's expense form: how much is in the wallet that pays the expense.
// When the wallet is empty, saving is greyed out and Request funds is offered instead.
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { money } from "@/lib/staff-wallet";
import { useWalletData } from "@/components/wallet/StaffWalletPanel";

export function useMyFarmWallet() {
  const { profile } = useAuth();
  const own = profile?.role === "manager";
  const { data } = useWalletData("", own);
  const wallet = own ? data?.wallets?.find(w => w.owner_id === profile?.id && w.onboarded) : undefined;
  return wallet ? { balance: Number(wallet.balance), wallet } : null;
}

export function FarmWalletLine({ wallet, amount, applies }: { wallet: ReturnType<typeof useMyFarmWallet>; amount: number; applies: boolean }) {
  if (!wallet || !applies) return null;
  const short = wallet.balance <= 0 || (amount > 0 && amount > wallet.balance);
  return <div className={"rounded-xl border p-3 text-sm " + (short ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900")}>
    <p className="font-semibold">Paid from my wallet · {money(wallet.balance)} in the wallet</p>
    {short && <p className="mt-1">{wallet.balance <= 0 ? "Your wallet is empty." : "This is more than is in your wallet."} <Link href="/manager/wallet" className="font-semibold underline">Request funds</Link></p>}
  </div>;
}
