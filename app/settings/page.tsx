import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import RoleSettingsWorkspace from '@/components/RoleSettingsWorkspace';
import {createClient} from '@/lib/supabase-server';
import {cookies} from 'next/headers';
import {resolveSettingsRole,settingsRoleLabel} from '@/lib/settings-policy';
import {resolveOwnerPreview} from '@/lib/owner-preview';

export default async function Settings({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const c=await createClient(),params=await searchParams;
 const {data:{user}}=await c.auth.getUser();
 const frame=(content:React.ReactNode)=><AppShell><main className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-6"><PageHeader title="Settings" subtitle="Manage your account and preferences."/>{content}</main></AppShell>;
 if(!user)return frame(<p role="alert" className="card p-4">Sign in to manage your settings.</p>);
 const [profile,grants,platform,athlete]=await Promise.all([
  c.from('profiles').select('app_role,full_name,profile_completed_at').eq('id',user.id).maybeSingle(),
  c.from('user_roles').select('role').eq('user_id',user.id),
  c.from('platform_roles').select('role').eq('user_id',user.id).eq('role','super_owner').maybeSingle(),
  c.from('athlete_profiles').select('user_id').eq('user_id',user.id).maybeSingle()
 ]);
 if(profile.error||grants.error||platform.error||athlete.error)return frame(<p role="alert" className="card p-4">Your account settings could not be loaded. Please refresh and try again.</p>);
 const preview=await resolveOwnerPreview(c,user.id,params);
 const active=(await cookies()).get('rr-active-view')?.value;
 const role=preview.active&&preview.role?preview.role:resolveSettingsRole(profile.data?.app_role,(grants.data||[]).map(r=>String(r.role)),active,!!profile.data?.profile_completed_at,!!athlete.data,!!platform.data,params.view==='platform');
 if(!role)return frame(<p role="alert" className="card p-4">Settings are unavailable for this account view.</p>);
 let peoplePending=0,teamAdmin=false;
 if(!preview.active&&role==='athlete'){
  const [{count:a},{count:b}]=await Promise.all([
   c.from('athlete_advisor_assignments').select('id',{count:'exact',head:true}).eq('athlete_user_id',user.id).eq('status','pending'),
   c.from('parent_guardian_access').select('id',{count:'exact',head:true}).eq('athlete_user_id',user.id).eq('status','pending')
  ]);peoplePending=(a||0)+(b||0);
 }
 if(!preview.active&&role==='admin'){
  const [org,team]=await Promise.all([c.from('organization_members').select('organization_id').eq('user_id',user.id).eq('role','admin').eq('status','active').limit(1),c.from('team_user_roles').select('team_id').eq('user_id',user.id).eq('role','admin').eq('status','active').limit(1)]);
  teamAdmin=!org.error&&!team.error&&!org.data?.length&&!!team.data?.length;
 }
 return frame(<RoleSettingsWorkspace role={role} roleLabel={settingsRoleLabel(role,teamAdmin)} name={preview.active?'':profile.data?.full_name||'Account holder'} email={preview.active?'':user.email||'Not recorded'} peoplePending={peoplePending} preview={preview.active} initialTab={typeof params.tab==='string'?params.tab:params.google?'connections':undefined}/>);
}
