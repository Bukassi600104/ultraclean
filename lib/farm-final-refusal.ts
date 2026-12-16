/**
 * Farm refusals that can never succeed on retry. 400/404 are always final; a 403 is final only for these farm
 * rules. Any other 403 (access, login, another period) keeps the saved entry so it can be retried after signing in.
 */
const FINAL_403=/predate your work start|correction request|correction through the CEO|Only the CEO/i;
export function farmRefusalIsFinal(status:number,error:unknown):boolean{
 return status===400||status===404||status===403&&FINAL_403.test(String(error||''));
}
