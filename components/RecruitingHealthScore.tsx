export default function RecruitingHealthScore({score,health,size='sm',compact=false}:{score:number;health:string;size?:'sm'|'lg'|'home';compact?:boolean}){
 const scoreClass=size==='lg'?'text-5xl':'text-3xl';
 const scoreHeight=size==='lg'?'h-12':'h-8';
 const color=score>=85?'#15803d':score>=70?'#65a30d':score>=50?'#2563eb':score>=25?'#d97706':'#64748b';
 if(size==='home'){
  const progress=Number.isFinite(score)?Math.max(0,Math.min(100,score)):0;
  const gaugeColor=score>=85?'#15803d':score>=70?'#4d7c0f':score>=50?'#2563eb':score>=25?'#b45309':'#475569';
  return <div className={compact?"flex w-full min-w-0 items-center gap-2":"flex w-full min-w-0 items-center justify-center gap-2.5"}>
   <div className={compact?"relative h-14 w-14 shrink-0":"relative h-[80px] w-[80px] shrink-0"}>
    <svg viewBox="0 0 108 108" className="block h-full w-full" aria-hidden="true" focusable="false">
     <circle cx="54" cy="54" r="47" fill="none" stroke="#e2e8f0" strokeWidth="6" pathLength="100"/>
     {progress>0&&<circle cx="54" cy="54" r="47" fill="none" stroke={gaugeColor} strokeWidth="6" strokeLinecap={progress>=99?'butt':'round'} pathLength="100" strokeDasharray={progress+' 100'} transform="rotate(-90 54 54)"/>}
    </svg>
    <div className="absolute inset-0 flex items-center justify-center text-center">
     <span className={compact?"text-[24px] font-black leading-none tabular-nums tracking-tight text-slate-900":"text-[34px] font-black leading-none tabular-nums tracking-tight text-slate-900"}>{score}</span>
    </div>
   </div>
   <div className="min-w-0 flex flex-col gap-1 text-left">
    <div className={compact?"break-words text-xs font-extrabold leading-snug":"break-words text-sm font-extrabold leading-snug"} style={{color:gaugeColor}}>{health}</div>
    <div className="text-[11px] font-medium leading-tight text-slate-500">out of 100</div>
   </div>
  </div>;
 }
 return <div className="flex items-start gap-3">
  <div className={`${scoreClass} ${scoreHeight} flex items-center font-black leading-none`}>{score}</div>
  <div className={`${scoreHeight} flex flex-col justify-between`}>
   <div className="font-black leading-none" style={{color}}>{health}</div>
   <div className="muted text-xs leading-none">out of 100</div>
  </div>
 </div>
}
