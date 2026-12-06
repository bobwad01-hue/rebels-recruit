import {NextRequest,NextResponse} from 'next/server';
import {loadParentRecruitingPlan} from '@/lib/load-own-recruiting-plan';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){const athlete=req.nextUrl.searchParams.get('athlete')||'';if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(athlete))return NextResponse.json({error:'Invalid athlete.'},{status:400});try{const plan=await loadParentRecruitingPlan(athlete,req.nextUrl.searchParams.get('preview')==='1');return plan?NextResponse.json(plan,{headers:{'Cache-Control':'private, no-store'}}):NextResponse.json({error:'Parent access unavailable.'},{status:403})}catch{return NextResponse.json({error:'Recruiting plan unavailable.'},{status:503})}}
