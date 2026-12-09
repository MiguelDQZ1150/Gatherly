-- Bucket privado para fotografías reportadas y evidencias de los trabajos.
-- Los objetos se sirven mediante URLs firmadas generadas por el servidor.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('img_mantenimiento', 'img_mantenimiento', false, 1048576, ARRAY['image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 1048576,
    allowed_mime_types = ARRAY['image/webp'];
