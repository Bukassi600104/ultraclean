"use client";
// Shown on the farm manager's expense form: how much is in the wallet that pays the expense.
// When the wallet is empty, saving is greyed out and Request funds is offered instead.
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { money } from "@/lib/staff-wallet";
import { useWalletData } from "@/components/wallet/StaffWalletPanel";
import { useSalesMoney } from "@/components/wallet/SalesMoney";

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

const tile = "rounded-xl border border-[#d5ded3] bg-white p-4";
const tileTitle = "flex min-h-11 items-center text-sm font-semibold text-[#455749]";
const tileLink = "inline-flex min-h-11 items-center text-sm font-semibold text-[#24583f] underline-offset-4 hover:underline";

/** Farm manager home: my wallet and the sales cash I still hold. */
export function ManagerMoneyTiles() {
  const { profile } = useAuth();
  const own = profile?.role === "manager";
  const wallet = useMyFarmWallet();
  const sales = useSalesMoney("", own);
  if (!own) return null;
  const held = sales.data && !sales.data.is_admin ? sales.data.holders[0] : undefined;
  return <div className="grid gap-3 sm:grid-cols-2">
    <section className={tile}><h3 className={tileTitle}>My wallet</h3><p className="break-words text-2xl font-bold tabular-nums">{wallet ? money(wallet.balance) : "Not started"}</p><Link className={tileLink} href="/manager/wallet">{wallet && wallet.balance <= 0 ? "Request funds" : "Open my wallet"}</Link></section>
    {held && <section className={tile}><h3 className={tileTitle}>Sales cash I am holding</h3><p className="break-words text-2xl font-bold tabular-nums">{money(held.balance)}</p><Link className={tileLink} href="/manager/cash">{Number(held.balance) > 0 ? "Record paid into the bank" : "Open Cash Summary"}</Link></section>}
  </div>;
}

/** Admin farm overview: farm wallets and where the sales money is. */
export function FarmMoneyTiles() {
  const wallets = useWalletData(), sales = useSalesMoney();
  const inWallets = (wallets.data?.wallets || []).reduce((sum, w) => sum + Number(w.balance), 0);
  const waiting = (wallets.data?.requests || []).filter(r => r.status === "open").length;
  const holders = sales.data?.holders || [];
  const bank = holders.find(h => h.is_bank);
  const notBanked = holders.filter(h => !h.is_bank).reduce((sum, h) => sum + Number(h.balance), 0);
  if (!wallets.data && !sales.data) return null;
  return <div className="grid gap-3 sm:grid-cols-3" aria-label="Farm money">
    {wallets.data && <section className={tile}><h3 className={tileTitle}>Money in farm wallets</h3><p className="break-words text-2xl font-bold tabular-nums">{money(inWallets)}</p><Link className={tileLink} href="/dashboard/wallet">{waiting ? waiting + (waiting === 1 ? " request for money" : " requests for money") : "Open wallets"}</Link></section>}
    {sales.data && <section className={tile}><h3 className={tileTitle}>Sales money in the bank</h3><p className="break-words text-2xl font-bold tabular-nums">{money(bank?.balance || 0)}</p><Link className={tileLink} href="/dashboard/wallet/statement">Daily statement</Link></section>}
    {sales.data && <section className={tile}><h3 className={tileTitle}>Sales money not in the bank</h3><p className={"break-words text-2xl font-bold tabular-nums " + (notBanked > 0 ? "text-amber-700" : "")}>{money(notBanked)}</p><Link className={tileLink} href="/dashboard/wallet/close-out">Old items to close out</Link></section>}
  </div>;
}
