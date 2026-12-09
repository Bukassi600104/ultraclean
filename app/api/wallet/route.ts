import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createServerClient } from "@/lib/supabase/server";
import { walletOperations } from "@/lib/staff-wallet";
import { displayRoleMessage, isTechnicalMessage } from "@/lib/record-display";
export const runtime = "nodejs";
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Enter an amount of money, up to 2 decimal places");
const id = z.string().uuid();
const payload = z.object({
  amount: amount.optional(), date: day.optional(), note: z.string().max(2000).optional(), currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  wallet_id: id.optional(), owner_id: id.optional(), business: z.literal("farm").optional(), request_id: id.optional(),
  what_for: z.string().trim().max(300).optional(), paid_to: z.string().trim().max(200).optional(),
}).strict();
const body = z.object({ operation: z.enum(walletOperations), payload, request_id: id });

function walletError(error: unknown) {
  const e = error as { code?: string; message?: string };
  const status = e.code === "42501" ? 403 : e.code === "P0002" ? 404 : ["23514", "23505", "40001", "P0409"].includes(e.code || "") ? 409 : ["22023", "22P02", "22007", "22008"].includes(e.code || "") ? 400 : 503;
  const fallback = status === 503 ? "The wallet is unavailable. Please try again." : status === 403 ? "You cannot do this in the wallet." : status === 404 ? "This could not be found. Refresh the wallet." : status === 409 ? "This was not saved. Refresh the wallet and check whether it was already recorded." : "Check the amount and date, then try again.";
  return NextResponse.json({ error: status === 503 || !e.message || isTechnicalMessage(e.message) ? fallback : displayRoleMessage(e.message), code: e.code }, { status, headers: { "Cache-Control": "private, no-store" } });
}
async function actor() {
  const profile = await getCurrentUser();
  if (!profile || profile.suspended) throw Object.assign(Error("Sign in again to use the wallet"), { code: "42501" });
  const db = createServerClient();
  if (!db) throw Object.assign(Error("Database unavailable"), { code: "53000" });
  return { profile, db };
}
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const filters = z.object({ from: day.optional(), to: day.optional(), wallet_id: id.optional() }).safeParse({ from: p.get("from") ?? undefined, to: p.get("to") ?? undefined, wallet_id: p.get("wallet_id") ?? undefined });
  if (!filters.success) return NextResponse.json({ error: "Check the dates" }, { status: 400 });
  try {
    const { profile, db } = await actor();
    const { data, error } = await db.rpc("staff_wallet_read", { p_actor: profile.id, p_payload: filters.data });
    if (error) throw error;
    return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) { return walletError(e); }
}
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Check the wallet entry" }, { status: 400 });
  try {
    const { profile, db } = await actor();
    const { data, error } = await db.rpc("staff_wallet_write", { p_actor: profile.id, p_operation: parsed.data.operation, p_payload: parsed.data.payload, p_request_id: parsed.data.request_id });
    if (error) throw error;
    return NextResponse.json(data, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (e) { return walletError(e); }
}
