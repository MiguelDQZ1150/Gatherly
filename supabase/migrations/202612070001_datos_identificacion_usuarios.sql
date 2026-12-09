-- Add the identity and contact details required for residents and operational staff.
-- Existing accounts remain nullable until an administrator updates their profiles.
ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS tipo_identificacion text,
  ADD COLUMN IF NOT EXISTS numero_identificacion text,
  ADD COLUMN IF NOT EXISTS telefono text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_tipo_identificacion_valido') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_tipo_identificacion_valido
      CHECK (tipo_identificacion IS NULL OR tipo_identificacion IN ('cc', 'ce', 'pasaporte', 'otro'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_identificacion_pareja') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_identificacion_pareja
      CHECK ((tipo_identificacion IS NULL) = (numero_identificacion IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_identificacion_no_vacia') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_identificacion_no_vacia
      CHECK (numero_identificacion IS NULL OR NULLIF(btrim(numero_identificacion), '') IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_telefono_formato') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_telefono_formato
      CHECK (telefono IS NULL OR telefono ~ '^[0-9+() .-]{7,25}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS usuarios_identificacion_unica
  ON public.usuarios (tipo_identificacion, lower(btrim(numero_identificacion)))
  WHERE numero_identificacion IS NOT NULL;
