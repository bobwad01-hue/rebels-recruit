import {NextRequest,NextResponse} from 'next/server';import {createClient} from '@/lib/supabase-server';
async function owner(){const c=await createClient();const{data:{user}}=await c.auth.getUser();if(!user)return {c,user:null};const{data}=await c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle();return {c,user:data?user:null}}
export async function GET(req:NextRequest){
 const {c:admin,user}=await owner();
 if(!user)return NextResponse.json({error:'Forbidden'},{status:403});
 const u=new URL(req.url);
 if(u.searchParams.get('mode')==='filters'){
  // PostgREST may cap responses at 1,000 rows. Collect all school options
  // independently of the current coach page, so later alphabetic schools
  // are always selectable.
  const schools:any[]=[];
  for(let offset=0;offset<10000;offset+=500){
   const {data,error}=await admin.from('colleges').select('id,name,division')
    .order('name',{ascending:true}).order('id',{ascending:true})
    .range(offset,offset+499);
   if(error)return NextResponse.json({error:error.message},{status:500});
   schools.push(...(data||[]));
   if((data||[]).length<500)break;
  }
  return NextResponse.json({schools},{headers:{'Cache-Control':'private, no-store'}});
 }
 const q=(u.searchParams.get('q')||'').trim().replace(/[,()]/g,' ').slice(0,120);
 const status=u.searchParams.get('status')||'all',
  verification=u.searchParams.get('verification')||'all',
  division=u.searchParams.get('division')||'all',
  college=u.searchParams.get('college')||'all',
  source=u.searchParams.get('source')||'all',
  email=u.searchParams.get('email')||'all',
  phone=u.searchParams.get('phone')||'all',
  twitter=u.searchParams.get('twitter')||'all',
  sort=u.searchParams.get('sort')||'az';
 const missingOnly=u.searchParams.get('mode')==='missing_email';
 const pageSize=missingOnly?25:100;
 const page=Math.max(1,Math.min(100000,Number.parseInt(u.searchParams.get('page')||'1',10)||1));
 const ascending=sort!=='za';
 // Filter BEFORE pagination, including division. An inner college join
 // ensures every page and the total count represent the same result set.
 let x=admin.from('college_coaches').select(
  'id,college_id,first_name,last_name,title,email,phone,x_url,official_bio_url,official_source_url,verification_status,verification_confidence,last_verified_at,contact_verification_needed,lifecycle_status,lifecycle_note,role_category,staff_sort_order,updated_at,colleges!college_coaches_college_id_fkey!inner(id,name,division)',
  {count:'exact'}
 ).order('last_name',{ascending}).order('first_name',{ascending}).order('id',{ascending})
  .range((page-1)*pageSize,page*pageSize-1);
 if(missingOnly)x=x.eq('lifecycle_status','active').or('email.is.null,email.eq.');
 else if(status!=='all')x=x.eq('lifecycle_status',status);
 if(verification==='contact_conflict')x=x.eq('contact_verification_needed',true);
 else if(verification!=='all')x=x.eq('verification_status',verification);
 if(college!=='all')x=x.eq('college_id',college);
 if(division!=='all')x=x.eq('colleges.division',division);
 if(source==='official')x=x.not('official_source_url','is',null);
 if(source==='missing')x=x.is('official_source_url',null);
 if(!missingOnly&&email==='missing')x=x.or('email.is.null,email.eq.');
 const role=u.searchParams.get('role');
 if(missingOnly&&role&&role!=='all')x=x.eq('role_category',role);
 if(phone==='missing')x=x.is('phone',null);
 if(twitter==='missing')x=x.is('x_url',null);
 if(q){
  if(missingOnly){
   const terms=q.replace(/[%_*"\\]/g,' ').split(/\s+/).filter(Boolean).slice(0,6);
   for(const term of terms)x=x.or('first_name.ilike.%'+term+'%,last_name.ilike.%'+term+'%,title.ilike.%'+term+'%');
  }else x=x.or('first_name.ilike.%'+q+'%,last_name.ilike.%'+q+'%,email.ilike.%'+q+'%,title.ilike.%'+q+'%');
 }
 const {data,error,count}=await x;
 if(error)return NextResponse.json({error:error.message},{status:500});
 const total=count||0;
 return NextResponse.json({
  coaches:data||[],total,page,pageSize,totalPages:Math.max(1,Math.ceil(total/pageSize))
 },{headers:{'Cache-Control':'private, no-store'}});
}
export async function PATCH(req:NextRequest){const{c:admin,user}=await owner();if(!user)return NextResponse.json({error:'Forbidden'},{status:403});const b=await req.json();if(!b.id)return NextResponse.json({error:'Missing id'},{status:400});
if(b.action==='add_missing_email'){
 if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Same-origin request required'},{status:403});
 const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
 const evidence=typeof b.evidence_url==='string'?b.evidence_url.trim():'';
 const expected=typeof b.expected_updated_at==='string'?b.expected_updated_at:'';
 if(!/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email)||email.length>254||!expected||!Number.isFinite(Date.parse(expected))||b.confirmed_official!==true)
  return NextResponse.json({error:'Provide a valid email and confirm the official source.'},{status:400});
 try{const url=new URL(evidence);if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||evidence.length>1500)throw new Error('Invalid source');}
 catch{return NextResponse.json({error:'Provide the HTTPS official page where you found this coach’s email.'},{status:400});}
 const {data:coach,error:lookupError}=await admin.from('college_coaches').select('id,email,updated_at,lifecycle_status,college_id').eq('id',b.id).maybeSingle();
 if(lookupError)return NextResponse.json({error:'Could not load coach record'},{status:500});
 if(!coach||coach.lifecycle_status!=='active'||String(coach.email||'').trim()||coach.updated_at!==expected)
  return NextResponse.json({error:'This coach was updated or already has an email. Refresh before trying again.'},{status:409});
 // Never overwrite a concurrently saved email: the audited editor locks the
 // record and requires its exact version. Existing contact conflicts use the
 // directory's separate review workflow.
 const {data,error}=await admin.rpc('platform_manual_edit_college_coach',{
  p_coach_id:b.id,p_patch:{email},p_reason:'Manually confirmed coach email on official school source',p_evidence_url:evidence,p_expected_updated_at:expected
 });
 if(error)return NextResponse.json({error:error.message},{status:error.code==='42501'?403:400});
 return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}});
}
if(b.action==='delete'){const{error}=await admin.from('college_coaches').delete().eq('id',b.id);return error?NextResponse.json({error:error.message},{status:500}):NextResponse.json({ok:true})}if(b.action==='archive'){const{error}=await admin.from('college_coaches').update({lifecycle_status:'inactive',lifecycle_note:b.note||'Archived by Super Owner',updated_by_user_id:user.id,updated_at:new Date().toISOString()}).eq('id',b.id);return error?NextResponse.json({error:error.message},{status:500}):NextResponse.json({ok:true})}if(b.action==='review'){const{error}=await admin.from('college_coaches').update({verification_status:'review',lifecycle_note:b.note||'Flagged for system review by Super Owner',updated_by_user_id:user.id,updated_at:new Date().toISOString()}).eq('id',b.id);return error?NextResponse.json({error:error.message},{status:500}):NextResponse.json({ok:true})}const allowed=['first_name','last_name','title','email','phone','x_url','official_bio_url','official_source_url','role_category','lifecycle_status'];
const patch:Record<string,string|null>={};
for(const k of allowed)if(Object.prototype.hasOwnProperty.call(b,k))patch[k]=typeof b[k]==='string'?b[k].trim():null;
if(!Object.keys(patch).length)return NextResponse.json({error:'No changes provided'},{status:400});
const reason=String(b.reason||'').trim(),evidence=String(b.evidence_url||'').trim();
const {data,error}=await admin.rpc('platform_manual_edit_college_coach',{
 p_coach_id:b.id,p_patch:patch,p_reason:reason,p_evidence_url:evidence||null,
 p_expected_updated_at:b.expected_updated_at||null
});
return error?NextResponse.json({error:error.message},{status:400}):NextResponse.json(data)}

export async function POST(req:NextRequest){
 const {c,user}=await owner();
 if(!user||req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Super Owner access required'},{status:403});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.college_id!=='string'||!body.fields||typeof body.fields!=='object'||Array.isArray(body.fields)||typeof body.verified!=='boolean')return NextResponse.json({error:'Invalid coach details'},{status:400});
 const fields:Record<string,string>={};
 for(const k of ['first_name','last_name','role_category','title','email','phone','x_url','official_bio_url','official_source_url'])if(typeof body.fields[k]==='string')fields[k]=body.fields[k].trim();
 const {data,error}=await c.rpc('platform_manual_add_college_coach',{p_college_id:body.college_id,p_fields:fields,p_verified:body.verified,p_notes:typeof body.notes==='string'?body.notes.trim():''});
 if(error)return NextResponse.json({error:error.message},{status:error.code==='23505'?409:error.code==='42501'?403:400});
 return NextResponse.json(data,{status:201});
}
