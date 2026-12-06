-- Align parent school advice with active relationship authorization.
-- Existing athlete response and staff read policies are unchanged.
ALTER POLICY parent_school_advice_write ON public.parent_school_advice
 WITH CHECK (parent_user_id = (SELECT auth.uid()) AND public.parent_can_view_athlete(athlete_user_id, 'view_discovery'));
ALTER POLICY parent_school_advice_update ON public.parent_school_advice
 USING (parent_user_id = (SELECT auth.uid()) AND public.parent_can_view_athlete(athlete_user_id, 'view_discovery'))
 WITH CHECK (parent_user_id = (SELECT auth.uid()) AND public.parent_can_view_athlete(athlete_user_id, 'view_discovery'));
ALTER POLICY parent_school_advice_delete ON public.parent_school_advice
 USING (parent_user_id = (SELECT auth.uid()) AND public.parent_can_view_athlete(athlete_user_id, 'view_discovery'));
ALTER POLICY parent_school_advice_select ON public.parent_school_advice
 USING ((parent_user_id = (SELECT auth.uid()) AND public.parent_can_view_athlete(athlete_user_id, 'view_discovery')) OR athlete_user_id = (SELECT auth.uid()) OR public.can_access_athlete(athlete_user_id));
