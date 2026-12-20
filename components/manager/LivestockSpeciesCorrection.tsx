"use client";

import Link from "next/link";
import {useState} from "react";
import {toast} from "sonner";
import {useManagerFetch} from "@/contexts/ManagerPeriodContext";
import type {FarmInventory} from "@/types";

export function LivestockSpeciesCorrection({inventory, onSaved}: {inventory: FarmInventory[]; onSaved: () => void}) {
  const managerFetch = useManagerFetch();
  const [from, setFrom] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const goat = Number(inventory.find(row => row.product === "goat")?.current_stock);
  const ram = Number(inventory.find(row => row.product === "ram")?.current_stock);
  const count = Number(quantity);
  const valid = !!from && Number.isSafeInteger(count) && count > 0 && count <= (from === "goat" ? goat : ram)
    && Number.isFinite(goat) && Number.isFinite(ram);
  const change = from === "goat" ? count : -count;

  async function save() {
    if (!valid || !reason.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await managerFetch("/api/farm/livestock/reclassify", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({request_id: key, from, quantity: count, expected_goat: goat, expected_ram: ram, reason: reason.trim()}),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Check stock before trying again.");
      if (!result.data?.id) throw Error("Save unconfirmed. Retry without changing these details.");
      toast.success("Both animal counts updated. No sale or payment was added.");
      setQuantity(""); setReason(""); setFrom(""); setKey(crypto.randomUUID());
      onSaved();
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Save unconfirmed. Retry without changing these details.");
    } finally { setSaving(false); }
  }

  return <details id="animal-types" className="scroll-mt-28 my-4 rounded-xl border bg-white p-4 text-sm">
    <summary className="cursor-pointer font-semibold py-3">Correct goats and sheep / rams</summary>
    <p>Only move animals still on the farm that were counted under the wrong type. Use unclassified stock outside named batches.</p>
    <fieldset disabled={saving} className="my-3 space-y-3" onChange={() => {setKey(crypto.randomUUID()); setError("");}}>
      <label className="block">Move animals
        <select className="block w-full min-h-11 rounded-lg border p-2" value={from} onChange={e => setFrom(e.target.value)}>
          <option value="">Choose a direction</option>
          <option value="goat">Goats to Sheep / Ram</option>
          <option value="ram">Sheep / Ram to Goats</option>
        </select>
      </label>
      <label className="block">Number to move
        <input className="block min-h-11 w-full rounded-lg border p-2" type="number" inputMode="numeric" min={1} step={1} value={quantity} onChange={e => setQuantity(e.target.value)}/>
      </label>
      {valid ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-950">Goats {goat} → {goat - change} · Sheep / Ram {ram} → {ram + change}. Total stays {goat + ram}.</p>
        : from && quantity && <p role="alert">Enter a whole number within the available stock.</p>}
      <label className="block">Why is the count changing?
        <input className="block min-h-11 w-full rounded-lg border p-2" maxLength={500} value={reason} onChange={e => setReason(e.target.value)}/>
      </label>
      <p>Both stock changes will be logged together today. This leaves sales and payments unchanged.</p>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button type="button" className="min-h-11 rounded-lg bg-emerald-800 px-4 text-white disabled:opacity-50" disabled={!valid || !reason.trim()} onClick={save}>
        {saving ? "Saving…" : "Confirm both counts"}
      </button>
    </fieldset>
    <p className="border-t pt-3">Already removed a sheep or ram for a sale? <Link className="font-semibold underline" href="/dashboard/farm/sales/ram">Check the earlier removal before recording the sale</Link>.</p>
    <p className="mt-2">Supervisor cannot see Sheep / Ram? Open <Link href="/dashboard/managers" className="font-semibold underline">Manage Accounts</Link>, choose the supervisor, then View records → Choose stock and supplies.</p>
  </details>;
}
