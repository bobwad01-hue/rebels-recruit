import {NextResponse} from 'next/server';
import {loadOwnRecruitingPlan} from '@/lib/load-own-recruiting-plan';
export const dynamic='force-dynamic';
export async function GET(){
 try{const plan=await loadOwnRecruitingPlan();return plan?NextResponse.json(plan,{headers:{'Cache-Control':'private, no-store'}}):NextResponse.json({error:'Sign in again.'},{status:401})}
 catch(e){console.error('[recruiting-plan] source query failed');return NextResponse.json({error:'Recommendations temporarily unavailable.'},{status:503})}
}
