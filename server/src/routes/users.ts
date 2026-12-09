import { Router, type ErrorRequestHandler } from 'express';
import { createClient } from '@supabase/supabase-js';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { database } from '../config/database.js';
import { env } from '../config/env.js';
import { supabase } from '../config/supabase.js';

const roles = z.enum(['administrador', 'residente', 'mantenimiento', 'portero']);
const identificationTypes = z.enum(['cc', 'ce', 'pasaporte', 'otro']);
const accountFields = { nombre: z.string().trim().min(1).max(150), rol: roles, activo: z.boolean() };
const fields = z.object({ ...accountFields,
  tipo_identificacion: identificationTypes,
  numero_identificacion: z.string().trim().min(1).max(50),
  telefono: z.string().trim().regex(/^[0-9+() .-]{7,25}$/),
});
const creation = fields.extend({
  correo: z.email().trim().toLowerCase().max(254),
  password: z.string().min(8).max(72),
}).strict();
const importBatch = z.array(z.object({ ...accountFields,
  tipo_identificacion: identificationTypes.nullable().optional(),
  numero_identificacion: z.string().trim().min(1).max(50).nullable().optional(),
  telefono: z.string().trim().regex(/^[0-9+() .-]{7,25}$/).nullable().optional(),
  correo: z.email().trim().toLowerCase().max(254), password: z.string().min(8).max(72), fila: z.number().int().positive(),
}).strict()).min(1).max(100);
const edition = z.object({ ...accountFields,
  tipo_identificacion: identificationTypes.nullable(),
  numero_identificacion: z.string().trim().min(1).max(50).nullable(),
  telefono: z.string().trim().regex(/^[0-9+() .-]{7,25}$/).nullable(),
  version: z.string().regex(/^\d+$/),
}).strict();
const columns = 'id::text, nombre, correo, tipo_identificacion, numero_identificacion, telefono, rol, activo, xmin::text as version';
const authAdmin = env.SUPABASE_SECRET_KEY ? createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth.admin : null;

class Problem extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export const users = Router();

users.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new Problem(401, 'Inicia sesión para continuar.');
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Problem(401, 'La sesión no es válida.');
  if (data.user.app_metadata.rol !== 'administrador') throw new Problem(403, 'Solo el administrador puede gestionar usuarios.');
  res.locals.authId = data.user.id;
  next();
});

async function withAdmin<T>(authId: string, write: boolean, work: (db: PoolClient, actor: string) => Promise<T>) {
  const db = await database.connect();
  try {
    await db.query('BEGIN');
    // Serialize account changes, including concurrent attempts to remove the last admin.
    if (write) await db.query('select pg_advisory_xact_lock(174502, 1)');
    const check = await db.query("select id from public.usuarios where auth_user_id=$1 and activo and rol='administrador'", [authId]);
    if (!check.rowCount) throw new Problem(403, 'Se requiere una cuenta administrativa activa.');
    const result = await work(db, check.rows[0].id);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally { db.release(); }
}

users.get('/', async (_req, res) => {
  const rows = await withAdmin(res.locals.authId, false, async db =>
    (await db.query(`select ${columns} from public.usuarios order by lower(nombre), id`)).rows);
  res.json(rows);
});

async function audit(db: PoolClient, actor: string, id: string, action: string, detail: object) {
  await db.query("insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle) values ($1,'usuarios',$2,$3,$4)", [actor, id, action, detail]);
}

type Fields = Pick<z.infer<typeof fields>, 'nombre' | 'rol' | 'activo'>;

// Apply the business profile, sign-in status and Auth metadata in one PostgreSQL transaction.
async function syncIdentity(db: PoolClient, uuid: string, fields: Fields, revoke: boolean) {
  const result = await db.query(`update auth.users set
    raw_app_meta_data = coalesce(raw_app_meta_data,'{}') || jsonb_build_object('rol',$2::text),
    raw_user_meta_data = coalesce(raw_user_meta_data,'{}') || jsonb_build_object('nombre',$3::text),
    banned_until = case when $4::boolean then null else now() + interval '100 years' end,
    updated_at = now() where id=$1`, [uuid, fields.rol, fields.nombre, fields.activo]);
  if (!result.rowCount) throw new Problem(409, 'La cuenta no está vinculada a Supabase Auth.');
  if (revoke) await db.query('delete from auth.sessions where user_id=$1', [uuid]);
}

users.post('/', async (req, res) => {
  const row = await withAdmin(res.locals.authId, true, async (db, actor) => {
    const input = creation.parse(req.body);
    if (!authAdmin) throw new Problem(503, 'Falta configurar el servicio de cuentas.');
    if ((await db.query('select 1 from public.usuarios where lower(correo)=$1', [input.correo])).rowCount)
      throw new Problem(409, 'El correo ya está registrado.');
    // Provision disabled and without a role until the profile and audit record are ready.
    const { data, error } = await authAdmin.createUser({
      email: input.correo, password: input.password, email_confirm: true, ban_duration: '876000h',
    });
    if (error || !data.user) {
      if (error?.code === 'email_exists' || error?.code === 'user_already_exists')
        throw new Problem(409, 'El correo ya está registrado.');
      throw new Problem(400, 'No se pudo crear la cuenta. Revisa el correo y la contraseña.');
    }
    try {
      const { rows } = await db.query(`insert into public.usuarios (auth_user_id,nombre,correo,tipo_identificacion,numero_identificacion,telefono,rol,activo)
        values ($1,$2,$3,$4,$5,$6,$7,$8) returning ${columns}`,
        [data.user.id,input.nombre,input.correo,input.tipo_identificacion,input.numero_identificacion,input.telefono,input.rol,input.activo]);
      await syncIdentity(db, data.user.id, input, false);
      await audit(db, actor, rows[0].id, 'crear', { rol: input.rol, activo: input.activo });
      return rows[0];
    } catch (failure) {
      // Release SQL locks before GoTrue cleans up the unlinked identity.
      await db.query('ROLLBACK');
      const cleanup = await authAdmin.deleteUser(data.user.id);
      if (cleanup.error) throw new Problem(503, 'Registro incompleto. Revisa la cuenta deshabilitada en Supabase Auth.');
      throw failure;
    }
  });
  res.status(201).json(row);
});

users.post('/import', async (req, res) => {
  const inputs = importBatch.parse(req.body);
  const result = await withAdmin(res.locals.authId, true, async (db, actor) => {
    if (!authAdmin) throw new Problem(503, 'Falta configurar el servicio de cuentas.');

    const counts = new Map<string, number>();
    for (const input of inputs) counts.set(input.correo, (counts.get(input.correo) ?? 0) + 1);
    const repeated = new Set([...counts].filter(([, count]) => count > 1).map(([email]) => email));
    const emails = [...new Set(inputs.map(input => input.correo))];
    const existing = await db.query('select lower(correo) as correo from public.usuarios where lower(correo)=any($1::text[])', [emails]);
    const existingEmails = new Set(existing.rows.map(row => row.correo as string));
    const rejected: { fila: number; correo: string; motivo: string }[] = [];
    let created = 0;

    for (const [index, input] of inputs.entries()) {
      if (repeated.has(input.correo)) {
        rejected.push({ fila: input.fila, correo: input.correo, motivo: 'El correo está repetido en el archivo.' });
        continue;
      }
      if (existingEmails.has(input.correo)) {
        rejected.push({ fila: input.fila, correo: input.correo, motivo: 'El correo ya está registrado en Gatherly.' });
        continue;
      }

      const { data, error } = await authAdmin.createUser({
        email: input.correo, password: input.password, email_confirm: true, ban_duration: '876000h',
      });
      if (error || !data.user) {
        const duplicate = error?.code === 'email_exists' || error?.code === 'user_already_exists';
        rejected.push({ fila: input.fila, correo: input.correo,
          motivo: duplicate ? 'El correo ya existe en Supabase Auth.' : 'Supabase Auth no pudo crear la cuenta.' });
        continue;
      }

      const savepoint = `import_user_${index}`;
      await db.query(`SAVEPOINT ${savepoint}`);
      try {
        const { rows } = await db.query(`insert into public.usuarios (auth_user_id,nombre,correo,tipo_identificacion,numero_identificacion,telefono,rol,activo)
          values ($1,$2,$3,$4,$5,$6,$7,$8) returning ${columns}`,
          [data.user.id, input.nombre, input.correo, input.tipo_identificacion ?? null, input.numero_identificacion ?? null,
            input.telefono ?? null, input.rol, input.activo]);
        await syncIdentity(db, data.user.id, input, false);
        await audit(db, actor, rows[0].id, 'importar', { fila: input.fila, rol: input.rol, activo: input.activo });
        await db.query(`RELEASE SAVEPOINT ${savepoint}`);
        existingEmails.add(input.correo);
        created++;
      } catch {
        await db.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        const cleanup = await authAdmin.deleteUser(data.user.id);
        if (cleanup.error) throw new Problem(503, 'No se pudo completar la importación. Una cuenta quedó pendiente de revisión en Supabase Auth.');
        rejected.push({ fila: input.fila, correo: input.correo, motivo: 'No se pudo guardar el perfil en Gatherly.' });
      }
    }
    return { created, rejected: rejected.sort((a, b) => a.fila - b.fila) };
  });
  res.json(result);
});

users.patch('/:id', async (req, res) => {
  const row = await withAdmin(res.locals.authId, true, async (db, actor) => {
    const input = edition.parse(req.body);
    const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
    const current = (await db.query(`select ${columns}, auth_user_id from public.usuarios where id=$1 for update`, [id])).rows[0];
    if (!current) throw new Problem(404, 'No se encontró la cuenta.');
    if (current.version !== input.version) throw new Problem(409, 'La cuenta cambió. Actualiza la lista y vuelve a editarla.');
    if (!current.auth_user_id) throw new Problem(409, 'Primero vincula este perfil a Supabase Auth.');
    if (current.activo && current.rol === 'administrador' && (!input.activo || input.rol !== 'administrador')) {
      const others = await db.query("select 1 from public.usuarios where id<>$1 and activo and rol='administrador' and auth_user_id is not null limit 1", [id]);
      if (!others.rowCount) throw new Problem(409, 'Debe quedar al menos un administrador activo.');
    }
    if (current.rol === 'residente' && input.rol !== 'residente') {
      const links = await db.query(`select 1 from public.ocupaciones where ocupante_id=$1 and vigencia @> current_date
        union all select 1 from public.titularidades where propietario_id=$1 and vigencia @> current_date limit 1`, [id]);
      if (links.rowCount) throw new Problem(409, 'El usuario tiene vínculos residenciales vigentes.');
    }
    const { rows } = await db.query(`update public.usuarios set nombre=$2,tipo_identificacion=$3,numero_identificacion=$4,telefono=$5,rol=$6,activo=$7 where id=$1 returning ${columns}`,
      [id, input.nombre, input.tipo_identificacion, input.numero_identificacion, input.telefono, input.rol, input.activo]);
    await syncIdentity(db, current.auth_user_id, input, !input.activo || current.rol !== input.rol);
    if (!input.activo) await db.query('update public.sesiones set revocada_en=now() where usuario_id=$1 and revocada_en is null', [id]);
    await audit(db, actor, id, 'modificar', {
      antes: { nombre: current.nombre, rol: current.rol, activo: current.activo },
      despues: { nombre: input.nombre, rol: input.rol, activo: input.activo },
    });
    return rows[0];
  });
  res.json(row);
});

const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Problem) res.status(err.status).json({ message: err.message });
  else if (err instanceof z.ZodError) {
    const labels: Record<string, string> = {
      nombre: 'nombre completo', tipo_identificacion: 'tipo de identificación',
      numero_identificacion: 'número de identificación', telefono: 'número de contacto',
      correo: 'correo electrónico', password: 'contraseña inicial', rol: 'rol', activo: 'estado de la cuenta', version: 'versión del usuario',
    };
    const invalidFields = [...new Set(err.issues.map(issue => labels[String(issue.path[0] ?? '')]).filter(Boolean))];
    const message = invalidFields.length
      ? `Revisa estos campos: ${invalidFields.join(', ')}.`
      : 'Revisa los campos del formulario.';
    res.status(400).json({ message });
  }
  else if (err?.code === '23505' && err?.constraint === 'usuarios_identificacion_unica') res.status(409).json({ message: 'Ya existe una cuenta con ese tipo y número de identificación.' });
  else if (err?.code === '23505') res.status(409).json({ message: 'El correo ya está registrado.' });
  else res.status(503).json({ message: 'No se pudo completar la operación. Inténtalo de nuevo.' });
};
users.use(errors);
