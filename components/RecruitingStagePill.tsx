import {normalizeJourneyStage} from '@/lib/recruiting-journey';
import {journeyPillClass} from '@/lib/recruiting-stage-colors';
export default function RecruitingStagePill({stage,archived=false,archivedLabel='Archived',className=''}:{stage?:string|null;archived?:boolean;archivedLabel?:string;className?:string}){
 return <span className={(archived?'rr-stage-pill rr-stage-archived':journeyPillClass(stage))+' '+className}>{archived?archivedLabel:normalizeJourneyStage(stage)}</span>
}
