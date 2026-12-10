-- El servidor decide permisos con public.usuarios.rol, pero el cliente y las
-- políticas RLS leen app_metadata.rol del token de Supabase Auth. Este trigger
-- mantiene ambos iguales sin depender de que cada ruta los sincronice.
BEGIN;

CREATE OR REPLACE FUNCTION public.sincronizar_rol_auth()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.auth_user_id IS NOT NULL THEN
    UPDATE auth.users
    SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('rol', NEW.rol::text)
    WHERE id = NEW.auth_user_id
      AND raw_app_meta_data ->> 'rol' IS DISTINCT FROM NEW.rol::text;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sincronizar_rol_auth() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS usuarios_sincronizar_rol_auth ON public.usuarios;
CREATE TRIGGER usuarios_sincronizar_rol_auth
  AFTER INSERT OR UPDATE OF rol, auth_user_id ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.sincronizar_rol_auth();

-- Cuentas existentes cuyo rol en Auth no coincide con el de usuarios.
UPDATE auth.users a
SET raw_app_meta_data = coalesce(a.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('rol', u.rol::text)
FROM public.usuarios u
WHERE u.auth_user_id = a.id
  AND a.raw_app_meta_data ->> 'rol' IS DISTINCT FROM u.rol::text;

COMMIT;
