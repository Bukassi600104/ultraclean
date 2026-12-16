"use client";
import {useState,useEffect,useCallback,useRef} from "react";
import {getPendingItems,getPendingCount,getQuarantinedCount,savePending,updatePending,discardPending,queueIdentityKey,getSubmissionStatus} from "@/lib/offline-storage";
import {syncManagerPending,checkFarmSubmission} from "@/lib/manager-offline-sync";
import {useManagerPeriod,useQueueIdentity,useManagerFetch} from "@/contexts/ManagerPeriodContext";
import {toast} from "sonner";
export function useOfflineSync(){
 const identity=useQueueIdentity(),scope=useManagerPeriod(),send=useManagerFetch();
 const scopedLegacyPeriod=scope?.mode==="legacy"&&scope.actorId!==scope.managerId?scope.periodId:null;
 const key=identity?queueIdentityKey(identity)+(scopedLegacyPeriod?":"+scopedLegacyPeriod:""):"",current=useRef(key);current.current=key;
 const [isOnline,setOnline]=useState(true),[pendingCount,setCount]=useState(0),[isSyncing,setSyncing]=useState(false),[conflicts,setConflicts]=useState<ReturnType<typeof getPendingItems>>([]),[quarantinedCount,setQuarantined]=useState(0),active=useRef<AbortController|null>(null);
 const refresh=useCallback(()=>{try{setCount(identity?getPendingCount(identity):0);setConflicts(identity?getPendingItems(identity).filter(item=>item.conflict):[]);setQuarantined(identity?getQuarantinedCount(identity):0);}catch{setQuarantined(1);}},[identity]);
 useEffect(()=>{const online=()=>setOnline(navigator.onLine);online();refresh();window.addEventListener("online",online);window.addEventListener("offline",online);window.addEventListener("farm-pending-changed",refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",online);window.removeEventListener("farm-pending-changed",refresh);window.removeEventListener('storage',refresh);active.current?.abort();active.current=null;setSyncing(false);};},[key,refresh,send]);
 const syncPending=useCallback(async()=>{if(!identity||scope?.status!=="active"||!navigator.onLine||active.current)return;const controller=new AbortController();active.current=controller;setSyncing(true);try{const count=await syncManagerPending(identity,{send,activePeriodId:scope.periodId,isCurrent:()=>current.current===key,signal:controller.signal});if(current.current===key&&count)toast.success(`Updated ${count} saved entries`);}finally{if(active.current===controller)active.current=null;if(!active.current){setSyncing(false);refresh();}}},[identity,key,scope?.status,scope?.periodId,refresh,send]);
 useEffect(()=>{if(isOnline&&pendingCount)void syncPending();},[isOnline,pendingCount,syncPending]);
 useEffect(()=>{const resume=()=>{if(document.visibilityState==='visible')void syncPending();};window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);return()=>{window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};},[syncPending]);
 const submitOrQueue=useCallback(async(endpoint:string,data:Record<string,unknown>,options:{mediaIds?:string[]}={})=>{if(!identity||scope?.status!=="active")return {success:false,error:"Wait for your workspace to load"};const targetPeriodId=endpoint==="/api/farm/credit"?scopedLegacyPeriod:null;
 const id=savePending(endpoint,data,identity,{...options,...(targetPeriodId?{targetPeriodId}:{})}),saved=getPendingItems(identity).find(row=>row.id===id);if(!saved)throw Error('The saved entry could not be verified. Keep this form open.');refresh();if(navigator.onLine)await syncPending();const status=getSubmissionStatus(identity,saved.requestId);return {success:true,offline:status!=='sent',status};},[identity,scope?.status,scopedLegacyPeriod,refresh,syncPending]);
 const checkSubmission=useCallback(async(requestId:string,kind:'report'|'request'):Promise<'sent'|'unknown'>=>{
  if(!identity||identity.business!=='farm')throw Error('Wait for your farm workspace to load.');
  const expected=key,status=await checkFarmSubmission(identity,requestId,kind,{send,isCurrent:()=>current.current===expected});refresh();return status;
 },[identity,key,send,refresh]);
 async function retryEntry(id:string){if(!identity||scope?.status!=="active")return;const item=getPendingItems(identity).find(row=>row.id===id);if(!item)return;const funding=item.fundingReview||item.conflict==="Saved for Bimbo's funding review; not yet posted";updatePending({...item,...(funding?{fundingReview:true}:{conflict:undefined})},identity);refresh();await syncPending();}
 function discardEntry(id:string,reason:string){if(!identity)return null;const item=getPendingItems(identity).find(row=>row.id===id);if(!item||!item.conflict||item.fundingReview)return null;const done=discardPending(item,identity,reason);refresh();return done?item:null;}
 return {isOnline,pendingCount,isSyncing,conflicts,quarantinedCount,submitOrQueue,syncPending,retryEntry,discardEntry,checkSubmission};
}
