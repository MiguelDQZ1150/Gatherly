import { Router, type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { database } from '../config/database.js';
import { supabase, supabaseAdmin } from '../config/supabase.js';

const roles = z.enum(['administrador', 'residente', 'mantenimiento', 'portero']);
const postTypes = z.enum(['general', 'pregunta', 'actividad', 'recomendacion']);
const reactionTypes = z.enum(['enojo', 'me_gusta', 'me_divierte', 'me_encanta']);
const announcementInput = z.object({
  titulo: z.string().trim().min(1).max(180),
  contenido: z.string().trim().min(1).max(10000),
  audienciaRol: roles.nullable(),
  audienciaTorreId: z.string().regex(/^[1-9]\d{0,17}$/).nullable(),
});
const announcementEdit = announcementInput.extend({ version: z.number().int().positive() });
const postInput = z.object({
  tipo: postTypes,
  titulo: z.string().trim().min(1).max(180),
  contenido: z.string().trim().min(1).max(5000),
  fotos: z.array(z.string().max(2_800_000)).max(2).default([]),
});
const commentInput = z.object({ contenido: z.string().trim().min(1).max(2000) });
const reactionInput = z.object({ reaccion: reactionTypes.nullable() });

interface ActiveProfile { id: string; authId: string; nombre: string; rol: z.infer<typeof roles>; }
class Problem extends Error { constructor(readonly status: number, message: string) { super(message); } }
export const community = Router();

community.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new Problem(401, 'Inicia sesión para continuar.');
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Problem(401, 'La sesión no es válida.');
  const profile = await database.query(
    'select id::text, nombre, rol from public.usuarios where auth_user_id=$1 and activo', [data.user.id]);
  if (!profile.rowCount) throw new Problem(403, 'Tu cuenta está inactiva o no tiene perfil Gatherly.');
  res.locals.profile = { ...profile.rows[0], authId: data.user.id } as ActiveProfile;
  next();
});

async function write<T>(profile: ActiveProfile, work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    const active = await db.query('select id from public.usuarios where id=$1 and auth_user_id=$2 and activo for update', [profile.id, profile.authId]);
    if (!active.rowCount) throw new Problem(403, 'Tu cuenta no puede realizar esta acción.');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { db.release(); }
}

function requireAdmin(profile: ActiveProfile) {
  if (profile.rol !== 'administrador') throw new Problem(403, 'Solo el administrador puede gestionar comunicados oficiales.');
}

async function audit(db: PoolClient, profile: ActiveProfile, entity: string, id: string, action: string, detail: object = {}) {
  await db.query('insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values ($1,$2,$3,$4,$5)',
    [profile.id, entity, id, action, detail]);
}

const audienceClause = `and ($2='administrador' or c.audiencia_rol is null or c.audiencia_rol=$2::public.rol_usuario)
  and (c.audiencia_torre_id is null or $2='administrador' or exists (
    select 1 from public.apartamentos ap
    where ap.torre_id=c.audiencia_torre_id and (
      exists (select 1 from public.ocupaciones o where o.apartamento_id=ap.id and o.ocupante_id=$1 and o.vigencia @> current_date)
      or exists (select 1 from public.titularidades t where t.apartamento_id=ap.id and t.propietario_id=$1 and t.vigencia @> current_date)
    )
  ))`;

const photoBucket = 'gatherly-community';

function decodePhoto(dataUrl: string): { contentType: string; extension: string; data: Buffer } {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new Problem(400, 'Las fotos deben estar en formato JPG, PNG o WebP.');
  const data = Buffer.from(match[2], 'base64');
  if (!data.length || data.length > 2 * 1024 * 1024) throw new Problem(400, 'Cada foto debe pesar máximo 2 MB.');
  const expectedPrefix = match[1] === 'image/jpeg' ? Buffer.from([0xff, 0xd8, 0xff])
    : match[1] === 'image/png' ? Buffer.from([0x89, 0x50, 0x4e, 0x47])
      : Buffer.from('RIFF');
  if (!data.subarray(0, expectedPrefix.length).equals(expectedPrefix)) {
    throw new Problem(400, 'El archivo seleccionado no es una imagen válida.');
  }
  if (match[1] === 'image/webp' && data.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Problem(400, 'El archivo seleccionado no es una imagen válida.');
  }
  const extension = match[1] === 'image/jpeg' ? 'jpg' : match[1] === 'image/png' ? 'png' : 'webp';
  return { contentType: match[1], extension, data };
}

interface StoredPhoto { ruta: string; expira_en: string; }
async function signedPhotos(photos: StoredPhoto[]) {
  const admin = supabaseAdmin;
  if (!admin) return [];
  return Promise.all(photos.map(async photo => {
    const secondsRemaining = Math.floor((Date.parse(photo.expira_en) - Date.now()) / 1000);
    if (secondsRemaining <= 0) return null;
    const { data, error } = await admin.storage.from(photoBucket)
      .createSignedUrl(photo.ruta, Math.min(300, secondsRemaining));
    return error || !data ? null : { url: data.signedUrl, expira_en: photo.expira_en };
  })).then(photos => photos.filter((photo): photo is NonNullable<typeof photo> => photo !== null));
}

async function removeUploadedPhotos(paths: string[]) {
  if (paths.length && supabaseAdmin) await supabaseAdmin.storage.from(photoBucket).remove(paths);
}

community.get('/towers', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const towers = await database.query('select id::text, codigo, coalesce(nombre,codigo) as nombre from public.torres order by lower(coalesce(nombre,codigo)), id');
  res.json(towers.rows);
});

community.get('/announcements', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const result = await database.query(`select c.id::text, latest.version, latest.titulo, latest.contenido,
      c.publicado_en, c.audiencia_torre_id::text, c.audiencia_rol, author.nombre as autor,
      exists(select 1 from public.lecturas_comunicado lr where lr.comunicado_id=c.id and lr.version=latest.version and lr.usuario_id=$1) as leido
    from public.comunicados c
    join lateral (select v.version,v.titulo,v.contenido from public.versiones_comunicado v
      where v.comunicado_id=c.id order by v.version desc limit 1) latest on true
    join public.usuarios author on author.id=c.creado_por
    where c.publicado_en is not null and c.archivado_en is null ${audienceClause}
    order by c.publicado_en desc, c.id desc limit 100`, [profile.id, profile.rol]);
  res.json(result.rows);
});

community.post('/announcements', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const input = announcementInput.parse(req.body);
  const row = await write(profile, async db => {
    if (input.audienciaTorreId) {
      const tower = await db.query('select 1 from public.torres where id=$1', [input.audienciaTorreId]);
      if (!tower.rowCount) throw new Problem(400, 'La torre seleccionada no existe.');
    }
    const { rows } = await db.query(`insert into public.comunicados(creado_por,publicado_en,audiencia_torre_id,audiencia_rol)
      values ($1,now(),$2,$3) returning id::text,publicado_en`, [profile.id,input.audienciaTorreId,input.audienciaRol]);
    const id = rows[0].id as string;
    await db.query('insert into public.versiones_comunicado(comunicado_id,version,titulo,contenido,editado_por) values ($1,1,$2,$3,$4)',
      [id,input.titulo,input.contenido,profile.id]);
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,comunicado_id)
      select u.id,'comunicado_publicado',$2,$1 from public.usuarios u
      where u.activo and u.id<>$3
      and ($4::public.rol_usuario is null or u.rol=$4::public.rol_usuario)
      and ($5::bigint is null or exists (
        select 1 from public.apartamentos ap where ap.torre_id=$5 and (
          exists(select 1 from public.ocupaciones o where o.apartamento_id=ap.id and o.ocupante_id=u.id and o.vigencia @> current_date)
          or exists(select 1 from public.titularidades t where t.apartamento_id=ap.id and t.propietario_id=u.id and t.vigencia @> current_date)
        )
      ))`, [id, `Nuevo comunicado: ${input.titulo}`, profile.id,input.audienciaRol,input.audienciaTorreId]);
    await audit(db, profile, 'comunicados', id, 'publicar', { audienciaRol: input.audienciaRol, audienciaTorreId: input.audienciaTorreId });
    return { id, version: 1, titulo: input.titulo, contenido: input.contenido, publicado_en: rows[0].publicado_en, autor: profile.nombre };
  });
  res.status(201).json(row);
});

community.patch('/announcements/:id', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const input = announcementEdit.parse(req.body);
  const row = await write(profile, async db => {
    if (input.audienciaTorreId) {
      const tower = await db.query('select 1 from public.torres where id=$1', [input.audienciaTorreId]);
      if (!tower.rowCount) throw new Problem(400, 'La torre seleccionada no existe.');
    }
    const current = await db.query(`select c.archivado_en,
      (select coalesce(max(v.version),0)::int from public.versiones_comunicado v where v.comunicado_id=c.id) as version
      from public.comunicados c where c.id=$1 for update`, [id]);
    if (!current.rowCount) throw new Problem(404, 'No se encontró el comunicado.');
    if (current.rows[0].archivado_en) throw new Problem(409, 'El comunicado está archivado.');
    if (current.rows[0].version !== input.version) throw new Problem(409, 'El comunicado cambió; vuelve a cargar la vista.');
    const version = input.version + 1;
    await db.query('update public.comunicados set audiencia_torre_id=$2,audiencia_rol=$3 where id=$1', [id,input.audienciaTorreId,input.audienciaRol]);
    await db.query('insert into public.versiones_comunicado(comunicado_id,version,titulo,contenido,editado_por) values ($1,$2,$3,$4,$5)',
      [id,version,input.titulo,input.contenido,profile.id]);
    await audit(db, profile, 'comunicados', id, 'editar', { version, audienciaRol: input.audienciaRol, audienciaTorreId: input.audienciaTorreId });
    return { id, version, titulo: input.titulo, contenido: input.contenido, autor: profile.nombre };
  });
  res.json(row);
});

community.post('/announcements/:id/archive', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  await write(profile, async db => {
    const result = await db.query('update public.comunicados set archivado_en=now(),archivado_por=$2 where id=$1 and publicado_en is not null and archivado_en is null returning id', [id,profile.id]);
    if (!result.rowCount) throw new Problem(404, 'El comunicado no existe o ya está archivado.');
    await audit(db, profile, 'comunicados', id, 'archivar');
  });
  res.json({ archived: true });
});

community.post('/announcements/:id/read', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const result = await database.query(`select latest.version from public.comunicados c
    join lateral(select v.version from public.versiones_comunicado v where v.comunicado_id=c.id order by v.version desc limit 1) latest on true
    where c.id=$3 and c.publicado_en is not null and c.archivado_en is null ${audienceClause}`, [profile.id,profile.rol,id]);
  if (!result.rowCount) throw new Problem(404, 'No se encontró el comunicado.');
  await database.query('insert into public.lecturas_comunicado(comunicado_id,version,usuario_id) values ($1,$2,$3) on conflict do nothing', [id,result.rows[0].version,profile.id]);
  res.json({ read: true });
});

community.get('/posts', async (_req, res) => {
  const result = await database.query(`select p.id::text,p.tipo,p.titulo,p.contenido,p.publicada_en,author.nombre as autor,
      p.autor_id=$1::bigint as propia,
      coalesce(comments.items,'[]'::json) as comentarios,
      coalesce(photos.items,'[]'::json) as fotos,
      coalesce(reactions.items,'{}'::json) as reacciones,
      mine.tipo as mi_reaccion
    from public.publicaciones_comunidad p join public.usuarios author on author.id=p.autor_id
    left join lateral (
      select json_agg(json_build_object('id',c.id::text,'contenido',c.contenido,'publicado_en',c.publicado_en,'autor',ca.nombre,
        'propio',c.autor_id=$1::bigint) order by c.publicado_en,c.id) as items
      from public.comentarios_comunidad c join public.usuarios ca on ca.id=c.autor_id
      where c.publicacion_id=p.id and c.eliminado_en is null
    ) comments on true
    left join lateral (
      select json_agg(json_build_object('ruta',f.ruta,'expira_en',f.expira_en) order by f.id) as items
      from public.fotos_publicacion_comunidad f where f.publicacion_id=p.id and f.expira_en>now()
    ) photos on true
    left join lateral (
      select json_object_agg(counts.tipo,counts.total) as items
      from (select r.tipo,count(*)::int as total from public.reacciones_comunidad r
        where r.publicacion_id=p.id group by r.tipo) counts
    ) reactions on true
    left join lateral (
      select r.tipo from public.reacciones_comunidad r where r.publicacion_id=p.id and r.usuario_id=$1::bigint
    ) mine on true
    where p.archivada_en is null order by p.publicada_en desc,p.id desc limit 100`, [ (res.locals.profile as ActiveProfile).id ]);
  res.json(await Promise.all(result.rows.map(async post => ({ ...post, fotos: await signedPhotos(post.fotos as StoredPhoto[]) }))));
});

community.put('/posts/:id/reaction', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const postId = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const { reaccion } = reactionInput.parse(req.body);
  const result = await write(profile, async db => {
    const post = await db.query('select 1 from public.publicaciones_comunidad where id=$1 and archivada_en is null for update', [postId]);
    if (!post.rowCount) throw new Problem(404, 'La publicación no está disponible.');
    if (reaccion === null) {
      await db.query('delete from public.reacciones_comunidad where publicacion_id=$1 and usuario_id=$2', [postId,profile.id]);
    } else {
      await db.query(`insert into public.reacciones_comunidad(publicacion_id,usuario_id,tipo)
        values ($1,$2,$3) on conflict (publicacion_id,usuario_id)
        do update set tipo=excluded.tipo,reaccionado_en=now()`, [postId,profile.id,reaccion]);
    }
    const counts = await db.query(`select coalesce(json_object_agg(tipo,total),'{}'::json) as reacciones
      from (select tipo,count(*)::int as total from public.reacciones_comunidad where publicacion_id=$1 group by tipo) grouped`, [postId]);
    return { reacciones: counts.rows[0].reacciones as Record<string, number>, mi_reaccion: reaccion };
  });
  res.json(result);
});

community.post('/posts', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const input = postInput.parse(req.body);
  if (input.fotos.length && !supabaseAdmin) throw new Problem(503, 'El almacenamiento de fotos no está configurado en el servidor.');
  const uploadedPaths: string[] = [];
  try {
    for (const photoDataUrl of input.fotos) {
      const photo = decodePhoto(photoDataUrl);
      const path = `${profile.authId}/${randomUUID()}.${photo.extension}`;
      const { error } = await supabaseAdmin!.storage.from(photoBucket).upload(path, photo.data, {
        contentType: photo.contentType, cacheControl: '3600', upsert: false,
      });
      if (error) throw new Problem(503, 'No se pudo guardar una de las fotos. Inténtalo nuevamente.');
      uploadedPaths.push(path);
    }

    const row = await write(profile, async db => {
      const { rows } = await db.query(`insert into public.publicaciones_comunidad(autor_id,tipo,titulo,contenido)
        values ($1,$2,$3,$4) returning id::text,tipo,titulo,contenido,publicada_en`, [profile.id,input.tipo,input.titulo,input.contenido]);
      const postId = rows[0].id as string;
      const photos: StoredPhoto[] = [];
      for (const path of uploadedPaths) {
        const savedPhoto = await db.query('insert into public.fotos_publicacion_comunidad(publicacion_id,ruta) values ($1,$2) returning expira_en::text', [postId,path]);
        photos.push({ ruta: path, expira_en: savedPhoto.rows[0].expira_en as string });
      }
      await audit(db, profile, 'publicaciones_comunidad', postId, 'publicar', { tipo: input.tipo, cantidadFotos: uploadedPaths.length });
      return { ...rows[0], autor: profile.nombre, propia: true, comentarios: [], fotos: photos,
        reacciones: {}, mi_reaccion: null };
    });
    res.status(201).json({ ...row, fotos: await signedPhotos(row.fotos) });
    return;
  } catch (error) {
    await removeUploadedPhotos(uploadedPaths).catch(() => undefined);
    throw error;
  }
});

community.post('/posts/:id/comments', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const postId = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const input = commentInput.parse(req.body);
  const row = await write(profile, async db => {
    const post = await db.query('select 1 from public.publicaciones_comunidad where id=$1 and archivada_en is null', [postId]);
    if (!post.rowCount) throw new Problem(404, 'La publicación no está disponible.');
    const { rows } = await db.query(`insert into public.comentarios_comunidad(publicacion_id,autor_id,contenido)
      values ($1,$2,$3) returning id::text,contenido,publicado_en`, [postId,profile.id,input.contenido]);
    await audit(db, profile, 'comentarios_comunidad', rows[0].id, 'comentar', { publicacionId: postId });
    return { ...rows[0], autor: profile.nombre, propio: true };
  });
  res.status(201).json(row);
});

community.post('/posts/:id/archive', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const postId = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  await write(profile, async db => {
    const current = await db.query('select id,autor_id::text from public.publicaciones_comunidad where id=$1 and archivada_en is null for update', [postId]);
    if (!current.rowCount) throw new Problem(404, 'La publicación no existe o ya está archivada.');
    if (profile.rol !== 'administrador' && current.rows[0].autor_id !== profile.id) throw new Problem(403, 'Solo puedes archivar tus propias publicaciones.');
    await db.query('update public.publicaciones_comunidad set archivada_en=now(),archivada_por=$2 where id=$1', [postId,profile.id]);
    await audit(db, profile, 'publicaciones_comunidad', postId, 'archivar');
  });
  res.json({ archived: true });
});

community.delete('/posts/:postId/comments/:commentId', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const postId = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.postId);
  const commentId = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.commentId);
  await write(profile, async db => {
    const comment = await db.query('select autor_id::text from public.comentarios_comunidad where id=$1 and publicacion_id=$2 and eliminado_en is null for update', [commentId,postId]);
    if (!comment.rowCount) throw new Problem(404, 'No se encontró el comentario.');
    if (profile.rol !== 'administrador' && comment.rows[0].autor_id !== profile.id) throw new Problem(403, 'Solo puedes quitar tus propios comentarios.');
    await db.query('update public.comentarios_comunidad set eliminado_en=now(),eliminado_por=$2 where id=$1', [commentId,profile.id]);
    await audit(db, profile, 'comentarios_comunidad', commentId, 'eliminar');
  });
  res.json({ deleted: true });
});

const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof Problem) res.status(error.status).json({ message: error.message });
  else if (error instanceof z.ZodError) res.status(400).json({ message: 'Revisa los datos ingresados.' });
  else if (error?.code === '23503') res.status(400).json({ message: 'La audiencia seleccionada no está disponible.' });
  else res.status(503).json({ message: 'No se pudo completar la operación. Inténtalo nuevamente.' });
};
community.use(errors);
