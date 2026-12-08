type Drive={minutes:number;distanceMiles:number};
const norm=(v:any)=>String(v||'').toLowerCase();
function division(v:any){const d=norm(v).replace(/[^a-z0-9]/g,'');if(d.includes('d1')||d.includes('division1'))return'D1';if(d.includes('d2')||d.includes('division2'))return'D2';if(d.includes('d3')||d.includes('division3'))return'D3';if(d.includes('naia'))return'NAIA';if(d==='jc'||d.includes('juco')||d.includes('njcaa')||d.includes('junior'))return'JUCO';return String(v||'Other')}

export function variedSchools<T extends {id:string;state?:string|null;division?:string|null;school_type?:string|null;enrichment?:{climate_profile?:string[]|null}|null;drive?:Drive}>(schools:T[],limit=12,compareQuality?:(a:T,b:T)=>number):T[]{
 const hash=(id:string)=>{let h=2166136261;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);return h>>>0};
 const remaining=[...schools].sort((a,b)=>hash(a.id)-hash(b.id));
 const result:T[]=[];
 const states=new Map<string,number>(),levels=new Map<string,number>(),types=new Map<string,number>(),climates=new Map<string,number>(),distances=new Map<string,number>();
 const count=(map:Map<string,number>,key:string)=>key?(map.get(key)||0):0;
 const add=(map:Map<string,number>,key:string)=>{if(key)map.set(key,count(map,key)+1)};
 const dimensions=(s:T)=>{
  const drive=s.drive?.minutes;
  return {state:norm(s.state),level:division(s.division),type:norm(s.school_type),climate:norm(s.enrichment?.climate_profile?.[0]),distance:drive==null?'':drive<=120?'near':drive<=360?'regional':drive<=600?'far':'very-far'};
 };
 while(remaining.length&&result.length<limit){
  let best=0,bestScore=-Infinity;
  for(let i=0;i<remaining.length;i++){
   const d=dimensions(remaining[i]);
   const score=-60*count(states,d.state)-15*count(levels,d.level)-8*count(types,d.type)-5*count(climates,d.climate)-5*count(distances,d.distance);
   const quality=i===0?0:compareQuality?.(remaining[i],remaining[best])??0;
   if(quality<0||(quality===0&&score>bestScore)){bestScore=score;best=i}
  }
  const [selected]=remaining.splice(best,1),d=dimensions(selected);
  result.push(selected);add(states,d.state);add(levels,d.level);add(types,d.type);add(climates,d.climate);add(distances,d.distance);
 }
 return result;
}
