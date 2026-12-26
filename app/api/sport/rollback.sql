-- Rescate opcional de la API anterior después del corte. Parar las escrituras y ejecutar
-- dentro de UNA transacción. Mantener intactos tanto el archivo original como sport.
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM sport.seasons WHERE club_id<>'ointxe' OR season<>'2026/27')
   OR EXISTS(SELECT 1 FROM sport.roster WHERE confirmed)
 THEN RAISE EXCEPTION 'La versión anterior no representa este histórico'; END IF;
END
$$;
CREATE TABLE public.club_calendar (LIKE sport_v1.club_calendar INCLUDING ALL);
CREATE TABLE public.club_reports (LIKE sport_v1.club_reports INCLUDING ALL);
CREATE TABLE public.club_sheet_checks (LIKE sport_v1.club_sheet_checks INCLUDING ALL);
CREATE TABLE public.club_player_links (LIKE sport_v1.club_player_links INCLUDING ALL);
REVOKE ALL ON public.club_calendar,public.club_reports,public.club_sheet_checks,public.club_player_links FROM PUBLIC;
INSERT INTO public.club_calendar(season,updated_at,data)
 SELECT season,updated_at,data FROM sport.calendar_feed;
INSERT INTO public.club_reports(game_id,revision,data,updated_at)
 SELECT report_key,revision,data,updated_at FROM sport.report_feed;
INSERT INTO public.club_sheet_checks(game_id,meta,checked_at)
 SELECT report_key,meta,checked_at FROM sport.check_feed;
INSERT INTO public.club_player_links(team_key,revision,links,updated_at)
 SELECT season||'@'||team_id,revision,links,updated_at FROM sport.link_feed;
SELECT sport_v1.check_import();
