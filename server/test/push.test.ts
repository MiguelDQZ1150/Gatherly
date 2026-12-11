import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {randomBytes} from 'node:crypto';
import * as webpush from 'web-push';
import {as,api} from './helpers.js';
import {database} from '../src/config/database.js';
import {env} from '../src/config/env.js';
import {resetPushConfigCache} from '../src/services/web-push.js';
import {apartamentoConResidente,idDe} from './fixtures.js';

const keys=webpush.generateVAPIDKeys();
const endpoint=`https://fcm.googleapis.com/fcm/send/gatherly-test-${randomBytes(8).toString('hex')}`;
const subscription={endpoint,keys:{p256dh:keys.publicKey,auth:randomBytes(16).toString('base64url')}};
const secretIds:string[]=[];
let notificationId:string|undefined;
let residentId:string;
let apartmentId:string;

beforeAll(async()=>{
  if(!['localhost','127.0.0.1','::1'].includes(env.DATABASE_HOST))throw new Error('Estas pruebas de infraestructura push solo se ejecutan contra Supabase local.');
  ({apartamentoId:apartmentId,residenteId:residentId}=await apartamentoConResidente());
  const {rows:[privateSecret]}=await database.query("select vault.create_secret($1) as id",[keys.privateKey]);
  const {rows:[dispatchSecret]}=await database.query("select vault.create_secret($1) as id",[randomBytes(32).toString('hex')]);
  secretIds.push(privateSecret.id,dispatchSecret.id);
  await database.query(`insert into gatherly_private.push_config(singleton,vapid_public_key,vapid_private_secret_id,dispatch_secret_id,vapid_subject)
    values(true,$1,$2,$3,'https://gatherly.test')`,[keys.publicKey,privateSecret.id,dispatchSecret.id]);
  resetPushConfigCache();
});
afterAll(async()=>{
  if(!['localhost','127.0.0.1','::1'].includes(env.DATABASE_HOST))return;
  await database.query('delete from gatherly_private.push_subscriptions where endpoint=$1',[endpoint]);
  if(notificationId)await database.query('delete from public.notificaciones where id=$1',[notificationId]);
  await database.query('delete from gatherly_private.push_config');
  await database.query('delete from vault.secrets where id=any($1::uuid[])',[secretIds]);
  resetPushConfigCache();
});

describe('suscripción y aislamiento de notificaciones push',()=>{
  it('requiere sesión y nunca publica claves privadas',async()=>{
    expect((await api().post('/admin-api/push/subscriptions').send(subscription)).status).toBe(401);
    const config=await(await as('residente')).get('/admin-api/push/config');
    expect(config.body).toEqual({enabled:true,publicKey:keys.publicKey});
    expect(JSON.stringify(config.body)).not.toContain(keys.privateKey);
    expect((await api().post('/api/push/dispatch')).status).toBe(401);
  });
  it('rechaza endpoints arbitrarios y permite suscribir este dispositivo',async()=>{
    const resident=await as('residente');
    expect((await resident.post('/admin-api/push/subscriptions',{...subscription,endpoint:'https://127.0.0.1/internal'})).status).toBe(400);
    expect((await resident.post('/admin-api/push/subscriptions',subscription)).status).toBe(201);
    expect((await resident.post('/admin-api/push/subscriptions',subscription)).status).toBe(201);
    expect((await database.query('select count(*)::int as count from gatherly_private.push_subscriptions where endpoint=$1',[endpoint])).rows[0].count).toBe(1);
  });
  it('la cola solo guarda los eventos nuevos del propietario y descarta transacciones revertidas',async()=>{
    const portero=await idDe('portero@gatherly.test');
    const {rows:[note]}=await database.query("insert into public.notificaciones(destinatario_id,tipo,mensaje) values($1,'prueba','Aviso de prueba') returning id::text",[residentId]);
    notificationId=note.id;
    expect((await database.query('select count(*)::int as count from gatherly_private.push_deliveries where notification_id=$1',[note.id])).rows[0].count).toBe(1);
    const db=await database.connect();
    try{
      await db.query('begin');
      const {rows:[other]}=await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje) values($1,'prueba','No debe llegar') returning id::text",[portero]);
      expect((await db.query('select count(*)::int as count from gatherly_private.push_deliveries where notification_id=$1',[other.id])).rows[0].count).toBe(0);
      const {rows:[rolledBack]}=await db.query("insert into public.notificaciones(destinatario_id,tipo,mensaje) values($1,'prueba','Revertido') returning id::text",[residentId]);
      await db.query('rollback');
      expect((await database.query('select count(*)::int as count from gatherly_private.push_deliveries where notification_id=$1',[rolledBack.id])).rows[0].count).toBe(0);
    }finally{db.release();}
  });
  it('no permite probar o borrar la suscripción de otra cuenta',async()=>{
    const porter=await as('portero');
    expect((await porter.post('/admin-api/push/test',{endpoint})).status).toBe(404);
    const deleted=await api().delete('/admin-api/push/subscriptions').set('Authorization',`Bearer ${await import('./helpers.js').then(m=>m.token('portero'))}`).send({endpoint});
    expect(deleted.status).toBe(200);
    expect((await database.query('select count(*)::int as count from gatherly_private.push_subscriptions where endpoint=$1',[endpoint])).rows[0].count).toBe(1);
  });
  it('crea avisos de entrega de paquetes y permite desactivar solo el dispositivo propio',async()=>{
    const porter=await as('portero');
    const received=await porter.post('/admin-api/correspondence/items',{apartamentoId:apartmentId,destinatarioNombre:'Residente de prueba',descripcion:'Paquete de prueba de notificaciones'});
    expect(received.status).toBe(201);
    const delivered=await porter.put(`/admin-api/correspondence/items/${received.body.id}/delivery`,{receptorNombre:'Residente de prueba',receptorIdentificacion:'12345678',firmaDigital:'data:image/png;base64,aGVsbG8='});
    expect(delivered.status).toBe(200);
    const notes=await(await as('residente')).get('/admin-api/profile/notifications');
    expect(notes.body.some((n:{tipo:string;correspondencia_id:string})=>n.tipo==='correspondencia_entregada'&&n.correspondencia_id===received.body.id)).toBe(true);
    const {token}=await import('./helpers.js');
    expect((await api().delete('/admin-api/push/subscriptions').set('Authorization',`Bearer ${await token('residente')}`).send({endpoint})).status).toBe(200);
    expect((await database.query('select count(*)::int as count from gatherly_private.push_subscriptions where endpoint=$1',[endpoint])).rows[0].count).toBe(0);
  });
});
