"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useRef, useId } from "react";
import {
  GripVertical,
  ChevronUp,
  ChevronDown,
  Target,
  CheckCircle2, X
} from "lucide-react";
import RecruitingStagePill from "@/components/RecruitingStagePill";
import { createClient } from "@/lib/supabase-browser";

type TargetRow = {
  relationshipId: string;
  athleteUserId: string;
  collegeId: string | null;
  name: string;
  division?: string | null;
  state?: string | null;
  conference?: string | null;
  status?: string;
  rank: number;
};
type RankItem = {collegeId:string|null;rank:number};
type Props = { fallbackColleges?: any[]; compact?: boolean; modal?:boolean; onRanksChange?: (ranks:RankItem[])=>void };
const one = (v: any) => (Array.isArray(v) ? v[0] : v);
const lower = (v: any) => String(v || "").toLowerCase();
const SchoolName = ({
  row,
  className = "font-black",
}: {
  row: TargetRow;
  className?: string;
}) =>
  row.collegeId ? (
    <Link
      href={`/colleges/${row.collegeId}`}
      className={`${className} hover:text-red-700 hover:underline underline-offset-2`}
    >
      {row.name}
    </Link>
  ) : (
    <span className={className}>{row.name}</span>
  );

export default function TargetRanking({
  fallbackColleges = [],
  compact = false,
  modal = false,
  onRanksChange,
}: Props) {
  const c = createClient();
  const dialogRef=useRef<HTMLDialogElement>(null),dialogTitle=useId();
  const openRankings=()=>{setRankView("all");dialogRef.current?.showModal()};
  const [rows, setRows] = useState<TargetRow[]>([]),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [loadError, setLoadError] = useState(""),
    [dragged, setDragged] = useState<string | null>(null),
    [interactions, setInteractions] = useState<any[]>([]),
    [rankView, setRankView] = useState<'top3'|'top5'|'all'>('top3');
  async function load() {
    setLoadError("");
    fetch("/api/targets", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error("targets");
        return await r.json();
      })
      .then((d) => {
        if (d.targets?.length) {
          setRows(d.targets);
          onRanksChange?.(d.targets.map((r:TargetRow)=>({collegeId:r.collegeId,rank:r.rank})));
        } else if (fallbackColleges.length) {
          const fallback=fallbackColleges
            .filter((r:any)=>!r.archived_at)
            .map((r:any,i:number)=>{
              const col=one(r.colleges)||{};
              return {relationshipId:r.id,athleteUserId:r.athlete_user_id||"",
                collegeId:col.id||null,name:col.name||"School",
                division:col.division||null,state:col.state||null,
                conference:col.conference||null,status:r.status||"Researching",rank:i+1};
            });
          setRows(fallback);
          onRanksChange?.(fallback.map(r=>({collegeId:r.collegeId,rank:r.rank})));
        } else {
          setRows([]);
          onRanksChange?.([]);
        }
      })
      .catch(() =>
        setLoadError(
          "Your saved target rankings could not be loaded. Please try again.",
        ),
      );
    c.auth.getUser().then(async ({ data: { user }, error: authError }) => {
      if (authError || !user) {
        setLoadError("Your recruiting activity could not be loaded.");
        return;
      }
      const { data, error } = await c
        .from("interactions")
        .select("college_id,type,note,initiated_by,date,created_at")
        .eq("athlete_user_id", user.id)
        .order("date", { ascending: false })
        .limit(1000);
      if (error)
        setLoadError(
          "Target rankings loaded, but activity-based suggestions are unavailable.",
        );
      else setInteractions(data || []);
    });
  }
  useEffect(() => {
    load();
  }, [fallbackColleges,onRanksChange]);
  useEffect(()=>{if(modal&&window.location.hash==="#rankings"){setRankView("all");if(dialogRef.current&&!dialogRef.current.open)dialogRef.current.showModal()}},[modal]);
  const ordered = useMemo(
    () =>
      [...rows].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)),
    [rows],
  );
  const visibleRows = modal||rankView==='all' ? ordered : ordered.slice(0,rankView==='top5'?5:3);
  async function save(next: TargetRow[]) {
    const previous=ordered;
    const updated=next.map((r,i)=>({...r,rank:i+1}));
    const ranks=(items:TargetRow[])=>items.map(r=>({collegeId:r.collegeId,rank:r.rank}));
    setRows(updated);
    onRanksChange?.(ranks(updated));
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((r) => r.relationshipId) }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setRows(previous);
        onRanksChange?.(ranks(previous));
        setMsg(d.error || "Could not save target order.");
      } else {
        setMsg("Saved");
        setTimeout(() => setMsg(""), 1800);
      }
    } catch {
      setRows(previous);
      onRanksChange?.(ranks(previous));
      setMsg("Could not save target order.");
    } finally {
      setBusy(false);
    }
  }
  function move(id: string, delta: number) {
    const next = [...ordered],
      i = next.findIndex((r) => r.relationshipId === id),
      j = i + delta;
    if (i < 0 || j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  }
  function drop(overId: string) {
    if (!dragged || dragged === overId) return setDragged(null);
    const next = [...ordered],
      from = next.findIndex((r) => r.relationshipId === dragged),
      to = next.findIndex((r) => r.relationshipId === overId);
    if (from < 0 || to < 0) return setDragged(null);
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setDragged(null);
    save(next);
  }
  if (compact)
    return (
      <div className="mt-4">
        {loadError && (
          <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            {loadError}{" "}
            <button className="font-black underline" onClick={load}>
              Try again
            </button>
          </div>
        )}
        <div className="flex items-center justify-between">
          <div className="font-black text-sm flex items-center gap-2">
            <Target size={16} />
            Top Targets
          </div>
          <span className="muted text-xs">Player ranked</span>
        </div>
        <div className="mt-2 space-y-2">
          {ordered.slice(0, 5).map((r) => (
            <div
              key={r.relationshipId}
              className="flex items-center gap-2 text-sm"
            >
              <span className="font-black w-6">#{r.rank}</span>
              <div className="truncate flex-1">
                <SchoolName row={r} className="font-semibold" />
              </div>
              <RecruitingStagePill stage={r.status}/>
            </div>
          ))}
          {!ordered.length && (
            <div className="muted text-xs">No targets ranked yet.</div>
          )}
        </div>
      </div>
    );
  const content=(
      <section className={modal?"p-4 sm:p-5":"card mb-4 px-4 py-3.5"}>
        {loadError && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {loadError}{" "}
            <button className="font-black underline" onClick={load}>
              Try again
            </button>
          </div>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={dialogTitle} className="font-black text-base flex items-center gap-2">
              <Target size={17} />
              {modal?"Rank Your Schools":"Target Rankings"}
            </h2>
            <p className="muted text-xs mt-1">{modal?"Drag your schools into your preferred order, or use the arrows.":"Drag to rank the schools you want most. Your #1 target stays #1 even when you filter the page."}</p>
            <p role="status" className="mt-1 text-xs font-semibold text-slate-600">{busy ? "Saving..." : msg || "Changes save automatically."}</p>
          </div>
          {modal&&<button type="button" aria-label="Close rankings" disabled={busy} className="btn shrink-0 !p-2" onClick={()=>dialogRef.current?.close()}><X size={16}/></button>}
        </div>
        <div className="mt-2.5 space-y-1">
          {visibleRows.map((r) => {
            const i = ordered.findIndex(
              (x) => x.relationshipId === r.relationshipId,
            );
            return (
              <div
                key={r.relationshipId}
                draggable={!busy}
                onDragStart={() => setDragged(r.relationshipId)}
                onDragEnd={() => setDragged(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drop(r.relationshipId)}
                className={`border rounded-lg bg-white px-2.5 py-1.5 flex items-center gap-2.5 ${dragged === r.relationshipId ? "opacity-50" : ""}`}
              >
                <GripVertical
                  size={18}
                  className="muted cursor-grab hidden sm:block"
                />
                <div
                  className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-xs font-black ${r.rank <= 5 ? "bg-red-50 text-red-700" : "bg-slate-100"}`}
                >
                  #{r.rank}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <SchoolName row={r} />
                    <RecruitingStagePill stage={r.status}/>
                  </div>
                  <div className="muted text-[11px] mt-0.5">
                    {[r.division, r.state, r.conference]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    aria-label={`Move ${r.name} up`}
                    disabled={busy || i === 0}
                    onClick={() => move(r.relationshipId, -1)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    aria-label={`Move ${r.name} down`}
                    disabled={busy || i === ordered.length - 1}
                    onClick={() => move(r.relationshipId, 1)}
                    className="h-8 w-8 rounded-lg border flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </div>
            );
          })}
          {!ordered.length && (
            <div className="rounded-xl border border-dashed p-6 text-center muted text-sm">
              Add a school to your Current Pipeline to start ranking targets.
            </div>
          )}
        </div>
        {!modal&&ordered.length>3&&(
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <span className="text-xs font-medium text-slate-500">Showing {visibleRows.length} of {ordered.length} ranked schools</span>
            <div className="flex flex-wrap items-center gap-2">
              {rankView!=='top3'&&<button type="button" onClick={()=>setRankView('top3')}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                <ChevronUp size={14}/>Top 3
              </button>}
              {ordered.length>3&&rankView!=='top5'&&<button type="button" onClick={()=>setRankView('top5')}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                Show Top {Math.min(5,ordered.length)}
              </button>}
              {ordered.length>5&&rankView!=='all'&&<button type="button" onClick={()=>setRankView('all')}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                <ChevronDown size={14}/>Show All {ordered.length}
              </button>}
            </div>
          </div>
        )}
        {msg === "Saved" && (
          <div className="mt-3 text-xs font-bold text-green-700 inline-flex items-center gap-1">
            <CheckCircle2 size={14} />
            Target order saved
          </div>
        )}
      </section>
  );
  if(modal)return <><button id="rankings" type="button" className="btn" aria-haspopup="dialog" onClick={openRankings}><Target size={16}/>Manage Target Rankings</button><dialog ref={dialogRef} aria-labelledby={dialogTitle} className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-2xl border bg-white p-0 shadow-xl backdrop:bg-slate-950/55" onClick={e=>{if(e.target===e.currentTarget&&!busy)dialogRef.current?.close()}} onCancel={e=>{if(busy)e.preventDefault()}}>{content}</dialog></>;
  return content;
}
