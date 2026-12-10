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
