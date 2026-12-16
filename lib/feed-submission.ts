import {farmRefusalIsFinal} from './farm-final-refusal';
// Only atomic validation failures are editable; transport failures retain the original retry.
export function feedSubmissionRejected(status:number,body:{code?:string;error?:string}):boolean{
 if(/retry|identifier|different.*period|another.*period/i.test(body.error||''))return false;
 return farmRefusalIsFinal(status,body.error)||status===409&&['23514','40001','P0409'].includes(body.code||'');
}
