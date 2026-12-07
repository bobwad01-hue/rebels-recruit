export default function RecruitingHealthScore({score,health,size='sm'}:{score:number;health:string;size?:'sm'|'lg'|'home'}){
 const scoreClass=size==='lg'?'text-5xl':'text-3xl';
 const scoreHeight=size==='lg'?'h-12':'h-8';
 const color=score>=85?'#15803d':score>=70?'#65a30d':score>=50?'#2563eb':score>=25?'#d97706':'#64748b';
 if(size==='home')return <div className="flex max-w-full items-center justify-center gap-2 text-left">
  <div className="shrink-0 text-[40px] font-black leading-none tabular-nums">{score}</div>
  <div className="min-w-0 flex flex-col justify-center gap-1">
   <div className="text-base font-black leading-tight" style={{color}}>{health}</div>
   <div className="muted text-xs leading-none whitespace-nowrap">out of 100</div>
  </div>
 </div>;
 return <div className="flex items-start gap-3">
  <div className={`${scoreClass} ${scoreHeight} flex items-center font-black leading-none`}>{score}</div>
  <div className={`${scoreHeight} flex flex-col justify-between`}>
   <div className="font-black leading-none" style={{color}}>{health}</div>
   <div className="muted text-xs leading-none">out of 100</div>
  </div>
 </div>
}
