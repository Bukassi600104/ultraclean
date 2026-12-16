import {queueIdentityKey,type PendingItem,type QueueIdentity} from './offline-storage';

// Shared by the mortality form and the "saved entries need review" list, so a held mortality
// entry can be handed back to the form to be entered again with a new photo.
export const MORTALITY_DRAFT_EVENT='farm-mortality-draft-changed';
export const mortalityDraftKey=(identity:QueueIdentity)=>'farm-mortality-draft:'+queueIdentityKey(identity);
export const isMortalityEntry=(item:PendingItem)=>item.endpoint==='/api/farm/inventory/transaction'&&item.data.action==='mortality';
export const isMissingPhoto=(item:PendingItem)=>!!item.conflict?.startsWith('A supporting photo is missing');

export function mortalityRedoDraft(item:PendingItem){
 const d=item.data,text=(value:unknown)=>typeof value==='string'?value:'';
 return {
  date:text(d.date),product:text(d.product)||'catfish',stockGroup:text(d.stock_group_id),batchId:text(d.batch_id),
  quantity:typeof d.quantity==='number'||typeof d.quantity==='string'?String(d.quantity):'',
  cause:text(d.reason)==='Unknown'?'':text(d.reason),notes:text(d.notes),
  // A new retry identifier: the held entry was never saved, and its copy is kept on the phone.
  mediaIds:[] as string[],requestId:crypto.randomUUID(),
 };
}
