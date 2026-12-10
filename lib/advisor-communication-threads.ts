/**
 * Advisor Communications uses real Gmail thread IDs whenever available.
 * Subject matching is a conservative fallback for manually logged / unlinked
 * messages; two different Gmail threads are never merged just because their
 * subjects happen to match.
 */
import type { EmailAttachmentMetadata } from '@/lib/recruiting-email-display';

export type AdvisorMessage = {
  id: string;
  athleteId: string;
  athleteName: string;
  coachId: string | null;
  coachName: string;
  collegeId: string | null;
  schoolName: string;
  direction: 'sent' | 'received';
  sentByAdvisor: boolean;
  subject: string;
  body: string | null;
  bodyHtml?: string | null;
  summary: string | null;
  timestamp: string;
  tracked: boolean;
  actionRequired: boolean;
  actionState: string | null;
  actionDecision: string | null;
  nextAction: string | null;
  reviewed: boolean;
  source: 'gmail' | 'rltnl' | 'manual';
  gmailThreadId: string | null;
  gmailMessageId: string | null;
  senderEmail: string | null;
  attachments?: EmailAttachmentMetadata[];
  attachmentMetadataChecked?: boolean;
};

export type AdvisorThread = {
  id: string;
  athleteId: string;
  athleteName: string;
  coachName: string;
  schoolName: string;
  subject: string;
  lastActivity: string;
  messages: AdvisorMessage[];
  sentCount: number;
  receivedCount: number;
  needsAttention: boolean;
  needsReview: boolean;
  suggestedNextAction: string | null;
  latest: AdvisorMessage;
};

const GAP_MS = 45 * 24 * 60 * 60 * 1000;
const resolvedStates = new Set(['completed', 'closed', 'dismissed', 'done', 'no_action']);
const genericSubjects = new Set(['', 'coach email', 'recruiting email', '(no subject)', 'no subject']);

export function normalizedSubject(value: string | null | undefined) {
  return String(value || '')
    .replace(/^\s*(?:(?:re|fw|fwd)\s*:\s*)+/gi, '')
    .trim().replace(/\s+/g, ' ').toLowerCase();
}

function identity(message: AdvisorMessage) {
  return [message.athleteId, message.collegeId || message.schoolName.toLowerCase(), message.coachId || message.coachName.toLowerCase()].join('|');
}
function closeInTime(a: AdvisorMessage, b: AdvisorMessage) {
  const x = Date.parse(a.timestamp), y = Date.parse(b.timestamp);
  return knownDay(a.timestamp) && knownDay(b.timestamp) && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= GAP_MS;
}
function canAttach(message: AdvisorMessage, group: AdvisorMessage[]) {
  const subject = normalizedSubject(message.subject);
  return !genericSubjects.has(subject)
    && identity(message) === identity(group[0])
    && group.some(existing => normalizedSubject(existing.subject) === subject && closeInTime(existing, message));
}

/**
 * A narrow, read-only correction for obviously non-actionable acknowledgments.
 * Never infer completion from a summary, missing body, age, or a mere "thanks"
 * embedded in a longer request. Explicit reminders are tracked separately.
 */
export function isAcknowledgmentOnly(message: AdvisorMessage): boolean {
  if (message.direction !== 'received' || !message.body || message.attachments?.some(a=>!a.inline)) return false;
  if (/^(accepted|scheduled|assigned|reminder_created|task_created)$/i.test(message.actionDecision||'')) return false;
  const normalize=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
  const lines=message.body.replace(/\r\n?/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean);
  // A standalone trailing Outlook separator is an export artifact, not text.
  // Never discard anything after a bare separator.
  while(lines.length && /^[_-]{5,}$/.test(lines[lines.length-1])) lines.pop();
  const body:string[]=[];
  let signature=false;
  const coach=normalize(message.coachName),school=normalize(message.schoolName);
  for(const line of lines){
    if (/^(?:On .{1,300} wrote:|[-_]{5,}\s*Original Message\s*[-_]*|>)/i.test(line)) break;
    const clean=normalize(line);
    if(!signature && body.length && coach!=='college coach' && clean===coach){signature=true;continue;}
    if(signature){
      // Outlook exports signature links as Label<URL> rather than Label — URL.
      const signatureLine=line.replace(/<(https?:\/\/[^<>\s]+)>$/i,' — $1');
      if(clean===school || /^(?:(?:head|assistant|associate|interim|volunteer)\s+)?(?:softball\s+coach|coach|recruiting coordinator)$/i.test(line) ||
        /^(?:(?:office|cell|phone|mobile|fax|o|c)\s*[:.]?\s*)?\+?[\d(). -]{7,25}(?:\s*\((?:office|cell|mobile|fax)\))?$/i.test(line) ||
        /^(?:https?:\/\/\S+|[^\s@]+@[^\s@]+\.[^\s@]+|\[(?:image|cid)(?::[^\]]*)?\])$/i.test(line) ||
        (clean.startsWith(school+' ') && /(?:softball|athletics)\s*(?:[—–|-]\s*)?https?:\/\/\S+$/i.test(signatureLine)) ||
        /^[a-z]{2,8} softball\s*[—–|-]\s*https?:\/\/\S+$/i.test(signatureLine)) continue;
      // Unknown text after a signature could contain a real request.
      return false;
    }
    body.push(line);
  }
  const text=body.join(' ').replace(/^(?:hi|hello|hey)\s+[a-z][a-z '-]{0,40}[,!]\s*/i,'').trim();
  if(!text || /[?]/.test(text)) return false;
  const sentences=text.split(/[.!]+(?:\s+|$)/).map(normalize).filter(Boolean);
  const thanks=/^(?:thanks|thank you)(?: so much| very much| a lot)?(?: for (?:the |your )?(?:update(?: from you)?|information|email|message|letting (?:me|us) know|sharing(?: this)?|reaching out))?$/i;
  const positive=/^(?:they went (?:really |very )?(?:good|well)|(?:it|that|things) (?:went|sounds?) (?:really |very )?(?:good|well|great)|sounds (?:good|great)|great to hear|good to hear|glad to hear (?:it|that)|got it|received it|noted|you're welcome|you are welcome)$/i;
  return sentences.length>0 && sentences.every(s=>thanks.test(s)||positive.test(s));
}

export function preferredConversationMessage(thread: AdvisorThread|undefined, mode:'all'|'sent'|'received'|'follow'): string|undefined {
  if(!thread)return undefined;
  if(mode==='sent'||mode==='received') return [...thread.messages].reverse().find(m=>m.direction===mode)?.id || thread.latest.id;
  return thread.latest.id;
}

export function groupAdvisorCommunications(items: AdvisorMessage[], options:{ignoreAcknowledgments?:boolean}={}): AdvisorThread[] {
  const byGmail = new Map<string, AdvisorMessage[]>();
  const groups: { id: string; messages: AdvisorMessage[] }[] = [];
  const withoutThread: AdvisorMessage[] = [];
  const seen = new Set<string>();

  // Deduplicate a Gmail message represented both by a Gmail row and an
  // interaction. Distinct Gmail IDs are always distinct messages.
  const sorted = [...items].sort((a, b) => b.timestamp.localeCompare(a.timestamp) || a.id.localeCompare(b.id));
  for (const message of sorted) {
    const dedupe = message.gmailMessageId ? 'gmail:' + message.athleteId + ':' + message.gmailMessageId : 'row:' + message.id;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    if (!message.gmailThreadId) { withoutThread.push(message); continue; }
    const key = identity(message) + '|gmail:' + message.gmailThreadId;
    let group = byGmail.get(key);
    if (!group) {
      group = [];
      byGmail.set(key, group);
      groups.push({ id: key, messages: group });
    }
    group.push(message);
  }

  for (const message of withoutThread) {
    // Only attach to a known Gmail thread if there is *one* unambiguous
    // candidate. Never fuse two separate Gmail conversations by subject.
    const candidates = groups.filter(group => canAttach(message, group.messages));
    if (candidates.length === 1) candidates[0].messages.push(message);
    else {
      // For messages with no Gmail thread, use subject + relationship + a
      // 45-day activity window, but do not group generic subjects.
      const fallback = groups.filter(group => !group.id.includes('|gmail:') && canAttach(message, group.messages));
      if (fallback.length === 1) fallback[0].messages.push(message);
      else groups.push({ id: 'manual:' + message.id, messages: [message] });
    }
  }

  return groups.map(group => {
    const chronological = [...group.messages].sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id));
    const latest = chronological[chronological.length - 1];
    const outstanding = chronological.filter(m => {
      if (m.direction !== 'received' || !m.actionRequired || resolvedStates.has((m.actionState || '').toLowerCase())) return false;
      if(options.ignoreAcknowledgments && isAcknowledgmentOnly(m)) return false;
      // A later outbound message in this conversation is evidence of a
      // response, not proof that every future task is completed. We keep the
      // suggestion visible on the original message, but do not count it as an
      // unanswered coach email in the summary.
      return !chronological.some(reply => reply.direction === 'sent' && reliablyLater(reply.timestamp,m.timestamp));
    });
    const pending = outstanding[outstanding.length - 1];
    const subject = [...chronological].reverse().find(m => !genericSubjects.has(normalizedSubject(m.subject)))?.subject || latest.subject;
    return {
      id: group.id,
      athleteId: latest.athleteId,
      athleteName: latest.athleteName,
      coachName: latest.coachName,
      schoolName: latest.schoolName,
      subject,
      lastActivity: latest.timestamp,
      messages: chronological,
      sentCount: chronological.filter(m => m.direction === 'sent').length,
      receivedCount: chronological.filter(m => m.direction === 'received').length,
      needsAttention: outstanding.length > 0,
      needsReview: outstanding.some(m => !m.reviewed),
      suggestedNextAction: pending?.nextAction || null,
      latest,
    };
  }).sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}


// Manual records have a calendar date, not a known time of day. Preserve
// partial/unknown dates rather than treating the day they were entered as contact.
export function recordedEmailTimestamp(row: {source?:string|null;type?:string|null;date?:string|null;date_precision?:string|null;date_year?:number|null;date_month?:number|null;created_at?:string|null}, receivedAt?:string|null):string {
  if(receivedAt && Number.isFinite(Date.parse(receivedAt))) return receivedAt;
  const precision=row.date_precision || (row.date?'exact':'unknown');
  if(precision==='month' && row.date_year && row.date_month && row.date_month>=1 && row.date_month<=12) return String(row.date_year)+'-'+String(row.date_month).padStart(2,'0');
  if(precision==='year' && row.date_year) return String(row.date_year);
  if(precision!=='exact' || !row.date) return '';
  if(row.source==='automatic' && row.type==='Email Sent' && row.created_at && Number.isFinite(Date.parse(row.created_at)) && row.created_at.slice(0,10)===row.date.slice(0,10)) return row.created_at;
  return row.date.slice(0,10);
}
export function communicationDateLabel(value:string, timezone?:string):string {
  if(!value) return 'Date unknown';
  if(/^\d{4}$/.test(value)) return value;
  if(/^\d{4}-\d{2}$/.test(value)) return new Date(value+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  if(/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'Date unknown':date.toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',...(timezone?{timeZone:timezone}:{})});
}
export function communicationInRange(value:string,range:string,now=Date.now()):boolean {
  if(range==='all')return true;
  if(!/^\d{4}-\d{2}-\d{2}/.test(value))return false;
  const cutoff=new Date(now-Number(range)*86400000).toISOString().slice(0,10);
  return value.slice(0,10)>=cutoff;
}
function knownDay(value:string){return /^\d{4}-\d{2}-\d{2}/.test(value)}
export function reliablyLater(later:string,earlier:string):boolean {
  if(!knownDay(later)||!knownDay(earlier))return false;
  if(later.length===10||earlier.length===10){
    // A manually logged date does not establish ordering within that day.
    return later.slice(0,10)>earlier.slice(0,10);
  }
  return Date.parse(later)>Date.parse(earlier);
}

export type JourneyEmailMessage=AdvisorMessage & {imported:boolean;followUpDue:string|null};
const first=(v:any)=>Array.isArray(v)?v[0]||null:v||null;
export function journeyEmailMessages(rows:any[]):JourneyEmailMessage[]{
  return rows.filter(r=>/^(Imported )?Email (Sent|Received)$/i.test(String(r.type||''))).map(r=>{
    const incoming=/Received$/i.test(r.type),g=r.gmail_intelligence;
    const college=first(r.colleges||r.college),coach=first(r.college_coaches||r.coach);
    const note=String(r.note||'').replace(/\s*\[Historical import key:[^\]]+\]/gi,'').trim();
    const subject=String(r.email_subject||g?.subject||note.match(/(?:^|\n)Subject:\s*(.*?)(?=\s+Email Type:|\n|$)/i)?.[1]||'').trim();
    const content=String(r.email_content||'').trim();
    const body=content&&content!==subject?content:null;
    const summary=String(g?.summary||note||'').trim();
    return {id:String(r.id),athleteId:'selected-athlete',athleteName:'Athlete',collegeId:r.college_id||college?.id||null,coachId:r.coach_id||coach?.id||null,
      schoolName:college?.name||r.college_name||'College program',coachName:[coach?.first_name||r.coach_first_name,coach?.last_name||r.coach_last_name].filter(Boolean).join(' ')||'College coach',
      direction:incoming?'received':'sent',sentByAdvisor:!incoming&&r.initiated_by==='Advisor',subject:subject||(incoming?'Coach email':'Recruiting email'),body,bodyHtml:!incoming&&r.source==='automatic'&&typeof r.email_content_html==='string'?r.email_content_html:null,summary:summary&&summary!==subject&&summary!==body?summary:null,
      timestamp:recordedEmailTimestamp(r,r.gmail_received_at||g?.received_at),tracked:r.source==='automatic',actionRequired:incoming&&!!g?.action_required,actionState:g?.action_state||null,actionDecision:g?.action_decision||null,nextAction:g?.next_action||null,reviewed:false,
      source:r.gmail_message_id?'gmail':r.source==='automatic'&&!incoming?'rltnl':'manual',gmailThreadId:r.gmail_thread_id||null,gmailMessageId:r.gmail_message_id||null,senderEmail:r.gmail_sender_email||null,
      imported:/^Imported /i.test(r.type),followUpDue:r.open_reminder_due||(!r.follow_up_completed_at?r.follow_up_due_date:null)||null};
  });
}
