import { Router } from 'express';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { database } from '../config/database.js';
import { supabase } from '../config/supabase.js';

const profileInput=z.object({nombre:z.string().trim().min(2).max(150),telefono:z.string().trim().max(30).regex(/^[+\d() .-]*$/)});
interface ActiveProfile{id:string;authId:string;nombre:string;rol:string}
class Problem extends Error{constructor(readonly status:number,message:string){super(message)}}
export const profile=Router();

profile.use(async(req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  const token=req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)throw new Problem(401,'Inicia sesión para continuar.');
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user)throw new Problem(401,'La sesión no es válida.');
  const result=await database.query('select id::text,nombre,rol::text from public.usuarios where auth_user_id=$1 and activo',[data.user.id]);
  if(!result.rowCount)throw new Problem(403,'Tu cuenta está inactiva o no tiene perfil Gatherly.');
  res.locals.profile={...result.rows[0],authId:data.user.id} as ActiveProfile;
  next();
});

profile.get('/',async(_req,res)=>{
  const current=res.locals.profile as ActiveProfile;
  const account=await database.query(`select u.id::text,u.nombre,u.correo,u.rol::text as rol,
      coalesce(a.raw_user_meta_data->>'telefono','') as telefono
    from public.usuarios u join auth.users a on a.id=u.auth_user_id where u.id=$1 and u.activo`,[current.id]);
  const residences=await database.query(`
    select 'Conjunto residencial'::text as conjunto,coalesce(nullif(t.nombre,''),t.codigo) as torre,
      ap.codigo as apartamento,coalesce(o.tipo::text,'Propietario') as relacion
    from public.ocupaciones o join public.apartamentos ap on ap.id=o.apartamento_id
    join public.torres t on t.id=ap.torre_id
    where o.ocupante_id=$1 and o.vigencia @> current_date
    union
    select 'Conjunto residencial'::text,coalesce(nullif(t.nombre,''),t.codigo),ap.codigo,'Propietario'
    from public.titularidades ti join public.apartamentos ap on ap.id=ti.apartamento_id
    join public.torres t on t.id=ap.torre_id
    where ti.propietario_id=$1 and ti.vigencia @> current_date
    order by conjunto,torre,apartamento`,[current.id]);
  res.json({ ...account.rows[0], residencias:residences.rows });
});

profile.patch('/',async(req,res)=>{
  const current=res.locals.profile as ActiveProfile;const input=profileInput.parse(req.body);
  const db=await database.connect();
  try{
    await db.query('BEGIN');
    const active=await db.query('select id from public.usuarios where id=$1 and auth_user_id=$2 and activo for update',[current.id,current.authId]);
    if(!active.rowCount)throw new Problem(403,'Tu cuenta no puede modificar este perfil.');
    await db.query('update public.usuarios set nombre=$2 where id=$1',[current.id,input.nombre]);
    await db.query(`update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('nombre',$2::text,'telefono',nullif($3::text,'')),updated_at=now() where id=$1`,[current.authId,input.nombre,input.telefono]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'usuarios',$2,'actualizar_perfil',$3)`,[current.id,current.id,{nombre:input.nombre,telefonoActualizado:true}]);
    await db.query('COMMIT');
    res.json({nombre:input.nombre,telefono:input.telefono});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

profile.get('/notifications',async(_req,res)=>{
  const current=res.locals.profile as ActiveProfile;
  const {rows}=await database.query(`select id::text,tipo,mensaje,creada_en,leida_en,
      visita_id::text,correspondencia_id::text,reserva_id::text,comunicado_id::text,novedad_id::text
    from public.notificaciones where destinatario_id=$1 order by creada_en desc limit 100`,[current.id]);
  res.json(rows);
});

profile.put('/notifications/:id/read',async(req,res)=>{
  const current=res.locals.profile as ActiveProfile;const id=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.id);
  if(!id.success)throw new Problem(400,'La notificación seleccionada no es válida.');
  const {rows}=await database.query(`update public.notificaciones set leida_en=now()
    where id=$1 and destinatario_id=$2 and leida_en is null returning id::text,leida_en`,[id.data,current.id]);
  if(!rows.length)return res.json({id:id.data,yaLeida:true});
  res.json(rows[0]);
});

profile.use((error:unknown,_req:unknown,res:import('express').Response,_next:unknown)=>{
  if(error instanceof z.ZodError)return res.status(400).json({message:'Revisa el nombre y el formato del teléfono.'});
  if(error instanceof Problem)return res.status(error.status).json({message:error.message});
  console.error('Error en el perfil:',error);
  return res.status(500).json({message:'No se pudo completar la operación del perfil.'});
});
