export default function RecruitingHealthScore({score,health,size='sm'}:{score:number;health:string;size?:'sm'|'lg'|'home'}){
 const scoreClass=size==='lg'?'text-5xl':'text-3xl';
 const scoreHeight=size==='lg'?'h-12':'h-8';
 const color=score>=85?'#15803d':score>=70?'#65a30d':score>=50?'#2563eb':score>=25?'#d97706':'#64748b';
 if(size==='home'){
  const progress=Number.isFinite(score)?Math.max(0,Math.min(100,score)):0;
  const gaugeColor=score>=85?'#4ade80':score>=70?'#bef264':score>=50?'#93c5fd':score>=25?'#fbbf24':'#cbd5e1';
  return <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
   <div className="relative w-[126px] max-w-full">
    <svg viewBox="0 0 120 70" className="block w-full overflow-visible" aria-hidden="true" focusable="false">
     <path d="M 12 62 A 48 48 0 0 1 108 62" fill="none" stroke="#475569" strokeWidth="7" strokeLinecap="round" pathLength="100"/>
     {progress>0&&<path d="M 12 62 A 48 48 0 0 1 108 62" fill="none" stroke={gaugeColor} strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={progress+' 100'}/>}
    </svg>
    <div className="absolute inset-x-0 bottom-1 flex flex-col items-center text-center">
     <span className="text-[40px] font-black leading-none tabular-nums tracking-tight text-white">{score}</span>
     <span className="text-[10px] font-medium leading-tight text-slate-300">out of 100</span>
    </div>
   </div>
   <div className="text-sm font-extrabold leading-tight" style={{color:gaugeColor}}>{health}</div>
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
