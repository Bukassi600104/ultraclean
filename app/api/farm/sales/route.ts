import {withManagerWrite,managerRpc} from "@/lib/manager-write-api";
import {allManagerRecords,managerReadResponse,requestManagerScope,managerReadError} from "@/lib/manager-read-api";
import { farmReadDates } from "@/lib/farm-read-filters";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth";
import { z } from "zod";
import { classificationFields } from "@/lib/farm-livestock-validation";
import type {CreditData} from "@/lib/farm-credit";
import { farmDateToday, isRecordedEggSale, FARM_PRODUCT_KEYS, FARM_PRODUCTS } from "@/lib/farm-products";
import { farmWrite, farmErrorResponse } from "@/lib/farm-v2";
import {cashReceiver,cashDate} from "@/lib/operations-cash-validation";

export const runtime = "nodejs";

const saleItemSchema = z.object({
  previous_removal_id: z.string().uuid().optional(),
  previous_sale_confirmed: z.literal(true).optional(),
  customer_id:z.string().uuid().optional(),credit:z.boolean().optional(),
  amount_received:z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,2})?$/, "Enter the amount received, with up to two decimal places").optional(),
  payment_date:cashDate.optional(),
  batch_id: z.string().uuid().nullable().optional(),
    egg_batch_id: z.string().uuid().nullable().optional(),
  cash_receiver:cashReceiver.optional(),
  ...classificationFields,
  product: z.enum([...FARM_PRODUCT_KEYS,"eggs"]),
  quantity: z.number().positive("Quantity must be positive"),
  unit_price: z.number().positive("Unit price must be positive"),
  pricing_basis: z.enum(["per_kg", "per_head", "per_unit"]).optional(),
  weight_kg: z.number().positive().optional().nullable(),
  gender: z.enum(["male", "female"]).optional().nullable(),
  other_product_name: z.string().max(100).optional().nullable(),
  customer_name: z.string().max(200).optional().nullable(),
  payment_method: z.enum(["cash", "transfer", "pos"]).default("cash"),
  notes: z.string().max(1000).optional().nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
});

const normalizedSale = saleItemSchema.superRefine((item,context)=>{
  if(item.product!=="eggs"&&!item.egg_batch_id)return;
  if(!item.egg_batch_id||!["eggs","other"].includes(item.product)||!Number.isSafeInteger(item.quantity)||item.batch_id||item.stock_group_id||item.weight_kg||item.pricing_basis&&item.pricing_basis!=="per_unit"){
    context.addIssue({code:"custom",message:"Choose an egg group and enter whole eggs at the price per egg."});
  }
}).transform(item=>item.product==="eggs"?{...item,product:"other" as const,other_product_name:"Eggs",pricing_basis:"per_unit" as const}:item);
const batchSaleSchema = z.array(normalizedSale.refine(item => (item.pricing_basis ?? FARM_PRODUCTS.find(product => product.key === item.product)!.pricingBasis) !== "per_kg" || !!item.weight_kg, { message: "Weight is required for sales priced per kg", path: ["weight_kg"] })).min(1).max(50);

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
  let dates;
  try { dates = farmReadDates(searchParams); } catch { return NextResponse.json({ error: "Invalid date range" }, { status: 400 }); }
  const { date, from, to } = dates;
  const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50") || 50));

  void profile;

  let query = supabase
    .from("farm_sales")
    .select("*,stock_group:farm_livestock_groups(*)", { count: "exact" }).is("voided_at", null);

  if (date) query = query.eq("date", date);
  if (from) query = query.gte("date", from);
  if (to) query = query.lte("date", to);
  const product = searchParams.get("product");
  if (product) query = query.eq("product", product);

  query = query
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * limit, page * limit - 1);

  const { data, count, error } = await query;

  if (error) {
    console.error("farm_sales GET error:", error);
    return NextResponse.json({ error: "Failed to fetch records" }, { status: 500 });
  }

  return NextResponse.json({ data, total: count });
}

async function legacyPOST(request: NextRequest, wholeFarm: boolean) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = batchSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const rows = parsed.data.map((item) => ({ ...item, pricing_basis: item.pricing_basis ?? (FARM_PRODUCTS.find(product => product.key === item.product)!.pricingBasis) }));
  if (rows.some(row => row.previous_removal_id || row.previous_sale_confirmed)) {
    if (!wholeFarm || profile.role !== "admin") return NextResponse.json({error: "Only the MD/Owner can match an earlier removal in the whole farm view."}, {status: 403});
    const [row] = rows;
    const requestId = request.headers.get("X-Request-ID") || (Array.isArray(body) ? body[0]?.request_id : null);
    if (rows.length !== 1 || !row.previous_removal_id || !row.previous_sale_confirmed || row.product !== "ram"
      || !row.customer_id || row.batch_id || row.stock_group_id || row.classification || row.pricing_basis !== "per_head"
      || !Number.isSafeInteger(row.quantity) || !z.string().uuid().safeParse(requestId).success
      || row.amount_received === undefined || row.credit === undefined || Number(row.amount_received) > 0 && (!row.cash_receiver || !row.payment_date)) {
      return NextResponse.json({error: "Confirm the earlier removal and enter one sheep sale with the actual amount received."}, {status: 400});
    }
    const {data,error} = await managerRpc(supabase,"farm_link_livestock",{
      p_actor: profile.id, p_operation: "sale", p_payload: row, p_request: requestId
    });
    if (error) return farmErrorResponse(error);
    return NextResponse.json({data: data.rows}, {status: 201});
  }
  if(rows.some(row=>(row.amount_received!==undefined||row.credit===true)&&!row.customer_id))return NextResponse.json({error:'Choose the customer before recording payment or credit'},{status:400});
  if(rows.some(row=>row.customer_id)){
    if(rows.some(row=>!row.customer_id))return NextResponse.json({error:'Choose a customer for each invoice'},{status:400});
    const requestId=request.headers.get('X-Request-ID')||(Array.isArray(body)?body[0]?.request_id:null);
    if(!z.string().uuid().safeParse(requestId).success)return NextResponse.json({error:'Retry identity is required'},{status:400});
    const {data,error}=await managerRpc(supabase,'farm_credit_write',{p_actor:profile.id,p_operation:'invoice_batch',p_payload:{rows},p_request:requestId});
    if(error)return farmErrorResponse(error);return NextResponse.json({data:data.rows},{status:201});
  }
  const { data, error } = await farmWrite(profile, "sale", "create", rows, { requestId: request.headers.get("X-Request-ID") || (Array.isArray(body) ? body[0]?.request_id : (body as { request_id?: string })?.request_id) || undefined });
  if (error) return farmErrorResponse(error);
  return NextResponse.json({ data }, { status: 201 });
}

export async function GET(request: NextRequest) {
 const query=new URL(request.url).searchParams;
 const requestedProduct=query.get("product");
 let scoped:NextResponse|null;
 if(requestedProduct==="eggs"||requestedProduct==="other"){
  try{
   const scope=await requestManagerScope(request,"farm");let dates;
   try{dates=farmReadDates(query);}catch{return NextResponse.json({error:"Choose valid report dates"},{status:400});}
   const page=Number(query.get("page")||1),limit=Number(query.get("limit")||50);
   if(!Number.isSafeInteger(page)||page<1||!Number.isInteger(limit)||limit<1||limit>500)return NextResponse.json({error:"Choose a valid page"},{status:400});
   const rows=await allManagerRecords(scope,"farm_sales",{...(dates.date?{from:dates.date,to:dates.date}:{from:dates.from||undefined,to:dates.to||undefined}),product:"other",active:true});
   const filtered=rows.filter(s=>s.product==="other"&&isRecordedEggSale(s)===(requestedProduct==="eggs"));
   scoped=NextResponse.json({data:filtered.slice((page-1)*limit,page*limit),page,total:filtered.length},{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){return managerReadError(error);}
 }else scoped=await managerReadResponse(request,"farm","farm_sales","list",false);
 const result=scoped ?? await legacyGET(request);
 if(!result.ok||new URL(request.url).searchParams.get("with_payment")!=="1")return result;
 const page=await result.json() as {data:{id:string;invoice_id?:string|null}[];total:number};
 const linked=page.data.filter(sale=>sale.invoice_id);
 if(!linked.length)return NextResponse.json(page,{headers:{"Cache-Control":"private, no-store"}});
 try{
  const scope=await requestManagerScope(request,"farm"),db=createServerClient();
  if(!db)throw Error();
  const {data,error}=await db.rpc("farm_credit_read",{p_actor:scope.actorId,p_period:scope.periodId,p_date:farmDateToday()});
  if(error)throw error;
  const invoices=new Map((data as CreditData).invoices.map(i=>[i.sale_id,i]));
  return NextResponse.json({...page,data:page.data.map(sale=>({...sale,invoice:invoices.get(sale.id)??null}))},{headers:{"Cache-Control":"private, no-store"}});
 }catch(error){return managerReadError(error);}

}

export async function POST(request: NextRequest) { return withManagerWrite(request,"farm",scope=>legacyPOST(request,scope?.mode==="admin_all"&&!scope.periodId)); }
