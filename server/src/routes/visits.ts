import { Router } from 'express';
import { z } from 'zod';
import { database } from '../config/database.js';
import { supabase } from '../config/supabase.js';

const roles = z.enum(['administrador', 'residente', 'mantenimiento', 'portero']);
const requestInput = z.object({
  nombreVisitante: z.string().trim().min(2).max(120),
  identificacion: z.string().trim().min(3).max(40),
  apartamentoId: z.string().regex(/^[1-9]\d{0,17}$/),
});
interface ActiveProfile { id: string; authId: string; nombre: string; rol: z.infer<typeof roles>; }
class Problem extends Error { constructor(readonly status: number, message: string) { super(message); } }
export const visits = Router();

visits.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new Problem(401, 'Inicia sesión para continuar.');
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Problem(401, 'La sesión no es válida.');
  const result = await database.query('select id::text,nombre,rol from public.usuarios where auth_user_id=$1 and activo', [data.user.id]);
  if (!result.rowCount) throw new Problem(403, 'Tu cuenta está inactiva o no tiene perfil Gatherly.');
  res.locals.profile = { ...result.rows[0], authId: data.user.id } as ActiveProfile;
  next();
});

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
  requirePorter(profile);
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

visits.use((error: unknown, _req: unknown, res: import('express').Response, _next: unknown) => {
  if (error instanceof z.ZodError) return res.status(400).json({ message:'Revisa el nombre, número de identificación y apartamento.' });
  if (error instanceof Problem) return res.status(error.status).json({ message:error.message });
  console.error('Error en módulo de visitas:', error);
  return res.status(500).json({ message:'No se pudo completar la operación de visitas.' });
});
