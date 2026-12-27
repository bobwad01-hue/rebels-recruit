"use client";
import {useState} from "react";
import {Check,X} from "lucide-react";
type Props = {requestedIds:string[];teams:{id:string;name:string;archived_at?:string|null}[];readOnly:boolean;busy:boolean;onReview:(decision:"approved"|"declined",ids?:string[])=>void};
export default function StaffInvitationTeamReview({requestedIds,teams,readOnly,busy,onReview}:Props) {
  const [approved,setApproved]=useState(requestedIds);
  return <div className="space-y-3 w-full lg:w-auto">
    <fieldset><legend className="text-xs font-bold text-slate-600">Requested Advisor / Coach teams</legend>
      <div className="space-y-2 mt-2">
        {requestedIds.map(id=>{
          const team=teams.find(t=>t.id===id);const unavailable=!team||!!team.archived_at;
          return <label key={id} className="flex gap-2 items-start text-sm"><input type="checkbox" className="h-4 w-4 mt-0.5 shrink-0 accent-red-600" checked={approved.includes(id)} disabled={busy||readOnly} onChange={e=>setApproved(ids=>e.target.checked?[...ids,id]:ids.filter(x=>x!==id))}/><span>{team?.name||"Unavailable team"}{unavailable&&<span className="text-xs text-amber-700 block">Unavailable; deselect to approve.</span>}</span></label>;
        })}
      </div>
    </fieldset>
    {!readOnly&&<div className="flex gap-2"><button className="btn" disabled={busy} onClick={()=>onReview("declined")}><X size={15}/>Decline</button><button className="btn btn-red" disabled={busy} onClick={()=>onReview("approved",approved)}><Check size={15}/>Approve</button></div>}
  </div>;
}
