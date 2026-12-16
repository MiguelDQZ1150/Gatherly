import { Router } from 'express';
import { z } from 'zod';
import { moduleErrors, Problem, requireSession } from '../http.js';
import { database } from '../config/database.js';

import { savePackagePhotos, packagePhotoUrls } from '../services/package-photos.js';

const roles=z.enum(['administrador','residente','mantenimiento','portero']);
const intakeInput=z.object({apartamentoId:z.string().regex(/^[1-9]\d{0,17}$/),destinatarioNombre:z.string().trim().min(2).max(120),descripcion:z.string().trim().min(2).max(500),fotos:z.array(z.string().max(1500000)).max(3).default([])});
const deliveryInput=z.object({
  receptorNombre:z.string().trim().min(2).max(120),
  receptorIdentificacion:z.string().trim().min(3).max(40).regex(/^[\p{L}0-9 .-]+$/u),
  firmaDigital:z.string().max(400000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
});
interface ActiveProfile{id:string;authId:string;nombre:string;rol:z.infer<typeof roles>}
export const correspondence=Router();

correspondence.use(requireSession({}));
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
  const {rows}=await database.query(`select c.id::text,c.foto_clave is not null as tiene_fotos,c.destinatario_nombre,c.descripcion,c.recibida_en,c.entregada_en,c.receptor_nombre,c.receptor_identificacion,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,receiver.nombre as recibido_por
    from public.correspondencias c left join public.apartamentos ap on ap.id=c.apartamento_id
    left join public.torres t on t.id=ap.torre_id left join public.usuarios receiver on receiver.id=c.recibida_por
    where c.recibida_por=$1 or (c.apartamento_id is not null and c.entregada_en is null)
    order by c.entregada_en nulls first,c.recibida_en desc limit 80`,[profile.id]);
  res.json(rows);
});

correspondence.get('/items/:id/photos', async (req, res) => {
  const profile = res.locals.profile as ActiveProfile;
  requirePorter(profile);
  const id = z.string().regex(/^[1-9]\d{0,17}$/).parse(req.params.id);
  const { rows } = await database.query(`select foto_clave from public.correspondencias
    where id=$1 and foto_clave is not null
      and (recibida_por=$2 or (apartamento_id is not null and entregada_en is null))`, [id, profile.id]);
  if (!rows.length) throw new Problem(404, 'No se encontraron fotos para este paquete.');
  res.json(await packagePhotoUrls(rows[0].foto_clave));
});

correspondence.get('/history',async(_req,res)=>{
  const profile=res.locals.profile as ActiveProfile;
  if(!['portero','administrador'].includes(profile.rol))throw new Problem(403,'Solo portería y administración consultan el historial general de correspondencia.');
  const {rows}=await database.query(`select c.id::text,c.destinatario_nombre,c.descripcion,c.recibida_en,c.entregada_en,c.receptor_nombre,c.receptor_identificacion,
      coalesce(nullif(t.nombre,''),t.codigo) as torre,ap.codigo as apartamento,
      receiver.nombre as recibido_por,deliverer.nombre as entregado_por
    from public.correspondencias c left join public.apartamentos ap on ap.id=c.apartamento_id
    left join public.torres t on t.id=ap.torre_id
    left join public.usuarios receiver on receiver.id=c.recibida_por
    left join public.usuarios deliverer on deliverer.id=c.entregada_por
    order by c.recibida_en desc,c.id desc limit 300`);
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
  const parsed = intakeInput.safeParse(req.body);
  if (!parsed.success) throw new Problem(400, 'Revisa el destinatario, la descripción, el apartamento y las fotos del paquete.');
  const input = parsed.data;
  const album = await savePackagePhotos(input.fotos);
  const db = await database.connect().catch(async error => {
    await album?.discard();
    throw error;
  });
  let result;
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
    const {rows}=await db.query(`insert into public.correspondencias(apartamento_id,destinatario_nombre,descripcion,recibida_por,estado,foto_clave)
      values($1,$2,$3,$4,'pendiente_entrega',$5) returning id::text,destinatario_nombre,descripcion,recibida_en,entregada_en,receptor_nombre`,
      [input.apartamentoId,input.destinatarioNombre,input.descripcion,profile.id,album?.folder ?? null]);
    const item=rows[0];
    for(const resident of residents.rows){
      await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,correspondencia_id)
        values($1,'correspondencia_recibida',$2,$3)`,[resident.id,`Portería recibió correspondencia para ${input.destinatarioNombre} en ${residents.rows[0].destino}.`,item.id]);
    }
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'correspondencias',$2,'recibir',$3)`,[profile.id,item.id,{apartamentoId:input.apartamentoId,residentesNotificados:residents.rowCount}]);
    await db.query('COMMIT');
    result = {...item, residentesNotificados: residents.rowCount};
  } catch (error) {
    try { await db.query('ROLLBACK'); } finally { await album?.discard(); }
    throw error;
  } finally { db.release(); }
  res.status(201).json(result);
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
      where id=$1 and entregada_en is null returning id::text,destinatario_nombre,entregada_en,receptor_nombre,receptor_identificacion`,
      [id.data,profile.id,input.receptorNombre,input.receptorIdentificacion,input.firmaDigital]);
    if(!rows.length)throw new Problem(409,'Este paquete ya fue entregado o no existe.');
    await db.query(`insert into public.notificaciones(destinatario_id,tipo,mensaje,correspondencia_id)
      select u.id,'correspondencia_entregada',$2,c.id from public.correspondencias c
      join public.usuarios u on u.activo and u.rol='residente'
      where c.id=$1 and (
        exists(select 1 from public.ocupaciones o where o.apartamento_id=c.apartamento_id and o.ocupante_id=u.id and o.vigencia @> current_date)
        or exists(select 1 from public.titularidades t where t.apartamento_id=c.apartamento_id and t.propietario_id=u.id and t.vigencia @> current_date))`,
      [id.data,`La correspondencia para ${rows[0].destinatario_nombre || 'tu apartamento'} fue entregada a ${input.receptorNombre}.`]);
    await db.query(`insert into public.auditoria(actor_id,entidad,registro_id,accion,detalle)
      values($1,'correspondencias',$2,'entregar',$3)`,[profile.id,id.data,{receptorNombre:input.receptorNombre}]);
    await db.query('COMMIT');res.json(rows[0]);
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
});

correspondence.use(moduleErrors({ module: 'correspondencia', validation: 'Revisa el nombre, la identificación y la firma de quien recibe.', fallback: [500, 'No se pudo completar la operación de correspondencia.'] }));
