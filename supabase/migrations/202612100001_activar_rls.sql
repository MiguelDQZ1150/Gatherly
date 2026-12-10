-- Cierra la API REST de Supabase (/rest/v1) a todo acceso que no esté
-- explícitamente permitido por una política.
--
-- Antes de esta migración, 31 tablas de public no tenían RLS y los roles
-- anon y authenticated conservaban los permisos por defecto de Supabase: con
-- solo la clave pública, sin iniciar sesión, se podía leer y modificar
-- cualquier fila (por ejemplo, cambiar usuarios.rol a 'administrador').
--
-- Quién accede a qué después de esta migración:
--   * El servidor Express se conecta como postgres (propietario de las tablas,
--     BYPASSRLS en Supabase): no le afecta.
--   * El cliente Angular solo usa Supabase directamente en Viviendas
--     (torres, apartamentos y la función importar_viviendas), con las
--     políticas de 202612030001 y 202612030003, que se conservan.
--   * Las demás tablas quedan sin políticas para anon/authenticated: RLS
--     las deja cerradas por defecto.

BEGIN;

-- 1. RLS en todas las tablas de public. Las tablas nuevas deben activarlo
--    en su propia migración.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END $$;

-- 2. Sin sesión no se lee ni se escribe nada de public.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- 3. Con sesión, solo se escribe donde el cliente lo necesita (Viviendas).
--    TRUNCATE, REFERENCES y TRIGGER no pasan por RLS: se retiran siempre.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public FROM authenticated;
GRANT INSERT, UPDATE, DELETE ON public.torres, public.apartamentos TO authenticated;

-- 4. Las tablas que se creen más adelante no heredan permisos para anon
--    ni permisos de escritura para authenticated.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM authenticated;

COMMIT;
