'use client';
import AthleteContextBoundary from '@/components/AthleteContextBoundary';
import {useEffect,useState} from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import {PageFrame,StatePanel} from '@/components/ProductUI';
import ConnectionsBoard from '@/components/ConnectionsBoard';
import {fetchParentPlan} from '@/lib/parent-recruiting';
import {createClient} from '@/lib/supabase-browser';
import {parentCan,resolveParentView} from '@/lib/parent-context';
import {addPreviewToHref,type OwnerPreview} from '@/lib/owner-preview';
const one=(v:any)=>Array.isArray(v)?v[0]:v;
function ParentConnectionsContent(){
 const c=createClient();
 const [loading,setLoading]=useState(true),[allowed,setAllowed]=useState(false),[loadError,setLoadError]=useState(''),[athleteId,setAthleteId]=useState(''),[name,setName]=useState('Athlete'),[schools,setSchools]=useState<any[]>([]),[coaches,setCoaches]=useState<any[]>([]),[ranks,setRanks]=useState<Record<string,number>>({}),[preview,setPreview]=useState<OwnerPreview>({active:false,role:null,athleteId:null});
 useEffect(()=>{let active=true;(async()=>{try{
  const ctx=await resolveParentView(c);if(!active||!ctx||!parentCan(ctx,'view_connections'))return;
  setAllowed(true);setAthleteId(ctx.athleteId);if(ctx.preview)setPreview({active:true,role:'parent',athleteId:ctx.athleteId});
  const [p,s,ch,plan]=await Promise.all([
   c.from('profiles').select('full_name').eq('id',ctx.athleteId).maybeSingle(),
   c.from('athlete_colleges').select('id,college_id,status,fit_rating,archived_at,colleges(id,name,division,state,city,conference,logo_url,website)').eq('athlete_user_id',ctx.athleteId).is('archived_at',null),
   c.from('athlete_coaches').select('id,college_id,last_contact_date,relationship_rating,archived_at,colleges(id,name),college_coaches(id,first_name,last_name,title,email)').eq('athlete_user_id',ctx.athleteId).is('archived_at',null),
   fetchParentPlan(ctx.athleteId,ctx.preview).catch(()=>null)
  ]);if(!active)return;
  const failures=[s.error&&'school relationships',ch.error&&'coach relationships'].filter(Boolean);
  if(failures.length){setLoadError('Some Connections data could not be loaded: '+failures.join(', ')+'. Refresh and try again.');return}
  const schoolRows=s.data||[];const bySchool:Record<string,number>={};
  for(const r of schoolRows){const school=one(r.colleges);if(school?.id&&plan?.schoolRanks?.[r.id])bySchool[school.id]=plan.schoolRanks[r.id]}
  setRanks(bySchool);setName(p.data?.full_name||'Athlete');setSchools(schoolRows);setCoaches(ch.data||[]);
 }catch{if(active)setLoadError('Connections could not be loaded. Refresh and try again.')}finally{if(active)setLoading(false)}})();return()=>{active=false}},[]);
 const contextHref=(href:string)=>{const u=new URL(href,'https://rltnl.com');u.searchParams.set('athlete',athleteId);return addPreviewToHref(u.pathname+u.search+u.hash,preview)};
 if(loading)return <AppShell><PageFrame><div className="card p-10 text-center muted">Loading Connections...</div></PageFrame></AppShell>;
 if(!allowed||loadError)return <AppShell><PageFrame size="5xl"><StatePanel tone="error" title="Connections access unavailable" description={loadError||'Your Parent / Guardian connection is awaiting approval or has been revoked. Once approved or restored by your athlete, all Parent sections become available.'}/></PageFrame></AppShell>;
 return <AppShell><PageFrame><div className="w-full max-w-[1000px]"><PageHeader eyebrow="PARENT / GUARDIAN" title="Connections" subtitle={name+"'s school and coach relationships. Review recruiting progress while keeping decisions and coach communication with the athlete."}/><div className="mt-5 rounded-xl border bg-slate-50 px-4 py-3 text-sm text-slate-700"><b>Your role:</b> Review school and coach relationships. Rankings, recruiting stages and coach communication remain athlete-owned.</div><div className="mt-5"><ConnectionsBoard key={athleteId} athleteId={athleteId} initialColleges={schools} initialCoaches={coaches} initialRanks={ranks} recruitingStage="recruit" readOnly allowHistory={false} hrefContext={contextHref}/></div></div></PageFrame></AppShell>
}

export default function ParentConnections(){return <AthleteContextBoundary page={ParentConnectionsContent}/>;}
