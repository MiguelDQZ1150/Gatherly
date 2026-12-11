import { Router } from 'express';
import { z } from 'zod';
import { moduleErrors, Problem, requireSession } from '../http.js';
import type { PoolClient } from 'pg';
import { database } from '../config/database.js';

const roles = z.enum(['administrador', 'residente', 'mantenimiento', 'portero']);
const spaceInput = z.object({
  nombre: z.string().trim().min(2).max(120),
  capacidad: z.number().int().positive().nullable(),
  reglas: z.string().trim().max(2000).nullable(),
});
const spaceUpdate = spaceInput.extend({ activo: z.boolean() });
const reservationInput = z.object({
  espacioId: z.string().regex(/^[1-9]\d{0,17}$/),
  apartamentoId: z.string().regex(/^[1-9]\d{0,17}$/),
  iniciaEn: z.string().datetime({ offset: true }),
  terminaEn: z.string().datetime({ offset: true }),
  asistentes: z.number().int().positive().nullable(),
});
const communityReservationInput = z.object({
  espacioId: z.string().regex(/^[1-9]\d{0,17}$/),
  iniciaEn: z.string().datetime({ offset: true }),
  terminaEn: z.string().datetime({ offset: true }),
  asistentes: z.number().int().positive().nullable(),
  motivo: z.string().trim().min(2).max(180),
});
const decisionInput = z.object({
  decision: z.enum(['aprobada', 'rechazada']),
  motivo: z.string().trim().max(1000).nullable().optional(),
});
const cancelInput = z.object({ motivo: z.string().trim().min(2).max(500) });
const availabilityInput = z.object({
  espacioId: z.string().regex(/^[1-9]\d{0,17}$/),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

interface ActiveProfile { id: string; authId: string; nombre: string; rol: z.infer<typeof roles>; }
export const reservations = Router();

reservations.use(requireSession({}));

async function write<T>(profile: ActiveProfile, work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    const active = await db.query('select id from public.usuarios where id=$1 and auth_user_id=$2 and activo for update', [profile.id, profile.authId]);
    if (!active.rowCount) throw new Problem(403, 'Tu cuenta no puede realizar esta acción.');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally { db.release(); }
}

function requireAdmin(profile: ActiveProfile) {
  if (profile.rol !== 'administrador') throw new Problem(403, 'Solo el administrador puede gestionar los espacios y decidir reservas.');
}
function requireResident(profile: ActiveProfile) {
  if (profile.rol !== 'residente') throw new Problem(403, 'Solo los residentes pueden solicitar reservas.');
}

reservations.get('/spaces', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  if (profile.rol !== 'administrador') requireResident(profile);
  const result = await database.query(`select id::text,nombre,activo,capacidad,reglas from public.espacios_comunes
    where $1::boolean or activo order by activo desc,lower(nombre),id`, [profile.rol === 'administrador']);
  res.json(result.rows);
});

reservations.post('/spaces', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const input = spaceInput.parse(req.body);
  const row = await write(profile, async db => {
    const { rows } = await db.query(`insert into public.espacios_comunes(nombre,capacidad,reglas,permite_pendientes_coincidentes)
      values ($1,$2,$3,false) returning id::text,nombre,activo,capacidad,reglas`, [input.nombre,input.capacidad,input.reglas]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'espacios_comunes',$2,'crear',$3)`, [profile.id,rows[0].id,{ capacidad: input.capacidad }]);
    return rows[0];
  });
  res.status(201).json(row);
});

reservations.patch('/spaces/:id', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const input = spaceUpdate.parse(req.body);
  const row = await write(profile, async db => {
    const { rows } = await db.query(`update public.espacios_comunes set nombre=$2,capacidad=$3,reglas=$4,activo=$5
      where id=$1 returning id::text,nombre,activo,capacidad,reglas`, [id,input.nombre,input.capacidad,input.reglas,input.activo]);
    if (!rows.length) throw new Problem(404, 'No se encontró el espacio común.');
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'espacios_comunes',$2,'editar',$3)`, [profile.id,id,{ activo: input.activo }]);
    return rows[0];
  });
  res.json(row);
});

reservations.get('/apartments', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireResident(profile);
  const { rows } = await database.query(`select distinct ap.id::text,
      coalesce(nullif(t.nombre,''),t.codigo) || ' · ' || ap.codigo as etiqueta
    from public.apartamentos ap join public.torres t on t.id=ap.torre_id
    where exists(select 1 from public.ocupaciones o where o.apartamento_id=ap.id and o.ocupante_id=$1 and o.vigencia @> current_date)
      or exists(select 1 from public.titularidades ti where ti.apartamento_id=ap.id and ti.propietario_id=$1 and ti.vigencia @> current_date)
    order by etiqueta`, [profile.id]);
  res.json(rows);
});

reservations.get('/availability', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  if (profile.rol !== 'administrador') requireResident(profile);
  const input = availabilityInput.parse(req.query);
  const parsedDate = new Date(`${input.fecha}T00:00:00.000Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== input.fecha) {
    throw new Problem(400, 'Selecciona una fecha válida.');
  }
  const space = await database.query(`select id::text,nombre,capacidad,permite_pendientes_coincidentes
    from public.espacios_comunes where id=$1 and activo`, [input.espacioId]);
  if (!space.rowCount) throw new Problem(404, 'Ese espacio ya no está disponible para reservas.');
  const { rows } = await database.query(`select lower(horario) as inicia_en,upper(horario) as termina_en,estado
    from public.reservas where espacio_id=$1 and estado in ('solicitada','aprobada')
      and lower(horario) < (($2::date + 1)::timestamp at time zone 'America/Bogota')
      and upper(horario) > ($2::date::timestamp at time zone 'America/Bogota')
    order by lower(horario)`, [input.espacioId,input.fecha]);
  res.json({
    espacio: space.rows[0],
    fecha: input.fecha,
    permite_pendientes_coincidentes: space.rows[0].permite_pendientes_coincidentes,
    ocupaciones: rows,
  });
});

reservations.get('/requests', async (_req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  if (profile.rol !== 'administrador') requireResident(profile);
  const admin = profile.rol === 'administrador';
  const { rows } = await database.query(`select r.id::text,r.espacio_id::text,r.apartamento_id::text,r.alcance,r.motivo_reserva,
      s.nombre as espacio,case when ap.id is null then null else coalesce(nullif(t.nombre,''),t.codigo) || ' · ' || ap.codigo end as apartamento,
      u.nombre as solicitante,r.solicitante_id=$1::bigint as propia,
      lower(r.horario)::text as inicia_en,upper(r.horario)::text as termina_en,r.asistentes,
      r.solicitada_en,r.estado,r.decision,r.motivo_decision,r.motivo_cancelacion,r.cancelada_en
    from public.reservas r join public.espacios_comunes s on s.id=r.espacio_id
    left join public.apartamentos ap on ap.id=r.apartamento_id left join public.torres t on t.id=ap.torre_id
    join public.usuarios u on u.id=r.solicitante_id
    where $2::boolean or r.solicitante_id=$1 or r.alcance='comunidad'
    order by (r.estado='solicitada') desc,r.solicitada_en desc,r.id desc limit 250`, [profile.id,admin]);
  res.json(rows);
});

reservations.post('/requests', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireResident(profile);
  const input = reservationInput.parse(req.body);
  const start = new Date(input.iniciaEn);
  const end = new Date(input.terminaEn);
  if (start.getTime() <= Date.now()) throw new Problem(400, 'La fecha y hora de inicio deben ser futuras.');
  if (end.getTime() <= start.getTime()) throw new Problem(400, 'La hora de finalización debe ser posterior al inicio.');
  const row = await write(profile, async db => {
    const apartment = await db.query(`select 1 from public.apartamentos ap where ap.id=$1 and (
      exists(select 1 from public.ocupaciones o where o.apartamento_id=ap.id and o.ocupante_id=$2 and o.vigencia @> current_date)
      or exists(select 1 from public.titularidades ti where ti.apartamento_id=ap.id and ti.propietario_id=$2 and ti.vigencia @> current_date)
    )`, [input.apartamentoId,profile.id]);
    if (!apartment.rowCount) throw new Problem(403, 'Solo puedes reservar con un apartamento asociado a tu cuenta.');
    const space = await db.query('select capacidad,permite_pendientes_coincidentes from public.espacios_comunes where id=$1 and activo for update', [input.espacioId]);
    if (!space.rowCount) throw new Problem(404, 'Ese espacio ya no está disponible para reservas.');
    if (space.rows[0].capacidad && input.asistentes && input.asistentes > space.rows[0].capacidad) {
      throw new Problem(400, `La capacidad máxima de este espacio es ${space.rows[0].capacidad} personas.`);
    }
    const overlap = await db.query(`select exists(select 1 from public.reservas where espacio_id=$1
      and estado='aprobada' and horario && tstzrange($2::timestamptz,$3::timestamptz,'[)')) as ocupada`, [input.espacioId,input.iniciaEn,input.terminaEn]);
    if (overlap.rows[0].ocupada) throw new Problem(409, 'Ese horario ya tiene una reserva aprobada. Escoge otra hora.');
    if (!space.rows[0].permite_pendientes_coincidentes) {
      const pending = await db.query(`select exists(select 1 from public.reservas where espacio_id=$1
        and estado='solicitada' and horario && tstzrange($2::timestamptz,$3::timestamptz,'[)')) as ocupada`, [input.espacioId,input.iniciaEn,input.terminaEn]);
      if (pending.rows[0].ocupada) throw new Problem(409, 'Ya hay otra solicitud para ese horario. Escoge una hora diferente.');
    }
    const { rows } = await db.query(`insert into public.reservas(espacio_id,apartamento_id,solicitante_id,horario,asistentes)
      values ($1,$2,$3,tstzrange($4::timestamptz,$5::timestamptz,'[)'),$6)
      returning id::text,solicitada_en,estado`, [input.espacioId,input.apartamentoId,profile.id,input.iniciaEn,input.terminaEn,input.asistentes]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'reservas',$2,'solicitar',$3)`, [profile.id,rows[0].id,{ espacioId:input.espacioId, apartamentoId:input.apartamentoId }]);
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,reserva_id)
      select id,'reserva_solicitada',$1,$2 from public.usuarios where rol='administrador' and activo`,
      [`Nueva solicitud de reserva para ${profile.nombre}.`,rows[0].id]);
    return rows[0];
  });
  res.status(201).json(row);
});

reservations.post('/community-bookings', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const input = communityReservationInput.parse(req.body);
  const start = new Date(input.iniciaEn);
  const end = new Date(input.terminaEn);
  if (start.getTime() <= Date.now()) throw new Problem(400, 'La fecha y hora de inicio deben ser futuras.');
  if (end.getTime() <= start.getTime()) throw new Problem(400, 'La hora de finalización debe ser posterior al inicio.');
  const row = await write(profile, async db => {
    const space = await db.query('select capacidad,permite_pendientes_coincidentes from public.espacios_comunes where id=$1 and activo for update', [input.espacioId]);
    if (!space.rowCount) throw new Problem(404, 'Ese espacio ya no está disponible para reservas.');
    if (space.rows[0].capacidad && input.asistentes && input.asistentes > space.rows[0].capacidad) {
      throw new Problem(400, `La capacidad máxima de este espacio es ${space.rows[0].capacidad} personas.`);
    }
    const overlap = await db.query(`select exists(select 1 from public.reservas where espacio_id=$1
      and estado='aprobada' and horario && tstzrange($2::timestamptz,$3::timestamptz,'[)')) as ocupada`, [input.espacioId,input.iniciaEn,input.terminaEn]);
    if (overlap.rows[0].ocupada) throw new Problem(409, 'Ese horario ya tiene una reserva aprobada. Escoge otra hora.');
    const pending = await db.query(`select exists(select 1 from public.reservas where espacio_id=$1
      and estado='solicitada' and horario && tstzrange($2::timestamptz,$3::timestamptz,'[)')) as ocupada`, [input.espacioId,input.iniciaEn,input.terminaEn]);
    if (pending.rows[0].ocupada) throw new Problem(409, 'Ya hay otra solicitud pendiente en ese horario. Escoge una hora diferente.');
    const { rows } = await db.query(`insert into public.reservas(espacio_id,apartamento_id,solicitante_id,horario,asistentes,
        alcance,motivo_reserva,estado,decision,decidida_por,decidida_en)
      values ($1,null,$2,tstzrange($3::timestamptz,$4::timestamptz,'[)'),$5,'comunidad',$6,
        'aprobada','aprobada',$2,now())
      returning id::text,solicitada_en,estado,alcance,motivo_reserva`,
      [input.espacioId,profile.id,input.iniciaEn,input.terminaEn,input.asistentes,input.motivo]);
    const id = rows[0].id as string;
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'reservas',$2,'crear_reserva_comunitaria',$3)`, [profile.id,id,{ espacioId:input.espacioId, motivo:input.motivo }]);
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,reserva_id)
      select id,'reserva_comunitaria',$2,$1 from public.usuarios where rol='residente' and activo`,
      [id,`La administración programó una actividad comunitaria: ${input.motivo}.`]);
    return rows[0];
  });
  res.status(201).json(row);
});

reservations.put('/requests/:id/decision', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requireAdmin(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const input = decisionInput.parse(req.body);
  const motivo = input.motivo?.trim() || null;
  if (input.decision === 'rechazada' && !motivo) throw new Problem(400, 'Escribe el motivo del rechazo.');
  const row = await write(profile, async db => {
    const current = await db.query(`update public.reservas r set estado=$2::public.estado_reserva,decision=$3::public.decision_reserva,
      decidida_por=$4,decidida_en=now(),motivo_decision=$5 where r.id=$1 and r.estado='solicitada'
      and exists(select 1 from public.espacios_comunes s where s.id=r.espacio_id and s.activo)
      returning r.id::text,r.solicitante_id::text`, [id,input.decision,input.decision,profile.id,motivo]);
    if (!current.rowCount) throw new Problem(409, 'La solicitud ya fue atendida, no existe o su espacio está desactivado.');
    const message = input.decision === 'aprobada' ? 'Tu solicitud de reserva fue aprobada.' : `Tu solicitud de reserva fue rechazada: ${motivo}`;
    await db.query('insert into public.notificaciones(destinatario_id,tipo,mensaje,reserva_id) values ($1,$2,$3,$4)',
      [current.rows[0].solicitante_id,`reserva_${input.decision}`,message,id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'reservas',$2,$3,$4)`, [profile.id,id,input.decision,{ motivo }]);
    return { id, estado: input.decision, decision: input.decision, motivo_decision: motivo };
  });
  res.json(row);
});

// CU-039: cancelar una reserva solicitada o aprobada antes de que empiece.
// El residente cancela las suyas; el administrador, cualquiera.
reservations.put('/requests/:id/cancel', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  if (profile.rol !== 'administrador') requireResident(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const { motivo } = cancelInput.parse(req.body);
  const row = await write(profile, async db => {
    const current = await db.query(`select solicitante_id::text,estado::text,lower(horario) <= now() as empezo
      from public.reservas where id=$1 for update`, [id]);
    const reservation = current.rows[0];
    if (!reservation || (profile.rol !== 'administrador' && reservation.solicitante_id !== profile.id)) throw new Problem(404, 'No se encontró la reserva.');
    if (!['solicitada', 'aprobada'].includes(reservation.estado)) throw new Problem(409, 'Solo se pueden cancelar reservas solicitadas o aprobadas.');
    if (reservation.empezo) throw new Problem(409, 'La reserva ya empezó: no se puede cancelar.');
    await db.query(`update public.reservas set estado='cancelada',cancelada_por=$2,cancelada_en=now(),motivo_cancelacion=$3 where id=$1`, [id, profile.id, motivo]);
    if (reservation.solicitante_id !== profile.id) {
      await db.query('insert into public.notificaciones(destinatario_id,tipo,mensaje,reserva_id) values ($1,$2,$3,$4)',
        [reservation.solicitante_id, 'reserva_cancelada', `La administración canceló tu reserva: ${motivo}`, id]);
    } else if(profile.rol==='residente') {
      await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,reserva_id)
        select id,'reserva_cancelada',$1,$2 from public.usuarios where activo and rol='administrador'`,
        [`${profile.nombre} canceló su reserva: ${motivo}`,id]);
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values ($1,'reservas',$2,'cancelar',$3)`, [profile.id, id, { motivo, estadoAnterior: reservation.estado }]);
    return { id, estado: 'cancelada', motivo_cancelacion: motivo };
  });
  res.json(row);
});

reservations.use(moduleErrors({ module: 'reservas', validation: 'Revisa los datos ingresados.', fallback: [503, 'No se pudo completar la operación. Inténtalo nuevamente.'], translate: e => e.code === '23P01' ? [409, 'Ese horario se acaba de aprobar para otra solicitud. Recarga la lista y escoge otro horario.'] : e.code === '23505' ? [409, 'Ya existe un espacio con ese nombre.'] : undefined }));
