import { createServerClient } from "@/lib/supabase/server";
import { calculateFarmFinance, applyPersonalFarmCash, type FinancialRow } from "./farm-finance-calculations";
import {allManagerRecords} from "./manager-read-api";
import type {ManagerScope} from "./manager-period-types";
import {getCashSummary} from "./operations-cash";
export { calculateFarmFinance } from "./farm-finance-calculations";
export async function getFarmFinance(scope: { date: string; from?: string; to?: string },manager?:ManagerScope) {
 const supabase = createServerClient(); if (!supabase) throw new Error("Database not configured");
 async function all(table: string): Promise<FinancialRow[]> {
  const rows: FinancialRow[] = []; const maxDate = (scope.to ?? scope.date) > scope.date ? scope.to! : scope.date;
  if(manager&&manager.mode!=="admin_all"&&manager.periodId){
   const scoped=await allManagerRecords(manager,table,{to:maxDate});
   return scoped.map(row=>({...row,amount:row.amount_exact??row.amount,cost:row.cost_exact??row.cost,total_amount:row.total_amount_exact??row.total_amount})) as unknown as FinancialRow[];
  }
  for (let offset = 0; ; offset += 500) {
   const columns: Record<string,string> = {farm_customer_receipts:"date,amount::text,voided_at",farm_customer_refunds:"date,amount::text,voided_at",farm_credit_notes:"date,product,invoice_id,amount::text,voided_at",farm_purchase_payments:"date,category,amount::text,expense_source,voided_at",farm_sales:"date,product,other_product_name,egg_batch_id,total_amount::text,voided_at,invoice_id",farm_expenses:"date,category,amount::text,expense_source,voided_at",farm_feed_purchases:"date,cost::text",farm_fund_transfers:"date,amount::text,voided_at"};
   const { data, error } = await supabase!.from(table).select(columns[table]).lte("date", maxDate).order("id").range(offset, offset + 499);
   // The client type parser does not model PostgREST numeric-to-text casts.
   if (error) throw error; rows.push(...((data ?? []) as unknown as FinancialRow[])); if (!data || data.length < 500) return rows;
  }
 }
 // Money the Procurement Manager spent from his wallet is a farm expense too. It is paid from
 // money Bimbo sent, which is already counted as farm funding. Shown only in whole-farm views.
 async function procurementSpends(): Promise<FinancialRow[]> {
  if(manager&&manager.mode!=="admin_all"&&manager.periodId)return [];
  const rows: FinancialRow[] = [], maxDate = (scope.to ?? scope.date) > scope.date ? scope.to! : scope.date;
  for (let offset = 0; ; offset += 500) {
   const { data, error } = await supabase!.from("staff_wallet_spends").select("spend_date,amount::text").lte("spend_date", maxDate).order("id").range(offset, offset + 499);
   // Before the wallet tables exist (code released ahead of the database), there is nothing to add.
   if (error) { if (["42P01","PGRST205"].includes(String(error.code))) return rows; throw error; }
   rows.push(...((data ?? []) as unknown as {spend_date:string;amount:string}[]).map(r=>({date:r.spend_date,amount:r.amount,category:"Procurement Manager",expense_source:null})));
   if (!data || data.length < 500) return rows;
  }
 }
 const [transfers, farmExpenses, feed, sales, purchases,receipts,refunds,credits,procurement] = await Promise.all([all("farm_fund_transfers"), all("farm_expenses"), all("farm_feed_purchases"), all("farm_sales"),all("farm_purchase_payments"),all("farm_customer_receipts"),all("farm_customer_refunds"),all("farm_credit_notes"),procurementSpends()]);
 const expenses=[...farmExpenses,...procurement];
 const result=calculateFarmFinance({ transfers, expenses, feed, sales, purchases,receipts,refunds,credits }, scope);
 if(manager?.mode!=="personal")return result;
 return applyPersonalFarmCash(result,await getCashSummary(manager,{from:scope.date,to:scope.date}));
}
