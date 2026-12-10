import { database } from '../src/config/database.js';

/**
 * Torre T-PRUEBAS, apartamento 101 y el residente de prueba como inquilino vigente.
 * Idempotente: se puede llamar desde varias pruebas.
 */
export async function apartamentoConResidente(): Promise<{ apartamentoId: string; residenteId: string; adminId: string }> {
  const ids = await database.query(`select
      (select id::text from public.usuarios where correo='residente@gatherly.test') as residente,
      (select id::text from public.usuarios where correo='administrador@gatherly.test') as admin`);
  const { residente, admin } = ids.rows[0];
  const torre = await database.query(`insert into public.torres(codigo,nombre) values('T-PRUEBAS','Torre de pruebas')
    on conflict (codigo) do update set nombre=excluded.nombre returning id`);
  let apto = await database.query('select id::text from public.apartamentos where torre_id=$1 and codigo=$2', [torre.rows[0].id, '101']);
  if (!apto.rowCount) apto = await database.query('insert into public.apartamentos(torre_id,codigo,piso) values($1,$2,1) returning id::text', [torre.rows[0].id, '101']);
  const apartamentoId = apto.rows[0].id;
  await database.query(`insert into public.ocupaciones(apartamento_id,ocupante_id,tipo,vigencia,registrada_por)
    select $1,$2,'inquilino',daterange(current_date,null),$3
    where not exists (select 1 from public.ocupaciones where apartamento_id=$1 and vigencia @> current_date)`, [apartamentoId, residente, admin]);
  return { apartamentoId, residenteId: residente, adminId: admin };
}

/** Reporte de mantenimiento creado directamente en la base (sin fotos en Storage). */
export async function novedadReportada(descripcion: string): Promise<string> {
  await database.query("insert into public.categorias_novedad(nombre) values('Mantenimiento general') on conflict(nombre) do nothing");
  const { rows } = await database.query(`insert into public.novedades(reportada_por,categoria_id,descripcion,ubicacion,requiere_mantenimiento,estado)
    select u.id,(select id from public.categorias_novedad where nombre='Mantenimiento general'),$1,'Zona común de pruebas',true,'reportada'
    from public.usuarios u where u.correo='residente@gatherly.test' returning id::text`, [descripcion]);
  return rows[0].id;
}

/** Segunda cuenta de mantenimiento, sin acceso a Auth, solo para reasignaciones. */
export async function segundoTecnico(): Promise<string> {
  const { rows } = await database.query(`insert into public.usuarios(nombre,correo,contrasena_hash,rol,activo)
    values('Técnico de pruebas','tecnico2@gatherly.test','sin-acceso','mantenimiento',true)
    on conflict (lower(correo)) do update set activo=true returning id::text`);
  return rows[0].id;
}

export async function idDe(correo: string): Promise<string> {
  const { rows } = await database.query('select id::text from public.usuarios where correo=$1', [correo]);
  return rows[0].id;
}

/** Apartamento 202 de T-PRUEBAS ocupado por el residente desde hace 30 días (se rehace en cada llamada). */
export async function ocupacionAntigua(): Promise<{ apartamentoId: string; residenteId: string }> {
  const { residenteId, adminId } = await apartamentoConResidente();
  const torre = await database.query("select id from public.torres where codigo='T-PRUEBAS'");
  let apto = await database.query("select id::text from public.apartamentos where torre_id=$1 and codigo='202'", [torre.rows[0].id]);
  if (!apto.rowCount) apto = await database.query("insert into public.apartamentos(torre_id,codigo,piso) values($1,'202',2) returning id::text", [torre.rows[0].id]);
  const apartamentoId = apto.rows[0].id;
  await database.query('delete from public.ocupaciones where apartamento_id=$1', [apartamentoId]);
  await database.query(`insert into public.ocupaciones(apartamento_id,ocupante_id,tipo,vigencia,registrada_por)
    values($1,$2,'inquilino',daterange(current_date - 30,null),$3)`, [apartamentoId, residenteId, adminId]);
  // Datos que exige la vinculación de residentes.
  await database.query("update public.usuarios set tipo_identificacion='cc',numero_identificacion='100200300',telefono='3001234567' where id=$1 and numero_identificacion is null", [residenteId]);
  return { apartamentoId, residenteId };
}
