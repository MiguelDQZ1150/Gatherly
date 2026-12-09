import { Router } from 'express';
import { z } from 'zod';
import { database } from '../config/database.js';
import { supabase } from '../config/supabase.js';

const roles=z.enum(['administrador','residente','mantenimiento','portero']);
const intakeInput=z.object({apartamentoId:z.string().regex(/^[1-9]\d{0,17}$/),destinatarioNombre:z.string().trim().min(2).max(120),descripcion:z.string().trim().min(2).max(500)});
const deliveryInput=z.object({
  receptorNombre:z.string().trim().min(2).max(120),
  receptorIdentificacion:z.string().trim().min(3).max(40).regex(/^[\p{L}0-9 .-]+$/u),
  firmaDigital:z.string().max(400000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
});
interface ActiveProfile{id:string;authId:string;nombre:string;rol:z.infer<typeof roles>}
class Problem extends Error{constructor(readonly status:number,message:string){super(message)}}
export const correspondence=Router();

correspondence.use(async(req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  const token=req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)throw new Problem(401,'Inicia sesión para continuar.');
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user)throw new Problem(401,'La sesión no es válida.');
  const result=await database.query('select id::text,nombre,rol from public.usuarios where auth_user_id=$1 and activo',[data.user.id]);
  if(!result.rowCount)throw new Problem(403,'Tu cuenta está inactiva o no tiene perfil Gatherly.');
  res.locals.profile={...result.rows[0],authId:data.user.id} as ActiveProfile;
  next();
});
function requirePorter(profile:ActiveProfile){if(profile.rol!=='portero')throw new Problem(403,'Solo portería puede gestionar correspondencia.');}

correspondence.get('/destinations',async(_req,res)=>{
  const profile=res.locals.profile as ActiveProfile;requirePorter(profile);
  const {rows}=await database.query(`select ap.id::text as id,t.id::text as torre_id,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,
      string_agg(distinct u.nombre,', ' order by u.nombre) as residentes
    from public.apartamentos ap join public.torres t on t.id=ap.torre_id
    join public.ocupaciones o on o.apartamento_id=ap.id and o.vigencia @> current_date
    join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
    group by ap.id,t.id,t.nombre,t.codigo,ap.codigo
    order by lower(coalesce(nullif(t.nombre,''),t.codigo)),ap.codigo`);
  res.json(rows);
});

correspondence.get('/items',async(_req,res)=>{
  const profile=res.locals.profile as ActiveProfile;requirePorter(profile);
  const {rows}=await database.query(`select c.id::text,c.destinatario_nombre,c.descripcion,c.recibida_en,c.entregada_en,c.receptor_nombre,c.receptor_identificacion,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,receiver.nombre as recibido_por
    from public.correspondencias c left join public.apartamentos ap on ap.id=c.apartamento_id
    left join public.torres t on t.id=ap.torre_id left join public.usuarios receiver on receiver.id=c.recibida_por
    where c.recibida_por=$1 or (c.apartamento_id is not null and c.entregada_en is null)
    order by c.entregada_en nulls first,c.recibida_en desc limit 80`,[profile.id]);
  res.json(rows);
});

correspondence.get('/items/:id/receipt',async(req,res)=>{
  const profile=res.locals.profile as ActiveProfile;requirePorter(profile);
  const id=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.id);
  if(!id.success)throw new Problem(400,'La correspondencia seleccionada no es válida.');
  const {rows}=await database.query(`select id::text,receptor_nombre,receptor_identificacion,entregada_en,firma_digital
    from public.correspondencias where id=$1 and entregada_en is not null and firma_digital is not null
      and (recibida_por=$2 or entregada_por=$2)`,[id.data,profile.id]);
  if(!rows.length)throw new Problem(404,'No se encontró el comprobante de entrega.');
  res.json(rows[0]);
});

correspondence.post('/items',async(req,res)=>{
  const profile=res.locals.profile as ActiveProfile;requirePorter(profile);
  const input=intakeInput.parse(req.body);const db=await database.connect();
  try{
    await db.query('BEGIN');
    const active=await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='portero' for update",[profile.id,profile.authId]);
    if(!active.rowCount)throw new Problem(403,'Tu cuenta no puede registrar correspondencia.');
    const residents=await db.query(`select u.id,coalesce(nullif(t.nombre,''),t.codigo)||' · apartamento '||ap.codigo as destino
      from public.apartamentos ap join public.torres t on t.id=ap.torre_id
      join public.ocupaciones o on o.apartamento_id=ap.id and o.vigencia @> current_date
      join public.usuarios u on u.id=o.ocupante_id and u.activo and u.rol='residente'
      where ap.id=$1 order by u.id`,[input.apartamentoId]);
    if(!residents.rowCount)throw new Problem(400,'El apartamento no tiene un inquilino activo registrado.');
    const {rows}=await db.query(`insert into public.correspondencias(apartamento_id,destinatario_nombre,descripcion,recibida_por,estado)
      values($1,$2,$3,$4,'pendiente_entrega') returning id::text,destinatario_nombre,descripcion,recibida_en,entregada_en,receptor_nombre`,
      [input.apartamentoId,input.destinatarioNombre,input.descripcion,profile.id]);
    const item=rows[0];
    for(const resident of residents.rows){
      await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,correspondencia_id)
        values($1,'correspondencia_recibida',$2,$3)`,[resident.id,`Portería recibió correspondencia para ${input.destinatarioNombre} en ${residents.rows[0].destino}.`,item.id]);
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'correspondencias',$2,'recibir',$3)`,[profile.id,item.id,{apartamentoId:input.apartamentoId,residentesNotificados:residents.rowCount}]);
    await db.query('COMMIT');
    res.status(201).json({...item,residentesNotificados:residents.rowCount});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

correspondence.put('/items/:id/delivery',async(req,res)=>{
  const profile=res.locals.profile as ActiveProfile;requirePorter(profile);
  const id=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.id);
  if(!id.success)throw new Problem(400,'La correspondencia seleccionada no es válida.');
  const input=deliveryInput.parse(req.body);const db=await database.connect();
  try{
    await db.query('BEGIN');
    const active=await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='portero' for update",[profile.id,profile.authId]);
    if(!active.rowCount)throw new Problem(403,'Tu cuenta no puede entregar correspondencia.');
    const {rows}=await db.query(`update public.correspondencias set entregada_por=$2,entregada_en=now(),receptor_nombre=$3,
      receptor_identificacion=$4,firma_digital=$5,estado='entregada'
      where id=$1 and entregada_en is null returning id::text,entregada_en,receptor_nombre,receptor_identificacion`,
      [id.data,profile.id,input.receptorNombre,input.receptorIdentificacion,input.firmaDigital]);
    if(!rows.length)throw new Problem(409,'Este paquete ya fue entregado o no existe.');
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'correspondencias',$2,'entregar',$3)`,[profile.id,id.data,{receptorNombre:input.receptorNombre}]);
    await db.query('COMMIT');res.json(rows[0]);
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

correspondence.use((error:unknown,_req:unknown,res:import('express').Response,_next:unknown)=>{
  if(error instanceof z.ZodError)return res.status(400).json({message:'Revisa el nombre, la identificación y la firma de quien recibe.'});
  if(error instanceof Problem)return res.status(error.status).json({message:error.message});
  console.error('Error en módulo de correspondencia:',error);
  return res.status(500).json({message:'No se pudo completar la operación de correspondencia.'});
});
