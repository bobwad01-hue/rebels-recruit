"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowUpDown, Building2, Clock3, FilterX,
  Search, ShieldCheck, Users, X, RefreshCw, UserRoundCog, Mail, ChevronLeft, ChevronRight,
  Ban, RotateCcw, Trash2, ShieldAlert, AlertTriangle,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";

type OrgAccess = { id: string; name: string; roles: string[]; grants: string[]; status: string };
type TeamAccess = { id: string; name: string; organization_id: string; organization_name: string; roles: string[]; archived: boolean };
type PendingRequest = { id: string; role: string; status: string; organization_id: string | null; team_ids: string[]; requested_at: string };
type Account = {
  id: string; full_name: string | null; email: string | null; app_role: string;
  created_at: string | null; profile_completed_at: string | null; last_active_at: string | null; active_days_7d: number; active_days_30d: number;
  account_status: "active" | "suspended"; suspended_at: string | null; suspension_reason: string | null;
  advisor_account_type: string | null; commercial_status: string | null;
  organizations: OrgAccess[]; teams: TeamAccess[]; platform_roles: string[];
  global_roles: string[]; pending_requests: PendingRequest[];
  linked_athletes: { id: string; name: string }[];
};
type OrgOption = { id: string; name: string };
type TeamOption = { id: string; name: string; organization_id: string; archived: boolean };
type HistoryItem = { id: string; action: string; created_at: string; metadata: Record<string, any> | null };
type AuthDetails = { email: string | null; last_sign_in_at: string | null; email_confirmed_at: string | null; providers: string[] };
type LifecycleAction = "suspend" | "restore" | "delete";
const pageSize = 25;
const roleNames: Record<string, string> = {
  athlete: "Athlete", parent: "Parent / Guardian", advisor: "Advisor / Coach",
  admin: "Admin", super_owner: "Super Owner", team_admin: "Team Admin", org_admin: "Organization Admin",
};
const roleName = (role: string) => roleNames[role] || role.replaceAll("_", " ");
const dateLabel = (value: string | null | undefined) => value
  ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
  : "Unknown";
const nameOf = (a: Account) => a.full_name?.trim() || a.email || "Unnamed account";
const firstOrg = (a: Account) => a.organizations[0]?.name || "Independent";
const firstTeam = (a: Account) => a.teams[0]?.name || "No team";
const accessRole = (a: Account) => a.platform_roles.includes("super_owner") ? "Super Owner"
  : a.organizations.some(o => o.roles.includes("admin")) ? "Organization Admin"
  : a.teams.some(t => t.roles.includes("admin")) ? "Team Admin"
  : a.organizations.some(o => o.roles.includes("advisor")) || a.teams.some(t => t.roles.includes("advisor")) ? "Advisor"
  : roleName(a.app_role);
const normalized = (value: string) => value.toLocaleLowerCase().trim();

function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "red" | "green" | "amber" }) {
  const styles = {
    neutral: "border-slate-200 bg-slate-50 text-slate-600",
    red: "border-red-200 bg-red-50 text-red-700",
    green: "border-green-200 bg-green-50 text-green-700",
    amber: "border-amber-200 bg-amber-50 text-amber-700",
  };
  return <span className={"inline-flex items-center rounded-lg border px-2 py-1 text-xs font-semibold " + styles[tone]}>{children}</span>;
}

export default function PlatformAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [organizations, setOrganizations] = useState<OrgOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [orgFilter, setOrgFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");
  const [commercialFilter, setCommercialFilter] = useState("all");
  const [sort, setSort] = useState("name_asc");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [authDetails, setAuthDetails] = useState<AuthDetails | null>(null);
  const [viewerId, setViewerId] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmAction, setConfirmAction] = useState<LifecycleAction | null>(null);
  const [confirmIdentity, setConfirmIdentity] = useState("");
  const [confirmDeleteText, setConfirmDeleteText] = useState("");
  const [lifecycleReason, setLifecycleReason] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [chosenOrgId, setChosenOrgId] = useState("");
  const [chosenTeamId, setChosenTeamId] = useState("");
  const [orgRole, setOrgRole] = useState("advisor");
  const [orgEnabled, setOrgEnabled] = useState(false);
  const [teamRole, setTeamRole] = useState("advisor");
  const [teamEnabled, setTeamEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/platform/accounts", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Unable to load accounts.");
      setAccounts(d.accounts || []);
      setViewerId(d.viewerId || "");
      setOrganizations(d.organizations || []);
      setTeams(d.teams || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load accounts.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const selected = useMemo(() => accounts.find(a => a.id === selectedId) || null, [accounts, selectedId]);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setHistoryLoading(true);
    fetch("/api/platform/accounts?historyFor=" + encodeURIComponent(selectedId), { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "History unavailable."); return d; })
      .then(d => { if (active) { setHistory(d.history || []); setAuthDetails(d.authDetails || null); } })
      .catch(() => { if (active) { setHistory([]); setAuthDetails(null); } })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  const teamOptions = useMemo(
    () => teams.filter(t => !t.archived && (orgFilter === "all" || t.organization_id === orgFilter))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [teams, orgFilter],
  );

  const filtered = useMemo(() => {
    const q = normalized(search);
    const rows = accounts.filter(a => {
      if (q && ![
        a.full_name || "", a.email || "", a.app_role,
        ...a.organizations.map(o => o.name), ...a.teams.map(t => t.name),
      ].some(value => normalized(value).includes(q))) return false;
      const activeRoles = new Set([
        a.app_role, ...a.platform_roles, ...a.organizations.flatMap(o => o.roles),
        ...a.teams.flatMap(t => t.roles),
      ]);
      if (role !== "all" && !activeRoles.has(role)) return false;
      if (orgFilter === "independent" && a.organizations.length) return false;
      if (orgFilter !== "all" && orgFilter !== "independent" && !a.organizations.some(o => o.id === orgFilter)) return false;
      if (teamFilter === "independent" && a.teams.length) return false;
      if (teamFilter !== "all" && teamFilter !== "independent" && !a.teams.some(t => t.id === teamFilter)) return false;
      if (statusFilter === "complete" && !a.profile_completed_at) return false;
      if (statusFilter === "incomplete" && a.profile_completed_at) return false;
      if (statusFilter === "pending" && !a.pending_requests.length) return false;
      if (accountFilter !== "all" && a.account_status !== accountFilter) return false;
      const activityAge = a.last_active_at ? Date.now() - new Date(a.last_active_at).getTime() : null;
      if (activityFilter === "week" && (activityAge === null || activityAge >= 7 * 86400000)) return false;
      if (activityFilter === "month" && (activityAge === null || activityAge >= 30 * 86400000)) return false;
      if (activityFilter === "older" && (activityAge === null || activityAge < 30 * 86400000)) return false;
      if (activityFilter === "untracked" && activityAge !== null) return false;
      if (commercialFilter !== "all" && (a.commercial_status || "none") !== commercialFilter) return false;
      return true;
    });
    const compare = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
    const alpha = (a: Account, b: Account) => compare(nameOf(a), nameOf(b));
    rows.sort((a, b) => {
      switch (sort) {
        case "name_desc": return -alpha(a, b);
        case "email_asc": return compare(a.email || "", b.email || "") || alpha(a, b);
        case "role_asc": return compare(roleName(a.app_role), roleName(b.app_role)) || alpha(a, b);
        case "access_role_asc": return compare(accessRole(a), accessRole(b)) || alpha(a, b);
        case "organization_asc": return compare(a.organizations[0]?.name || "\uffff", b.organizations[0]?.name || "\uffff") || alpha(a, b);
        case "team_asc": return compare(a.teams[0]?.name || "\uffff", b.teams[0]?.name || "\uffff") || alpha(a, b);
        case "activity_newest": return (a.last_active_at && b.last_active_at ? compare(b.last_active_at, a.last_active_at) : a.last_active_at ? -1 : b.last_active_at ? 1 : 0) || alpha(a, b);
        case "activity_oldest": return (a.last_active_at && b.last_active_at ? compare(a.last_active_at, b.last_active_at) : a.last_active_at ? -1 : b.last_active_at ? 1 : 0) || alpha(a, b);
        case "newest": return compare(b.created_at || "", a.created_at || "") || alpha(a, b);
        case "oldest": return compare(a.created_at || "", b.created_at || "") || alpha(a, b);
        case "incomplete_first": return Number(Boolean(a.profile_completed_at)) - Number(Boolean(b.profile_completed_at)) || alpha(a, b);
        default: return alpha(a, b);
      }
    });
    return rows;
  }, [accounts, search, role, orgFilter, teamFilter, statusFilter, accountFilter, activityFilter, commercialFilter, sort]);

  useEffect(() => { setPage(1); }, [search, role, orgFilter, teamFilter, statusFilter, accountFilter, activityFilter, commercialFilter, sort]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((Math.min(page, totalPages) - 1) * pageSize, Math.min(page, totalPages) * pageSize);
  const isFiltered = Boolean(search || role !== "all" || orgFilter !== "all" || teamFilter !== "all" || statusFilter !== "all" || accountFilter !== "all" || activityFilter !== "all" || commercialFilter !== "all");
  const independentCount = accounts.filter(a => !a.organizations.length).length;
  const pendingCount = accounts.filter(a => a.pending_requests.length).length;

  function resetFilters() {
    setSearch(""); setRole("all"); setOrgFilter("all"); setTeamFilter("all");
    setStatusFilter("all"); setAccountFilter("all"); setActivityFilter("all"); setCommercialFilter("all"); setSort("name_asc");
  }
  function chooseOrg(id: string, nextRole = orgRole, account: Account | null = selected) {
    setChosenOrgId(id);
    setOrgRole(nextRole);
    const access = account?.organizations.find(o => o.id === id);
    setOrgEnabled(Boolean(access?.grants.includes(nextRole) || access?.roles.includes(nextRole)));
  }
  function chooseTeam(id: string, nextRole = teamRole, account: Account | null = selected) {
    setChosenTeamId(id);
    setTeamRole(nextRole);
    setTeamEnabled(Boolean(account?.teams.find(t => t.id === id)?.roles.includes(nextRole)));
  }
  function openAccount(account: Account) {
    setSelectedId(account.id);
    setHistory([]);
    setAuthDetails(null);
    setConfirmAction(null);
    setActionMessage("");
    setActionError("");
    chooseOrg(account.organizations[0]?.id || organizations[0]?.id || "", "advisor", account);
    chooseTeam(account.teams.find(t => !t.archived)?.id || teams.find(t => !t.archived)?.id || "", "advisor", account);
  }
  async function updateAccess(body: Record<string, unknown>, message: string) {
    if (!selected) return;
    setSaving(true); setActionError(""); setActionMessage("");
    try {
      const r = await fetch("/api/platform/accounts", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, userId: selected.id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Unable to update access.");
      const refresh = await fetch("/api/platform/accounts", { cache: "no-store" });
      const refreshed = await refresh.json();
      if (!refresh.ok) throw new Error(refreshed.error || "Access saved but the directory could not refresh.");
      const nextAccounts: Account[] = refreshed.accounts || [];
      setAccounts(nextAccounts);
      setOrganizations(refreshed.organizations || []);
      setTeams(refreshed.teams || []);
      const updated = nextAccounts.find(a => a.id === selected.id);
      if (updated) {
        const access = updated.organizations.find(o => o.id === chosenOrgId);
        setOrgEnabled(Boolean(access?.grants.includes(orgRole) || access?.roles.includes(orgRole)));
        setTeamEnabled(Boolean(updated.teams.find(t => t.id === chosenTeamId)?.roles.includes(teamRole)));
      }
      setActionMessage(message);
      const historyResponse = await fetch("/api/platform/accounts?historyFor=" + encodeURIComponent(selected.id), { cache: "no-store" });
      if (historyResponse.ok) setHistory((await historyResponse.json()).history || []);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Unable to update access.");
    } finally {
      setSaving(false);
    }
  }
  function saveOrg() {
    if (!selected || !chosenOrgId) return;
    const active = Boolean(selected.organizations.find(o => o.id === chosenOrgId)?.roles.includes(orgRole));
    if (active && !orgEnabled && !window.confirm("Revoke this account's " + roleName(orgRole) + " role for this organization? Other roles and team assignments remain.")) return;
    void updateAccess({
      action: "setScopedRole", scope: "organization", organizationId: chosenOrgId,
      role: orgRole, enabled: orgEnabled,
    }, "Organization role updated.");
  }
  function saveTeam() {
    if (!selected || !chosenTeamId) return;
    const active = Boolean(selected.teams.find(t => t.id === chosenTeamId)?.roles.includes(teamRole));
    if (active && !teamEnabled && !window.confirm("Revoke this account's " + roleName(teamRole) + " role for this team? Other roles remain.")) return;
    void updateAccess({
      action: "setScopedRole", scope: "team", teamId: chosenTeamId,
      role: teamRole, enabled: teamEnabled,
    }, "Team role updated.");
  }

  function openLifecycle(action: LifecycleAction) {
    setConfirmAction(action);
    setConfirmIdentity("");
    setConfirmDeleteText("");
    setLifecycleReason("");
    setActionError("");
    setActionMessage("");
  }
  async function runLifecycle() {
    if (!selected || !confirmAction || protectedAccount) return;
    const action = confirmAction;
    if (action === "delete" && (
      confirmDeleteText !== "DELETE" ||
      confirmIdentity.trim().toLowerCase() !== deleteIdentity.trim().toLowerCase()
    )) return;
    setSaving(true); setActionError(""); setActionMessage(""); setNotice("");
    try {
      const response = await fetch("/api/platform/accounts/lifecycle", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, userId: selected.id, reason: lifecycleReason.trim(),
          ...(action === "delete" ? { confirmText: confirmDeleteText, confirmIdentity: confirmIdentity.trim() } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Account action failed.");
      const refresh = await fetch("/api/platform/accounts", { cache: "no-store" });
      const refreshed = await refresh.json();
      if (!refresh.ok) throw new Error(refreshed.error || "Action completed but the account list could not refresh.");
      setAccounts(refreshed.accounts || []);
      setOrganizations(refreshed.organizations || []);
      setTeams(refreshed.teams || []);
      setViewerId(refreshed.viewerId || "");
      setConfirmAction(null);
      if (action === "delete") {
        setSelectedId("");
        setNotice("Account permanently deleted. A later registration with the same email requires a new invitation and starts with a new account.");
      } else {
        setActionMessage(action === "suspend"
          ? "Account suspended. Sign-in is blocked and recruiting data is preserved."
          : "Account restored. Sign-in and application access are enabled.");
        const historyResponse = await fetch("/api/platform/accounts?historyFor=" + encodeURIComponent(selected.id), { cache: "no-store" });
        if (historyResponse.ok) {
          const detail = await historyResponse.json();
          setHistory(detail.history || []);
          setAuthDetails(detail.authDetails || null);
        }
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Account action failed.");
      setConfirmAction(null);
    } finally {
      setSaving(false);
    }
  }

  const protectedAccount = Boolean(selected && (selected.id === viewerId || selected.platform_roles.includes("super_owner")));
  const deleteIdentity = authDetails?.email || selected?.email || selected?.id || "";
  const accountOrg = selected?.organizations.find(o => o.id === chosenOrgId);
  const accountTeam = selected?.teams.find(t => t.id === chosenTeamId);

  return <AppShell>
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="PLATFORM ADMIN"
        title="Account Directory"
        subtitle="Find and manage RLTNL accounts across every organization, team and independent user."
        action={<div className="flex flex-wrap gap-2"><Link href="/platform-admin/analytics" className="btn btn-red">Usage Analytics</Link><Link href="/platform-admin" className="btn"><ArrowLeft size={16}/>Platform Admin</Link></div>}
      />
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800">{notice}</div>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Users size={18}/>} label="Total accounts" value={accounts.length}/>
        <Stat icon={<Building2 size={18}/>} label="Organization-affiliated" value={accounts.length - independentCount}/>
        <Stat icon={<Users size={18}/>} label="Organization-independent" value={independentCount}/>
        <Stat icon={<Clock3 size={18}/>} label="Accounts with pending requests" value={pendingCount}/>
      </div>
      <section className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-black">Search & filter accounts</h2><p className="mt-1 text-xs text-slate-500">Roles include active organization/team assignments and platform access. Account type is shown separately.</p></div>
          <div className="flex gap-2">
            <button type="button" className="btn text-xs" disabled={!viewerId||loading} onClick={() => { const mine=accounts.find(a=>a.id===viewerId); if(mine)openAccount(mine); }}><UserRoundCog size={15}/>My account</button>
            {isFiltered && <button type="button" className="btn text-xs" onClick={resetFilters}><FilterX size={15}/>Clear filters</button>}
            <button type="button" className="btn text-xs" disabled={loading} onClick={() => void load()}><RefreshCw size={15}/>Refresh</button>
          </div>
        </div>
        <label className="relative block">
          <span className="sr-only">Search accounts by name, email, organization or team</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18}/>
          <input className="input w-full pl-10" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email, organization or team"/>
        </label>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Field label="Role">
            <select className="input w-full" value={role} onChange={e => setRole(e.target.value)}>
              <option value="all">All roles</option>
              <option value="athlete">Athlete</option><option value="parent">Parent / Guardian</option>
              <option value="advisor">Advisor / Coach</option><option value="admin">Admin</option>
              <option value="super_owner">Super Owner</option>
            </select>
          </Field>
          <Field label="Organization">
            <select className="input w-full" value={orgFilter} onChange={e => { setOrgFilter(e.target.value); setTeamFilter("all"); }}>
              <option value="all">All organizations</option>
              <option value="independent">Independent / no organization</option>
              {organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="Team">
            <select className="input w-full" value={teamFilter} onChange={e => setTeamFilter(e.target.value)}>
              <option value="all">All teams</option>
              <option value="independent">Independent / no team</option>
              {teamOptions.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Profile status">
            <select className="input w-full" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">All profiles</option><option value="complete">Complete</option>
              <option value="incomplete">Incomplete</option><option value="pending">Pending access request</option>
            </select>
          </Field>
          <Field label="Account status">
            <select className="input w-full" value={accountFilter} onChange={e => setAccountFilter(e.target.value)}>
              <option value="all">All accounts</option><option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </Field>
          <Field label="Last activity">
            <select className="input w-full" value={activityFilter} onChange={e => setActivityFilter(e.target.value)}>
              <option value="all">Any activity</option><option value="week">Active in last 7 days</option>
              <option value="month">Active in last 30 days</option><option value="older">Inactive 30+ days</option>
              <option value="untracked">No activity recorded yet</option>
            </select>
          </Field>
          <Field label="Commercial status">
            <select className="input w-full" value={commercialFilter} onChange={e => setCommercialFilter(e.target.value)}>
              <option value="all">All commercial statuses</option>
              <option value="pending">Pending</option><option value="active">Active</option>
              <option value="not_required">Not required</option><option value="declined">Declined</option>
              <option value="none">Not specified</option>
            </select>
          </Field>
          <Field label="Sort by">
            <div className="relative">
              <ArrowUpDown size={15} className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 text-slate-400"/>
              <select className="input w-full" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option>
                <option value="email_asc">Email A–Z</option><option value="role_asc">Account type A–Z</option><option value="access_role_asc">Access role A–Z</option>
                <option value="organization_asc">Organization A–Z</option><option value="team_asc">Team A–Z</option>
                <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
                <option value="activity_newest">Most recently active</option><option value="activity_oldest">Least recently active</option>
                <option value="incomplete_first">Incomplete profiles first</option>
              </select>
            </div>
          </Field>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-4 sm:px-5">
          <div><h2 className="text-lg font-black">All accounts</h2><p className="text-xs text-slate-500">{loading ? "Loading…" : String(filtered.length) + " of " + String(accounts.length) + " accounts"}</p></div>
          <Badge>{isFiltered ? "Filtered results" : "Platform-wide"}</Badge>
        </div>
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading accounts…</div> :
          !filtered.length ? <div className="p-10 text-center"><div className="font-bold">No accounts match these filters.</div><button className="btn mt-4" onClick={resetFilters}>Reset filters</button></div> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Account</th><th className="px-4 py-3">Account type / roles</th><th className="px-4 py-3">Organization</th><th className="px-4 py-3">Team</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Last Activity</th><th className="px-4 py-3 text-right">Details</th></tr>
              </thead>
              <tbody className="divide-y">
                {visible.map(a => <tr key={a.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-4"><div className="font-bold text-slate-900">{nameOf(a)}</div><div className="mt-1 break-all text-xs text-slate-500">{a.email || "No email"}</div>{a.pending_requests.length > 0 && <div className="mt-2"><Badge tone="amber">{a.pending_requests.length} pending request{a.pending_requests.length === 1 ? "" : "s"}</Badge></div>}</td>
                  <td className="px-4 py-4"><div><Badge tone={a.app_role === "admin" ? "red" : "neutral"}>{roleName(a.app_role)}</Badge></div><div className="mt-1 flex max-w-52 flex-wrap gap-1">{a.platform_roles.includes("super_owner") && <Badge tone="red">Super Owner</Badge>}{a.organizations.some(o => o.roles.includes("admin")) && <Badge>Org Admin</Badge>}{a.teams.some(t => t.roles.includes("admin")) && <Badge>Team Admin</Badge>}{a.organizations.some(o => o.roles.includes("advisor")) && <Badge>Advisor</Badge>}</div></td>
                  <td className="px-4 py-4"><div className="max-w-48 font-medium">{firstOrg(a)}</div>{a.organizations.length > 1 && <div className="text-xs text-slate-500">+{a.organizations.length - 1} more</div>}</td>
                  <td className="px-4 py-4"><div className="max-w-48">{firstTeam(a)}</div>{a.teams.length > 1 && <div className="text-xs text-slate-500">+{a.teams.length - 1} more</div>}</td>
                  <td className="px-4 py-4"><Badge tone={a.account_status === "suspended" ? "amber" : "green"}>{a.account_status === "suspended" ? "Suspended" : "Active"}</Badge></td>
                   <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{dateLabel(a.created_at)}</td>
                  <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600" title="Last observed authenticated app usage; not necessarily a recruiting action. Tracking began Oct 13, 2026."><div>{a.last_active_at ? dateLabel(a.last_active_at) : "Not yet recorded"}</div><div className="mt-1 text-[11px] text-slate-400">{a.active_days_7d || 0}d / 7 · {a.active_days_30d || 0}d / 30</div></td>
                  <td className="px-4 py-4 text-right"><button className="btn whitespace-nowrap text-xs" onClick={() => openAccount(a)}>View account</button></td>
                </tr>)}
              </tbody>
            </table>
          </div>}
        {!loading && filtered.length > pageSize && <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-slate-600">
          <span>Page {Math.min(page, totalPages)} of {totalPages}</span>
          <div className="flex gap-2">
            <button className="btn p-2" disabled={page <= 1} aria-label="Previous page" onClick={() => setPage(p => Math.max(1, p - 1))}><ChevronLeft size={16}/></button>
            <button className="btn p-2" disabled={page >= totalPages} aria-label="Next page" onClick={() => setPage(p => Math.min(totalPages, p + 1))}><ChevronRight size={16}/></button>
          </div>
        </div>}
      </section>
      <p className="text-xs text-slate-500">Independent means no active organization or direct team assignment. Last Activity is the latest observed authenticated app usage, not a completed recruiting action. Tracking began Oct 13, 2026, so older usage is not available. Profile completion is not a measure of recent account activity. Legacy global role flags are displayed in account details, not treated as proof of current scoped access.</p>
    </main>

    {selected && <div className="fixed inset-0 z-[100] flex justify-end bg-slate-950/55" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setSelectedId(""); }}>
      <aside role="dialog" aria-modal="true" aria-label={"Account details for " + nameOf(selected)} className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b bg-white px-5 py-5 sm:px-6">
          <div className="min-w-0"><div className="rr-eyebrow">PLATFORM ACCOUNT</div><h2 className="mt-1 break-words text-xl font-black">{nameOf(selected)}</h2><div className="mt-1 flex items-center gap-2 break-all text-sm text-slate-600"><Mail size={14}/>{selected.email || "No email"}</div></div>
          <button className="btn p-2" aria-label="Close account details" disabled={saving} onClick={() => setSelectedId("")}><X size={18}/></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{actionError}</div>}
          {actionMessage && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-700">{actionMessage}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Account type"><Badge>{roleName(selected.app_role)}</Badge></Detail>
            <Detail label="Account status"><Badge tone={selected.account_status === "suspended" ? "amber" : "green"}>{selected.account_status === "suspended" ? "Suspended" : "Active"}</Badge></Detail>
            <Detail label="Profile"><Badge tone={selected.profile_completed_at ? "green" : "amber"}>{selected.profile_completed_at ? "Complete" : "Incomplete"}</Badge></Detail>
            <Detail label="Joined">{dateLabel(selected.created_at)}</Detail>
            <Detail label="Last Activity">{selected.last_active_at ? dateLabel(selected.last_active_at) : "Not yet recorded"}</Detail>
            <Detail label="Active days (7 / 30)">{selected.active_days_7d || 0} / {selected.active_days_30d || 0}</Detail>
            <Detail label="Last sign-in">{authDetails?.last_sign_in_at ? dateLabel(authDetails.last_sign_in_at) : "Unknown"}</Detail>
            {authDetails?.email && authDetails.email.toLowerCase() !== (selected.email || "").toLowerCase() &&
              <Detail label="Authentication email">{authDetails.email}</Detail>}
            <Detail label="Email verified">{authDetails ? (authDetails.email_confirmed_at ? "Yes" : "No") : "Unknown"}</Detail>
            {authDetails?.providers?.length ? <Detail label="Sign-in method">{authDetails.providers.join(", ")}</Detail> : null}
            <Detail label="Commercial status">{selected.commercial_status?.replaceAll("_", " ") || "Not specified"}</Detail>
            {selected.advisor_account_type && <Detail label="Advisor type">{selected.advisor_account_type.replaceAll("_", " ")}</Detail>}
            {selected.platform_roles.length > 0 && <Detail label="Platform access"><Badge tone="red">{selected.platform_roles.map(roleName).join(", ")}</Badge></Detail>}
          </div>
          <section className="rounded-2xl border border-slate-300 p-4">
            <div className="flex items-center gap-2"><ShieldAlert size={18}/><h3 className="font-black">Manage account</h3></div>
            <p className="mt-2 text-xs text-slate-600">Platform-wide controls. Suspending preserves recruiting data but blocks account access. Deletion is permanent.</p>
            {selected.account_status === "suspended" && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <div className="font-bold text-amber-900">Account suspended {selected.suspended_at ? "on " + dateLabel(selected.suspended_at) : ""}</div>
              {selected.suspension_reason && <div className="mt-1 text-amber-800">Reason: {selected.suspension_reason}</div>}
            </div>}
            {protectedAccount ? <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm font-semibold text-slate-600">
              {selected.id === viewerId ? "You cannot suspend or delete your own account." : "Super Owner accounts are protected from suspension and deletion."}
            </p> : <div className="mt-4 flex flex-wrap gap-2">
              {selected.account_status === "suspended"
                ? <button type="button" className="btn btn-red" disabled={saving} onClick={() => openLifecycle("restore")}><RotateCcw size={16}/>Restore account</button>
                : <button type="button" className="btn" disabled={saving} onClick={() => openLifecycle("suspend")}><Ban size={16}/>Suspend account</button>}
              <button type="button" className="btn border-red-200 text-red-700 hover:bg-red-50" disabled={saving} onClick={() => openLifecycle("delete")}><Trash2 size={16}/>Delete account</button>
            </div>}
          </section>
          <section className="rounded-2xl border p-4">
            <h3 className="font-black">Organization access</h3>
            {selected.organizations.length ? <div className="mt-3 space-y-3">{selected.organizations.map(o => <div key={o.id} className="rounded-xl bg-slate-50 p-3"><div className="font-semibold">{o.name}</div><div className="mt-2 flex flex-wrap gap-1">{o.roles.map(r => <Badge key={r}>{roleName(r)}</Badge>)}{!o.roles.length && <Badge>Membership through team</Badge>}</div>{o.grants.length > 0 && <div className="mt-2 text-xs text-slate-500">Organization-wide grants: {o.grants.map(roleName).join(", ")}</div>}</div>)}</div> : <p className="mt-2 text-sm text-slate-500">Independent. No active organization affiliation.</p>}
          </section>
          <section className="rounded-2xl border p-4">
            <h3 className="font-black">Team access</h3>
            {selected.teams.length ? <div className="mt-3 space-y-2">{selected.teams.map(t => <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div><div className="font-semibold">{t.name}{t.archived ? " (Archived)" : ""}</div><div className="text-xs text-slate-500">{t.organization_name}</div></div><div className="flex flex-wrap gap-1">{t.roles.map(r => <Badge key={r}>{roleName(r)}</Badge>)}</div></div>)}</div> : <p className="mt-2 text-sm text-slate-500">No direct team assignment.</p>}
          </section>
          {selected.linked_athletes.length > 0 && <section className="rounded-2xl border p-4"><h3 className="font-black">Linked athletes</h3><div className="mt-2 text-sm text-slate-600">{selected.linked_athletes.map(a => a.name).join(", ")}</div></section>}
          <section className="rounded-2xl border p-4">
            <h3 className="font-black">Pending access requests</h3>
            {selected.pending_requests.length ? <div className="mt-3 space-y-2">{selected.pending_requests.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm"><div><span className="font-semibold">{roleName(r.role)}</span><div className="text-xs text-slate-600">{organizations.find(o => o.id === r.organization_id)?.name || "Athlete connection"} · {r.team_ids.map(id => teams.find(t => t.id === id)?.name || "Team").join(", ") || "Organization-wide"}</div></div><span className="text-xs text-amber-800">{dateLabel(r.requested_at)}</span></div>)}</div> : <p className="mt-2 text-sm text-slate-500">No pending access requests.</p>}
          </section>
          <section className="rounded-2xl border border-slate-300 p-4">
            <div className="flex items-center gap-2"><UserRoundCog size={18}/><h3 className="font-black">Manage role assignments</h3></div>
            <p className="mt-2 text-xs text-slate-600">Assign any existing RLTNL account, including your own, to multiple roles. Each grant is independent. Organization Admin covers an organization; Team Admin covers only the selected team. The account's original type and Super Owner status are unchanged.</p>
            <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
              <h4 className="text-sm font-black">Organization roles</h4>
              <Field label="Organization">
                <select className="input w-full" value={chosenOrgId} onChange={e => chooseOrg(e.target.value)}>
                  <option value="">Select an organization</option>
                  {organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </Field>
              {chosenOrgId && <>
                <Field label="Role">
                  <select className="input w-full" value={orgRole} onChange={e => chooseOrg(chosenOrgId, e.target.value)}>
                    <option value="admin">Organization Admin</option>
                    <option value="advisor">Advisor / Coach</option>
                    <option value="parent">Parent / Guardian</option>
                    <option value="athlete">Athlete</option>
                  </select>
                </Field>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={orgEnabled} onChange={e => setOrgEnabled(e.target.checked)} className="h-4 w-4 accent-red-600"/>Grant this organization role</label>
                <p className="text-xs text-slate-500">Current organization-wide grants: {accountOrg?.grants.map(roleName).join(", ") || "None"}. Saving this role leaves every other role unchanged.</p>
                <button className="btn btn-red" disabled={saving} onClick={saveOrg}><ShieldCheck size={15}/>{saving ? "Saving…" : "Save organization role"}</button>
              </>}
            </div>
            <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4">
              <h4 className="text-sm font-black">Team roles</h4>
              <Field label="Team">
                <select className="input w-full" value={chosenTeamId} onChange={e => chooseTeam(e.target.value)}>
                  <option value="">Select a team</option>
                  {teams.filter(t => !t.archived).map(t => <option key={t.id} value={t.id}>{t.name} · {organizations.find(o => o.id === t.organization_id)?.name || "Organization"}</option>)}
                </select>
              </Field>
              {chosenTeamId && <>
                <Field label="Team role">
                  <select className="input w-full" value={teamRole} onChange={e => chooseTeam(chosenTeamId, e.target.value)}>
                    <option value="admin">Team Admin</option>
                    <option value="advisor">Advisor / Coach</option>
                    <option value="parent">Parent / Guardian</option>
                    <option value="athlete">Athlete</option>
                  </select>
                </Field>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={teamEnabled} onChange={e => setTeamEnabled(e.target.checked)} className="h-4 w-4 accent-red-600"/>Grant this team role</label>
                <p className="text-xs text-slate-500">Current team roles: {accountTeam?.roles.map(roleName).join(", ") || "None"}. Team Admin does not grant organization-wide Admin access.</p>
                <button className="btn btn-red" disabled={saving} onClick={saveTeam}><ShieldCheck size={15}/>{saving ? "Saving…" : "Save team role"}</button>
              </>}
            </div>
            <p className="mt-3 text-xs text-slate-600">Parent / Guardian role assignment does not link a parent to an athlete or bypass athlete approval. Advisor role assignment does not grant access to an athlete's private recruiting information. Athlete role creates an empty athlete profile when needed; the athlete completes their own recruiting details.</p>
          </section>
          <section className="rounded-2xl border p-4">
            <h3 className="font-black">Access history</h3>
            <p className="mt-1 text-xs text-slate-500">Recent changes made through the Platform Account Directory. Other historical actions may be recorded elsewhere.</p>
            {historyLoading ? <p className="mt-3 text-sm text-slate-500">Loading history…</p> : history.length ? <div className="mt-3 divide-y">{history.map(h => <div key={h.id} className="py-3 text-sm"><div className="font-semibold">{h.action === "platform_account_suspended" ? "Account suspended" : h.action === "platform_account_restored" ? "Account restored" : h.action === "platform_account_deleted" ? "Account deleted" : "Platform access updated"}</div><div className="mt-1 text-xs text-slate-600">{h.action === "platform_account_suspended" ? (h.metadata?.reason || "Administrative suspension") : h.action === "platform_account_restored" ? "Sign-in access restored" : h.metadata?.scope === "team" ? "Team role: " + roleName(h.metadata?.role || "") + (h.metadata?.enabled ? " enabled" : " revoked") : "Organization roles updated"}</div><div className="mt-1 text-xs text-slate-400">{dateLabel(h.created_at)}</div></div>)}</div> : <p className="mt-3 text-sm text-slate-500">No account-directory access changes recorded yet.</p>}
          </section>
          <section className="rounded-2xl border p-4">
            <h3 className="font-black">Legacy global role flags</h3>
            <p className="mt-1 text-xs text-slate-500">These historical account-level flags may persist after scoped roles are revoked. Use the organization and team assignments above to review current access.</p>
            <div className="mt-2 flex flex-wrap gap-2">{selected.global_roles.length ? selected.global_roles.map(r => <Badge key={r}>{roleName(r)}</Badge>) : <span className="text-sm text-slate-500">None</span>}</div>
          </section>
        </div>
        <div className="flex justify-end border-t bg-white px-5 py-4"><button className="btn" disabled={saving} onClick={() => setSelectedId("")}>Close</button></div>
      </aside>
    </div>}
    {selected && confirmAction && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4">
      <div role="alertdialog" aria-modal="true" aria-label={confirmAction === "delete" ? "Confirm permanent account deletion" : "Confirm account status change"} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-slate-950">
          <AlertTriangle className={confirmAction === "delete" ? "text-red-600" : "text-amber-600"} size={22}/>
          <h2 className="text-xl font-black">{confirmAction === "delete" ? "Permanently delete account?" : confirmAction === "suspend" ? "Suspend this account?" : "Restore this account?"}</h2>
        </div>
        <p className="mt-3 break-words text-sm font-semibold text-slate-900">{nameOf(selected)} · {selected.email || selected.id}</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {confirmAction === "delete"
            ? "This permanently deletes the sign-in account and user-owned recruiting records, including claimed imports. A later registration requires a new invitation and starts fresh. This cannot be undone. Deletion may be blocked by shared records or stored files that must be handled first."
            : confirmAction === "suspend"
              ? "The account will no longer be able to sign in or access the application. Existing recruiting information and relationships will be preserved."
              : "The account will be allowed to sign in and access its existing recruiting information again."}
        </p>
        {confirmAction !== "restore" && <label className="mt-4 block">
          <span className="text-xs font-bold text-slate-700">Reason (optional)</span>
          <textarea className="input mt-1 w-full" rows={2} maxLength={500} value={lifecycleReason} onChange={e => setLifecycleReason(e.target.value)} placeholder="Reason for this action"/>
        </label>}
        {confirmAction === "delete" && <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="text-sm font-bold text-red-900">Permanent deletion cannot be restored.</div>
          <label className="block text-xs font-bold text-slate-800">Type the exact email (or account ID) to confirm
            <input className="input mt-1 w-full bg-white" autoComplete="off" spellCheck={false} value={confirmIdentity} onChange={e => setConfirmIdentity(e.target.value)} placeholder={deleteIdentity}/>
          </label>
          <label className="block text-xs font-bold text-slate-800">Type DELETE
            <input className="input mt-1 w-full bg-white" autoComplete="off" spellCheck={false} value={confirmDeleteText} onChange={e => setConfirmDeleteText(e.target.value)} placeholder="DELETE"/>
          </label>
        </div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn" disabled={saving} onClick={() => setConfirmAction(null)}>Cancel</button>
          <button type="button" className={confirmAction === "restore" ? "btn btn-red" : "btn border-red-600 bg-red-600 text-white hover:bg-red-700"}
            disabled={saving || (confirmAction === "delete" && (confirmDeleteText !== "DELETE" || confirmIdentity.trim().toLowerCase() !== deleteIdentity.trim().toLowerCase()))}
            onClick={() => void runLifecycle()}>
            {saving ? "Processing…" : confirmAction === "delete" ? "Permanently delete" : confirmAction === "suspend" ? "Suspend account" : "Restore account"}
          </button>
        </div>
      </div>
    </div>}
  </AppShell>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1.5 block text-xs font-bold text-slate-600">{label}</span>{children}</label>;
}
function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 text-sm font-semibold capitalize">{children}</div></div>;
}
function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <div className="rounded-2xl bg-slate-950 p-4 text-white sm:p-5"><div className="flex items-center gap-2 text-slate-400">{icon}<span className="text-[10px] font-black uppercase tracking-wider">{label}</span></div><div className="mt-2 text-2xl font-black tabular-nums">{value}</div></div>;
}
