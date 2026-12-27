// Keep platform organization management separate from personal role routes.
export const PLATFORM_ORGANIZATION_MANAGE_PATH = "/platform-admin/organizations/manage";
export function organizationSetupHref(organizationId: string, section?: string, platform = false) {
  const query = new URLSearchParams();
  if (organizationId) query.set("organizationId", organizationId);
  if (section) query.set("section", section);
  const path = platform ? PLATFORM_ORGANIZATION_MANAGE_PATH : "/organization/setup";
  return query.size ? path + "?" + query.toString() : path;
}
export function isLegacyPlatformOrganizationLink(path: string, query: URLSearchParams, role: string) {
  return path === "/organization/setup" && !!query.get("organizationId") &&
    !query.has("previewRole") && (role === "parent" || role === "athlete");
}
