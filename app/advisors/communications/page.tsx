'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Bell, CheckCircle2, ChevronDown, Clock3, Inbox, Mail, MessageCircleReply, Search, Users } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ContextInfo from '@/components/ContextInfo';
import { GMAIL_INBOX_MONITORING_ENABLED } from '@/lib/gmail-feature-mode';
import RecruitingEmailReader from '@/components/RecruitingEmailReader';
import { groupAdvisorCommunications } from '@/lib/advisor-communication-threads';
import type { AdvisorMessage } from '@/lib/advisor-communication-threads';

type Preferences = {
  advisor_coach_reply_alerts: boolean;
  advisor_email_sent_alerts: boolean;
  advisor_daily_digest: boolean;
};
type Player = { id: string; name: string };
const DEFAULTS: Preferences = {
  advisor_coach_reply_alerts: true, advisor_email_sent_alerts: false, advisor_daily_digest: false,
};
const when = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const resolvedStates = new Set(['completed', 'closed', 'dismissed', 'done', 'no_action']);

export default function AdvisorCommunicationsPage() {
  return <Suspense fallback={<AppShell><div className="mx-auto max-w-7xl px-5 py-8 text-sm text-slate-600">Loading communications…</div></AppShell>}><Communications /></Suspense>;
}

function Communications() {
  const params = useSearchParams();
  const [players, setPlayers] = useState<Player[]>([]);
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);
  const [player, setPlayer] = useState('all');
  const [mode, setMode] = useState<'all' | 'sent' | 'received' | 'follow'>('all');
  const [range, setRange] = useState('90');
  const [search, setSearch] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState('');
  const [selectedMessageId, setSelectedMessageId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);
  const readerPane = useRef<HTMLElement>(null);
  const preferencesDirty = useRef(false);
  const [error, setError] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [saving, setSaving] = useState('');
  const [saved, setSaved] = useState('');
  const [showPreferences, setShowPreferences] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (silent) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/advisors/communications', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Communications could not be loaded.');
      setPlayers(data.players || []);
      setMessages(data.messages || []);
      if (!preferencesDirty.current) setPreferences(data.preferences || DEFAULTS);
      setTruncated(!!data.truncated);
      const requestedPlayer = params.get('player');
      if (!silent && requestedPlayer && (data.players || []).some((p: Player) => p.id === requestedPlayer)) setPlayer(requestedPlayer);
      const requestedMessage = params.get('message');
      if (!silent && requestedMessage && (data.messages || []).some((m: AdvisorMessage) => m.id === requestedMessage)) {
        setSelectedMessageId(requestedMessage);
      }
    } catch (e) {
      setPlayers([]); setMessages([]);
      setError(e instanceof Error ? e.message : 'Communications could not be loaded.');
    } finally {
      inFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, [params]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(true); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 60000);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); window.clearInterval(interval); };
  }, [load]);

  const threads = useMemo(() => groupAdvisorCommunications(messages), [messages]);
  const scopedThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff = range === 'all' ? 0 : Date.now() - Number(range) * 86400000;
    return threads.filter(thread => {
      if (player !== 'all' && thread.athleteId !== player) return false;
      if (cutoff && Date.parse(thread.lastActivity) < cutoff) return false;
      if (q && !thread.messages.some(m => [m.athleteName, m.coachName, m.schoolName, m.subject, m.summary, m.body]
        .some(value => String(value || '').toLowerCase().includes(q)))) return false;
      return true;
    });
  }, [threads, player, range, search]);
  const filtered = useMemo(() => scopedThreads.filter(t => mode === 'all' || (mode === 'follow' ? t.needsAttention : t.messages.some(m => m.direction === mode))), [scopedThreads, mode]);
  function changeMode(next: typeof mode) { setMode(next); setSelectedThreadId(''); setSelectedMessageId(''); }

  const requestedMessageId = params.get('message');
  const current = filtered.find(t => t.id === selectedThreadId)
    || filtered.find(t => t.messages.some(m => m.id === (selectedMessageId || requestedMessageId)))
    || filtered[0] || null;
  const expandedMessageId = selectedMessageId === 'collapsed' ? '' : current?.messages.some(m => m.id === selectedMessageId) ? selectedMessageId
    : current?.messages.some(m => m.id === requestedMessageId) ? requestedMessageId
    : current?.latest.id || '';
  const visibleMessages = filtered.flatMap(t => t.messages);
  const scopedMessages = scopedThreads.flatMap(t => t.messages);
  const sent = scopedMessages.filter(m => m.direction === 'sent').length;
  const received = scopedMessages.filter(m => m.direction === 'received').length;
  const attention = scopedThreads.filter(t => t.needsAttention).length;
  useEffect(() => { readerPane.current?.scrollTo({ top: 0 }); }, [current?.id]);

  async function updatePreference(key: keyof Preferences, value: boolean) {
    preferencesDirty.current = true;
    setSaving(key); setSaved('');
    try {
      const response = await fetch('/api/advisors/communications', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save preference.');
      setPreferences(data.preferences);
      setSaved('Notification preferences saved.');
    } catch (e) {
      setSaved(e instanceof Error ? e.message : 'Could not save preference.');
    } finally { preferencesDirty.current = false; setSaving(''); }
  }

  return <AppShell><div className="mx-auto max-w-7xl px-4 py-6 sm:px-5 md:px-8">
    <header className="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div className="min-w-0"><div className="flex items-center gap-1"><h1 className="rr-section-title">Communications</h1><ContextInfo label="About recruiting communications"><p><b>Athlete-approved access only.</b> Only recruiting emails for athletes with active Advisor assignments are shown. Athletes can revoke access in Support Team.</p><p className="mt-2">{GMAIL_INBOX_MONITORING_ENABLED ? 'Only recorded recruiting activity and matched Gmail coach emails are shown.' : 'Gmail is currently send-only. Coach replies and emails sent outside RLTNL must be manually logged to appear here. Previously captured Gmail records remain visible.'} This is not access to an entire Gmail inbox.</p><p className="mt-2">Sent and received totals count emails. Follow-through counts conversations with an open suggestion and no later recorded sent email; it is not a confirmed overdue task or proof of overall completion.</p></ContextInfo></div><p className="rr-section-subtitle">Athlete and college coach conversations.</p></div>
      <button type="button" className="btn text-sm" aria-expanded={showPreferences} aria-controls="communication-alerts" onClick={() => setShowPreferences(v => !v)}><Bell size={16}/> Manage Alerts</button>
    </header>
    {showPreferences && <section id="communication-alerts" className="rounded-2xl border bg-white p-4 mb-5"><h2 className="font-black text-base">Communication alerts</h2>
      {showPreferences && <div className="mt-4 grid gap-3 md:grid-cols-3">
        {[
          { key: 'advisor_coach_reply_alerts' as const, title: 'Meaningful coach replies', description: 'In-app / push alerts when a coach response needs action.' },
          { key: 'advisor_email_sent_alerts' as const, title: 'Athlete emails sent', description: 'In-app / push alerts for emails players send through RLTNL.' },
          { key: 'advisor_daily_digest' as const, title: 'Daily email summary', description: 'One email with recent communication counts and a link back to RLTNL, when activity exists.' },
        ].map(option => <label key={option.key} className="flex cursor-pointer items-start gap-3 rounded-xl border p-4"><input type="checkbox" className="mt-1 h-4 w-4 accent-red-700" checked={preferences[option.key]} disabled={!!saving} onChange={e => void updatePreference(option.key, e.target.checked)} /><span><span className="block text-sm font-black">{option.title}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{option.description}</span></span></label>)}
      </div>}
      {saved && <p role="status" className="mt-3 text-xs font-semibold text-slate-700">{saved}</p>}
      <p className="mt-3 text-xs text-slate-500">Alerts cover tracked recruiting activity only. Daily summaries require email delivery to be configured. Athletes remain responsible for coach replies.</p>

    </section>}
    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{error} <button type="button" className="ml-2 underline" onClick={() => void load()}>Try again</button></div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mb-5">
      {([
        { label: 'Emails Sent', value: sent, icon: Mail, mode: 'sent', action: 'View sent' },
        { label: 'Coach Emails', value: received, icon: MessageCircleReply, mode: 'received', action: 'View received' },
        { label: 'Needs Follow-Through', value: attention, icon: Clock3, mode: 'follow', action: 'Review' },
      ] as const).map(item => <button type="button" key={item.mode} aria-pressed={mode===item.mode} onClick={()=>changeMode(mode===item.mode?'all':item.mode)} className={'rounded-2xl border bg-white p-4 text-left shadow-sm hover:border-slate-400 '+(mode===item.mode?'border-red-600 ring-1 ring-red-600':'')}><div className="flex items-center justify-between gap-2 text-slate-500"><span className="text-xs font-bold">{item.label}</span><item.icon size={17} className="shrink-0" /></div><div className={'mt-2 text-3xl font-black tabular-nums '+(item.mode==='follow'&&item.value?'text-red-700':'text-slate-950')}>{loading||error?'—':item.value}</div><span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold">{item.action}<ArrowRight size={12}/></span></button>)}
    </div>
    {truncated && <p className="mb-3 text-xs font-semibold text-amber-800">Showing recent communications only. Older messages in a thread may be omitted.</p>}
    {!GMAIL_INBOX_MONITORING_ENABLED && <p className="mb-3 text-xs text-slate-600">Recorded emails only · Gmail inbox sync is paused.</p>}
    <div className="rounded-2xl border bg-white overflow-hidden">
      <div className="px-4 pt-4 border-b">
        <div className="flex flex-wrap gap-2 items-center">
          <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-[10px] border border-[#d0d5dd] bg-white px-3 focus-within:ring-2 focus-within:ring-slate-100"><Search size={17} className="shrink-0 text-slate-400" aria-hidden="true"/><input aria-label="Search conversations" className="min-w-0 w-full flex-1 border-0 bg-transparent py-2.5 text-sm outline-none" value={search} onChange={e=>{setSearch(e.target.value);setSelectedThreadId('');setSelectedMessageId('')}} placeholder="Search athletes, schools, coaches, subjects…"/></label>
          <select aria-label="Athlete" className="input !w-auto max-w-full" value={player} onChange={e=>{setPlayer(e.target.value);setSelectedThreadId('');setSelectedMessageId('')}}><option value="all">All athletes</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select aria-label="Date range" className="input !w-auto" value={range} onChange={e=>{setRange(e.target.value);setSelectedThreadId('');setSelectedMessageId('')}}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All loaded history</option></select>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5" aria-label="Conversation filters">
          {([{key:'all',label:'All conversations'},{key:'sent',label:'Sent'},{key:'received',label:'Received'},{key:'follow',label:'Needs Follow-Through'}] as const).map(tab=><button type="button" key={tab.key} aria-pressed={mode===tab.key} onClick={()=>changeMode(tab.key)} className={'border-b-2 py-3 text-sm font-semibold '+(mode===tab.key?'border-red-600 text-red-700':'border-transparent text-slate-600 hover:text-slate-950')}>{tab.label}</button>)}
          {refreshing&&<span role="status" className="ml-auto text-xs text-slate-500">Updating…</span>}
        </div>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:h-[min(760px,72vh)] lg:min-h-[440px]">
      <section aria-label="Recruiting email conversations" className="min-w-0 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3"><h2 className="text-sm font-black">Conversations</h2><span className="text-xs text-slate-500">{filtered.length} threads · {visibleMessages.length} emails</span></div>
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading recruiting communications…</div> : !players.length ? <div className="p-8 text-center"><Users className="mx-auto text-slate-400" size={30} /><h3 className="mt-3 font-black">No assigned athletes yet</h3><p className="mt-2 text-sm text-slate-600">Request athlete approval to view recruiting communications.</p><Link className="btn btn-red mt-4" href="/advisors/access">Request athlete access <ArrowRight size={15} /></Link></div> : !filtered.length ? <div className="p-8 text-center"><Inbox className="mx-auto text-slate-400" size={30} /><h3 className="mt-3 font-black">No conversations match</h3><p className="mt-2 text-sm text-slate-600">Try a broader date range or different filters.</p></div> : <div className="max-h-[360px] lg:max-h-none min-h-0 flex-1 divide-y overflow-y-auto">
          {filtered.map(thread => <button type="button" key={thread.id} onClick={() => { setSelectedThreadId(thread.id); setSelectedMessageId(thread.latest.id); }} aria-pressed={current?.id === thread.id} className={'w-full p-4 text-left transition hover:bg-slate-50 ' + (current?.id === thread.id ? 'bg-red-50/60' : '')}>
            <div className="flex items-start gap-2"><p className="min-w-0 flex-1 text-sm font-black text-slate-950">{thread.athleteName}</p><span className="shrink-0 text-[11px] text-slate-500">{when(thread.lastActivity)}</span></div>
            <p className="mt-1 text-sm font-semibold text-slate-800">{thread.schoolName}</p><p className="text-xs text-slate-600">{thread.coachName}</p>
            <p className="mt-2 line-clamp-2 break-words text-sm text-slate-900">{thread.subject}</p>
            <p className="mt-1 text-xs text-slate-500">{thread.sentCount} sent · {thread.receivedCount} received</p>
            {thread.needsAttention && <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800"><Clock3 size={12} /> {thread.needsReview ? 'Needs athlete review' : 'Follow-through suggested'}</span>}
          </button>)}
        </div>}
      </section>

      <section ref={readerPane} aria-label="Selected recruiting conversation" className="min-w-0 min-h-0 lg:overflow-y-auto p-4 sm:p-5">
        {!current ? <div className="py-14 text-center text-sm text-slate-500">Select a conversation to review its details.</div> : <>
          <h2 className="break-words text-xl font-black text-slate-950">{current.subject}</h2>
          <div className="mt-3 space-y-1"><p className="text-sm font-bold">{current.schoolName}</p><p className="text-sm text-slate-600">{current.athleteName} · {current.coachName}</p><p className="text-xs text-slate-500">Last activity {when(current.lastActivity)}</p></div>
          <div className="mt-3 flex flex-wrap gap-2"><Link className="btn text-xs" href={'/players/' + encodeURIComponent(current.athleteId)}>Player 360° <ArrowRight size={13}/></Link><Link className="btn text-xs" href={'/advisors/activity?player=' + encodeURIComponent(current.athleteId)}>View Journey</Link><Link className="btn btn-red text-xs" href={'/advisors/tasks?' + new URLSearchParams({athlete:current.athleteId,title:'Review recruiting conversation with '+current.coachName,description:'Discuss the recorded conversation with '+current.schoolName+' and confirm an appropriate next step.'}).toString()}>Assign Next Step</Link></div>
          {current.needsAttention ? <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><div className="flex items-center gap-2 font-bold"><Clock3 size={16}/>{current.needsReview?'Athlete review needed':'Suggested follow-through'}</div><p className="mt-1">{current.suggestedNextAction || 'Review the coach response with the athlete.'}</p><p className="mt-1 text-xs">Suggestion, not a confirmed overdue task.</p></div> : <p className="mt-4 flex items-center gap-2 text-xs text-slate-600"><CheckCircle2 size={16}/>No unanswered coach email flagged</p>}
          <div className="mt-6">
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-black text-slate-900">Conversation history</h3><span className="text-xs text-slate-500">{current.messages.length} email{current.messages.length===1?'':'s'}</span></div>
            <div className="mt-3 divide-y border-t">
              {current.messages.map((m, index) => {
                const expanded = m.id === expandedMessageId;
                const resolved = resolvedStates.has((m.actionState || '').toLowerCase());
                const repliedLater = current.messages.some(reply => reply.direction === 'sent' && Date.parse(reply.timestamp) > Date.parse(m.timestamp));
                return <article key={m.id} className="min-w-0">
                  <button type="button" className="flex w-full items-start justify-between gap-3 p-3 text-left hover:bg-slate-50 sm:p-4" aria-expanded={expanded} onClick={() => setSelectedMessageId(expanded ? 'collapsed' : m.id)}>
                    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={'rounded-full px-2 py-0.5 text-[10px] font-black uppercase ' + (m.direction === 'received' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700')}>{m.direction === 'received' ? 'Coach email' : m.sentByAdvisor ? 'Advisor sent' : 'Athlete sent'}</span><span className="text-[11px] text-slate-500">#{index + 1} · {when(m.timestamp)}</span></div>
                      {m.subject!==current.subject&&<p className="mt-2 break-words text-sm font-bold text-slate-900">{m.subject}</p>}
                      <p className="mt-1 text-xs text-slate-600">From {m.direction === 'received' ? m.coachName : m.sentByAdvisor ? 'Advisor' : m.athleteName} · To {m.direction === 'received' ? m.athleteName : m.coachName}</p>
                    </div><ChevronDown size={18} className={'mt-1 shrink-0 text-slate-500 transition-transform ' + (expanded ? 'rotate-180' : '')} />
                  </button>
                  {expanded && <div className="px-3 pb-4 sm:px-4">
                    <p className="text-xs text-slate-500">{m.source === 'gmail' ? 'Connected Gmail' : m.source === 'rltnl' ? 'Sent through RLTNL' : 'Manually logged'}{m.direction==='received'&&m.senderEmail?' · '+m.senderEmail:''}</p>
                    {m.direction === 'received' && m.actionRequired && !resolved && <div className={'mt-3 rounded-lg p-3 text-xs leading-5 ' + (repliedLater ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-900')}><b>{repliedLater ? 'A later email was sent · confirm any remaining next step' : m.reviewed ? 'Reviewed by athlete · suggested next step' : 'Awaiting athlete review'}</b><p>{m.nextAction || 'Review and decide the next step.'}</p><p className="mt-1 text-[11px] font-semibold">Advisor view only · The athlete controls review, replies, and completion.</p></div>}
                    <RecruitingEmailReader key={m.id} body={m.body} summary={m.summary} attachments={m.attachments} attachmentMetadataChecked={m.attachmentMetadataChecked} embedded />
                  </div>}
                </article>;
              })}
            </div>
          </div>
        </>}
      </section>
      </div>
    </div>
  </div></AppShell>;
}
