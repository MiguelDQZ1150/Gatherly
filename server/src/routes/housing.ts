import {Router} from 'express';
import {z} from 'zod';
import type {PoolClient} from 'pg';
import {database} from '../config/database.js';
import {supabase} from '../config/supabase.js';

const relation=z.enum(['inquilino','propietario']);
const inputSchema=z.object({residenteId:z.string().regex(/^[1-9]\d{0,17}$/),relacion:relation});
interface AdminProfile{id:string;authId:string;}
class Problem extends Error{constructor(readonly status:number,message:string){super(message)}}
export const housing=Router();

housing.use(async(req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  const token=req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)throw new Problem(401,'Inicia sesión para continuar.');
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user)throw new Problem(401,'La sesión no es válida.');
  const profile=await database.query("select id::text from public.usuarios where auth_user_id=$1 and activo and rol='administrador'",[data.user.id]);
  if(!profile.rowCount)throw new Problem(403,'Solo el administrador puede vincular residentes a apartamentos.');
  res.locals.profile={id:profile.rows[0].id,authId:data.user.id} as AdminProfile;
  next();
});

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

housing.use((error:unknown,_req:unknown,res:import('express').Response,_next:unknown)=>{
  if(error instanceof z.ZodError)return res.status(400).json({message:'Revisa el residente y el tipo de vinculación.'});
  if(error instanceof Problem)return res.status(error.status).json({message:error.message});
  if((error as {code?:string})?.code==='23P01')return res.status(409).json({message:'Ya existe una ocupación vigente para ese apartamento.'});
  console.error('Error al asociar una vivienda:',error);
  return res.status(500).json({message:'No se pudo vincular el residente al apartamento.'});
});
