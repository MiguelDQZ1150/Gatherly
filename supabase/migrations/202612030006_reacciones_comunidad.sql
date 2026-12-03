BEGIN;

CREATE TABLE IF NOT EXISTS public.reacciones_comunidad (
  publicacion_id bigint NOT NULL REFERENCES public.publicaciones_comunidad(id) ON DELETE CASCADE,
  usuario_id bigint NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('enojo', 'me_gusta', 'me_divierte', 'me_encanta')),
  reaccionado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (publicacion_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS reacciones_comunidad_publicacion_tipo
  ON public.reacciones_comunidad (publicacion_id, tipo);

ALTER TABLE public.reacciones_comunidad ENABLE ROW LEVEL SECURITY;

COMMIT;
