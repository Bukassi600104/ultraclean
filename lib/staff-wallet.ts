// Farm wallets (farm managers and the Procurement Manager): shared types and plain-language labels.
export type WalletKind = "opening" | "from_bimbo" | "from_procurement" | "to_manager" | "spent" | "correction" | "other";
export type StaffWallet = {
  id: string; owner_id: string; owner_name: string; owner_role: string; owner_suspended: boolean; business: "farm"; currency: string;
  onboarded: boolean; onboarded_at: string | null; opening_amount: string | null; balance: string; received: string; sent_by_bimbo: string; spent: string; given: string; open_requests: number;
};
export type WalletEntry = { wallet_id: string; event_id: string; date: string; recorded_at: string; amount: string; kind: WalletKind; description: string | null; paid_to: string | null; resource: string | null; record_id: string | null; recorded_by: string | null; note: string | null };
export type WalletRequest = { id: string; wallet_id: string; owner_name: string; amount: string; note: string | null; status: "open" | "sent" | "declined" | "cancelled"; created_at: string; decided_at: string | null; decision_note: string | null };
export type WalletData = {
  is_admin: boolean; from: string; to: string; wallets: StaffWallet[]; entries: WalletEntry[]; requests: WalletRequest[];
  handover_gaps: { wallet_id: string; owner_name: string; difference: string }[];
  managers: { owner_id: string; name: string }[];
  staff: { owner_id: string; name: string; role: string; business: "farm" }[];
};
export const walletOperations = ["onboard", "send", "give", "receive_handover", "spend", "request", "cancel_request", "decline_request"] as const;
export type WalletOperation = typeof walletOperations[number];

/** Short titles: where the money came from or went to, readable at a glance. */
export const walletKindLabel: Record<WalletKind, string> = {
  opening: "Cash at hand when the wallet started",
  from_bimbo: "Money from Bimbo",
  from_procurement: "Cash from Procurement Manager",
  to_manager: "Cash given to a manager",
  spent: "Spent",
  correction: "Correction",
  other: "Other",
};
export const requestStatusLabel: Record<WalletRequest["status"], string> = { open: "Waiting for Bimbo", sent: "Sent", declined: "Declined", cancelled: "Cancelled" };
export const roleLabel = (role: string) => role === "procurement_manager" ? "Procurement Manager" : role === "manager" ? "Farm manager" : "Staff";
export function money(value: string | number | null | undefined, currency = "NGN") {
  const n = Number(value ?? 0);
  const symbol = currency === "NGN" ? "₦" : currency === "CAD" ? "CA$" : currency === "USD" ? "$" : currency + " ";
  return (n < 0 ? "-" : "") + symbol + Math.abs(n).toLocaleString("en-NG", { maximumFractionDigits: 2 });
}
export const lagosToday = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
