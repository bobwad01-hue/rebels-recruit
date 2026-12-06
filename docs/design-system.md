# RLTNL Recruiting — shared UI standards

Use existing shared components before introducing new page-specific styles. This is a baseline, not a mandate to make every page the same width.

- PageHeader for page titles, subtitles and actions; PageFrame for intentional 5xl/6xl/7xl layout widths. Preserve approved page-specific density.
- Use .btn for neutral actions, .btn-red for the main recruiting action, .btn-primary for dark secondary emphasis. Disabled actions use a neutral slate treatment; preserve authored text and proper names.
- Use .input for form controls; visible keyboard focus, explicit labels, and reserved space for search icons. Keep selected controls visually selected on hover.
- Use StatePanel for informative, success, warning and error feedback; LoadingPanel for loading and EmptyState for empty results.
- Use RecruitingStagePill / PipelinePill and the existing recruiting-stage-colors mapping. Offer = light green, committed = dark green, visits/camps = orange. RSVP Going = green, Not Going = red, Event Prep = orange. Do not use destructive red styling merely because an archive icon is present.
- Use rr-dialog-panel and rr-dialog-close for centered legacy dialogs. Prefer native dialog with an accessible name, Escape and backdrop behavior, focus restoration and a busy-state guard. Do not apply centered modal sizing to the navigation drawer.
- Shared desktop sidebar and mobile navigation use aria-current; retain existing role-specific routes and permissions.
- Test at mobile/tablet/desktop widths, keyboard navigation, reduced motion, disabled and error states. The automated smoke suite does not replace authenticated browser QA.
- Keep approved brand artwork unchanged and retain public homepage CTA treatment.
