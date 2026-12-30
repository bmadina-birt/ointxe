-- Instalaciones anteriores. Si queda un perfil exclusivo de carteles, la sentencia
-- completa falla y se mantienen los permisos hasta que Dirección elija el nuevo perfil.
ALTER TABLE public.club_grants
  DROP CONSTRAINT club_grants_role_check,
  ADD CONSTRAINT club_grants_role_check CHECK (role IN ('direction','office','communication','coach','none'));
