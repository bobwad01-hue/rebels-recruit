// Only use athlete IDs resolved by the caller's authorized staff workspace.
// Team grants contribute filter choices, never additional athlete IDs.
export const UNASSIGNED_TEAM = "__unassigned__";
export function matchesTeamFilter(filter:string, teamIds:string[]) {
 return !filter || filter==="all" || (filter===UNASSIGNED_TEAM ? teamIds.length===0 : teamIds.includes(filter));
}
export function scopedTeamOptions(teams:any[],members:{user_id:string;team_id:string}[],grants:string[],allowedIds:string[]){
 const allowed=new Set(allowedIds),eligible=new Set(grants);
 for(const m of members)if(allowed.has(m.user_id))eligible.add(m.team_id);
 return teams.filter(t=>eligible.has(String(t.id))).sort((a,b)=>String(a.name).localeCompare(String(b.name),undefined,{numeric:true}));
}
export async function loadAdvisorTeamScope(c:any,userId:string,ids:string[],organizationId?:string|null,preview=false){
 const [members,profiles,grants]=await Promise.all([
 ids.length?c.from("team_members").select("team_id,user_id").in("user_id",ids):Promise.resolve({data:[],error:null}),
 ids.length?c.from("athlete_profiles").select("user_id,primary_team_id").in("user_id",ids):Promise.resolve({data:[],error:null}),
 preview?Promise.resolve({data:[],error:null}):c.from("team_user_roles").select("team_id").eq("user_id",userId).eq("role","advisor").eq("status","active")
 ]);
 if(members.error||profiles.error||grants.error)throw members.error||profiles.error||grants.error;
 const allowed=new Set(ids),pairs=new Map<string,{team_id:string;user_id:string}>();
 for(const x of [...(members.data||[]),...(profiles.data||[]).filter((p:any)=>p.primary_team_id).map((p:any)=>({team_id:p.primary_team_id,user_id:p.user_id}))]){
  const user_id=String(x.user_id),team_id=String(x.team_id);if(allowed.has(user_id)&&x.team_id)pairs.set(user_id+":"+team_id,{team_id,user_id});
 }
 const grantIds:string[]=(grants.data||[]).map((x:any)=>String(x.team_id));
 const teamIds=[...new Set([...Array.from(pairs.values(),x=>x.team_id),...grantIds])];
 let result:any={data:[],error:null};
 if(teamIds.length){let q=c.from("teams").select("id,name,age_group,organization_id").in("id",teamIds).is("archived_at",null);if(organizationId)q=q.eq("organization_id",organizationId);result=await q;}
 if(result.error)throw result.error;
 const teams=scopedTeamOptions(result.data||[],[...pairs.values()],grantIds,ids);
 const visible=new Set(teams.map(t=>String(t.id)));
 return {teams,members:[...pairs.values()].filter(m=>visible.has(m.team_id))};
}
