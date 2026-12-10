import { Router } from 'express';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { moduleErrors, Problem, requireSession } from '../http.js';
import { database } from '../config/database.js';

const roles = z.enum(['administrador', 'residente', 'mantenimiento', 'portero']);
const requestInput = z.object({
  nombreVisitante: z.string().trim().min(2).max(120),
  identificacion: z.string().trim().min(3).max(40),
  apartamentoId: z.string().regex(/^[1-9]\d{0,17}$/),
});
const idParam = z.string().regex(/^[1-9]\d{0,17}$/);
const phoneDecisionInput = z.object({
  residenteId: idParam,
  decision: z.enum(['autorizada', 'denegada']),
  motivo: z.string().trim().max(500).optional().default(''),
}).superRefine((value, ctx) => {
  if (value.decision === 'denegada' && value.motivo.length < 2) ctx.addIssue({ code: 'custom', path: ['motivo'], message: 'Escribe el motivo que dio el residente.' });
});
interface ActiveProfile { id: string; authId: string; nombre: string; rol: z.infer<typeof roles>; }
export const visits = Router();

visits.use(requireSession({}));

function requirePorter(profile: ActiveProfile) {
  if (profile.rol !== 'portero') throw new Problem(403, 'Solo portería puede registrar solicitudes de visita.');
}

visits.get('/destinations', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requirePorter(profile);
  const { rows } = await database.query(`
    select ap.id::text as id,t.id::text as torre_id,coalesce(nullif(t.nombre,''),t.codigo) as torre,
      ap.codigo as apartamento,string_agg(distinct u.nombre, ', ' order by u.nombre) as residentes
    from public.apartamentos ap join public.torres t on t.id=ap.torre_id
    join public.ocupaciones o on o.apartamento_id=ap.id and o.vigencia @> current_date
    join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
    group by ap.id,t.id,t.nombre,t.codigo,ap.codigo
    order by lower(coalesce(nullif(t.nombre,''),t.codigo)),ap.codigo`);
  res.json(rows);
});

visits.get('/requests', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requirePorter(profile);
  const { rows } = await database.query(`
    select v.id::text,v.visitante_nombre,v.identificacion,v.estado,v.solicitada_en,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,
      v.decision::text as decision,v.ingreso_en,v.salida_en
    from public.visitas v join public.apartamentos ap on ap.id=v.apartamento_id
    join public.torres t on t.id=ap.torre_id
    where v.registrada_por=$1 order by v.solicitada_en desc limit 40`, [profile.id]);
  res.json(rows);
});

visits.get('/history', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  // CU-018: portería y administración consultan el historial de accesos.
  if (profile.rol !== 'portero' && profile.rol !== 'administrador') throw new Problem(403, 'Solo portería y administración consultan el historial de visitas.');
  const { rows } = await database.query(`
    select v.id::text,v.visitante_nombre,v.identificacion,v.estado,v.solicitada_en,v.decision::text as decision,
      d.motivo as motivo_decision,d.decidida_en,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,
      creator.nombre as registrada_por,decider.nombre as decidida_por,
      entry_user.nombre as ingreso_registrado_por,exit_user.nombre as salida_registrada_por,
      v.ingreso_en,v.salida_en
    from public.visitas v
    join public.apartamentos ap on ap.id=v.apartamento_id
    join public.torres t on t.id=ap.torre_id
    join public.usuarios creator on creator.id=v.registrada_por
    left join public.decisiones_visita d on d.id=v.decision_id
    left join public.usuarios decider on decider.id=d.registrada_por
    left join public.usuarios entry_user on entry_user.id=v.ingreso_por
    left join public.usuarios exit_user on exit_user.id=v.salida_por
    order by v.solicitada_en desc limit 300`);
  res.json(rows);
});

visits.post('/requests', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requirePorter(profile);
  const input = requestInput.parse(req.body);
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    const active = await db.query('select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol=\'portero\' for update', [profile.id,profile.authId]);
    if (!active.rowCount) throw new Problem(403, 'Tu cuenta no puede registrar visitas.');
    const residents = await db.query(`select u.id,u.nombre,
        coalesce(nullif(t.nombre,''),t.codigo) || ' · apartamento ' || ap.codigo as destino
      from public.apartamentos ap join public.ocupaciones o on o.apartamento_id=ap.id and o.vigencia @> current_date
      join public.torres t on t.id=ap.torre_id
      join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
      where ap.id=$1 order by u.id`, [input.apartamentoId]);
    if (!residents.rowCount) throw new Problem(400, 'El apartamento no tiene un inquilino activo registrado.');
    const inserted = await db.query(`insert into public.visitas(apartamento_id,visitante_nombre,identificacion,requiere_autorizacion,registrada_por,estado)
      values($1,$2,$3,true,$4,'pendiente_autorizacion') returning id::text,solicitada_en,estado`,
      [input.apartamentoId,input.nombreVisitante,input.identificacion,profile.id]);
    const visit = inserted.rows[0];
    for (const resident of residents.rows) {
      await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,visita_id)
        values($1,'solicitud_visita',$2,$3)`, [resident.id,`Portería solicita autorizar la visita de ${input.nombreVisitante} (ID ${input.identificacion}) a ${residents.rows[0].destino}.`,visit.id]);
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'visitas',$2,'solicitar_autorizacion',$3)`,
      [profile.id,visit.id,{ apartamentoId:input.apartamentoId, identificacion:input.identificacion, residentesNotificados:residents.rowCount }]);
    await db.query('COMMIT');
    res.status(201).json({ ...visit, residentesNotificados:residents.rowCount });
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally { db.release(); }
});

/** Ejecuta `work` en una transacción tras confirmar que el portero sigue activo. */
async function asActivePorter<T>(profile: ActiveProfile, work: (db: PoolClient) => Promise<T>): Promise<T> {
  requirePorter(profile);
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    const active = await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='portero' for update", [profile.id, profile.authId]);
    if (!active.rowCount) throw new Problem(403, 'Tu cuenta no puede gestionar visitas.');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally { db.release(); }
}

async function lockVisit(db: PoolClient, id: string) {
  const { rows } = await db.query(`select id::text,apartamento_id::text,requiere_autorizacion,decision::text as decision,
      ingreso_en,salida_en from public.visitas where id=$1 for update`, [id]);
  if (!rows.length) throw new Problem(404, 'No se encontró la visita.');
  return rows[0] as { id: string; apartamento_id: string; requiere_autorizacion: boolean; decision: string | null; ingreso_en: Date | null; salida_en: Date | null };
}

// CU-016: residentes del apartamento a quienes portería puede llamar.
visits.get('/requests/:id/residents', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requirePorter(profile);
  const id = idParam.parse(req.params.id);
  const { rows } = await database.query(`select u.id::text,u.nombre,u.telefono
    from public.visitas v join public.ocupaciones o on o.apartamento_id=v.apartamento_id and o.vigencia @> current_date
    join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
    where v.id=$1 order by u.nombre`, [id]);
  res.json(rows);
});

// CU-016: portería registra la decisión que el residente dio por teléfono.
visits.put('/requests/:id/phone-decision', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const id = idParam.parse(req.params.id);
  const input = phoneDecisionInput.parse(req.body);
  const result = await asActivePorter(profile, async db => {
    const visit = await lockVisit(db, id);
    if (visit.decision) throw new Problem(409, 'La visita ya tiene una decisión registrada.');
    const resident = await db.query(`select u.id,u.nombre from public.ocupaciones o
      join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
      where o.apartamento_id=$1 and o.ocupante_id=$2 and o.vigencia @> current_date`, [visit.apartamento_id, input.residenteId]);
    if (!resident.rowCount) throw new Problem(400, 'La persona seleccionada no reside en ese apartamento.');
    const consultation = await db.query(`insert into public.consultas_visita(visita_id,residente_id,portero_id,canal)
      values($1,$2,$3,'llamada') returning id::text`, [visit.id, input.residenteId, profile.id]);
    const decision = await db.query(`insert into public.decisiones_visita(visita_id,consulta_id,residente_id,canal,decision,registrada_por,motivo)
      values($1,$2,$3,'llamada',$4,$5,nullif($6,'')) returning id::text,decidida_en`,
      [visit.id, consultation.rows[0].id, input.residenteId, input.decision, profile.id, input.motivo]);
    await db.query('update public.visitas set decision_id=$2,decision=$3::public.decision_visita,estado=$3::text where id=$1', [visit.id, decision.rows[0].id, input.decision]);
    // La solicitud en la app del residente ya no necesita respuesta.
    await db.query('update public.notificaciones set leida_en=now() where visita_id=$1 and leida_en is null', [visit.id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'visitas',$2,'registrar_decision_llamada',$3)`, [profile.id, visit.id, { decision: input.decision, residenteId: input.residenteId }]);
    return { id: visit.id, decision: input.decision, decidida_en: decision.rows[0].decidida_en, residente: resident.rows[0].nombre };
  });
  res.json(result);
});

// CU-017: ingreso del visitante, solo con autorización vigente.
visits.post('/requests/:id/entry', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const id = idParam.parse(req.params.id);
  const result = await asActivePorter(profile, async db => {
    const visit = await lockVisit(db, id);
    if (visit.ingreso_en) throw new Problem(409, 'El ingreso de esta visita ya fue registrado.');
    if (visit.decision === 'denegada') throw new Problem(409, 'La visita fue denegada: no se puede registrar el ingreso.');
    if (visit.requiere_autorizacion && visit.decision !== 'autorizada') throw new Problem(409, 'La visita aún no está autorizada por el residente.');
    const { rows } = await db.query(`update public.visitas set ingreso_en=now(),ingreso_por=$2,estado='en_curso'
      where id=$1 returning id::text,estado,ingreso_en`, [visit.id, profile.id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'visitas',$2,'registrar_ingreso','{}'::jsonb)`, [profile.id, visit.id]);
    return rows[0];
  });
  res.json(result);
});

// CU-017: salida del visitante.
visits.post('/requests/:id/exit', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  const id = idParam.parse(req.params.id);
  const result = await asActivePorter(profile, async db => {
    const visit = await lockVisit(db, id);
    if (!visit.ingreso_en) throw new Problem(409, 'Primero registra el ingreso del visitante.');
    if (visit.salida_en) throw new Problem(409, 'La salida de esta visita ya fue registrada.');
    const { rows } = await db.query(`update public.visitas set salida_en=now(),salida_por=$2,estado='finalizada'
      where id=$1 returning id::text,estado,salida_en`, [visit.id, profile.id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'visitas',$2,'registrar_salida','{}'::jsonb)`, [profile.id, visit.id]);
    return rows[0];
  });
  res.json(result);
});

visits.use(moduleErrors({ module: 'visitas', validation: 'Revisa el nombre, número de identificación y apartamento.', fallback: [500, 'No se pudo completar la operación de visitas.'] }));
