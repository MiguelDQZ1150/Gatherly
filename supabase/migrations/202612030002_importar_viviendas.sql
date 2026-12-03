BEGIN;

CREATE OR REPLACE FUNCTION public.importar_viviendas(filas jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  torres_nuevas integer;
  apartamentos_nuevos integer;
BEGIN
  IF (SELECT auth.jwt()) -> 'app_metadata' ->> 'rol' IS DISTINCT FROM 'administrador' THEN
    RAISE EXCEPTION 'Se requiere el rol administrador' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(filas) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Se esperaba una lista de viviendas';
  END IF;
  IF jsonb_array_length(filas) NOT BETWEEN 1 AND 5000 OR EXISTS (
    SELECT FROM jsonb_array_elements(filas) f
    WHERE jsonb_typeof(f->'torre') IS DISTINCT FROM 'string'
       OR jsonb_typeof(f->'apartamento') IS DISTINCT FROM 'string'
       OR btrim(f->>'torre') = '' OR btrim(f->>'apartamento') = ''
  ) THEN
    RAISE EXCEPTION 'Revisa los códigos y la cantidad de filas';
  END IF;

  INSERT INTO public.torres(codigo)
  SELECT DISTINCT btrim(f->>'torre') FROM jsonb_array_elements(filas) f ORDER BY 1
  ON CONFLICT (codigo) DO NOTHING;
  GET DIAGNOSTICS torres_nuevas = ROW_COUNT;

  INSERT INTO public.apartamentos(torre_id, codigo)
  SELECT DISTINCT t.id, btrim(f->>'apartamento') FROM jsonb_array_elements(filas) f
  JOIN public.torres t ON t.codigo = btrim(f->>'torre')
  ORDER BY 1, 2 ON CONFLICT (torre_id, codigo) DO NOTHING;
  GET DIAGNOSTICS apartamentos_nuevos = ROW_COUNT;
  RETURN jsonb_build_object('torres', torres_nuevas, 'apartamentos', apartamentos_nuevos,
    'omitidos', jsonb_array_length(filas) - apartamentos_nuevos);
END;
$$;

REVOKE ALL ON FUNCTION public.importar_viviendas(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.importar_viviendas(jsonb) TO authenticated;
COMMIT;
