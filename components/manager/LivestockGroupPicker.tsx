"use client";
import {useManagerFetch} from "@/contexts/ManagerPeriodContext";

import { useEffect,useState,useRef } from "react";
import { livestockGroupLabel, type LivestockGroup } from "@/lib/farm-livestock-categories";
export function LivestockGroupPicker({product,value,onChange,refreshKey}:{product:string;value:string;onChange:(id:string)=>void;refreshKey?:string|null}) {
 const managerFetch=useManagerFetch();
  const [rows,setRows]=useState<LivestockGroup[]>([]),[error,setError]=useState(""),[loaded,setLoaded]=useState(false);
  const previousProduct=useRef(product),change=useRef(onChange);change.current=onChange;
  useEffect(()=>{if(previousProduct.current!==product)change.current("");previousProduct.current=product;setRows([]);setError("");setLoaded(false);const controller=new AbortController();managerFetch("/api/farm/livestock/groups",{signal:controller.signal,cache:"no-store"}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||"Category stock unavailable");if(!controller.signal.aborted){setRows(body.data.filter((g:LivestockGroup)=>g.product===product));setLoaded(true);}}).catch(e=>{if(e.name!=="AbortError")setError("Unable to load category quantities. Saving will still be checked against live stock.");});return()=>controller.abort();},[product,refreshKey,managerFetch]);
  if(!["catfish","goat","ram","chicken","pig","turkey","cattle"].includes(product))return null;
  const hint=product!=="ram"||!loaded?"":!rows.some(row=>row.id===null)
    ?"Sheep / Ram is not available in this workspace. Ask the MD/Owner to assign it in Manage Accounts."
    :rows.every(row=>Number(row.quantity)<=0)
      ?"No sheep or rams are in stock. Ask the MD/Owner to check animal types in Inventory before recording a sale or death.":"";
  return <label className="block text-sm font-medium">Stock category<select aria-label="Stock category" className="mt-1 min-h-11 w-full rounded-xl border bg-white px-3 text-sm" value={value} onChange={e=>onChange(e.target.value)}><option value="">Unclassified / legacy stock{rows.find(r=>r.id===null)?` (${rows.find(r=>r.id===null)?.quantity} available)`:""}</option>{rows.filter(r=>r.id).map(g=><option key={g.id} value={g.id!}>{livestockGroupLabel(g)} ({g.quantity} available)</option>)}</select>{hint&&<span role="status" className="mt-1 block text-xs text-amber-900">{hint}</span>}{error&&<span role="alert" className="block mt-1 text-xs text-amber-800">{error}</span>}</label>;
}
