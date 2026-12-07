-- Advisor functional hardening: grant read-only offer access to active individual advisors.
ALTER TABLE public.athlete_school_offers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "active advisors read offers" ON public.athlete_school_offers;
CREATE POLICY "active advisors read offers" ON public.athlete_school_offers FOR SELECT TO authenticated
USING ((SELECT public.registration_is_active()) AND EXISTS (
 SELECT 1 FROM public.athlete_advisor_assignments aa
 WHERE aa.athlete_user_id = athlete_school_offers.athlete_user_id
 AND aa.advisor_user_id = (SELECT auth.uid()) AND aa.status = 'active'
));
-- Preserve athlete writes and existing parent read policy; remove organization_view_access shortcut.
ALTER POLICY "advisors view accessible college fit profiles" ON public.college_fit_profiles
USING (public.can_access_athlete(user_id));
-- Former creators and assignees cannot bypass current access; preserve authorized athlete/staff access.
ALTER POLICY "tasks select" ON public.advisor_tasks
USING (public.can_access_athlete(athlete_user_id));
ALTER POLICY "tasks update" ON public.advisor_tasks
USING (public.can_edit_athlete(athlete_user_id))
WITH CHECK (public.can_edit_athlete(athlete_user_id));
ALTER POLICY "tasks delete" ON public.advisor_tasks
USING (public.can_edit_athlete(athlete_user_id) AND (created_by_user_id = (SELECT auth.uid()) OR athlete_user_id = (SELECT auth.uid())));
