"use client";
import {FarmBatchPicker} from '@/components/manager/FarmBatchPicker';
import {useManagerFetch,useManagerPeriod} from "@/contexts/ManagerPeriodContext";
import {useFarmFinancialSubmission} from "@/hooks/useFarmFinancialSubmission";
import {CashPayerSelect} from "@/components/manager/CashPartySelect";
import {FarmWalletLine,useMyFarmWallet} from "@/components/wallet/FarmWalletLine";
import {multiplyMoney,moneyNumber} from "@/lib/money";

import { formatCurrency } from "@/lib/utils";
import { farmDateToday } from "@/lib/farm-products";
import type {FeedActivity,FeedInventoryRow} from "@/lib/farm-feed-types";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, AlertTriangle, Users, Package, Zap, HeartPulse, Truck, Wrench, Sprout } from "lucide-react";

// ─── Types / Config ───────────────────────────────────────────────────────────

type Category = "labor" | "feed" | "utilities" | "veterinary" | "transport" | "equipment" | "produce";

interface FormValues {
  date: string;
  amount: string;
  item_name: string;
  paid_to: string;
  payment_method: string;
  expense_source: string;
  notes: string;
  // feed-specific
  feed_type: string;
  num_bags: string;
  cost_per_bag: string;
  // produce-specific
  produce_type: string;
  produce_quantity: string;
  produce_unit_price: string;
}

const CATEGORY_CONFIG: Record<Category, {
  label: string;
  color: string;
  bgColor: string;
  icon: React.ElementType;
  description: string;
}> = {
  labor: { label: "Labour", color: "#6366f1", bgColor: "#eef2ff", icon: Users, description: "Record labour/worker payments" },
  feed: { label: "Feed Purchase", color: "#f59e0b", bgColor: "#fffbeb", icon: Package, description: "Record feed and supplies purchased" },
  utilities: { label: "Utilities", color: "#3b82f6", bgColor: "#eff6ff", icon: Zap, description: "Electricity, water, gas, etc." },
  veterinary: { label: "Veterinary", color: "#ef4444", bgColor: "#fef2f2", icon: HeartPulse, description: "Vet services and medications" },
  transport: { label: "Transport", color: "#10b981", bgColor: "#f0fdf4", icon: Truck, description: "Delivery and transport costs" },
  equipment: { label: "Equipment", color: "#8b5cf6", bgColor: "#f5f3ff", icon: Wrench, description: "Tools and equipment" },
  produce: { label: "Farm Produce", color: "#16a34a", bgColor: "#f0fdf4", icon: Sprout, description: "Purchase of livestock, fingerlings, or farm stock" },
};

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Transfer" },
  { value: "pos", label: "POS" },
];

const FEED_TYPES = [
  { value: "fish", label: "Fish Feed" },
  { value: "goat", label: "Goat Feed" },
  { value: "chicken", label: "Chicken Feed" },
  { value: "pig", label: "Pig Feed" },
  { value: "turkey", label: "Turkey Feed" },
  { value: "cattle", label: "Cattle Feed" },
  { value: "other", label: "Other Feed" },
];

const PRODUCE_TYPES = [
  { value: "Catfish Fingerlings", label: "Catfish Fingerlings" },
  { value: "Day-Old Chicks", label: "Day-Old Chicks" },
  { value: "Goat Kids", label: "Goat Kids" },
  { value: "Piglets", label: "Piglets" },
  { value: "Poults (Turkey)", label: "Poults (Turkey)" },
  { value: "Cattle", label: "Cattle" },
  { value: "Other Produce", label: "Other Produce" },
];

function fmt(n: number) {
  return formatCurrency(n);
}

function getTodayStr() {
  return farmDateToday();
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type ExpenseDraft={batchId?:string;form:FormValues;feedSource:string;delivery:string;deliveryDate:string;deliveryId:string;included:string;payer:string};

export default function ExpenseCategoryPage() {
 const managerFetch=useManagerFetch();
  const { category } = useParams<{ category: string }>();
  const router = useRouter();
  const categoryKey = (category as Category) in CATEGORY_CONFIG ? (category as Category) : "labor";
  const config = CATEGORY_CONFIG[categoryKey];
  const [batchId,setBatchId]=useState('');
  const [today, setToday] = useState("");
  const [delivery,setDelivery]=useState("order"),[feedSource,setFeedSource]=useState("local"),[deliveryDate,setDeliveryDate]=useState(""),[deliveryId,setDeliveryId]=useState(""),[included,setIncluded]=useState("");
  const [deliveries,setDeliveries]=useState<FeedActivity[]>([]),[feedStocks,setFeedStocks]=useState<FeedInventoryRow[]>([]),[deliveryError,setDeliveryError]=useState("");
  useEffect(()=>{if(categoryKey!=="feed")return;let current=true;Promise.all([managerFetch("/api/farm/feed-stock?history=1&limit=500"),managerFetch("/api/farm/feed-stock")]).then(async responses=>{const [history,inventory]=await Promise.all(responses.map(r=>r.json()));if(responses.some(r=>!r.ok))throw Error("Delivery history is unavailable. Retry before linking a delivery.");if(current){setDeliveries((history.data||[]).filter((r:FeedActivity)=>r.kind==="received"));setFeedStocks(inventory.data||[]);setDeliveryError("");}}).catch(e=>{if(current){setDeliveries([]);setFeedStocks([]);setDeliveryError(e.message);}});return()=>{current=false;};},[categoryKey,managerFetch]);

  const [form, setForm] = useState<FormValues>({
    date: "",
    amount: "",
    item_name: "",
    paid_to: "",
    payment_method: "cash",
    expense_source: "bimbo_transfer",
    notes: "",
    feed_type: "fish",
    num_bags: "",
    cost_per_bag: "",
    produce_type: "Catfish Fingerlings",
    produce_quantity: "",
    produce_unit_price: "",
  });
  const [isDayClosed, setIsDayClosed] = useState(false);
  const [saving, setSaving] = useState(false);
  const requestId = useRef<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [savedItems, setSavedItems] = useState<{ label: string; amount: number }[]>([]);
  const [dirty, setDirty] = useState(false);
  const scope=useManagerPeriod(),personal=scope?.mode==="personal",submission=useFarmFinancialSubmission<ExpenseDraft>("expense:"+categoryKey);
  const [payerChoice,setPayerChoice]=useState(""),[fundingNotice,setFundingNotice]=useState("");
  const myWallet=useMyFarmWallet(),walletPays=personal&&!payerChoice&&!(categoryKey!=="feed"&&form.expense_source==="sales_cash"),walletEmpty=walletPays&&!!myWallet&&myWallet.balance<=0;
  useEffect(()=>{if(!submission.pending)return;const draft=submission.pending.draft;setForm(draft.form);setBatchId(draft.batchId||'');setFeedSource(draft.feedSource);setDelivery(draft.delivery);setDeliveryDate(draft.deliveryDate);setDeliveryId(draft.deliveryId);setIncluded(draft.included);setPayerChoice(draft.payer);requestId.current=submission.pending.id;},[submission.pending]);


  useEffect(() => {
    const t = getTodayStr();
    setToday(t);
    setForm((prev) => ({ ...prev, date: t }));
  }, []);

  useEffect(() => {
    if (!form.date) return;
    managerFetch(`/api/farm/daily-record?date=${form.date}`)
      .then((r) => r.json())
      .then((d) => {
        setIsDayClosed(d.record?.status === "closed");
      })
      .catch(() => {});
  }, [form.date,managerFetch]);

  function updateField(field: keyof FormValues, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    if(saving)return;
    setSaving(true);setFundingNotice("");
    try {
      if(!submission.pending){
        if(!form.date)throw Error("Select the actual expense date");
        if(categoryKey==="feed"){
          if(!Number.isInteger(Number(form.num_bags))||Number(form.num_bags)<=0||Number(form.cost_per_bag)<=0)throw Error("Enter a whole bag count and the cost per bag");
          if(delivery==="linked"&&!deliveryId)throw Error("Choose the received delivery being paid for");
          if(delivery==="received"&&!deliveryDate)throw Error("Choose the actual delivery date");
          const stock=feedStocks.find(row=>row.feed_type===form.feed_type&&row.feed_source===feedSource);
          if(delivery==="received"&&stock?.opening_date&&deliveryDate<=stock.opening_date&&!included)throw Error("Confirm whether these bags were included in the starting count");
        }else if(categoryKey==="produce"){
          if(Number(form.produce_quantity)<=0||Number(form.produce_unit_price)<=0)throw Error("Enter the quantity and unit price");
        }else if(Number(form.amount)<=0)throw Error("Enter the actual amount paid");
        if(categoryKey==="equipment"&&!form.item_name.trim())throw Error("Enter the item name");
      }
      const payer=personal?(payerChoice==="review"?{cash_payer_review:true}:payerChoice?{cash_payer_account_id:payerChoice}:{}):{};
      let payload:Record<string,unknown>,label:string,endpoint:string;
      if(categoryKey==="feed"){
        payload={date:form.date,feed_type:form.feed_type,feed_source:feedSource,weight_unit:"tons",weight_amount:1,num_bags:Number(form.num_bags),cost:moneyNumber(multiplyMoney(form.num_bags||"0",form.cost_per_bag||"0")),notes:form.notes.trim()||undefined,delivery_received:delivery!=="order",...(delivery==="linked"?{feed_activity_id:deliveryId}:{}),...(delivery==="received"?{delivery_date:deliveryDate,...(included?{included_in_starting_count:included==="yes"}:{})}:{}),...payer};
        label=`Feed (${form.feed_type})`;endpoint="/api/farm/feed-purchases";
      }else{
        const produce=categoryKey==="produce";
        payload={...(batchId?{batch_id:batchId}:{}),date:form.date,category:categoryKey,amount:produce?moneyNumber(multiplyMoney(form.produce_quantity||"0",form.produce_unit_price||"0")):moneyNumber(form.amount||"0"),paid_to:form.paid_to.trim()||undefined,payment_method:form.payment_method,expense_source:form.expense_source,notes:produce?`${form.produce_quantity} units @ ₦${form.produce_unit_price}${form.notes.trim()?" — "+form.notes.trim():""}`:form.notes.trim()||undefined,...(produce?{item_name:form.produce_type}:categoryKey==="equipment"?{item_name:form.item_name.trim()}:{}),...payer};
        label=produce?form.produce_type:config.label;endpoint="/api/farm/expenses";
      }
      requestId.current??=crypto.randomUUID();
      const response=await submission.send(endpoint,[payload],{form,feedSource,delivery,deliveryDate,deliveryId,included,payer:payerChoice,batchId},requestId.current),result=await response.json();
      if(!response.ok)throw Error(result.error||"Unable to confirm this saved expense");
      requestId.current=null;setDirty(false);
      if(response.status===202){setFundingNotice("Saved for the MD/Owner to confirm funding.");setShowSuccess(false);}
      else{
        const saved=Array.isArray(result.data)?result.data[0]:result.data||result,actual=Number(categoryKey==="feed"?saved?.cost:saved?.amount);
        if(!Number.isFinite(actual))throw Error("The saved response did not include the persisted cost. Check records before entering it again.");
        setSavedItems(previous=>[...previous,{label,amount:actual}]);setShowSuccess(true);setTimeout(()=>setShowSuccess(false),2000);toast.success("Expense recorded");
      }
      setForm(previous=>({...previous,amount:"",item_name:"",paid_to:"",notes:"",num_bags:"",cost_per_bag:"",produce_quantity:"",produce_unit_price:""}));setDelivery("order");setDeliveryId("");setDeliveryDate("");setIncluded("");setPayerChoice("");
    }catch(error){if((error as Error).name!=="AbortError")toast.error((error as Error).message||"Unable to save this expense");}finally{setSaving(false);}
  }

  if (isDayClosed&&!submission.pending) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
        <div className="h-14 w-14 rounded-full bg-amber-100 flex items-center justify-center mb-4">
          <AlertTriangle className="h-7 w-7 text-amber-500" />
        </div>
        <p className="text-lg font-bold text-gray-900 mb-1">Day is Closed</p>
        <p className="text-sm text-gray-500 mb-4">Today&apos;s records have been locked.</p>
        <button
          onClick={() => router.push("/expenses")}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
          style={{ backgroundColor: "#1b4332" }}
        >
          Back to Overview
        </button>
      </div>
    );
  }

  const IconComponent = config.icon;

  return (
    <div data-unsaved-changes={dirty} onChangeCapture={() => setDirty(true)} className="mx-auto w-full max-w-lg space-y-4">
      {/* Product header */}
      <div
        className="rounded-2xl px-5 py-4"
        style={{ backgroundColor: config.bgColor, borderLeft: `4px solid ${config.color}` }}
      >
        <div className="flex items-center gap-3">
          <IconComponent className="h-6 w-6 flex-shrink-0" style={{ color: config.color }} />
          <div>
            <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: config.color }}>
              Recording Expense
            </p>
            <p className="text-xl font-bold text-gray-900">{config.label}</p>
            <p className="text-xs text-gray-400">{config.description}</p>
          </div>
        </div>
      </div>

      {/* Session total */}
      {savedItems.length > 0 && (
        <div className="rounded-2xl px-4 py-3 flex items-center justify-between"
          style={{ backgroundColor: "#fef3c7", border: "1px solid #fde68a" }}>
          <p className="text-sm text-amber-700">
            {savedItems.length} expense{savedItems.length > 1 ? "s" : ""} recorded
          </p>
          <p className="font-bold text-amber-800">
            {fmt(savedItems.reduce((s, i) => s + i.amount, 0))}
          </p>
        </div>
      )}

      {fundingNotice&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{fundingNotice}</p>}
      {submission.error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">{submission.error}</p>}
      {submission.pending&&!submission.pending.refused&&<p className="rounded-xl bg-amber-50 p-4 text-sm">A saved expense is awaiting confirmation. Its original date and values are retained. Retry it before entering another expense here.</p>}
      {submission.pending?.refused&&<div className="rounded-xl bg-amber-50 p-4 text-sm"><p>This expense was not recorded. You can try again after the problem above is fixed, or cancel it and enter something else.</p><button type="button" disabled={saving} className="mt-2 min-h-11 rounded-lg border border-amber-400 bg-white px-3 font-semibold" onClick={()=>{submission.discard();requestId.current=null;}}>Cancel this expense</button></div>}
      <fieldset disabled={saving||!!submission.pending} className="min-w-0">
      {/* Form */}
      <div className="bg-white rounded-2xl p-5 border border-gray-100 space-y-4">

        {/* Date field — always first */}
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Date</label>
          <input
            type="date"
            max={today}
            className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
            value={form.date}
            onChange={(e) => updateField("date", e.target.value)}
          />
        </div>

        {/* Equipment: item name first */}
        {categoryKey === "equipment" && (
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Item Name *</label>
            <input
              className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
              placeholder="e.g. Water pump, Generator..."
              value={form.item_name}
              onChange={(e) => updateField("item_name", e.target.value)}
            />
          </div>
        )}

        {/* Feed-specific fields */}
        {categoryKey === "feed" && (
          <>
            <label className="block text-sm font-semibold">Feed source<select className="mt-1 min-h-11 w-full rounded-xl border p-3" value={feedSource} onChange={e=>{setFeedSource(e.target.value);setDeliveryId("");}}><option value="local">Local</option><option value="foreign">Foreign</option></select></label>
            <label className="block text-sm font-semibold">Delivery status<select aria-label="Delivery status" className="mt-1 min-h-11 w-full rounded-xl border p-3" value={delivery} onChange={e=>setDelivery(e.target.value)}><option value="order">Payment or order only, not received</option><option value="received">Received now, not yet recorded in Feed Inventory</option><option value="linked">Already recorded in Feed Inventory</option></select></label>
            {delivery==="order"&&<p className="text-sm text-slate-600">This records the cost only. Bags are added when the actual delivery is recorded.</p>}
            {delivery==="received"&&<><label className="block text-sm font-semibold">Actual delivery date<input className="mt-1 min-h-11 w-full rounded-xl border p-3" type="date" max={today} value={deliveryDate} onChange={e=>setDeliveryDate(e.target.value)}/></label>{feedStocks.some(s=>s.feed_type===form.feed_type&&s.feed_source===feedSource&&s.opening_date&&deliveryDate<=s.opening_date)&&<label className="block text-sm">Were these bags included in the starting count?<select className="mt-1 min-h-11 w-full rounded-xl border p-3" value={included} onChange={e=>setIncluded(e.target.value)}><option value="">Choose</option><option value="yes">Yes, already included</option><option value="no">No</option></select></label>}</>}
            {delivery==="linked"&&<label className="block text-sm font-semibold">Received delivery<select className="mt-1 min-h-11 w-full rounded-xl border p-3" value={deliveryId} onChange={e=>setDeliveryId(e.target.value)}><option value="">Enter the matching bag count, then choose the delivery</option>{deliveries.filter(r=>r.feed_type===form.feed_type&&r.feed_source===feedSource&&r.bags===Number(form.num_bags)).map(r=><option key={r.id} value={r.id}>{r.activity_date} · {r.bags} bags · {r.actor_name||"Unknown actor"}</option>)}</select></label>}
            {deliveryError&&<p role="alert" className="text-sm text-red-800">{deliveryError}</p>}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Feed Type</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {FEED_TYPES.map((f) => (
                  <button
                    key={f.value}
                    onClick={() => updateField("feed_type", f.value)}
                    className="rounded-xl py-2.5 text-xs font-semibold border transition-all"
                    style={{
                      backgroundColor: form.feed_type === f.value ? config.color : "transparent",
                      borderColor: form.feed_type === f.value ? config.color : "#e5e7eb",
                      color: form.feed_type === f.value ? "#fff" : "#6b7280",
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">No. of Bags *</label>
              <input
                type="number"
                inputMode="numeric"
                className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
                placeholder="0"
                value={form.num_bags}
                onChange={(e) => updateField("num_bags", e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Cost per Bag (₦) *</label>
              <input
                type="number"
                inputMode="numeric"
                className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
                placeholder="0"
                value={form.cost_per_bag}
                onChange={(e) => updateField("cost_per_bag", e.target.value)}
              />
            </div>
            {/* Auto-calculated total */}
            {Number(form.num_bags) > 0 && Number(form.cost_per_bag) > 0 && (
              <div
                className="rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ backgroundColor: config.color + "15", border: `1px solid ${config.color}40` }}
              >
                <p className="text-sm font-semibold" style={{ color: config.color }}>
                  Total ({form.num_bags} bags × {fmt(Number(form.cost_per_bag))})
                </p>
                <p className="text-lg font-bold" style={{ color: config.color }}>
                  {fmt(Number(form.num_bags) * Number(form.cost_per_bag))}
                </p>
              </div>
            )}
          </>
        )}

        {/* Produce-specific fields */}
        {categoryKey === "produce" && (
          <>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Produce Type</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {PRODUCE_TYPES.map((p) => (
                  <button
                    key={p.value}
                    onClick={() => updateField("produce_type", p.value)}
                    className="rounded-xl py-2.5 text-xs font-semibold border transition-all"
                    style={{
                      backgroundColor: form.produce_type === p.value ? config.color : "transparent",
                      borderColor: form.produce_type === p.value ? config.color : "#e5e7eb",
                      color: form.produce_type === p.value ? "#fff" : "#6b7280",
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Quantity *</label>
              <input
                type="number"
                inputMode="numeric"
                className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
                placeholder="0"
                value={form.produce_quantity}
                onChange={(e) => updateField("produce_quantity", e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Unit Price (₦) *</label>
              <input
                type="number"
                inputMode="numeric"
                className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
                placeholder="0"
                value={form.produce_unit_price}
                onChange={(e) => updateField("produce_unit_price", e.target.value)}
              />
            </div>
            {Number(form.produce_quantity) > 0 && Number(form.produce_unit_price) > 0 && (
              <div
                className="rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ backgroundColor: config.color + "15", border: `1px solid ${config.color}40` }}
              >
                <p className="text-sm font-semibold" style={{ color: config.color }}>
                  Total ({form.produce_quantity} units × {fmt(Number(form.produce_unit_price))})
                </p>
                <p className="text-lg font-bold" style={{ color: config.color }}>
                  {fmt(Number(form.produce_quantity) * Number(form.produce_unit_price))}
                </p>
              </div>
            )}
          </>
        )}

        {/* Amount — non-feed, non-produce categories only */}
        {categoryKey !== "feed" && categoryKey !== "produce" && (
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Amount (₦) *</label>
            <input
              type="number"
              inputMode="numeric"
              className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
              placeholder="0"
              value={form.amount}
              onChange={(e) => updateField("amount", e.target.value)}
            />
            {Number(form.amount) > 0 && (
              <p className="mt-1 text-xs font-semibold" style={{ color: config.color }}>
                {fmt(Number(form.amount))}
              </p>
            )}
          </div>
        )}

        {/* Paid To — not for feed */}
        {categoryKey !== "feed" && (
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Paid To</label>
            <input
              className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
              placeholder="Enter name"
              value={form.paid_to}
              onChange={(e) => updateField("paid_to", e.target.value)}
            />
          </div>
        )}

        {categoryKey !== "feed" ? <div className="space-y-2">
          <label htmlFor="expense-source" className="text-xs font-bold uppercase text-gray-500">Paid From</label>
          <select id="expense-source" value={form.expense_source} onChange={(event) => updateField("expense_source", event.target.value)} className="w-full rounded-xl border p-3">
            <option value="bimbo_transfer">Owner funds</option><option value="sales_cash">Farm sales proceeds</option>
          </select>
        </div> : <p className="text-sm text-gray-500">Feed purchases are paid from Owner funds.</p>}
        {categoryKey!=="feed"&&<FarmBatchPicker product="all" value={batchId} onChange={setBatchId}/>}
        {personal&&<CashPayerSelect business="farm" currency="NGN" bucket={categoryKey!=="feed"&&form.expense_source==="sales_cash"?"sales":"owner"} value={payerChoice} onChange={setPayerChoice} disabled={saving||!!submission.pending}/>}
        <FarmWalletLine wallet={myWallet} applies={walletPays} amount={categoryKey==="feed"?Number(form.num_bags||0)*Number(form.cost_per_bag||0):Number(form.amount||0)}/>
        {/* Payment method */}
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Payment Method</label>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map((method) => (
              <button
                key={method.value}
                onClick={() => updateField("payment_method", method.value)}
                className="rounded-xl py-2.5 text-xs font-semibold border transition-all"
                style={{
                  backgroundColor: form.payment_method === method.value ? config.color : "transparent",
                  borderColor: form.payment_method === method.value ? config.color : "#e5e7eb",
                  color: form.payment_method === method.value ? "#fff" : "#6b7280",
                }}
              >
                {method.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-gray-500">Notes <span className="font-normal normal-case text-gray-400">(optional)</span></label>
          <input
            className="mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm focus:outline-none focus:border-gray-400"
            placeholder="Any additional info..."
            value={form.notes}
            onChange={(e) => updateField("notes", e.target.value)}
          />
        </div>
      </div>

      </fieldset>
      {/* Buttons */}
      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={saving||walletEmpty}
          className="flex-1 flex items-center justify-center gap-2 rounded-2xl py-4 font-bold text-sm transition-all active:scale-[0.98] disabled:opacity-60 text-white"
          style={{ backgroundColor: saving ? "#9ca3af" : config.color }}
        >
          {showSuccess ? (
            <>
              <Check className="h-5 w-5" />
              Saved!
            </>
          ) : saving ? (
            "Saving..."
          ) : (
            submission.pending?"Retry saved expense":"Save to Record"
          )}
        </button>
        <button
          onClick={() => router.push("/expenses")}
          className="rounded-2xl px-5 py-4 font-semibold text-sm border border-gray-200 text-gray-600"
        >
          Done
        </button>
      </div>

      {/* Recent */}
      {savedItems.length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Just Recorded</p>
          <div className="space-y-1.5">
            {[...savedItems].reverse().slice(0, 5).map((item, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-gray-600 capitalize">{item.label}</span>
                <span className="font-semibold text-gray-900">{fmt(item.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
