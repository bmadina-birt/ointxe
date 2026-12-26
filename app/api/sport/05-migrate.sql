-- Solo los cuatro conjuntos deportivos de v1. El resto del portal no cambia.
LOCK TABLE public.club_calendar,public.club_reports,public.club_sheet_checks,public.club_player_links IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO sport.clubs SELECT 'ointxe','Ointxe Saskibaloia' WHERE EXISTS(SELECT 1 FROM public.club_calendar);
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.club_calendar WHERE season<>'2026/27' OR data->>'season' IS DISTINCT FROM season)
   THEN RAISE EXCEPTION 'No se puede inferir la temporada de las fichas antiguas'; END IF;
 PERFORM sport.put_calendar('ointxe',data) FROM public.club_calendar;
 PERFORM sport.put_report('ointxe','2026/27',game_id,data,0,updated_at,revision)
   FROM public.club_reports ORDER BY game_id;
 PERFORM sport.put_check('ointxe','2026/27',game_id,meta,checked_at) FROM public.club_sheet_checks;
 PERFORM sport.put_links('ointxe','2026/27',split_part(team_key,'@',2),links,0,updated_at,revision)
   FROM public.club_player_links;
END
$$;

-- El corte verifica el contenido de cada registro en ambos sentidos, no solo el número de filas.
CREATE FUNCTION sport_v1.check_import() RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.club_calendar o FULL JOIN
  (SELECT season,data,updated_at FROM sport.calendar_feed WHERE club_id='ointxe' AND season='2026/27') n USING(season)
  WHERE (o.data,o.updated_at) IS DISTINCT FROM (n.data,n.updated_at))
 THEN RAISE EXCEPTION 'Diferencias en el calendario'; END IF;
 IF EXISTS(SELECT 1 FROM public.club_reports o FULL JOIN
  (SELECT report_key AS game_id,data,revision,updated_at FROM sport.report_feed WHERE club_id='ointxe' AND season='2026/27') n USING(game_id)
  WHERE (o.data,o.revision,o.updated_at) IS DISTINCT FROM (n.data,n.revision,n.updated_at))
 THEN RAISE EXCEPTION 'Diferencias en las fichas'; END IF;
 IF EXISTS(SELECT 1 FROM public.club_sheet_checks o FULL JOIN
  (SELECT report_key AS game_id,meta,checked_at FROM sport.check_feed WHERE club_id='ointxe' AND season='2026/27') n USING(game_id)
  WHERE (o.meta,o.checked_at) IS DISTINCT FROM (n.meta,n.checked_at))
 THEN RAISE EXCEPTION 'Diferencias en las comprobaciones'; END IF;
 IF EXISTS(SELECT 1 FROM public.club_player_links o FULL JOIN
  (SELECT season||'@'||team_id AS team_key,links,revision,updated_at FROM sport.link_feed WHERE club_id='ointxe' AND season='2026/27') n USING(team_key)
  WHERE (o.links,o.revision,o.updated_at) IS DISTINCT FROM (n.links,n.revision,n.updated_at))
 THEN RAISE EXCEPTION 'Diferencias en las equivalencias'; END IF;
END
$$;
SELECT sport_v1.check_import();

-- Puente temporal para que una escritura del servicio anterior también llegue al modelo nuevo.
CREATE FUNCTION sport_v1.forward_write() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE rev int;
BEGIN
 IF TG_TABLE_NAME='club_calendar' THEN
   IF NOT sport.put_calendar('ointxe',NEW.data) THEN RAISE EXCEPTION 'Agenda desactualizada'; END IF;
 ELSIF TG_TABLE_NAME='club_sheet_checks' THEN
   PERFORM sport.put_check('ointxe','2026/27',NEW.game_id,NEW.meta,NEW.checked_at);
 ELSE
   IF TG_TABLE_NAME='club_reports' THEN
     rev:=sport.put_report('ointxe','2026/27',NEW.game_id,NEW.data,
         CASE WHEN TG_OP='INSERT' THEN 0 ELSE OLD.revision END,NEW.updated_at,NEW.revision);
   ELSE
     rev:=sport.put_links('ointxe','2026/27',split_part(NEW.team_key,'@',2),NEW.links,
         CASE WHEN TG_OP='INSERT' THEN 0 ELSE OLD.revision END,NEW.updated_at,NEW.revision);
   END IF;
   IF rev IS DISTINCT FROM NEW.revision THEN RAISE EXCEPTION 'Edición simultánea'; END IF;
 END IF;
 RETURN NEW;
END
$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA sport_v1 FROM PUBLIC;
CREATE TRIGGER sport_forward AFTER INSERT OR UPDATE ON public.club_calendar
 FOR EACH ROW EXECUTE FUNCTION sport_v1.forward_write();
CREATE TRIGGER sport_forward AFTER INSERT OR UPDATE ON public.club_reports
 FOR EACH ROW EXECUTE FUNCTION sport_v1.forward_write();
CREATE TRIGGER sport_forward AFTER INSERT OR UPDATE ON public.club_player_links
 FOR EACH ROW EXECUTE FUNCTION sport_v1.forward_write();
CREATE TRIGGER sport_forward AFTER INSERT OR UPDATE ON public.club_sheet_checks
 FOR EACH ROW EXECUTE FUNCTION sport_v1.forward_write();
