import {normalizeJourneyStage,type RecruitingJourneyStage} from '@/lib/recruiting-journey';
export const STAGE_TONES:Record<RecruitingJourneyStage,string>={Researching:'researching','Target School':'target',Contacted:'contacted',Engaged:'engaged',Interested:'interested','Visit/Camp':'visit',Offer:'offer',Committed:'committed'};
export function journeyTone(value?:string|null){return 'rr-stage-'+STAGE_TONES[normalizeJourneyStage(value)]}
export function journeyPillClass(value?:string|null){return 'rr-stage-pill '+journeyTone(value)}
export const PIPELINE_STAGE_MAP:Record<string,RecruitingJourneyStage>={building_list:'Target School',outreach:'Contacted',relationships:'Engaged',camps:'Visit/Camp',visits:'Visit/Camp',offers:'Offer',committed:'Committed',signed:'Committed'};
export function pipelineTone(stage:string){return stage==='signed'?'rr-stage-signed':journeyTone(PIPELINE_STAGE_MAP[stage]||'Target School')}
