BEGIN;

-- El rol lo asigna Supabase Auth en app_metadata.
ALTER TABLE public.torres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apartamentos ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.torres, public.apartamentos TO authenticated;
GRANT INSERT (codigo, nombre) ON public.torres TO authenticated;
GRANT INSERT (torre_id, codigo, piso) ON public.apartamentos TO authenticated;

CREATE POLICY torres_admin_consultar ON public.torres FOR SELECT TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');
CREATE POLICY torres_admin_crear ON public.torres FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');
CREATE POLICY apartamentos_admin_consultar ON public.apartamentos FOR SELECT TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');
CREATE POLICY apartamentos_admin_crear ON public.apartamentos FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');

COMMIT;
