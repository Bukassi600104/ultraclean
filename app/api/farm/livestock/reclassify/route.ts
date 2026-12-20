import { NextResponse } from "next/server";
import { z } from "zod";
import { farmErrorResponse } from "@/lib/farm-v2";
import { requestManagerScope, managerReadError } from "@/lib/manager-read-api";
import { withManagerWrite } from "@/lib/manager-write-api";
import { createServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const adjustment = z.object({
  request_id: z.string().uuid(),
  from: z.enum(["goat", "ram"]),
  quantity: z.number().int().positive().safe(),
  expected_goat: z.number().nonnegative(),
  expected_ram: z.number().nonnegative(),
  reason: z.string().trim().min(1).max(500),
}).strict();

const ownerOnly = () => NextResponse.json({error: "Open the whole farm as MD/Owner to review livestock."}, {status: 403});

export async function GET(request: Request) {
  try {
    const scope = await requestManagerScope(request, "farm", true);
    if (scope.mode !== "admin_all" || scope.periodId) return ownerOnly();
    const db = createServerClient();
    if (!db) return NextResponse.json({error: "Farm records unavailable."}, {status: 503});
    const { data, error } = await db.rpc("farm_unmatched_sheep_removals", {p_actor: scope.actorId});
    return error ? farmErrorResponse(error) : NextResponse.json({data}, {headers: {"Cache-Control": "private, no-store"}});
  } catch (error) {
    return managerReadError(error);
  }
}

export async function POST(request: Request) {
  return withManagerWrite(request, "farm", async scope => {
    if (scope.mode !== "admin_all" || scope.periodId) return ownerOnly();
    const parsed = adjustment.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({error: "Check the animal type, quantity and reason."}, {status: 400});
    const {request_id, ...payload} = parsed.data;
    const db = createServerClient();
    if (!db) return NextResponse.json({error: "Farm records unavailable."}, {status: 503});
    const {data, error} = await db.rpc("farm_link_livestock", {
      p_actor: scope.actorId, p_operation: "reclassify", p_payload: payload, p_request: request_id
    });
    return error ? farmErrorResponse(error) : NextResponse.json({data});
  }, true);
}
