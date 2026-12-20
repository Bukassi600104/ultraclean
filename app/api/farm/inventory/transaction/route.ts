import {managerRpc,withManagerWrite} from "@/lib/manager-write-api";
import { z } from "zod";
import {managerReadResponse} from "@/lib/manager-read-api";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { farmInventoryTransactionSchema } from "@/lib/validations";
import { requireManager } from "@/lib/auth";
import { farmWrite, farmErrorResponse } from "@/lib/farm-v2";

export const runtime = "nodejs";

// Managers may inspect their operational movements to request corrections.
async function legacyGET(request: NextRequest) {
  let profile;
  try {
    profile = await requireManager();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  let query = supabase
    .from("farm_inventory_transactions")
    .select("*,stock_group:farm_livestock_groups(*)")
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (profile.role === "manager") query = query.limit(200);

  if (action) {
    query = query.eq("action", action);
  }

  if (profile.role === "admin") {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      let pageQuery = supabase.from("farm_inventory_transactions").select("*,stock_group:farm_livestock_groups(*)").order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(offset, offset + 499);
      if (action) pageQuery = pageQuery.eq("action", action);
      const { data, error } = await pageQuery;
      if (error) return farmErrorResponse(error);
      rows.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    return NextResponse.json({ data: rows });
  }
  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}

// POST — manager: record a new inventory transaction
async function legacyPOST(request: NextRequest) {
  let profile;
  try {
    profile = await requireManager();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = farmInventoryTransactionSchema.extend({
    reviewed_deaths: z.array(z.string().uuid()).min(1).max(500).optional(),
  }).safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  if (profile.role === "manager" && !["add", "mortality"].includes(parsed.data.action)) {
    return NextResponse.json({ error: "Request an inventory correction through the CEO" }, { status: 403 });
  }
  const { reviewed_deaths, ...payload } = parsed.data;
  const { data, error } = reviewed_deaths
    ? await managerRpc(supabase, "farm_separate_deaths_write", {
        p_actor: profile.id, p_payload: payload, p_reviewed: reviewed_deaths, p_request_id: payload.request_id ?? null,
      })
    : await farmWrite(profile, "inventory_transaction", "create", payload, { requestId: payload.request_id });

  if (error) {
    return farmErrorResponse(error);
  }

  return NextResponse.json(data, { status: 201 });
}

export async function GET(request: NextRequest) {
 const scoped=await managerReadResponse(request,"farm","farm_inventory_transactions","list",false);
 return scoped ?? legacyGET(request);
}

export async function POST(request: NextRequest) { return withManagerWrite(request,"farm",()=>legacyPOST(request)); }
