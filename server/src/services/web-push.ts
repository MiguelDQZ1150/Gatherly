import * as webpush from 'web-push';
import {database} from '../config/database.js';

interface PushConfig { publicKey:string; privateKey:string; dispatchSecret:string; subject:string; }
let cachedConfig:{value:PushConfig|null;expires:number}|null=null;
export function resetPushConfigCache(){cachedConfig=null;}
export async function pushConfig():Promise<PushConfig|null>{
  if(cachedConfig && cachedConfig.expires>Date.now())return cachedConfig.value;
  const {rows}=await database.query(`select c.vapid_public_key as "publicKey",c.vapid_subject as subject,
    k.decrypted_secret as "privateKey",s.decrypted_secret as "dispatchSecret"
    from gatherly_private.push_config c
    join vault.decrypted_secrets k on k.id=c.vapid_private_secret_id
    join vault.decrypted_secrets s on s.id=c.dispatch_secret_id where c.singleton`);
  const value=(rows[0] as PushConfig|undefined)??null;
  cachedConfig={value,expires:Date.now()+60000};return value;
}

export interface PushNotice {id:string;tipo:string;mensaje:string;rol:string;visita_id?:string|null;reserva_id?:string|null;correspondencia_id?:string|null;comunicado_id?:string|null;novedad_id?:string|null;}
export function notificationPath(note:PushNotice):string{
  if(note.visita_id)return note.rol==='residente'?'/accesos/visitas':note.rol==='portero'?'/visitas':'/historial-visitas';
  if(note.correspondencia_id)return note.rol==='residente'?'/accesos/correspondencia':note.rol==='portero'?'/correspondencia':'/historial-visitas?tipo=correspondencia';
  if(note.reserva_id)return '/reservas';
  if(note.comunicado_id)return '/comunidad';
  if(note.novedad_id)return note.rol==='residente'?'/mi-apartamento':'/mantenimiento';
  return '/perfil?seccion=notifications';
}
export function notificationPayload(note:PushNotice){
  const title=note.visita_id?'Visitas':note.correspondencia_id?'Correspondencia':note.reserva_id?'Reservas':note.comunicado_id?'Comunicado':note.novedad_id?'Mantenimiento':'Notificaciones';
  return {notification:{title:`Gatherly · ${title}`,body:note.mensaje.slice(0,500),icon:'/icons/icon-192.png',
    tag:`gatherly-${note.id}`,data:{notificationId:note.id,onActionClick:{default:{operation:'navigateLastFocusedOrOpen',url:notificationPath(note)}}}}};
}
export async function sendPush(subscription:{endpoint:string;p256dh:string;auth:string},note:PushNotice,config:PushConfig){
  return webpush.sendNotification({endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},JSON.stringify(notificationPayload(note)),{
    vapidDetails:{subject:config.subject,publicKey:config.publicKey,privateKey:config.privateKey},
    TTL:note.visita_id?3600:86400,urgency:note.visita_id?'high':'normal',timeout:10000,
  });
}

interface Delivery extends PushNotice {delivery_id:string;subscription_id:string;endpoint:string;p256dh:string;auth:string;attempts:number;active:boolean;same_user:boolean;leida_en:string|null;creada_en:string;}
let running=false;
/** Reclama lotes con lease: varios procesos pueden drenar sin enviar la misma fila a la vez. */
export async function dispatchPushQueue():Promise<void>{
  if(running)return;
  running=true;
  try{
    const config=await pushConfig();if(!config)return;
    for(let batch=0;batch<20;batch++){
      const {rows}=await database.query(`with claimed as (
        update gatherly_private.push_deliveries d set state='processing',attempts=attempts+1,locked_until=now()+interval '2 minutes'
        where d.id in (select id from gatherly_private.push_deliveries
          where (state='pending' and available_at<=now()) or (state='processing' and locked_until<now())
          order by id limit 20 for update skip locked)
        returning d.*)
        select c.id::text as delivery_id,c.subscription_id::text,c.attempts,s.endpoint,s.p256dh,s.auth,
          n.id::text,n.tipo,n.mensaje,n.leida_en,n.creada_en,n.visita_id::text,n.reserva_id::text,
          n.correspondencia_id::text,n.comunicado_id::text,n.novedad_id::text,u.rol::text,u.activo as active,
          n.destinatario_id=s.user_id as same_user
        from claimed c join gatherly_private.push_subscriptions s on s.id=c.subscription_id
        join public.notificaciones n on n.id=c.notification_id join public.usuarios u on u.id=n.destinatario_id`);
      if(!rows.length)break;
      // Cinco conexiones de envío simultáneas; no se mantiene una transacción durante la red.
      for(let offset=0;offset<rows.length;offset+=5)await Promise.all((rows.slice(offset,offset+5) as Delivery[]).map(async row=>{
        if(!row.active||!row.same_user||row.leida_en||Date.now()-new Date(row.creada_en).getTime()>86400000){
          await database.query("update gatherly_private.push_deliveries set state='skipped',locked_until=null where id=$1",[row.delivery_id]);return;
        }
        try{
          await sendPush(row,row,config);
          await database.query("update gatherly_private.push_deliveries set state='sent',sent_at=now(),locked_until=null,last_status=201 where id=$1",[row.delivery_id]);
        }catch(error){
          const status=typeof error==='object'&&error!==null&&'statusCode' in error?Number(error.statusCode):0;
          if(status===404||status===410){
            await database.query('delete from gatherly_private.push_subscriptions where id=$1',[row.subscription_id]);return;
          }
          const retry=row.attempts<6 && (!status||status===429||status>=500);
          await database.query(`update gatherly_private.push_deliveries set state=$2,locked_until=null,last_status=$3,
            available_at=now()+($4::integer*interval '1 second') where id=$1`,
          [row.delivery_id,retry?'pending':'failed',status||null,Math.min(3600,30*2**row.attempts)]);
        }
      }));
    }
  }finally{running=false;}
}
export function startPushWorker(){
  const run=()=>void dispatchPushQueue().catch(()=>console.error('No se pudo procesar la cola de notificaciones push.'));
  run();const timer=setInterval(run,15000);timer.unref();return timer;
}
