export type DiscoverView='for-you'|'all-schools'|'compare-schools';
export function discoverView(hash:string):DiscoverView{
 if(hash==='#all-schools')return 'all-schools';
 if(hash==='#compare-schools'||hash.startsWith('#compare-'))return 'compare-schools';
 return 'for-you';
}
export function normalizeCompareSelection(value:unknown,available:ReadonlySet<string>):string[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter((id):id is string=>typeof id==='string'&&available.has(id)))].slice(0,3);
}
export function toggleCompareSelection(current:string[],id:string,available:ReadonlySet<string>){
 if(!available.has(id))return current;
 if(current.includes(id))return current.filter(x=>x!==id);
 return current.length<3?[...current,id]:current;
}
export function compareStorageKey(userId:string){return 'rltnl-discover-compare:'+userId;}

export type DirectorySort='name'|'fit'|'distance';
export function directoryPageSize(view:'cards'|'list'){return view==='cards'?12:25;}
export function directoryOrder(a:{name:string;fit:number;minutes?:number},b:{name:string;fit:number;minutes?:number},sort:DirectorySort){const name=(s:string)=>s.replace(/^the\\s+/i,'').replace(/^university\\s+of\\s+/i,'').trim();return (sort==='fit'?b.fit-a.fit:sort==='distance'?(a.minutes??Infinity)-(b.minutes??Infinity):0)||name(a.name).localeCompare(name(b.name));}
