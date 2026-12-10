-- Link Gatherly business profiles to Supabase Auth accounts.
-- Passwords remain managed only by Supabase Auth.
BEGIN;

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS auth_user_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.usuarios'::regclass
      AND conname = 'usuarios_auth_user_id_fkey'
  ) THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_auth_user_id_fkey
      FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS usuarios_auth_user_id_unico
  ON public.usuarios (auth_user_id);

-- Existing standalone accounts may keep a password hash. Auth-linked accounts
-- use Supabase Auth and therefore do not duplicate password hashes here.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.usuarios'::regclass
      AND contype = 'c'
      AND conname <> 'usuarios_auth_or_password_check'
      AND pg_get_constraintdef(oid) LIKE '%contrasena_hash%'
      AND pg_get_constraintdef(oid) LIKE '%activo%'
  LOOP
    EXECUTE format('ALTER TABLE public.usuarios DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.usuarios
  DROP CONSTRAINT IF EXISTS usuarios_auth_or_password_check;
ALTER TABLE public.usuarios
  ADD CONSTRAINT usuarios_auth_or_password_check
  CHECK (
    NOT activo
    OR auth_user_id IS NOT NULL
    OR NULLIF(btrim(contrasena_hash), '') IS NOT NULL
  );

WITH cuentas(nombre, correo, rol) AS (
  VALUES
    ('Administrador Gatherly', 'administrador@gatherly.test', 'administrador'),
    ('Residente Gatherly', 'residente@gatherly.test', 'residente'),
    ('Mantenimiento Gatherly', 'mantenimiento@gatherly.test', 'mantenimiento'),
    ('Portero Gatherly', 'portero@gatherly.test', 'portero')
)
INSERT INTO public.usuarios (nombre, correo, contrasena_hash, rol, activo, auth_user_id)
SELECT c.nombre, c.correo, NULL, c.rol::public.rol_usuario, true, a.id
FROM cuentas c
JOIN auth.users a ON lower(a.email) = lower(c.correo)
ON CONFLICT (auth_user_id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  correo = EXCLUDED.correo,
  contrasena_hash = NULL,
  rol = EXCLUDED.rol,
  activo = true;

DO $$
BEGIN
  IF (
    SELECT count(*) FROM public.usuarios
    WHERE correo IN (
      'administrador@gatherly.test',
      'residente@gatherly.test',
      'mantenimiento@gatherly.test',
      'portero@gatherly.test'
    )
  ) <> 4 THEN
    -- En una base nueva las cuentas aún no existen: las crea supabase/seed.sql.
    RAISE NOTICE 'Perfiles Gatherly de prueba no encontrados; se crearán con supabase/seed.sql.';
  END IF;
END $$;

COMMIT;
