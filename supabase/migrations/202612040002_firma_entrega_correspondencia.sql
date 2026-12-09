BEGIN;

ALTER TABLE public.correspondencias
  ADD COLUMN IF NOT EXISTS receptor_identificacion text,
  ADD COLUMN IF NOT EXISTS firma_digital text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.correspondencias'::regclass
      AND conname='correspondencias_identificacion_firma_parejas'
  ) THEN
    ALTER TABLE public.correspondencias
      ADD CONSTRAINT correspondencias_identificacion_firma_parejas
      CHECK ((receptor_identificacion IS NULL) = (firma_digital IS NULL));
  END IF;
END $$;

COMMIT;
