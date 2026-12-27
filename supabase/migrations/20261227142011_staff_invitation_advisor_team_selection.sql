-- Staff invitation team selection. Keep requested and approved teams separately.
ALTER TABLE public.organization_join_requests
  ADD COLUMN IF NOT EXISTS advisor_team_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS approved_advisor_team_ids uuid[];

ALTER TABLE public.organization_join_requests
  ADD CONSTRAINT organization_join_requests_advisor_teams_valid CHECK (
    cardinality(advisor_team_ids) <= 100
    AND array_position(advisor_team_ids,NULL) IS NULL
    AND (cardinality(advisor_team_ids)=0 OR (team_id IS NULL AND role IN ('advisor','advisor_admin')))
    AND (approved_advisor_team_ids IS NULL OR (
      array_position(approved_advisor_team_ids,NULL) IS NULL
      AND approved_advisor_team_ids <@ advisor_team_ids
    ))
  );

-- Requests are created and reviewed exclusively through authenticated server routes.
-- Prevent active clients from writing or reading another organization's staff requests directly.
REVOKE ALL ON TABLE public.organization_join_requests FROM anon,authenticated;
