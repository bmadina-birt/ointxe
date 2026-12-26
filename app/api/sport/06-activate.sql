-- Segunda transacción, una vez que club y acceso ya operen en sport.
-- Si ha habido una edición nueva entre despliegues, detenerse para cotejarla.
LOCK TABLE public.club_calendar,public.club_reports,public.club_sheet_checks,public.club_player_links IN ACCESS EXCLUSIVE MODE;
SELECT sport_v1.check_import();
DROP TRIGGER sport_forward ON public.club_calendar;
DROP TRIGGER sport_forward ON public.club_reports;
DROP TRIGGER sport_forward ON public.club_sheet_checks;
DROP TRIGGER sport_forward ON public.club_player_links;
ALTER TABLE public.club_calendar SET SCHEMA sport_v1;
ALTER TABLE public.club_reports SET SCHEMA sport_v1;
ALTER TABLE public.club_sheet_checks SET SCHEMA sport_v1;
ALTER TABLE public.club_player_links SET SCHEMA sport_v1;
REVOKE ALL ON ALL TABLES IN SCHEMA sport_v1 FROM PUBLIC;
