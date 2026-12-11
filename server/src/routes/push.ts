import {Router,type RequestHandler} from 'express';
import {timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {rateLimit} from 'express-rate-limit';
import {database} from '../config/database.js';
import {moduleErrors,Problem,requireSession,type SessionProfile} from '../http.js';
import {dispatchPushQueue,pushConfig,sendPush} from '../services/web-push.js';

export function allowedPushEndpoint(value:string):boolean{
  try{
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && !url.hash && (!url.port||url.port==='443') &&
      (['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com'].includes(url.hostname)||url.hostname.endsWith('.push.apple.com')||url.hostname.endsWith('.notify.windows.com'));
  }catch{return false;}
}
const endpoint=z.string().max(2048).refine(allowedPushEndpoint,'Proveedor de notificaciones no válido.');
const subscriptionSchema=z.object({endpoint,keys:z.object({p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)}),expirationTime:z.number().nullable().optional()});
export const push=Router();
push.use(requireSession({}));
push.get('/config',async(_req,res)=>{
  const config=await pushConfig();res.json({enabled:!!config,publicKey:config?.publicKey??null});
});
push.post('/subscriptions',async(req,res)=>{
  const current=res.locals.profile as SessionProfile;
  const input=subscriptionSchema.parse(req.body);
  if(!await pushConfig())throw new Problem(503,'Las notificaciones del teléfono todavía no están configuradas.');
  const count=await database.query('select count(*)::integer as total from gatherly_private.push_subscriptions where user_id=$1 and endpoint<>$2',[current.id,input.endpoint]);
  if(count.rows[0].total>=20)throw new Problem(409,'Has alcanzado el límite de dispositivos con notificaciones.');
  await database.query(`insert into gatherly_private.push_subscriptions(user_id,endpoint,p256dh,auth) values($1,$2,$3,$4)
    on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,updated_at=now()`,[current.id,input.endpoint,input.keys.p256dh,input.keys.auth]);
  res.status(201).json({subscribed:true});
});
push.delete('/subscriptions',async(req,res)=>{
  const current=res.locals.profile as SessionProfile;
  const input=z.object({endpoint}).parse(req.body);
  await database.query('delete from gatherly_private.push_subscriptions where user_id=$1 and endpoint=$2',[current.id,input.endpoint]);
  res.json({subscribed:false});
});
push.post('/test',rateLimit({windowMs:60000,limit:3,standardHeaders:'draft-8',legacyHeaders:false}),async(req,res)=>{
  const current=res.locals.profile as SessionProfile;const input=z.object({endpoint}).parse(req.body);
  const config=await pushConfig();if(!config)throw new Problem(503,'Las notificaciones todavía no están configuradas.');
  const {rows}=await database.query('select endpoint,p256dh,auth from gatherly_private.push_subscriptions where user_id=$1 and endpoint=$2',[current.id,input.endpoint]);
  if(!rows.length)throw new Problem(404,'Activa primero las notificaciones en este dispositivo.');
  try{
    await sendPush(rows[0],{id:`test-${Date.now()}`,tipo:'prueba',mensaje:'Las notificaciones de Gatherly están activas en este dispositivo.',rol:current.rol},config);
    res.json({accepted:true});
  }catch(error){
    const status=typeof error==='object'&&error!==null&&'statusCode' in error?Number(error.statusCode):0;
    if(status===404||status===410){await database.query('delete from gatherly_private.push_subscriptions where user_id=$1 and endpoint=$2',[current.id,input.endpoint]);throw new Problem(410,'La suscripción venció. Desactiva y vuelve a activar las notificaciones.');}
    throw new Problem(503,'El proveedor de notificaciones no aceptó el envío. Inténtalo de nuevo.');
  }
});
push.use(moduleErrors({module:'notificaciones push',validation:'La suscripción del dispositivo no es válida.',fallback:[503,'No se pudo configurar el envío de notificaciones.']}));

export const dispatchPush:RequestHandler=async(req,res)=>{
  try{
    const config=await pushConfig();const supplied=req.get('Authorization')?.replace(/^Bearer /,'')??'';
    const actual=Buffer.from(supplied),expected=Buffer.from(config?.dispatchSecret??'');
    if(!config||actual.length!==expected.length||!timingSafeEqual(actual,expected)){res.status(401).json({message:'No autorizado.'});return;}
    res.status(202).json({accepted:true});
    void dispatchPushQueue().catch(()=>console.error('No se pudo procesar el aviso de notificaciones push.'));
  }catch{res.status(503).json({message:'Servicio temporalmente no disponible.'});}
};
