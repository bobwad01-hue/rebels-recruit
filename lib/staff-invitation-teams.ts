// Invitation team selections are always Advisor/Coach assignments, never Team Admin.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type InvitationScope = { role: string; team_id: string | null };
export function allowsAdvisorTeamSelection(link: InvitationScope) {
  return !link.team_id && (link.role === "advisor" || link.role === "advisor_admin");
}
export function parseAdvisorTeamIds(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > 100 || input.some(id => typeof id !== "string" || !UUID.test(id))) {
    throw new Error("Choose valid teams.");
  }
  return [...new Set((input as string[]).map(id => id.toLowerCase()))];
}
export function submittedAdvisorTeams(link: InvitationScope, input: unknown): string[] {
  if (allowsAdvisorTeamSelection(link)) return parseAdvisorTeamIds(input);
  if (input === undefined || (Array.isArray(input) && !input.length)) return [];
  throw new Error("This invitation does not allow additional team selections.");
}
export function approvedAdvisorTeams(link: InvitationScope, requested: string[], input: unknown): string[] {
  if (!allowsAdvisorTeamSelection(link)) return submittedAdvisorTeams(link, input);
  const selected = input === undefined ? parseAdvisorTeamIds(requested) : parseAdvisorTeamIds(input);
  if (selected.some(id => !requested.includes(id))) throw new Error("Approve only teams included in this request.");
  return selected;
}
export function staffInvitationGrantPlan(link: InvitationScope, advisorTeams: string[]) {
  const roles = link.role === "advisor_admin" ? ["advisor", "admin"] : [link.role];
  if (!roles.every(role => role === "admin" || role === "advisor")) throw new Error("Invalid staff role.");
  if (link.team_id && link.role === "advisor_admin") throw new Error("Combined staff invitations must be organization-wide.");
  const plan: {role:"admin"|"advisor";teamId?:string}[] = roles.map(role => ({role:role as "admin"|"advisor", ...(link.team_id ? {teamId:link.team_id} : {})}));
  if (allowsAdvisorTeamSelection(link)) {
    for (const teamId of advisorTeams) plan.push({role:"advisor",teamId});
  }
  return plan;
}
