# RLTNL Recruiting — Product design and development rules

## Shared design across roles

- Use the Athlete experience as the visual foundation for shared recruiting workflows. Prefer shared components and consistent terminology, metrics, icons, navigation and filters.
- Preserve existing role-specific permissions, server-side authorization, athlete ownership and data scope. Shared presentation never implies shared write access.
- Keep team and organization oversight workflows where appropriate. Keep recommendations separate from actual Next Steps.

## Interface copy and contextual help

- Prefer self-explanatory interfaces over instructional paragraphs. Use concise titles, action labels and empty states.
- Explain functionality once, at its point of use. Avoid repeating role instructions or philosophy across authenticated pages.
- Move optional methodology and definitions into accessible contextual information controls (see `components/ContextInfo.tsx`); support keyboard, touch and pointer interaction.
- Use onboarding for first-time education. Keep consequential warnings, errors, data limitations, deadlines, and actions that need attention visible; do not hide them in contextual help.
- Preserve existing user selections and distinguish recorded progress, unknown progress and suggestions. Do not present missing data as zero.
- Enforce permissions in behavior and authorization, rather than relying on explanatory copy.

Apply these principles throughout role-by-role QA and future development. Verify actual deployed behavior and permissions before marking functional QA complete.
