import sharp from 'sharp';
import { privateStorage } from '../services/private-photo-storage.js';
import { decodeWebp } from '../services/decode-webp.js';
import { Router } from 'express';
import { z } from 'zod';
import { moduleErrors, Problem, requireSession } from '../http.js';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { database } from '../config/database.js';
import { supabaseAdmin } from '../config/supabase.js';

const roles = z.enum(['administrador', 'mantenimiento']);
const logTypes = z.enum(['diagnostico', 'actividad', 'impedimento', 'resultado']);
const idSchema = z.string().regex(/^[1-9]\d{0,17}$/);
const taskInput = z.object({
  categoriaId: idSchema,
  apartamentoId: idSchema.nullable(),
  tecnicoId: idSchema,
  descripcion: z.string().trim().min(5).max(3000),
  ubicacion: z.string().trim().min(2).max(180),
  programadaEn: z.string().datetime().nullable(),
  fotos: z.array(z.string().max(1_500_000)).max(3).default([]),
});
const reportInput = z.object({ categoriaId: idSchema, apartamentoId: idSchema.nullable().default(null), descripcion: z.string().trim().min(5).max(3000), ubicacion: z.string().trim().min(2).max(180), fotos: z.array(z.string().max(1_500_000)).min(1).max(3) });
const logInput = z.object({ tipo: logTypes, descripcion: z.string().trim().min(3).max(2000), materiales: z.string().trim().max(1000).nullable(), fotos: z.array(z.string().max(1_500_000)).max(3).default([]) });
const reviewInput = z.object({ decision: z.enum(['aprobar', 'devolver']), observaciones: z.string().trim().min(3).max(1200) });

interface Profile { id: string; authId: string; nombre: string; rol: z.infer<typeof roles>; }
export const maintenance = Router();
const photoBucket = 'img_mantenimiento';

async function maintenancePhoto(photo: string) {
  // Algunos navegadores solo pueden exportar el lienzo como JPEG o PNG.
  if (!photo.startsWith('data:image/jpeg;base64,')) return decodeWebp(photo);
  const data = Buffer.from(photo.slice('data:image/jpeg;base64,'.length), 'base64');
  if (data.length > 1048576 || data[0] !== 255 || data[1] !== 216)
    throw new Problem(400, 'La foto JPG no es válida o supera 1 MB.');
  const converted = await sharp(data, { limitInputPixels: 1800 * 1800 }).webp({ quality: 80 }).toBuffer()
    .catch(() => { throw new Problem(400, 'No se pudo convertir la foto JPG. Selecciona otra imagen.'); });
  if (converted.length > 1048576) throw new Problem(400, 'Selecciona una foto más pequeña.');
  return converted;
}

async function uploadPhotos(profile: Profile, photos: string[], noveltyId?: string) {
  if (!photos.length) return [] as string[];
  const storage = await privateStorage(photoBucket);
  const paths: string[] = [];
  try {
    for (const photo of photos) {
      const path = `${noveltyId ?? profile.id}/${randomUUID()}.webp`;
      const { error } = await storage.upload(path, await maintenancePhoto(photo), { contentType: 'image/webp', cacheControl: '3600', upsert: false });
      if (error) throw new Problem(503, 'No se pudo guardar una fotografía. Inténtalo nuevamente.');
      paths.push(path);
    }
    return paths;
  } catch (error) {
    if (paths.length) await storage.remove(paths).catch(() => undefined);
    throw error;
  }
}

async function removePhotos(paths: string[]) {
  if (paths.length && supabaseAdmin) await supabaseAdmin.storage.from(photoBucket).remove(paths);
}

async function signedPhoto(path: string): Promise<string|null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin.storage.from(photoBucket).createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

maintenance.use(requireSession({ roles: ['administrador', 'mantenimiento'], forbidden: 'Este módulo es exclusivo de administración y mantenimiento.' }));

async function withProfile<T>(profile: Profile, work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    const current = await db.query('select id from public.usuarios where id=$1 and auth_user_id=$2 and activo for update', [profile.id, profile.authId]);
    if (!current.rowCount) throw new Problem(403, 'Tu cuenta ya no puede realizar esta acción.');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { db.release(); }
}

function requireRole(profile: Profile, role: Profile['rol']) {
  if (profile.rol !== role) throw new Problem(403, role === 'administrador'
    ? 'Solo administración puede asignar o verificar trabajos.'
    : 'Solo el personal de mantenimiento puede registrar avances.');
}

async function addHistory(db: PoolClient, noveltyId: string, actorId: string, previous: string | null, next: string, notes: string) {
  await db.query(`insert into public.historial_novedades(novedad_id,responsable_id,estado_anterior,estado_nuevo,observaciones)
    values($1,$2,$3::public.estado_novedad,$4::public.estado_novedad,$5)`, [noveltyId, actorId, previous, next, notes]);
}

const taskSelect = `select n.id::text as novedad_id, n.estado::text as estado, n.descripcion, n.ubicacion,
    n.reportada_en, n.apartamento_id::text, cat.nombre as categoria, pr.nombre as prioridad,
    ap.codigo as apartamento, coalesce(t.nombre,t.codigo) as torre, reporter.nombre as reportada_por,
    i.id::text as intervencion_id, i.iniciada_en, i.cerrada_en, i.resumen_consultable,
    am.id::text as asignacion_id, am.asignada_en, am.programada_en, am.finalizada_en,
    coalesce((select json_agg(json_build_object(
      'id',h.id::text,'fecha',h.registrado_en,'autor',actor.nombre,
      'anterior',h.estado_anterior,'estado',h.estado_nuevo,'observaciones',h.observaciones
    ) order by h.registrado_en desc,h.id desc)
      from public.historial_novedades h join public.usuarios actor on actor.id=h.responsable_id
      where h.novedad_id=n.id),'[]'::json) as historial,
    technician.id::text as tecnico_id, technician.nombre as tecnico,
    coalesce((select json_agg(json_build_object('id',b.id::text,'tipo',b.tipo,'descripcion',b.descripcion,'materiales',b.materiales,'registrada_en',b.registrada_en,'tecnico',tech.nombre,
      'fotos',coalesce((select json_agg(e.clave_archivo order by e.cargada_en,e.id) from public.evidencias_mantenimiento e where e.bitacora_id=b.id),'[]'::json)) order by b.registrada_en,b.id)
      from public.bitacora_mantenimiento b join public.usuarios tech on tech.id=b.tecnico_id where b.asignacion_id=am.id),'[]'::json) as bitacora,
    coalesce((select json_agg(e.clave_archivo order by e.cargada_en,e.id) from public.evidencias_novedades e where e.novedad_id=n.id),'[]'::json) as fotos_reporte
  from public.novedades n
  join public.usuarios reporter on reporter.id=n.reportada_por
  join public.categorias_novedad cat on cat.id=n.categoria_id
  left join public.prioridades_novedad pr on pr.id=n.prioridad_id
  left join public.apartamentos ap on ap.id=n.apartamento_id
  left join public.torres t on t.id=ap.torre_id
  left join public.intervenciones i on i.novedad_id=n.id
  left join public.asignaciones_mantenimiento am on am.intervencion_id=i.id
  left join public.usuarios technician on technician.id=am.tecnico_id`;

maintenance.get('/tasks', async (_req, res) => {
  const profile = res.locals.profile as Profile;
  const { rows } = await database.query(`${taskSelect}
    where ($2::text='administrador' or am.tecnico_id=$1)
    order by case n.estado when 'pendiente_verificacion' then 0 when 'reportada' then 1 when 'asignada' then 2 when 'en_proceso' then 3 when 'cerrada' then 4 else 5 end,
      coalesce(am.programada_en,n.reportada_en) asc,n.id desc`, [profile.id, profile.rol]);
  const hydrated = await Promise.all(rows.map(async row => ({
    ...row,
    fotos_reporte: await Promise.all((row.fotos_reporte as string[]).map(async path => ({ path, url: await signedPhoto(path) }))),
    bitacora: await Promise.all((row.bitacora as Array<Record<string, unknown>>).map(async log => ({
      ...log,
      fotos: await Promise.all(((log.fotos as string[]) ?? []).map(async path => ({ path, url: await signedPhoto(path) }))),
    }))),
  })));
  res.json(hydrated);
});

maintenance.get('/lookups', async (_req, res) => {
  const profile = res.locals.profile as Profile;
  await database.query("insert into public.categorias_novedad(nombre) values('Mantenimiento general') on conflict(nombre) do nothing");
  const [categories, technicians, apartments] = await Promise.all([
    database.query('select id::text,nombre from public.categorias_novedad where activa order by nombre'),
    profile.rol === 'administrador'
      ? database.query("select id::text,nombre,correo from public.usuarios where activo and rol='mantenimiento' order by lower(nombre)")
      : Promise.resolve({ rows: [] }),
    database.query(`select ap.id::text,t.id::text as torre_id,ap.codigo,coalesce(t.nombre,t.codigo) as torre,ap.piso
      from public.apartamentos ap join public.torres t on t.id=ap.torre_id order by lower(coalesce(t.nombre,t.codigo)),ap.codigo`),
  ]);
  res.json({ categorias: categories.rows, tecnicos: technicians.rows, apartamentos: apartments.rows });
});

maintenance.post('/tasks', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'administrador');
  const input = taskInput.parse(req.body);
  const photos = await uploadPhotos(profile, input.fotos);
  try {
  const id = await withProfile(profile, async db => {
    const technician = await db.query("select id from public.usuarios where id=$1 and activo and rol='mantenimiento'", [input.tecnicoId]);
    if (!technician.rowCount) throw new Problem(404, 'Selecciona una cuenta activa de mantenimiento.');
    const category = await db.query('select id from public.categorias_novedad where id=$1 and activa', [input.categoriaId]);
    if (!category.rowCount) throw new Problem(404, 'La categoría seleccionada ya no está disponible.');
    if (input.apartamentoId && !(await db.query('select 1 from public.apartamentos where id=$1', [input.apartamentoId])).rowCount)
      throw new Problem(404, 'El apartamento seleccionado no existe.');
    const novelty = await db.query(`insert into public.novedades(reportada_por,apartamento_id,categoria_id,descripcion,ubicacion,requiere_mantenimiento,estado)
      values($1,$2,$3,$4,$5,true,'asignada') returning id::text`,
    [profile.id,input.apartamentoId,input.categoriaId,input.descripcion,input.ubicacion]);
    const noveltyId = novelty.rows[0].id as string;
    for (const path of photos) await db.query('insert into public.evidencias_novedades(novedad_id,cargada_por,clave_archivo) values($1,$2,$3)', [noveltyId,profile.id,path]);
    const intervention = await db.query(`insert into public.intervenciones(novedad_id,apartamento_id,creada_por)
      values($1,$2,$3) returning id::text`, [noveltyId,input.apartamentoId,profile.id]);
    await db.query(`insert into public.asignaciones_mantenimiento(intervencion_id,tecnico_id,asignada_por,programada_en)
      values($1,$2,$3,$4)`, [intervention.rows[0].id,input.tecnicoId,profile.id,input.programadaEn]);
    await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id) values($1,'mantenimiento_asignado',$2,$3)",
      [input.tecnicoId,`Tienes un nuevo trabajo de mantenimiento en ${input.ubicacion}.`,noveltyId]);
    await addHistory(db,noveltyId,profile.id,null,'asignada',`Tarea creada y asignada al personal de mantenimiento ${input.ubicacion}.`);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'novedades',$2,'crear_asignacion_mantenimiento',$3)`, [profile.id,noveltyId,{tecnicoId:input.tecnicoId,apartamentoId:input.apartamentoId}]);
    return noveltyId;
  });
  res.status(201).json({ id });
  } catch (error) { await removePhotos(photos).catch(() => undefined); throw error; }
});

maintenance.post('/reports', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'mantenimiento');
  const input = reportInput.parse(req.body);
  const photos = await uploadPhotos(profile, input.fotos);
  try {
    const id = await withProfile(profile, async db => {
      const category = await db.query('select id from public.categorias_novedad where id=$1 and activa', [input.categoriaId]);
      if (!category.rowCount) throw new Problem(404, 'La categoría seleccionada ya no está disponible.');
      if (input.apartamentoId && !(await db.query('select 1 from public.apartamentos where id=$1', [input.apartamentoId])).rowCount)
        throw new Problem(404, 'El apartamento seleccionado no existe.');
      const novelty = await db.query(`insert into public.novedades(reportada_por,apartamento_id,categoria_id,descripcion,ubicacion,requiere_mantenimiento,estado)
        values($1,$2,$3,$4,$5,true,'reportada') returning id::text`, [profile.id,input.apartamentoId,input.categoriaId,input.descripcion,input.ubicacion]);
      const noveltyId = novelty.rows[0].id as string;
      for (const path of photos) await db.query('insert into public.evidencias_novedades(novedad_id,cargada_por,clave_archivo) values($1,$2,$3)', [noveltyId,profile.id,path]);
      await addHistory(db,noveltyId,profile.id,null,'reportada','Novedad de mantenimiento reportada por el personal operativo.');
      await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id)
        select id,'novedad_reportada',$1,$2 from public.usuarios where activo and rol='administrador'`,
        [`${profile.nombre} reportó una novedad de mantenimiento en ${input.ubicacion}.`,noveltyId]);
      await db.query("insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values($1,'novedades',$2,'reportar_mantenimiento',$3)", [profile.id,noveltyId,{ubicacion:input.ubicacion,fotografias:photos.length}]);
      return noveltyId;
    });
    res.status(201).json({ id });
  } catch (error) { await removePhotos(photos).catch(() => undefined); throw error; }
});

maintenance.post('/tasks/:id/assign', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'administrador');
  const noveltyId = idSchema.parse(req.params.id);
  const input = z.object({ tecnicoId: idSchema, programadaEn: z.string().datetime().nullable() }).parse(req.body);
  const assignmentId = await withProfile(profile, async db => {
    const novelty = await db.query("select id::text,estado::text,apartamento_id::text from public.novedades where id=$1 and requiere_mantenimiento for update", [noveltyId]);
    if (!novelty.rowCount) throw new Problem(404, 'No se encontró el reporte de mantenimiento.');
    if (novelty.rows[0].estado !== 'reportada') throw new Problem(409, 'El reporte ya fue asignado o atendido.');
    const technician = await db.query("select id from public.usuarios where id=$1 and activo and rol='mantenimiento'", [input.tecnicoId]);
    if (!technician.rowCount) throw new Problem(404, 'Selecciona una cuenta activa de mantenimiento.');
    const intervention = await db.query('insert into public.intervenciones(novedad_id,apartamento_id,creada_por) values($1,$2,$3) returning id::text', [noveltyId,novelty.rows[0].apartamento_id,profile.id]);
    const assignment = await db.query('insert into public.asignaciones_mantenimiento(intervencion_id,tecnico_id,asignada_por,programada_en) values($1,$2,$3,$4) returning id::text', [intervention.rows[0].id,input.tecnicoId,profile.id,input.programadaEn]);
    await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id) values($1,'mantenimiento_asignado',$2,$3)",
      [input.tecnicoId,'La administración te asignó un trabajo de mantenimiento.',noveltyId]);
    await db.query("update public.novedades set estado='asignada' where id=$1", [noveltyId]);
    await addHistory(db,noveltyId,profile.id,'reportada','asignada','Reporte revisado y asignado a personal de mantenimiento.');
    await db.query("insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values($1,'novedades',$2,'asignar_reporte_mantenimiento',$3)", [profile.id,noveltyId,{tecnicoId:input.tecnicoId}]);
    return assignment.rows[0].id as string;
  });
  res.status(201).json({ id: assignmentId });
});

maintenance.post('/assignments/:id/log', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'mantenimiento');
  const assignmentId = idSchema.parse(req.params.id);
  const input = logInput.parse(req.body);
  const photos = await uploadPhotos(profile, input.fotos);
  try {
  const row = await withProfile(profile, async db => {
    const assignment = await db.query(`select am.id::text,n.id::text as novedad_id,n.estado::text as estado,i.iniciada_en
      from public.asignaciones_mantenimiento am join public.intervenciones i on i.id=am.intervencion_id
      join public.novedades n on n.id=i.novedad_id
      where am.id=$1 and am.tecnico_id=$2 for update of am,i,n`, [assignmentId,profile.id]);
    if (!assignment.rowCount) throw new Problem(404, 'No se encontró una tarea asignada a tu cuenta.');
    const task = assignment.rows[0];
    if (task.estado === 'pendiente_verificacion' || task.estado === 'cerrada') throw new Problem(409, 'La tarea ya fue enviada a revisión o cerrada.');
    const log = await db.query(`insert into public.bitacora_mantenimiento(asignacion_id,tecnico_id,tipo,descripcion,materiales)
      values($1,$2,$3,$4,$5) returning id::text,registrada_en`, [assignmentId,profile.id,input.tipo,input.descripcion,input.materiales]);
    for (const path of photos) await db.query("insert into public.evidencias_mantenimiento(bitacora_id,clave_archivo,etapa) values($1,$2,'durante')", [log.rows[0].id,path]);
    if (!task.iniciada_en) {
      await db.query('update public.intervenciones set iniciada_en=now() where novedad_id=$1', [task.novedad_id]);
      await db.query("update public.novedades set estado='en_proceso' where id=$1", [task.novedad_id]);
      await addHistory(db,task.novedad_id,profile.id,task.estado,'en_proceso','El técnico inició el trabajo.');
    }
    return log.rows[0];
  });
  res.status(201).json(row);
  } catch (error) { await removePhotos(photos).catch(() => undefined); throw error; }
});

maintenance.post('/assignments/:id/submit', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'mantenimiento');
  const assignmentId = idSchema.parse(req.params.id);
  const input = z.object({ resumen: z.string().trim().min(5).max(1600) }).parse(req.body);
  await withProfile(profile, async db => {
    const task = await db.query(`select am.id::text,n.id::text as novedad_id,n.estado::text as estado,i.id::text as intervencion_id
      from public.asignaciones_mantenimiento am join public.intervenciones i on i.id=am.intervencion_id
      join public.novedades n on n.id=i.novedad_id where am.id=$1 and am.tecnico_id=$2 for update of am,i,n`, [assignmentId,profile.id]);
    if (!task.rowCount) throw new Problem(404, 'No se encontró una tarea asignada a tu cuenta.');
    if (task.rows[0].estado === 'pendiente_verificacion' || task.rows[0].estado === 'cerrada') throw new Problem(409, 'La tarea ya se encuentra en revisión o cerrada.');
    const logs = await db.query('select 1 from public.bitacora_mantenimiento where asignacion_id=$1 limit 1', [assignmentId]);
    if (!logs.rowCount) throw new Problem(409, 'Registra al menos una actividad antes de enviarla a revisión.');
    await db.query('update public.asignaciones_mantenimiento set finalizada_en=now(),motivo=$2 where id=$1', [assignmentId,input.resumen]);
    await db.query("update public.novedades set estado='pendiente_verificacion' where id=$1", [task.rows[0].novedad_id]);
    await addHistory(db,task.rows[0].novedad_id,profile.id,task.rows[0].estado,'pendiente_verificacion',input.resumen);
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id)
      select id,'mantenimiento_revision',$1,$2 from public.usuarios where activo and rol='administrador'`,
      [`${profile.nombre} envió un trabajo de mantenimiento para verificar.`,task.rows[0].novedad_id]);
  });
  res.json({ enviado: true });
});

maintenance.post('/assignments/:id/review', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'administrador');
  const assignmentId = idSchema.parse(req.params.id);
  const input = reviewInput.parse(req.body);
  await withProfile(profile, async db => {
    const result = await db.query(`select am.id::text,am.finalizada_en,n.id::text as novedad_id,n.estado::text as estado,i.id::text as intervencion_id
      from public.asignaciones_mantenimiento am join public.intervenciones i on i.id=am.intervencion_id
      join public.novedades n on n.id=i.novedad_id where am.id=$1 for update of am,i,n`, [assignmentId]);
    if (!result.rowCount) throw new Problem(404, 'No se encontró la tarea para revisar.');
    const task = result.rows[0];
    if (task.estado !== 'pendiente_verificacion' || !task.finalizada_en) throw new Problem(409, 'El trabajo no está pendiente de verificación.');
    if (input.decision === 'aprobar') {
      await db.query(`update public.intervenciones set verificada_por=$2,cerrada_en=now(),resumen_consultable=$3 where id=$1`,
        [task.intervencion_id,profile.id,input.observaciones]);
      await db.query("update public.novedades set estado='cerrada' where id=$1", [task.novedad_id]);
      await addHistory(db,task.novedad_id,profile.id,task.estado,'cerrada',input.observaciones);
    } else {
      await db.query('update public.asignaciones_mantenimiento set finalizada_en=null,motivo=$2 where id=$1', [assignmentId,input.observaciones]);
      await db.query("update public.novedades set estado='en_proceso' where id=$1", [task.novedad_id]);
      await addHistory(db,task.novedad_id,profile.id,task.estado,'en_proceso',`Devuelto para ajustes: ${input.observaciones}`);
    }
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id)
      select tecnico_id,$2,$3,$4 from public.asignaciones_mantenimiento where id=$1`,
      [assignmentId,input.decision==='aprobar'?'novedad_cerrada':'mantenimiento_devuelto',
       input.decision==='aprobar'?'La administración aprobó y cerró tu trabajo de mantenimiento.':`Tu trabajo necesita ajustes: ${input.observaciones}`,task.novedad_id]);
    if(input.decision==='aprobar')await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id)
      select n.reportada_por,'novedad_cerrada','La administración cerró el mantenimiento de tu reporte.',n.id
      from public.novedades n where n.id=$1 and n.reportada_por<>$2`,[task.novedad_id,profile.id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'asignaciones_mantenimiento',$2,$3,$4)`, [profile.id,assignmentId,input.decision === 'aprobar' ? 'verificar_trabajo' : 'devolver_trabajo', {observaciones:input.observaciones}]);
  });
  res.json({ decision: input.decision });
});

// CU-026: administración cierra un reporte que no requiere intervención técnica.
maintenance.post('/tasks/:id/close', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'administrador');
  const noveltyId = idSchema.parse(req.params.id);
  const { observaciones } = z.object({ observaciones: z.string().trim().min(5).max(1200) }).parse(req.body);
  await withProfile(profile, async db => {
    const novelty = await db.query('select estado::text,reportada_por::text from public.novedades where id=$1 for update', [noveltyId]);
    if (!novelty.rowCount) throw new Problem(404, 'No se encontró el reporte.');
    if (novelty.rows[0].estado !== 'reportada') throw new Problem(409, 'Solo se cierran sin mantenimiento los reportes que aún no se han asignado.');
    await db.query("update public.novedades set estado='cerrada' where id=$1", [noveltyId]);
    await addHistory(db, noveltyId, profile.id, 'reportada', 'cerrada', `Cerrado sin mantenimiento: ${observaciones}`);
    await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id) values($1,'novedad_cerrada',$2,$3)",
      [novelty.rows[0].reportada_por, `Tu reporte se cerró sin intervención técnica: ${observaciones}`, noveltyId]);
    await db.query("insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values($1,'novedades',$2,'cerrar_sin_mantenimiento',$3)", [profile.id, noveltyId, { observaciones }]);
  });
  res.json({ id: noveltyId, estado: 'cerrada' });
});

// CU-048: reasignar técnico o reprogramar sin crear una segunda asignación activa.
// El técnico solo cambia si aún no registró avances (la bitácora queda ligada a quien la escribió).
maintenance.put('/tasks/:id/assignment', async (req, res) => {
  const profile = res.locals.profile as Profile;
  requireRole(profile, 'administrador');
  const noveltyId = idSchema.parse(req.params.id);
  const input = z.object({ tecnicoId: idSchema, programadaEn: z.string().datetime().nullable(), motivo: z.string().trim().min(5).max(800) }).parse(req.body);
  await withProfile(profile, async db => {
    const current = await db.query(`select am.id::text,am.tecnico_id::text,n.estado::text,
        exists(select 1 from public.bitacora_mantenimiento b where b.asignacion_id=am.id) as con_avances
      from public.novedades n join public.intervenciones i on i.novedad_id=n.id
      join public.asignaciones_mantenimiento am on am.intervencion_id=i.id
      where n.id=$1 for update of am, n`, [noveltyId]);
    const assignment = current.rows[0];
    if (!assignment) throw new Problem(404, 'El reporte no tiene una asignación vigente.');
    if (!['asignada', 'en_proceso', 'pendiente'].includes(assignment.estado)) throw new Problem(409, 'Solo se reasignan trabajos por iniciar o en ejecución.');
    const changesTechnician = assignment.tecnico_id !== input.tecnicoId;
    if (changesTechnician && assignment.con_avances) throw new Problem(409, 'El técnico ya registró avances: solo se puede reprogramar la fecha.');
    if (changesTechnician) {
      const technician = await db.query("select id from public.usuarios where id=$1 and activo and rol='mantenimiento'", [input.tecnicoId]);
      if (!technician.rowCount) throw new Problem(404, 'Selecciona una cuenta activa de mantenimiento.');
    }
    await db.query('update public.asignaciones_mantenimiento set tecnico_id=$2,programada_en=$3,motivo=$4 where id=$1',
      [assignment.id, input.tecnicoId, input.programadaEn, input.motivo]);
    await addHistory(db, noveltyId, profile.id, assignment.estado, assignment.estado,
      `${changesTechnician ? 'Trabajo reasignado' : 'Trabajo reprogramado'}: ${input.motivo}`);
    const recipients = changesTechnician ? [input.tecnicoId, assignment.tecnico_id] : [input.tecnicoId];
    for (const recipient of recipients) {
      const message = recipient === assignment.tecnico_id && changesTechnician
        ? `Un trabajo que tenías asignado pasó a otro técnico: ${input.motivo}`
        : changesTechnician ? 'Se te asignó un trabajo de mantenimiento.' : `Se reprogramó un trabajo asignado: ${input.motivo}`;
      await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje,novedad_id) values($1,'mantenimiento_reasignado',$2,$3)", [recipient, message, noveltyId]);
    }
    await db.query("insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values($1,'novedades',$2,$3,$4)",
      [profile.id, noveltyId, changesTechnician ? 'reasignar_mantenimiento' : 'reprogramar_mantenimiento', { tecnicoAnterior: assignment.tecnico_id, tecnicoId: input.tecnicoId, programadaEn: input.programadaEn, motivo: input.motivo }]);
  });
  res.json({ id: noveltyId });
});

maintenance.use(moduleErrors({ module: 'mantenimiento', validation: 'Revisa los datos del mantenimiento.', fallback: [500, 'No se pudo completar la operación de mantenimiento.'] }));
