import {beforeEach,describe,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({query:vi.fn(),send:vi.fn()}));
vi.mock('../src/config/database.js',()=>({database:{query:mocks.query}}));
vi.mock('web-push',()=>({default:{sendNotification:mocks.send}}));
import {dispatchPushQueue,resetPushConfigCache} from '../src/services/web-push.js';

const job={delivery_id:'1',subscription_id:'2',attempts:1,endpoint:'https://fcm.googleapis.com/fcm/send/test',p256dh:'key',auth:'auth',
  id:'3',tipo:'solicitud_visita',mensaje:'Una visita solicita autorización.',rol:'residente',visita_id:'4',active:true,same_user:true,leida_en:null,creada_en:new Date().toISOString()};
let jobs:object[]=[];
beforeEach(()=>{
  resetPushConfigCache();mocks.query.mockReset();mocks.send.mockReset();
  jobs=[{...job}];
  mocks.query.mockImplementation(async(sql:string)=>{
    if(sql.includes('vault.decrypted_secrets'))return {rows:[{publicKey:'public',privateKey:'private',dispatchSecret:'secret',subject:'https://gatherly.test'}]};
    if(sql.startsWith('with claimed')){const rows=jobs;jobs=[];return{rows};}
    return{rows:[]};
  });
});
describe('despachador Web Push',()=>{
  it('envía el payload del service worker y confirma el trabajo',async()=>{
    mocks.send.mockResolvedValue({statusCode:201});await dispatchPushQueue();
    expect(mocks.send).toHaveBeenCalledOnce();
    const payload=JSON.parse(mocks.send.mock.calls[0][1]);
    expect(payload.notification.data.onActionClick.default.url).toBe('/accesos/visitas');
    expect(mocks.query.mock.calls.some(([sql])=>String(sql).includes("state='sent'"))).toBe(true);
  });
  it('reintenta los fallos temporales sin perder el aviso',async()=>{
    mocks.send.mockRejectedValue({statusCode:503});await dispatchPushQueue();
    const call=mocks.query.mock.calls.find(([sql])=>String(sql).includes('available_at=now()'));
    expect(call?.[1]).toEqual(['1','pending',503,60]);
  });
  it('elimina suscripciones caducadas',async()=>{
    mocks.send.mockRejectedValue({statusCode:410});await dispatchPushQueue();
    expect(mocks.query).toHaveBeenCalledWith('delete from gatherly_private.push_subscriptions where id=$1',['2']);
  });
  it('no envía a una cuenta inactiva, a otra cuenta, ni avisos ya leídos o vencidos',async()=>{
    jobs=[{...job,active:false},{...job,same_user:false},{...job,leida_en:new Date().toISOString()},{...job,creada_en:'2000-01-01T00:00:00Z'}];
    await dispatchPushQueue();expect(mocks.send).not.toHaveBeenCalled();
  });
  it('deja de reintentar después del límite',async()=>{
    jobs=[{...job,attempts:6}];mocks.send.mockRejectedValue({statusCode:429});await dispatchPushQueue();
    expect(mocks.query.mock.calls.some(([,params])=>params?.[1]==='failed')).toBe(true);
  });
});
