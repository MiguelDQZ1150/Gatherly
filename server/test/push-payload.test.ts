import {describe,expect,it} from 'vitest';
import {allowedPushEndpoint} from '../src/routes/push.js';
import {notificationPath,notificationPayload} from '../src/services/web-push.js';
import * as webpush from 'web-push';
import {randomBytes} from 'node:crypto';

describe('Web Push: proveedores y navegación',()=>{
  it('cifra y firma el payload con la biblioteca real sin hacer peticiones de red',()=>{
    const server=webpush.generateVAPIDKeys(),device=webpush.generateVAPIDKeys();
    const request=webpush.generateRequestDetails({endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:device.publicKey,auth:randomBytes(16).toString('base64url')}},'mensaje privado',{
      vapidDetails:{subject:'https://gatherly.test',publicKey:server.publicKey,privateKey:server.privateKey},
    });
    expect(request.headers.Authorization).toContain('vapid');
    expect(request.body?.toString()).not.toContain('mensaje privado');
    expect(request.body?.length).toBeGreaterThan(0);
  });
  it('solo permite endpoints HTTPS de proveedores de push conocidos',()=>{
    for(const value of ['https://fcm.googleapis.com/fcm/send/test','https://web.push.apple.com/test','https://updates.push.services.mozilla.com/wpush/v2/test','https://a.notify.windows.com/test'])expect(allowedPushEndpoint(value)).toBe(true);
    for(const value of ['http://fcm.googleapis.com/test','https://127.0.0.1/test','https://fcm.googleapis.com.evil.test/test','https://evil.test/fcm.googleapis.com','https://user:pass@fcm.googleapis.com/test','https://fcm.googleapis.com:8443/test','https://fcm.googleapis.com/#bad'])expect(allowedPushEndpoint(value)).toBe(false);
  });
  it('abre la sección correspondiente al rol, sin exponer credenciales en el mensaje',()=>{
    const base={id:'1',tipo:'solicitud_visita',mensaje:'Solicitud de visita',rol:'residente'};
    expect(notificationPath({...base,visita_id:'2'})).toBe('/accesos/visitas');
    expect(notificationPath({...base,rol:'portero',visita_id:'2'})).toBe('/visitas');
    expect(notificationPath({...base,correspondencia_id:'2'})).toBe('/accesos/correspondencia');
    expect(notificationPath({...base,reserva_id:'2'})).toBe('/reservas');
    expect(notificationPath({...base,comunicado_id:'2'})).toBe('/comunidad');
    expect(notificationPath({...base,rol:'mantenimiento',novedad_id:'2'})).toBe('/mantenimiento');
    const payload=notificationPayload({...base,visita_id:'2'});
    expect(payload.notification.data.onActionClick.default).toEqual({operation:'navigateLastFocusedOrOpen',url:'/accesos/visitas'});
    expect(payload.notification.tag).toBe('gatherly-1');
  });
});
