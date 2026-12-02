import {NextResponse} from 'next/server';
import {z} from 'zod';
import {requireManager} from '@/lib/auth';
import {createServerClient} from '@/lib/supabase/server';
import {withManagerWrite} from '@/lib/manager-write-api';
import {managerReadError} from '@/lib/manager-read-api';
import {farmErrorResponse} from '@/lib/farm-v2';
// Deaths written in daily reports, and adding them to the mortality record (once per report).
export const runtime='nodejs';
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const body=z.object({report_id:z.string().uuid(),product:z.enum(['chicken','turkey']).nullable().optional(),request_id:z.string().uuid()}).strict();
export async function GET(request:Request){try{
 const actor=await requireManager(),p=new URL(request.url).searchParams;
 const range=z.object({from:day.nullable(),to:day.nullable()}).safeParse({from:p.get('from'),to:p.get('to')});
 if(!range.success)return NextResponse.json({error:'Check the dates'},{status:400});
 const db=createServerClient();if(!db)return farmErrorResponse({code:'503',message:'Mortality is temporarily unavailable'});
 const {data,error}=await db.rpc('farm_report_deaths_read',{p_actor:actor.id,p_from:range.data.from,p_to:range.data.to});
 if(error)return farmErrorResponse(error);return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}});
}catch(e){return managerReadError(e);}}
export async function POST(request:Request){return withManagerWrite(request,'farm',async()=>{
 const actor=await requireManager(),parsed=body.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Choose the daily report'},{status:400});
 const db=createServerClient();if(!db)return farmErrorResponse({code:'503',message:'Mortality is temporarily unavailable'});
 const {data,error}=await db.rpc('farm_report_deaths_write',{p_actor:actor.id,p_report:parsed.data.report_id,p_product:parsed.data.product??null,p_request:parsed.data.request_id});
 if(error)return farmErrorResponse(error);return NextResponse.json({data},{status:201,headers:{'Cache-Control':'private, no-store'}});
});}
