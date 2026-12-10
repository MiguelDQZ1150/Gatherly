-- Datos de prueba para la base LOCAL. Supabase lo ejecuta tras las migraciones
-- en `supabase db reset` (y en CI). `supabase db push` no lo aplica en remoto.
--
-- Crea las cuatro cuentas de prueba, una por rol, todas con la contraseña
-- local `Gatherly-Local-2026`. No usar estas cuentas fuera del entorno local.

WITH cuentas(nombre, correo, rol) AS (
  VALUES
    ('Administrador Gatherly', 'administrador@gatherly.test', 'administrador'),
    ('Residente Gatherly', 'residente@gatherly.test', 'residente'),
    ('Mantenimiento Gatherly', 'mantenimiento@gatherly.test', 'mantenimiento'),
    ('Portero Gatherly', 'portero@gatherly.test', 'portero')
), nuevas AS (
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  SELECT '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    c.correo, extensions.crypt('Gatherly-Local-2026', extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'rol', c.rol),
    jsonb_build_object('nombre', c.nombre), now(), now(), '', '', '', ''
  FROM cuentas c
  WHERE NOT EXISTS (SELECT 1 FROM auth.users a WHERE lower(a.email) = c.correo)
  RETURNING id, email
)
INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
SELECT n.id::text, n.id, jsonb_build_object('sub', n.id::text, 'email', n.email, 'email_verified', true),
  'email', now(), now(), now()
FROM nuevas n;

INSERT INTO public.usuarios (nombre, correo, contrasena_hash, rol, activo, auth_user_id)
SELECT a.raw_user_meta_data ->> 'nombre', a.email, NULL, (a.raw_app_meta_data ->> 'rol')::public.rol_usuario, true, a.id
FROM auth.users a
WHERE a.email LIKE '%@gatherly.test'
ON CONFLICT (auth_user_id) DO UPDATE SET rol = EXCLUDED.rol, activo = true;
