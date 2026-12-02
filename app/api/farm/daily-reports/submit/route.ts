import {NextResponse} from 'next/server';
import {requireManager} from '@/lib/auth';
import {createServerClient} from '@/lib/supabase/server';
import {withManagerWrite,managerRpc} from '@/lib/manager-write-api';
import {farmErrorResponse} from '@/lib/farm-v2';
import {dailyReportSubmissionSchema} from '@/lib/daily-report-submission';
import {farmReportResponse} from '@/lib/farm-reports';
export const runtime='nodejs';
export async function POST(request:Request){return withManagerWrite(request,'farm',async()=>{
 const actor=await requireManager();
 const parsed=dailyReportSubmissionSchema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Check the report fields',details:parsed.error.flatten()},{status:400});
 const db=createServerClient();if(!db)return farmErrorResponse({code:'503',message:'Reports are temporarily unavailable'});
 const {request_id,...payload}=parsed.data;
 const {data,error}=await managerRpc(db,'farm_daily_report_submit',{p_actor:actor.id,p_payload:payload,p_request:request_id});
 if(error)return farmErrorResponse(error);
 await addReportDeaths(db,actor.id,payload,data);
 return farmReportResponse(request,NextResponse.json({data},{status:201,headers:{'Cache-Control':'private, no-store'}}));
});}

// Deaths in a pond, sty, goat, ram or cattle report go straight into the mortality record (once per report).
// Poultry pens need chickens or turkeys chosen, so they wait on the mortality page. A failure here never
// blocks the report: the deaths then show on the mortality page with "Add to mortality".
async function addReportDeaths(db:NonNullable<ReturnType<typeof createServerClient>>,actorId:string,payload:unknown,data:unknown){
 try{
  const sections=(payload as {sections?:{template_version?:number;area?:string;observations?:{deaths?:unknown}}}).sections;
  const deaths=sections?.observations?.deaths,area=sections?.area||'';
  if(sections?.template_version!==3||typeof deaths!=='number'||deaths<=0||/^poultry_/.test(area))return;
  const row=data as {id?:string;report?:{id?:string}}|null,reportId=row?.id||row?.report?.id;
  if(!reportId)return;
  await db.rpc('farm_report_deaths_write',{p_actor:actorId,p_report:reportId,p_product:null,p_request:crypto.randomUUID()});
 }catch{/* shown on the mortality page instead */}
}
