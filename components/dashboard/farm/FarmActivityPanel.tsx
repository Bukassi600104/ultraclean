"use client";
import {displayFieldName, displayRecordValue, isInternalField} from "@/lib/record-display";
import {FarmRecordDiscussion} from "@/components/manager/FarmRecordThread";
import { useState, useCallback, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FARM_PRODUCTS } from "@/lib/farm-products";

import {CashReceiverSelect,CashPayerSelect,selectedCashReceiver} from "@/components/manager/CashPartySelect";
import {farmSupervisorChoice,isFarmReceiverChoice} from "@/lib/farm-payment-receiver";
import { LivestockGroupPicker } from "@/components/manager/LivestockGroupPicker";

type FarmRecord = Record<string, unknown>;
type Field = { key: string; label: string; numeric?: boolean; choices?: string[]; type?: string };
const fields: Record<string, Field[]> = {
  sale: [{key:"date",label:"Sale date",type:"date"},{key:"product",label:"Product",choices:FARM_PRODUCTS.map(p=>p.key)},{key:"quantity",label:"Inventory quantity",numeric:true},{key:"weight_kg",label:"Weight (kg)",numeric:true},{key:"unit_price",label:"Price per kg/head/unit",numeric:true},{key:"pricing_basis",label:"Pricing basis",choices:["per_kg","per_head","per_unit"]},{key:"customer_name",label:"Customer"},{key:"gender",label:"Gender",choices:["male","female"]},{key:"other_product_name",label:"Produce / other name"},{key:"payment_method",label:"Payment method",choices:["cash","transfer","pos"]},{key:"notes",label:"Notes"}],
  expense:[{key:"date",label:"Expense date",type:"date"},{key:"category",label:"Category",choices:["labor","utilities","veterinary","transport","equipment","produce"]},{key:"amount",label:"Amount (₦)",numeric:true},{key:"expense_source",label:"Paid from",choices:["bimbo_transfer","sales_cash"]},{key:"paid_to",label:"Paid to"},{key:"item_name",label:"Item"},{key:"payment_method",label:"Payment method",choices:["cash","transfer","pos"]},{key:"notes",label:"Notes"}],
  fund:[{key:"date",label:"Transfer date",type:"date"},{key:"amount",label:"Amount (₦)",numeric:true},{key:"notes",label:"Notes"}],
  inventory:[{key:"target_quantity",label:"Correct current quantity",numeric:true}],
  inventory_transaction:[{key:"date",label:"Record date",type:"date"},{key:"product",label:"Product",choices:FARM_PRODUCTS.map(p=>p.key)},{key:"quantity",label:"Correct quantity",numeric:true},{key:"notes",label:"Notes"}],
  supply:[{key:"item_name",label:"Supply name"},{key:"category",label:"Category"},{key:"unit",label:"Unit"},{key:"restock_threshold",label:"Restock threshold",numeric:true},{key:"quantity_change",label:"Quantity adjustment (+ add / − remove)",numeric:true},{key:"notes",label:"Notes"}],
  supply_transaction:[{key:"quantity_change",label:"Correct signed quantity (+ purchase / − use)",numeric:true}],
  feed:[{key:"date",label:"Purchase date",type:"date"},{key:"feed_type",label:"Feed type",choices:["fish","goat","chicken","pig","turkey","cattle","other"]},{key:"feed_source",label:"Feed source",choices:["local","foreign"]},{key:"weight_unit",label:"Weight unit",choices:["tons","kg"]},{key:"weight_amount",label:"Weight",numeric:true},{key:"num_bags",label:"Bags",numeric:true},{key:"cost",label:"Cost (₦)",numeric:true},{key:"notes",label:"Notes"}],
  daily_feed:[{key:"date",label:"Date",type:"date"},{key:"feed_type",label:"Feed type",choices:["fish","goat","chicken","pig","turkey","cattle","other"]},{key:"feed_source",label:"Feed source",choices:["local","foreign"]},{key:"num_bags",label:"Bags",numeric:true},{key:"notes",label:"Notes"}],
};
function label(value: string) { return displayFieldName(value); }
function timestamp(value: string) { return new Date(value).toLocaleString("en-GB",{timeZone:"Africa/Lagos",hour12:false})+" (Lagos)"; }

export function FarmAdminCorrection({recordType,record,onSaved,requestId,buttonLabel}:{buttonLabel?:string;recordType:string;record:object;onSaved?:()=>void;requestId?:string}) {
  const row=record as FarmRecord;
  const animalCount=recordType==='inventory'&&['catfish','chicken','turkey','pig','goat','ram','cattle'].includes(String(row.product));
  const mortality=recordType==='inventory_transaction'&&row.action==='mortality';
  const checkBatch=mortality&&typeof row.batch_id==='string';
  const [batchLink,setBatchLink]=useState<string|null>(null);
  const [lookupError,setLookupError]=useState(false),[lookupTry,setLookupTry]=useState(0);
  const [expectedStock,setExpectedStock]=useState<number>();
  const [open,setOpen]=useState(false);const [saving,setSaving]=useState(false);
  const [stockGroup,setStockGroup]=useState("");const [categoryEdited,setCategoryEdited]=useState(false);
  const chooseCategory=useCallback((id:string)=>{setStockGroup(id);setCategoryEdited(true);setRetryId(crypto.randomUUID());},[]);
  const [reason,setReason]=useState("");const [values,setValues]=useState<Record<string,string>>({});
  const [cashReceiver,setCashReceiver]=useState(""),[cashPayer,setCashPayer]=useState("");
  const [operation,setOperation]=useState("update");const [retryId,setRetryId]=useState("");
  const waitingForSupervisor=operation==="update"&&recordType==="sale"&&cashReceiver===farmSupervisorChoice;
  useEffect(()=>{
    if(!open||!checkBatch)return;
    const controller=new AbortController(),params=new URLSearchParams({date:String(row.date)});
    const period=new URLSearchParams(window.location.search).get('period_id');
    if(period)params.set('period_id',period);
    setLookupError(false);setBatchLink(null);
    fetch('/api/farm/batch-records?'+params,{cache:'no-store',signal:controller.signal}).then(async response=>{
      const data=await response.json();
      if(!response.ok||!Array.isArray(data.records))throw Error();
      const source=data.records.find((r:{mortality_id?:string;batch_id:string})=>r.mortality_id===row.id&&r.batch_id===row.batch_id);
      if(controller.signal.aborted)return;
      if(source){
        params.set('record_id',source.id);params.set('batch_id',source.batch_id);
        if(source.period_id)params.set('period_id',source.period_id);
      }
      setBatchLink(source?'/dashboard/farm/today?'+params:'');
    }).catch(()=>{if(!controller.signal.aborted)setLookupError(true);});
    return ()=>controller.abort();
  },[open,checkBatch,row.id,row.date,row.batch_id,lookupTry]);
  const editFields=recordType==='sale'&&!row.pricing_basis
    ? [...fields.sale.filter(f=>f.key!=="pricing_basis"),{key:"total_amount",label:"Historical recorded amount (₦)",numeric:true}]
    : fields[recordType]??[];
  function start() {
    if(recordType==='inventory')setExpectedStock(Number(row.current_stock));
    setBatchLink(null);setLookupError(false);
    setCashReceiver("");setCashPayer("");setStockGroup(String(row.stock_group_id??""));setCategoryEdited(false);
    setValues(Object.fromEntries(editFields.map(f=>[f.key,String(f.key==='target_quantity'?row.current_stock??0:f.key==='quantity_change'&&recordType==='supply'?0:row[f.key]??"")])));
    setReason("");setOperation("update");setRetryId(crypto.randomUUID());setOpen(true);
  }
  async function save() {
    if(waitingForSupervisor)return;
    if(!reason.trim())return toast.error("Enter a correction reason");
    if(animalCount&&(!/^\d+$/.test(values.target_quantity||'')||!Number.isSafeInteger(Number(values.target_quantity))))return toast.error("Enter a whole animal count, including zero.");
    if(mortality&&(!/^\d+$/.test(values.quantity||'')||!Number.isSafeInteger(Number(values.quantity))))return toast.error("Enter a whole number of deaths, including zero.");
    const changes:FarmRecord={expected_revision:row.revision??0};
    if(recordType==='inventory')changes.expected_current_stock=expectedStock;
    if(operation==='update')for(const field of editFields){
      const value=values[field.key]??"";
      if(value==="") { if(["notes","customer_name","gender","other_product_name","paid_to","item_name","weight_kg","restock_threshold"].includes(field.key))changes[field.key]=null; continue; }
      if(field.numeric&&!Number.isFinite(Number(value)))return toast.error("Enter valid numeric values");
      changes[field.key]=field.numeric?Number(value):value;
    }
    if(operation==="update"&&recordType==="sale"&&cashReceiver){
      if(!isFarmReceiverChoice(cashReceiver))return toast.error("Choose who received the payment.");
      changes.cash_receiver=selectedCashReceiver(cashReceiver);
    }
    if(operation==="update"&&["expense","feed"].includes(recordType)&&cashPayer)changes.cash_payer_account_id=cashPayer;
    if(operation==="update"&&categoryEdited)changes.stock_group_id=stockGroup||null;
    setSaving(true);
    try{
      const endpoint=new URL(requestId?`/api/farm/corrections/${requestId}`:"/api/farm/corrections/admin",window.location.origin);
      const period=new URLSearchParams(window.location.search).get('period_id');
      if(period&&(animalCount||mortality))endpoint.searchParams.set('period_id',period);
      const response=await fetch(endpoint,{
        method:requestId?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(requestId
          ?{action:"apply",operation,changes,reason:reason.trim(),request_id:retryId}
          :{record_type:recordType,record_id:row.id,operation,changes,reason:reason.trim(),request_id:retryId}),
      });
      const result=await response.json();if(!response.ok)throw new Error(result.error||"Correction failed");
      toast.success("Correction saved with activity history");setOpen(false);onSaved?.();window.dispatchEvent(new Event('farm-records-synced'));
    }catch(error){toast.error(error instanceof Error?error.message:"Correction failed");}finally{setSaving(false);}
  }
  if(row.voided_at||row.archived_at)return null;
  const discussion=({sale:"farm_sales",expense:"farm_expenses",feed:"farm_feed_purchases",daily_feed:"farm_daily_feed",inventory_transaction:"farm_inventory_transactions"} as Record<string,string>)[recordType];
  return <>{discussion&&<FarmRecordDiscussion resource={discussion} recordId={String(row.id)}/>}<Button variant="outline" size="sm" onClick={start}>{buttonLabel||(requestId?"Review and apply":"Correct")}</Button>
    <Dialog open={open} onOpenChange={value=>{if(!saving)setOpen(value);}}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{mortality?'Correct recorded deaths':animalCount?'Correct '+label(String(row.product))+' count':'Correct '+label(recordType)}</DialogTitle></DialogHeader>
      {checkBatch&&batchLink!==''?(lookupError?<p role="alert">The daily record could not be checked. <button type="button" className="min-h-11 underline" onClick={()=>setLookupTry(n=>n+1)}>Retry</button></p>:batchLink?<a className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline" href={batchLink}>Open the daily record to correct deaths</a>:<p role="status">Checking the daily record…</p>):<>
      <p className="text-sm text-gray-500">The change and its original values will remain in activity history.</p>
      {mortality&&<p className="text-sm">Enter 0 if no animals died. Reducing the number returns the difference to stock.</p>}
      {recordType==='sale'&&!row.pricing_basis&&<p className="text-sm text-gray-500">This is a legacy sale. Its historical amount and stock movements are preserved unless you explicitly correct the amount.</p>}
      <Label>Action<select className="block border rounded p-2 w-full mt-1" value={operation} onChange={e=>{setOperation(e.target.value);setRetryId(crypto.randomUUID());}}><option value="update">Correct details</option>{['sale','expense','fund'].includes(recordType)&&<option value="void">Void record</option>}{recordType==='supply'&&<option value="archive">Remove from active supplies</option>}</select></Label>
      {operation==='update'&&editFields.map(field=><div key={field.key}><Label htmlFor={`correct-${field.key}`}>{field.label}</Label>{field.choices?<select id={`correct-${field.key}`} className="block border rounded p-2 w-full" value={values[field.key]??""} onChange={e=>{setValues({...values,[field.key]:e.target.value});setRetryId(crypto.randomUUID());}}><option value="">Unspecified</option>{Array.from(new Set([...field.choices,...(values[field.key]?[values[field.key]]:[])])).map(value=><option key={value} value={value}>{label(value)}</option>)}</select>:<Input id={`correct-${field.key}`} type={field.numeric?"number":field.type??"text"} inputMode={animalCount||(mortality&&field.key==="quantity")?"numeric":undefined} min={animalCount||(mortality&&field.key==="quantity")?0:undefined} step={animalCount||(mortality&&field.key==="quantity")?1:field.numeric?"any":undefined} value={values[field.key]??""} onChange={e=>{setValues({...values,[field.key]:e.target.value});setRetryId(crypto.randomUUID());}}/>}</div>)}
      {operation==="update"&&(["inventory","inventory_transaction"].includes(recordType)||(recordType==="sale"&&!!row.pricing_basis))&&<LivestockGroupPicker product={values.product||String(row.product)} value={stockGroup} onChange={chooseCategory}/>}
      {operation==="update"&&recordType==="sale"&&<CashReceiverSelect business="farm" paymentDate={String(values.date||row.date||'')} value={cashReceiver} onChange={value=>{setCashReceiver(value);setRetryId(crypto.randomUUID());}} keepExisting/>}
      {operation==="update"&&["expense","feed"].includes(recordType)&&<CashPayerSelect business="farm" currency="NGN" bucket={recordType==="expense"&&values.expense_source==="sales_cash"?"sales":"owner"} value={cashPayer} onChange={value=>{setCashPayer(value);setRetryId(crypto.randomUUID());}} keepExisting/>}
      {operation==="update"&&["sale","expense","feed"].includes(recordType)&&<p className="text-xs text-gray-600">Leave the recorded cash person unchanged unless you have verified a correction. Records from before verified cash tracking retain unknown historical custody.</p>}
      <Label>Reason<Textarea value={reason} maxLength={1000} onChange={e=>{setReason(e.target.value);setRetryId(crypto.randomUUID());}}/></Label>
      <Button disabled={saving||waitingForSupervisor} onClick={save}>{saving?"Saving...":"Save correction"}</Button></>}
    </DialogContent></Dialog></>;
}

type RequestRow={id:string;newer_count_date?:string|null;record_type:string;record_id:string;requested_at:string;status:string;reason:string;requested_change:FarmRecord;current_record:FarmRecord|null;requester_name?:string};
type ActivityRow={id:string;record_type:string;operation:string;record_date?:string;happened_at:string;reason?:string;actor?:{name?:string};actor_id:string;before_value:FarmRecord|null;after_value:FarmRecord|null};
export function FarmActivityPanel({onSaved}:{onSaved?:()=>void} = {}){
  const [open,setOpen]=useState(false);const [requests,setRequests]=useState<RequestRow[]>([]);const [activity,setActivity]=useState<ActivityRow[]>([]);const [loading,setLoading]=useState(false);const [page,setPage]=useState(1);const [hasMore,setHasMore]=useState(false);
  useEffect(() => {
    if (window.location.hash === "#corrections") {
      setOpen(true);
      void load();
      document.getElementById("corrections")?.scrollIntoView();
    }
    // Initial deep link only. Loading more pages must not reset the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function load(nextPage=1){setLoading(true);try{
    const responses=await Promise.all([fetch(`/api/farm/corrections?page=${nextPage}`),fetch(`/api/farm/activity?page=${nextPage}`)]);
    const [r,a]=await Promise.all(responses.map(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error);return data;}));
    setRequests(nextPage===1?r.data:[...requests,...r.data]);setActivity(nextPage===1?a.data:[...activity,...a.data]);setPage(nextPage);setHasMore(nextPage*30<Math.max(r.total,a.total));
  }catch(error){toast.error(error instanceof Error?error.message:"Unable to load farm history");}finally{setLoading(false);}}
  async function decline(request:RequestRow){const reason=window.prompt("Reason for declining this correction");if(!reason?.trim())return;
    const response=await fetch(`/api/farm/corrections/${request.id}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"decline",reason,request_id:crypto.randomUUID()})});const data=await response.json();if(!response.ok)return toast.error(data.error);await load();}
  return <section className="border rounded-xl p-4 bg-white"><Button variant="outline" onClick={()=>{setOpen(!open);if(!open)void load();}}> {open?"Hide Activity":"View Activity"}</Button>
    {open&&<div className="mt-4 space-y-5"><p className="text-sm text-gray-500">Review correction requests and changes recorded from V2 onward. Legacy details appear only where known.</p>
      <h3 className="font-semibold">Correction requests</h3>{!requests.length&&!loading&&<p className="text-sm text-gray-500">No requests recorded.</p>}
      {requests.map(request=><div key={request.id} className="border rounded-lg p-3 space-y-2"><p className="font-medium capitalize">{label(request.record_type)} · {request.status}</p><p className="text-xs text-gray-500">{request.requester_name||"Recorded user"} · {timestamp(request.requested_at)}</p><p className="text-sm">{String(request.requested_change.description??request.requested_change.action??"Correction requested")}</p><p className="text-sm">Reason: {request.reason}</p>
      {request.newer_count_date && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        A newer count was approved for {request.newer_count_date}. This request cannot replace it.
        {" "}<a className="underline" href={"/dashboard/farm/stores?view=animals#stock-"+encodeURIComponent(request.record_id)}>Check the current count</a> before declining the old request.
      </p>}
      {request.status==='pending'&&request.current_record&&<div className="flex gap-2">{!request.newer_count_date&&<FarmAdminCorrection recordType={request.record_type} record={request.current_record} requestId={request.id} onSaved={()=>{void load();onSaved?.();}}/>}<Button variant="outline" size="sm" onClick={()=>void decline(request)}>Decline</Button></div>}</div>)}
      <h3 className="font-semibold">Activity history</h3>{!activity.length&&!loading&&<p className="text-sm text-gray-500">No V2 activity recorded.</p>}
      {activity.map(entry=>{const before=entry.before_value??{};const after=entry.after_value??{};const keys=Object.keys(after).filter(key=>!isInternalField(key)&&key!=='correction_of'&&JSON.stringify(before[key])!==JSON.stringify(after[key]));return <div key={entry.id} className="border rounded-lg p-3 space-y-1"><p className="font-medium capitalize">{label(entry.record_type)} · {displayFieldName(entry.operation)}</p><p className="text-xs text-gray-500">{entry.actor?.name||"Recorded user"} · {timestamp(entry.happened_at)}{entry.record_date?` · Record date ${entry.record_date}`:""}</p>{entry.reason&&<p className="text-sm">Reason: {entry.reason}</p>}<dl className="text-xs space-y-1">{keys.map(key=><div key={key}><dt className="inline capitalize font-medium">{label(key)}: </dt><dd className="inline break-words">{entry.before_value?`${display(before[key])} → `:""}{display(after[key])}</dd></div>)}</dl></div>;})}
      {loading&&<p className="text-sm">Loading...</p>}{hasMore&&<Button variant="outline" disabled={loading} onClick={()=>void load(page+1)}>Load more</Button>}
    </div>}
  </section>;
}
function display(value:unknown){return displayRecordValue(value);}
