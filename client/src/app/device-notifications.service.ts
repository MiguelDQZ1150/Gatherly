import {Injectable,NgZone,inject,signal} from '@angular/core';
import {SwPush} from '@angular/service-worker';
import {firstValueFrom,timeout} from 'rxjs';
import {SUPABASE_CLIENT} from './supabase-client';
import {environment} from '../environments/environment';

@Injectable({providedIn:'root'})
export class DeviceNotificationsService {
  private readonly sw=inject(SwPush);
  private readonly auth=inject(SUPABASE_CLIENT).auth;
  private readonly zone=inject(NgZone);
  readonly active=signal(false);
  readonly enabled=signal(false);
  readonly ready=signal(false);
  readonly busy=signal(false);
  readonly error=signal('');
  readonly message=signal('');
  readonly unread=signal(0);
  readonly incoming=signal(0);
  readonly supported=window.isSecureContext && 'Notification' in window && 'PushManager' in window && this.sw.isEnabled;
  readonly ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  readonly standalone=window.matchMedia('(display-mode: standalone)').matches||!!(navigator as Navigator&{standalone?:boolean}).standalone;
  private publicKey='';
  private userId:string|null=null;
  private syncing:Promise<void>|null=null;

  constructor(){
    this.sw.messages.subscribe(()=>{if(this.userId){this.incoming.update(v=>v+1);void this.refreshUnread();}});
    this.sw.pushSubscriptionChanges.subscribe(({oldSubscription,newSubscription})=>{
      if(!this.userId||localStorage.getItem('gatherly-push-user')!==this.userId)return;
      void (async()=>{
        try{
          if(oldSubscription)await this.request('/admin-api/push/subscriptions','DELETE',{endpoint:oldSubscription.endpoint});
          if(newSubscription)await this.request('/admin-api/push/subscriptions','POST',newSubscription.toJSON());
          this.active.set(!!newSubscription);
        }catch{this.error.set('Cambió la suscripción del navegador. Actualiza el estado de las notificaciones.');}
      })();
    });
    this.zone.runOutsideAngular(()=>{
      setInterval(()=>{if(this.userId && document.visibilityState==='visible')void this.refreshUnread();},30000);
      document.addEventListener('visibilitychange',()=>{if(this.userId && document.visibilityState==='visible')void this.refreshUnread();});
    });
  }
  get permission(){return 'Notification' in window?Notification.permission:'default';}
  get hint():string{
    if(this.ios&&!this.standalone)return 'En iPhone o iPad, instala Gatherly y ábrela desde su icono para activar las notificaciones.';
    if(!this.supported)return 'Abre la PWA publicada con un navegador compatible con notificaciones, como Chrome en Android o Safari en iPhone instalado en pantalla de inicio.';
    if(this.permission==='denied')return 'Las notificaciones están bloqueadas. Habilítalas en los ajustes de este sitio o de Gatherly en tu teléfono y vuelve a abrir la app.';
    if(!this.enabled())return 'El envío de notificaciones todavía no está disponible. Puedes seguir consultando tus avisos aquí.';
    return this.active()?'Este dispositivo recibirá los avisos que correspondan a tu cuenta, incluso con la app cerrada.':'Activa los avisos de visitas, correspondencia, reservas, comunicados y mantenimiento que correspondan a tu rol.';
  }
  private async request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const {data}=await this.auth.getSession();
    if(!data.session)throw new Error('Inicia sesión para configurar las notificaciones.');
    const response=await fetch(environment.apiUrl+path,{method,signal:AbortSignal.timeout(65000),headers:{Authorization:`Bearer ${data.session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.message||'No se pudo conectar con el servicio de notificaciones.');
    return result as T;
  }
  async sync(userId:string):Promise<void>{
    if(this.userId===userId&&this.syncing)return this.syncing;
    this.userId=userId;this.ready.set(false);
    this.syncing=this.syncDevice(userId);
    try{await this.syncing}finally{this.syncing=null;}
  }
  private async syncDevice(userId:string){
    try{
      const config=await this.request<{enabled:boolean;publicKey:string|null}>('/admin-api/push/config');
      if(this.userId!==userId)return;
      this.publicKey=config.publicKey??'';this.enabled.set(config.enabled);
      if(this.supported && config.enabled && this.permission==='granted'){
        const subscription=await firstValueFrom(this.sw.subscription.pipe(timeout(15000)));
        if(this.userId===userId && subscription && localStorage.getItem('gatherly-push-user')===userId){
          await this.request('/admin-api/push/subscriptions','POST',subscription.toJSON());this.active.set(true);
        }else this.active.set(false);
      }else this.active.set(false);
      this.error.set('');
    }catch(error){this.error.set(error instanceof Error?error.message:'No se pudo comprobar la configuración.');}
    finally{if(this.userId===userId){this.ready.set(true);void this.refreshUnread();}}
  }
  async refreshUnread(){
    const user=this.userId;if(!user)return;
    try{const result=await this.request<{count:number}>('/admin-api/profile/notifications/unread-count');if(user===this.userId)this.unread.set(result.count);}catch{/* Los avisos guardados siguen disponibles cuando vuelva la conexión. */}
  }
  async enable(){
    if(!this.supported||!this.enabled()||!this.userId||this.busy())return;
    const userId=this.userId;
    this.busy.set(true);this.error.set('');this.message.set('');
    try{
      // El permiso se solicita directamente desde el toque del usuario, antes de otras peticiones.
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw new Error(permission==='denied'?'El permiso quedó bloqueado. Actívalo en los ajustes de notificaciones del teléfono o del navegador.':'No se activó el permiso. Puedes intentarlo cuando quieras.');
      const subscription=await this.sw.requestSubscription({serverPublicKey:this.publicKey});
      if(this.userId!==userId)throw new Error('La sesión cambió. Vuelve a activar las notificaciones desde tu cuenta.');
      await this.request('/admin-api/push/subscriptions','POST',subscription.toJSON());
      localStorage.setItem('gatherly-push-user',userId);
      this.active.set(true);this.message.set('Notificaciones activadas en este dispositivo. Pulsa «Enviar prueba» para comprobarlas.');
    }catch(error){this.error.set(error instanceof Error?error.message:'No se pudieron activar las notificaciones.');}
    finally{this.busy.set(false);}
  }
  async disable(){
    if(this.busy())return;this.busy.set(true);this.error.set('');this.message.set('');
    try{await this.detach();this.message.set('Notificaciones desactivadas en este dispositivo. Los avisos siguen guardándose en tu perfil.');}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo desactivar la suscripción.');}
    finally{this.busy.set(false);}
  }
  async detach(){
    try{
      if(this.supported){
        const subscription=await firstValueFrom(this.sw.subscription.pipe(timeout(5000)));
        if(subscription){
          try{await this.request('/admin-api/push/subscriptions','DELETE',{endpoint:subscription.endpoint});}
          finally{await this.sw.unsubscribe();}
        }
      }
    }finally{localStorage.removeItem('gatherly-push-user');this.active.set(false);}
  }
  async signOut(){
    this.userId=null;
    try{await this.detach();}catch{/* No se bloquea el cierre de sesión si el dispositivo está sin conexión. */}
    this.userId=null;this.unread.set(0);this.enabled.set(false);this.ready.set(false);
  }
  async test(){
    if(this.busy())return;this.busy.set(true);this.error.set('');this.message.set('');
    try{
      const subscription=await firstValueFrom(this.sw.subscription.pipe(timeout(10000)));
      if(!subscription)throw new Error('Activa primero las notificaciones en este dispositivo.');
      await this.request('/admin-api/push/test','POST',{endpoint:subscription.endpoint});
      this.message.set('El proveedor aceptó la prueba. Revisa las notificaciones del teléfono; el modo No molestar o los ajustes del sistema pueden silenciarlas.');
    }catch(error){this.error.set(error instanceof Error?error.message:'No se pudo enviar la prueba.');}
    finally{this.busy.set(false);}
  }
}
