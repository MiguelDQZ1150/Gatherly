import {Router} from 'express';
import {z} from 'zod';
import type {PoolClient} from 'pg';
import {database} from '../config/database.js';
import {supabase,supabaseAdmin} from '../config/supabase.js';

const decisionSchema=z.object({decision:z.enum(['autorizada','denegada']),motivo:z.string().trim().max(500).optional().default('')}).superRefine((value,ctx)=>{if(value.decision==='denegada'&&value.motivo.length<2)ctx.addIssue({code:'custom',path:['motivo'],message:'Escribe un motivo para denegar la visita.'})});
const familySchema=z.object({nombre:z.string().trim().min(2).max(150),identificacion:z.string().trim().min(3).max(40).regex(/^[\p{L}0-9 .-]+$/u),correo:z.email().trim().toLowerCase().max(254)});
interface ResidentProfile{id:string;authId:string;nombre:string}
class Problem extends Error{constructor(readonly status:number,message:string){super(message)}}
export const resident=Router();

resident.use(async(req,res,next)=>{
  res.setHeader('Cache-Control','private, no-store');
  const token=req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)throw new Problem(401,'Inicia sesión para continuar.');
  const {data,error}=await supabase.auth.getUser(token);
  if(error||!data.user)throw new Problem(401,'La sesión no es válida.');
  const result=await database.query("select id::text,nombre from public.usuarios where auth_user_id=$1 and activo and rol='residente'",[data.user.id]);
  if(!result.rowCount)throw new Problem(403,'Esta sección está disponible solo para residentes activos.');
  res.locals.profile={...result.rows[0],authId:data.user.id} as ResidentProfile;
  next();
});

function linkedApartmentSql(apartmentParameter:string,residentParameter:string){
  return `(
    exists(select 1 from public.ocupaciones o where o.apartamento_id=${apartmentParameter} and o.ocupante_id=${residentParameter} and o.vigencia @> current_date)
    or exists(select 1 from public.titularidades ti where ti.apartamento_id=${apartmentParameter} and ti.propietario_id=${residentParameter} and ti.vigencia @> current_date)
  )`;
}

resident.get('/apartments',async(_req,res)=>{
  const profile=res.locals.profile as ResidentProfile;
  const {rows}=await database.query(`
    select ap.id::text,t.id::text as torre_id,coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,ap.piso,
      coalesce(o.tipo::text,'propietario') as relacion
    from public.apartamentos ap join public.torres t on t.id=ap.torre_id
    left join public.ocupaciones o on o.apartamento_id=ap.id and o.ocupante_id=$1 and o.vigencia @> current_date
    where ${linkedApartmentSql('ap.id','$1')}
    order by lower(coalesce(nullif(t.nombre,''),t.codigo)),ap.codigo`,[profile.id]);
  res.json(rows);
});

resident.get('/apartments/:apartmentId/maintenance',async(req,res)=>{
  const profile=res.locals.profile as ResidentProfile;
  const apartmentId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.apartmentId);
  if(!apartmentId.success)throw new Problem(400,'El apartamento seleccionado no es válido.');
  const {rows}=await database.query(`select n.id::text,n.descripcion,n.ubicacion,n.estado::text as estado,n.reportada_en,
      cat.nombre as categoria,i.iniciada_en,i.cerrada_en,i.resumen_consultable,tech.nombre as tecnico,
      coalesce((select json_agg(e.clave_archivo order by e.cargada_en,e.id) from public.evidencias_novedades e where e.novedad_id=n.id),'[]'::json) as fotos_reporte,
      coalesce((select json_agg(json_build_object('id',b.id::text,'tipo',b.tipo,'descripcion',b.descripcion,'materiales',b.materiales,'registrada_en',b.registrada_en,
        'fotos',coalesce((select json_agg(e.clave_archivo order by e.cargada_en,e.id) from public.evidencias_mantenimiento e where e.bitacora_id=b.id),'[]'::json)) order by b.registrada_en,b.id)
        from public.bitacora_mantenimiento b join public.asignaciones_mantenimiento am2 on am2.id=b.asignacion_id
        join public.intervenciones i2 on i2.id=am2.intervencion_id where i2.novedad_id=n.id),'[]'::json) as bitacora
    from public.novedades n join public.categorias_novedad cat on cat.id=n.categoria_id
    left join public.intervenciones i on i.novedad_id=n.id
    left join public.asignaciones_mantenimiento am on am.intervencion_id=i.id
    left join public.usuarios tech on tech.id=am.tecnico_id
    where n.apartamento_id=$1 and n.requiere_mantenimiento and ${linkedApartmentSql('n.apartamento_id','$2')}
    order by n.reportada_en desc,n.id desc`,[apartmentId.data,profile.id]);
  const bucket='img_mantenimiento';
  async function sign(path:string){
    if(!supabaseAdmin)return null;
    const {data,error}=await supabaseAdmin.storage.from(bucket).createSignedUrl(path,3600);
    return error?null:data.signedUrl;
  }
  const result=await Promise.all(rows.map(async row=>({
    ...row,
    fotos_reporte:await Promise.all((row.fotos_reporte as string[]).map(async path=>({path,url:await sign(path)}))),
    bitacora:await Promise.all((row.bitacora as Array<Record<string,unknown>>).map(async entry=>({
      ...entry,
      fotos:await Promise.all(((entry.fotos as string[])??[]).map(async path=>({path,url:await sign(path)}))),
    }))),
  })));
  res.json(result);
});

resident.get('/apartments/:apartmentId/family',async(req,res)=>{
  const profile=res.locals.profile as ResidentProfile;const apartmentId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.apartmentId);
  if(!apartmentId.success)throw new Problem(400,'El apartamento seleccionado no es válido.');
  const access=await database.query(`select 1 from public.apartamentos ap where ap.id=$1 and ${linkedApartmentSql('ap.id','$2')}`,[apartmentId.data,profile.id]);
  if(!access.rowCount)throw new Problem(403,'No tienes vinculación vigente con este apartamento.');
  const {rows}=await database.query(`select id::text,nombre,identificacion,correo,registrado_en
    from public.integrantes_familia where apartamento_id=$1 and desvinculado_en is null order by lower(nombre),id`,[apartmentId.data]);
  res.json(rows);
});

resident.post('/apartments/:apartmentId/family',async(req,res)=>{
  const profile=res.locals.profile as ResidentProfile;const apartmentId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.apartmentId);
  if(!apartmentId.success)throw new Problem(400,'El apartamento seleccionado no es válido.');
  const input=familySchema.parse(req.body);const db=await database.connect();
  try{
    await db.query('BEGIN');
    const current=await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='residente' for update",[profile.id,profile.authId]);
    if(!current.rowCount)throw new Problem(403,'Tu cuenta ya no puede gestionar el grupo familiar.');
    const access=await db.query(`select 1 from public.apartamentos ap where ap.id=$1 and ${linkedApartmentSql('ap.id','$2')} for update`,[apartmentId.data,profile.id]);
    if(!access.rowCount)throw new Problem(403,'No tienes vinculación vigente con este apartamento.');
    const {rows}=await db.query(`insert into public.integrantes_familia(apartamento_id,residente_id,nombre,identificacion,correo,registrado_por)
      values($1,$2,$3,$4,$5,$2) returning id::text,nombre,identificacion,correo,registrado_en`,
      [apartmentId.data,profile.id,input.nombre,input.identificacion,input.correo]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'integrantes_familia',$2,'vincular_familiar',$3)`,[profile.id,rows[0].id,{apartamentoId:apartmentId.data}]);
    await db.query('COMMIT');res.status(201).json(rows[0]);
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

resident.delete('/apartments/:apartmentId/family/:memberId',async(req,res)=>{
  const profile=res.locals.profile as ResidentProfile;
  const apartmentId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.apartmentId);
  const memberId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.memberId);
  if(!apartmentId.success||!memberId.success)throw new Problem(400,'La persona seleccionada no es válida.');
  const db=await database.connect();
  try{
    await db.query('BEGIN');
    const access=await db.query(`select 1 from public.apartamentos ap where ap.id=$1 and ${linkedApartmentSql('ap.id','$2')} for update`,[apartmentId.data,profile.id]);
    if(!access.rowCount)throw new Problem(403,'No tienes vinculación vigente con este apartamento.');
    const {rows}=await db.query(`update public.integrantes_familia set desvinculado_en=now(),desvinculado_por=$3
      where id=$1 and apartamento_id=$2 and desvinculado_en is null returning id::text`,[memberId.data,apartmentId.data,profile.id]);
    if(!rows.length)throw new Problem(404,'No se encontró esa persona en el grupo familiar.');
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'integrantes_familia',$2,'desvincular_familiar',$3)`,[profile.id,memberId.data,{apartamentoId:apartmentId.data}]);
    await db.query('COMMIT');res.json({id:rows[0].id});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

resident.get('/visits/pending',async(_req,res)=>{
  const profile=res.locals.profile as ResidentProfile;
  const {rows}=await database.query(`select v.id::text,v.visitante_nombre,v.identificacion,v.solicitada_en,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,porter.nombre as portero
    from public.visitas v join public.apartamentos ap on ap.id=v.apartamento_id join public.torres t on t.id=ap.torre_id
    join public.usuarios porter on porter.id=v.registrada_por
    where v.requiere_autorizacion and v.decision_id is null and ${linkedApartmentSql('ap.id','$1')}
    order by v.solicitada_en`,[profile.id]);
  res.json(rows);
});

resident.get('/correspondence',async(_req,res)=>{
  const profile=res.locals.profile as ResidentProfile;
  const {rows}=await database.query(`select c.id::text,c.destinatario_nombre,c.descripcion,c.recibida_en,c.entregada_en,c.receptor_nombre,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,porter.nombre as recibido_por,receiver.nombre as entregado_por
    from public.correspondencias c join public.apartamentos ap on ap.id=c.apartamento_id
    join public.torres t on t.id=ap.torre_id
    join public.usuarios porter on porter.id=c.recibida_por
    left join public.usuarios receiver on receiver.id=c.entregada_por
    where ${linkedApartmentSql('ap.id','$1')}
    order by c.recibida_en desc limit 100`,[profile.id]);
  res.json(rows);
});

resident.put('/visits/:visitId/decision',async(req,res)=>{
  const profile=res.locals.profile as ResidentProfile;const visitId=z.string().regex(/^[1-9]\d{0,17}$/).safeParse(req.params.visitId);
  if(!visitId.success)throw new Problem(400,'La visita seleccionada no es válida.');
  const input=decisionSchema.parse(req.body);const db=await database.connect();
  try{
    await db.query('BEGIN');
    const active=await db.query("select id from public.usuarios where id=$1 and auth_user_id=$2 and activo and rol='residente' for update",[profile.id,profile.authId]);
    if(!active.rowCount)throw new Problem(403,'Tu cuenta ya no puede responder solicitudes de visita.');
    const {rows:visitRows}=await db.query(`select v.id::text,v.apartamento_id::text,v.registrada_por::text
      from public.visitas v where v.id=$1 and v.requiere_autorizacion and v.decision_id is null
      and ${linkedApartmentSql('v.apartamento_id','$2')} for update`,[visitId.data,profile.id]);
    if(!visitRows.length)throw new Problem(404,'La solicitud ya fue respondida o no pertenece a tu apartamento.');
    const visit=visitRows[0];
    const consultation=await db.query(`insert into public.consultas_visita(visita_id,residente_id,portero_id,canal)
      values($1,$2,$3,'gatherly') returning id::text`,[visit.id,profile.id,visit.registrada_por]);
    const decision=await db.query(`insert into public.decisiones_visita(visita_id,consulta_id,residente_id,canal,decision,registrada_por,motivo)
      values($1,$2,$3,'gatherly',$4,$3,nullif($5,'')) returning id::text,decidida_en`,
      [visit.id,consultation.rows[0].id,profile.id,input.decision,input.motivo]);
    await db.query('update public.visitas set decision_id=$2,decision=$3,estado=$4 where id=$1',
      [visit.id,decision.rows[0].id,input.decision,input.decision]);
    await db.query(`update public.notificaciones set leida_en=now() where destinatario_id=$1 and visita_id=$2 and leida_en is null`,[profile.id,visit.id]);
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,visita_id)
      values($1,'decision_visita',$2,$3)`,[visit.registrada_por,`La visita fue ${input.decision==='autorizada'?'autorizada':'denegada'} por ${profile.nombre}.`,visit.id]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'visitas',$2,'responder_solicitud',$3)`,[profile.id,visit.id,{decision:input.decision}]);
    await db.query('COMMIT');res.json({id:visit.id,decision:input.decision,decidida_en:decision.rows[0].decidida_en});
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

resident.use((error:unknown,_req:unknown,res:import('express').Response,_next:unknown)=>{
  if(error instanceof z.ZodError)return res.status(400).json({message:'Revisa los campos ingresados y vuelve a intentarlo.'});
  if(error instanceof Problem)return res.status(error.status).json({message:error.message});
  if((error as {code?:string})?.code==='23505')return res.status(409).json({message:'Ya existe una persona con esa identificación en este apartamento.'});
  console.error('Error en el portal de residentes:',error);
  return res.status(500).json({message:'No se pudo completar la operación de residentes.'});
});
