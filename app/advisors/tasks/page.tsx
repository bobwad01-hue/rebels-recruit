import {redirect} from 'next/navigation';
export default async function AdvisorTasks({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams)){if(Array.isArray(value))value.forEach(v=>params.append(key,v));else if(value!==undefined)params.set(key,value)}params.set('tab','tasks');redirect('/messages?'+params.toString());
}
