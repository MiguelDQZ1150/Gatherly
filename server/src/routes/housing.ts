import {Router} from 'express';
import {z} from 'zod';
import { moduleErrors, Problem, requireSession } from '../http.js';
import type {PoolClient} from 'pg';
import {database} from '../config/database.js';

const relation=z.enum(['inquilino','propietario']);
const inputSchema=z.object({residenteId:z.string().regex(/^[1-9]\d{0,17}$/),relacion:relation});
interface AdminProfile{id:string;authId:string;}
export const housing=Router();

housing.use(requireSession({ roles: ['administrador'], forbidden: 'Solo el administrador puede vincular residentes a apartamentos.' }));

housing.get('/residents',async(_req,res)=>{
  const {rows}=await database.query(`select id::text,nombre,tipo_identificacion,numero_identificacion,telefono,correo,
    (tipo_identificacion is not null and numero_identificacion is not null and telefono is not null) as perfil_completo
    from public.usuarios where activo and rol='residente' order by lower(nombre),id`);
  res.json(rows);
});

housing.get('/associations',async(req,res)=>{
  const towerId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.query.towerId);
  if(!towerId.success)throw new Problem(400,'Selecciona una torre válida.');
  const {rows}=await database.query(`select o.apartamento_id::text, o.ocupante_id::text as residente_id, u.nombre, u.tipo_identificacion, u.numero_identificacion, u.telefono, u.correo,
      o.tipo::text as relacion
    from public.ocupaciones o join public.usuarios u on u.id=o.ocupante_id
    join public.apartamentos ap on ap.id=o.apartamento_id
    where ap.torre_id=$1 and o.vigencia @> current_date and u.activo
    order by ap.codigo`,[towerId.data]);
  res.json(rows);
});

housing.post('/apartments/:apartmentId/resident',async(req,res)=>{
  const admin=res.locals.profile as AdminProfile;
  const apartmentId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.apartmentId);
  if(!apartmentId.success)throw new Problem(400,'El apartamento seleccionado no es válido.');
  const input=inputSchema.parse(req.body);const db=await database.connect();
  try{
    await db.query('BEGIN');
    const active=await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='administrador' for update",[admin.id,admin.authId]);
    if(!active.rowCount)throw new Problem(403,'Tu cuenta ya no tiene permisos de administrador.');
    const apartment=await db.query('select id from public.apartamentos where id=$1',[apartmentId.data]);
    if(!apartment.rowCount)throw new Problem(404,'No se encontró el apartamento.');
    const resident=await db.query("select id,nombre,tipo_identificacion,numero_identificacion,telefono,correo from public.usuarios where id=$1 and activo and rol='residente'",[input.residenteId]);
    if(!resident.rowCount)throw new Problem(404,'No se encontró un residente activo con esa cuenta.');
    if(!resident.rows[0].tipo_identificacion||!resident.rows[0].numero_identificacion||!resident.rows[0].telefono)
      throw new Problem(422,'Completa el tipo y número de identificación y el teléfono del residente en Administración → Usuarios antes de vincularlo.');
    const current=await db.query(`select o.ocupante_id::text as residente_id,u.nombre,u.correo,o.tipo::text as relacion
      from public.ocupaciones o join public.usuarios u on u.id=o.ocupante_id
      where o.apartamento_id=$1 and o.vigencia @> current_date for update of o`,[apartmentId.data]);
    if(current.rowCount){
      const existing=current.rows[0];
      if(existing.residente_id===input.residenteId&&existing.relacion===input.relacion){await db.query('COMMIT');return res.json({residente_id:existing.residente_id,nombre:existing.nombre,correo:existing.correo,tipo_identificacion:resident.rows[0].tipo_identificacion,numero_identificacion:resident.rows[0].numero_identificacion,telefono:resident.rows[0].telefono,relacion:existing.relacion,existente:true});}
      throw new Problem(409,'Este apartamento ya tiene una persona vinculada. Primero debe finalizarse la ocupación vigente.');
    }
    const range="daterange(current_date,NULL,'[)')";
    const {rows}=await db.query(`insert into public.ocupaciones(apartamento_id,ocupante_id,tipo,vigencia,registrada_por)
      values($1,$2,$3::public.tipo_ocupacion,${range},$4) returning id::text`,[apartmentId.data,input.residenteId,input.relacion,admin.id]);
    if(input.relacion==='propietario'){
      const title=await db.query(`select propietario_id::text from public.titularidades where apartamento_id=$1 and vigencia @> current_date for update`,[apartmentId.data]);
      if(title.rowCount&&title.rows[0].propietario_id!==input.residenteId)throw new Problem(409,'El apartamento ya tiene otra titularidad vigente registrada.');
      if(!title.rowCount)await db.query(`insert into public.titularidades(apartamento_id,propietario_id,vigencia,registrada_por)
        values($1,$2,${range},$3)`,[apartmentId.data,input.residenteId,admin.id]);
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'ocupaciones',$2,'vincular_residente',$3)`,[admin.id,rows[0].id,{apartamentoId:apartmentId.data,residenteId:input.residenteId,relacion:input.relacion}]);
    await db.query('COMMIT');
    res.status(201).json({residente_id:input.residenteId,nombre:resident.rows[0].nombre,correo:resident.rows[0].correo,tipo_identificacion:resident.rows[0].tipo_identificacion,numero_identificacion:resident.rows[0].numero_identificacion,telefono:resident.rows[0].telefono,relacion:input.relacion});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

const endInput=z.object({motivo:z.string().trim().min(3).max(500),finalizarTitularidad:z.boolean().default(false)});
const apartmentParam=z.string().regex(/^[1-9]\d{0,17}$/);

// CU-013: finaliza la ocupación vigente y conserva el historial.
// Una ocupación registrada hoy se trata como corrección y se elimina (un rango de un día vacío no es válido).
housing.post('/apartments/:apartmentId/end-occupancy',async(req,res)=>{
  const admin=res.locals.profile as AdminProfile;
  const apartmentId=apartmentParam.parse(req.params.apartmentId);
  const input=endInput.parse(req.body);
  const db=await database.connect();
  try{
    await db.query('BEGIN');
    const current=await db.query(`select o.id::text,o.ocupante_id::text,o.tipo::text,lower(o.vigencia)>=current_date as empezo_hoy
      from public.ocupaciones o where o.apartamento_id=$1 and o.vigencia @> current_date for update`,[apartmentId]);
    if(!current.rowCount)throw new Problem(404,'El apartamento no tiene una ocupación vigente.');
    const occupancy=current.rows[0];
    if(occupancy.empezo_hoy)await db.query('delete from public.ocupaciones where id=$1',[occupancy.id]);
    else await db.query(`update public.ocupaciones set vigencia=daterange(lower(vigencia),current_date,'[)'),finalizada_por=$2,motivo_fin=$3 where id=$1`,[occupancy.id,admin.id,input.motivo]);
    if(input.finalizarTitularidad){
      const title=await db.query(`select id::text,lower(vigencia)>=current_date as empezo_hoy from public.titularidades
        where apartamento_id=$1 and vigencia @> current_date for update`,[apartmentId]);
      if(title.rowCount){
        if(title.rows[0].empezo_hoy)await db.query('delete from public.titularidades where id=$1',[title.rows[0].id]);
        else await db.query(`update public.titularidades set vigencia=daterange(lower(vigencia),current_date,'[)'),motivo_fin=$2 where id=$1`,[title.rows[0].id,input.motivo]);
      }
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'ocupaciones',$2,$3,$4)`,[admin.id,occupancy.id,occupancy.empezo_hoy?'corregir_ocupacion':'finalizar_ocupacion',
      {apartamentoId:apartmentId,ocupanteId:occupancy.ocupante_id,motivo:input.motivo,finalizarTitularidad:input.finalizarTitularidad}]);
    await db.query('COMMIT');
    res.json({apartamento_id:apartmentId,eliminada:occupancy.empezo_hoy});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

// CU-046: ocupantes y propietarios anteriores y vigentes de un apartamento.
housing.get('/apartments/:apartmentId/history',async(req,res)=>{
  const apartmentId=apartmentParam.parse(req.params.apartmentId);
  const {rows}=await database.query(`
    select 'ocupacion' as registro,o.tipo::text as relacion,u.nombre,lower(o.vigencia) as desde,upper(o.vigencia) as hasta,
      o.vigencia @> current_date as vigente,o.motivo_fin,reg.nombre as registrada_por,fin.nombre as finalizada_por
    from public.ocupaciones o join public.usuarios u on u.id=o.ocupante_id
    join public.usuarios reg on reg.id=o.registrada_por left join public.usuarios fin on fin.id=o.finalizada_por
    where o.apartamento_id=$1
    union all
    select 'titularidad','propietario',u.nombre,lower(t.vigencia),upper(t.vigencia),t.vigencia @> current_date,t.motivo_fin,reg.nombre,null
    from public.titularidades t join public.usuarios u on u.id=t.propietario_id join public.usuarios reg on reg.id=t.registrada_por
    where t.apartamento_id=$1
    order by desde desc,registro`,[apartmentId]);
  res.json(rows);
});

housing.use(moduleErrors({ module: 'viviendas', validation: 'Revisa el residente y el tipo de vinculación.', fallback: [500, 'No se pudo vincular el residente al apartamento.'], translate: e => e.code === '23P01' ? [409, 'Ya existe una ocupación vigente para ese apartamento.'] : e.code === '23503' ? [409, 'Esta ocupación ya tiene registros asociados; finalízala a partir de mañana.'] : undefined }));
