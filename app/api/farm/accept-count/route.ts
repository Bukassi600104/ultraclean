import {NextResponse} from 'next/server';
import {z} from 'zod';
import {getCurrentUser} from '@/lib/auth';
import {createServerClient} from '@/lib/supabase/server';
import {farmErrorResponse} from '@/lib/farm-v2';
// The CEO accepts a daily report head count as the stock record (a logged count and approval).
export const runtime='nodejs';
const body=z.object({payload:z.object({stock_id:z.string().uuid(),count_date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),quantity:z.number().int().min(0).max(100000000),note:z.string().trim().max(500).optional()}).strict(),request_id:z.string().uuid()}).strict();
export async function POST(request:Request){
 const profile=await getCurrentUser().catch(()=>null);
 if(!profile||profile.suspended||profile.role!=='admin')return NextResponse.json({error:'Only the CEO can accept a count'},{status:403});
 const parsed=body.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Check the count'},{status:400});
 const db=createServerClient();if(!db)return farmErrorResponse({code:'503',message:'Stock is temporarily unavailable'});
 const {data,error}=await db.rpc('farm_accept_daily_count',{p_actor:profile.id,p_payload:parsed.data.payload,p_request:parsed.data.request_id});
 if(error)return farmErrorResponse(error);return NextResponse.json({data},{status:201,headers:{'Cache-Control':'private, no-store'}});
}
