// Resolve the current workspace, not the union of every role the account holds.
// All underlying reads remain protected by Supabase RLS.
export async function resolveStaffAthleteScope(c:any,userId:string,context:any,activeView:string|null){
 if(context?.error)throw new Error('Staff membership could not be verified.');
 if(context?.preview){
  if(context.role==='advisor'&&context.previewAthleteId)return {role:'advisor',ids:[String(context.previewAthleteId)]};
  if(context.role!=='admin'||!context.organization_id)throw new Error('Invalid staff preview.');
  const result=await c.from('organization_members').select('user_id').eq('organization_id',context.organization_id).eq('role','athlete').eq('status','active');
  if(result.error)throw result.error;
  return {role:'admin',ids:[...new Set<string>((result.data||[]).map((r:any)=>String(r.user_id)))]};
 }
 const roleResult=await c.from('user_roles').select('role').eq('user_id',userId);
 if(roleResult.error)throw roleResult.error;
 const roles=new Set((roleResult.data||[]).map((r:any)=>String(r.role)));
 const asAdvisor=activeView==='advisor'&&(roles.has('advisor')||context?.role==='advisor');
 const orgAdmin=!asAdvisor&&['owner','admin'].includes(String(context?.role||''));
 if(orgAdmin&&context?.organization_id){
  const result=await c.from('organization_members').select('user_id').eq('organization_id',context.organization_id).eq('role','athlete').eq('status','active');
  if(result.error)throw result.error;
  return {role:String(context.role),ids:[...new Set<string>((result.data||[]).map((r:any)=>String(r.user_id)))]};
 }
 if(!asAdvisor&&activeView!=='advisor'){
  const grants=await c.from('team_user_roles').select('team_id').eq('user_id',userId).eq('role','admin').eq('status','active');
  if(grants.error)throw grants.error;
  if(grants.data?.length){
   const result=await c.rpc('my_team_admin_athlete_ids');
   if(result.error)throw result.error;
   return {role:'admin',ids:[...new Set<string>((result.data||[]).map((r:any)=>String(r.athlete_user_id)))]};
  }
 }
 if(!roles.has('advisor')&&context?.role!=='advisor')throw new Error('No active Advisor access.');
 let query=c.from('athlete_advisor_assignments').select('athlete_user_id').eq('advisor_user_id',userId).eq('status','active');
 if(context?.organization_id)query=query.eq('organization_id',context.organization_id);
 const result=await query;
 if(result.error)throw result.error;
 return {role:'advisor',ids:[...new Set<string>((result.data||[]).map((r:any)=>String(r.athlete_user_id)))]};
}
