BEGIN;

GRANT UPDATE (codigo, piso), DELETE ON public.apartamentos TO authenticated;

CREATE POLICY apartamentos_admin_editar ON public.apartamentos FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador')
  WITH CHECK ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');

CREATE POLICY apartamentos_admin_borrar ON public.apartamentos FOR DELETE TO authenticated
  USING ((SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' = 'administrador');

COMMIT;
