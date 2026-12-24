import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase-server';
import {createAdminClient} from '@/lib/supabase-admin';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
const divisions=['NCAA D1','NCAA D2','NCAA D3','NAIA','JC'];
async function allRows<T>(query:()=>any,order:string):Promise<T[]>{
 const rows:T[]=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await query().order(order).range(offset,offset+499);
  if(error)throw error;
  rows.push(...(data||[]));
  if((data||[]).length<500)return rows;
 }
}
type School={id:string;name:string;division:string;state:string|null;website:string|null};
type Queue={college_id:string;status:string;last_error:string|null};
type Source={college_id:string;staff_url:string|null;staff_navigation_url:string|null;softball_url:string|null;athletics_url:string|null};
type Verification={college_id:string;outcome:string;source_url:string|null};
type Exclusion={college_id:string;reason:string|null};
const holdPattern=/program launch pending|institution closed|program discontinued|softball program reported inactive|program marked inactive|school excluded/i;
const accessPattern=/403|robots|forbidden|access denied|access blocked/i;
const reviewStatuses=new Set(['review','blocked','pending','processing']);
export async function GET(){
 const session=await createClient();
 const {data:{user}}=await session.auth.getUser();
 if(!user)return NextResponse.json({error:'Super Owner access required'},{status:403,headers});
 const admin=createAdminClient();
 const {data:role,error:roleError}=await admin.from('platform_roles').select('user_id').eq('user_id',user.id).eq('role','super_owner').maybeSingle();
 if(roleError||!role)return NextResponse.json({error:'Super Owner access required'},{status:403,headers});
 try{
  const [schools,coaches,queue,sources,verifications,exclusions]=await Promise.all([
   allRows<School>(()=>admin.from('colleges').select('id,name,division,state,website').in('division',divisions),'id'),
   allRows<{college_id:string}>(()=>admin.from('college_coaches').select('id,college_id').eq('lifecycle_status','active'),'id'),
   allRows<Queue>(()=>admin.from('college_staff_bootstrap_queue').select('college_id,status,last_error'),'college_id'),
   allRows<Source>(()=>admin.from('college_softball_sources').select('college_id,staff_url,staff_navigation_url,softball_url,athletics_url'),'college_id'),
   allRows<Verification>(()=>admin.from('college_staff_source_verifications').select('college_id,outcome,source_url'),'college_id'),
   allRows<Exclusion>(()=>admin.from('college_recruiting_exclusions').select('college_id,reason'),'college_id')
  ]);
  const counts=new Map<string,number>();
  for(const c of coaches)counts.set(c.college_id,(counts.get(c.college_id)||0)+1);
  const qmap=new Map(queue.map(x=>[x.college_id,x])),smap=new Map(sources.map(x=>[x.college_id,x])),vmap=new Map(verifications.map(x=>[x.college_id,x])),emap=new Map(exclusions.map(x=>[x.college_id,x]));
  const rows=schools.flatMap(s=>{
   const count=counts.get(s.id)||0,q=qmap.get(s.id),src=smap.get(s.id),v=vmap.get(s.id),ex=emap.get(s.id);
   const issue=q?.last_error||'';
   // Non-access blocked cases are on the pipeline's program-status hold list.
   const held=Boolean(ex||v?.outcome==='inactive_program'||holdPattern.test(issue)||(q?.status==='blocked'&&!accessPattern.test(issue)));
   const coverage=held?'held':count===0?'missing':reviewStatuses.has(q?.status||'')?'review':null;
   if(!coverage)return [];
   return [{...s,activeCoachCount:count,coverage,pipelineStatus:q?.status||'not_queued',issue:ex?.reason||issue||(held?'Program status requires review':null),staffUrl:src?.staff_url||src?.staff_navigation_url||(v?.outcome==='verified'?v.source_url:null)||null,softballUrl:src?.softball_url||null,athleticsUrl:src?.athletics_url||null}];
  });
  return NextResponse.json({schools:rows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))},{headers});
 }catch(e){console.error('Missing schools directory read failed',e);return NextResponse.json({error:'Could not load school coverage'},{status:500,headers});}
}
