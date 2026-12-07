'use client';
import {DETAIL_FIELDS,type Details,type DetailKey} from '@/lib/quickfill';
export default function QuestionnaireDetailsFields({value,onChange,group,keys}:{value:Details;onChange:(v:Details)=>void;group:typeof DETAIL_FIELDS[number]['group'];keys?:readonly DetailKey[]}){
 return <div className="grid gap-4 sm:grid-cols-2 mt-2">{DETAIL_FIELDS.filter(f=>f.group===group&&(!keys||keys.includes(f.key))).map(field=><label key={field.key}><b className="text-sm">{field.label}</b><input className="input mt-1 w-full" type={field.kind} value={value[field.key]} {...(field.kind==='number'?{min:field.min,max:field.max,step:field.step}:{maxLength:field.max})} onChange={e=>onChange({...value,[field.key]:e.target.value})}/></label>)}</div>
}
