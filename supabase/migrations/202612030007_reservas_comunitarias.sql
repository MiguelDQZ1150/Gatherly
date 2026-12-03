BEGIN;

ALTER TABLE public.reservas
  ALTER COLUMN apartamento_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS alcance text NOT NULL DEFAULT 'apartamento'
    CHECK (alcance IN ('apartamento', 'comunidad')),
  ADD COLUMN IF NOT EXISTS motivo_reserva text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.reservas'::regclass
      AND conname = 'reservas_alcance_apartamento_consistente'
  ) THEN
    ALTER TABLE public.reservas
      ADD CONSTRAINT reservas_alcance_apartamento_consistente
        CHECK ((alcance = 'apartamento' AND apartamento_id IS NOT NULL)
            OR (alcance = 'comunidad' AND apartamento_id IS NULL));
  END IF;
END $$;

COMMIT;
