import {Injectable,NgZone,signal} from '@angular/core';
import {detectInstallPlatform} from './pwa-install-platform';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void|{outcome:'accepted'|'dismissed'}>;
  userChoice?: Promise<{outcome:'accepted'|'dismissed'}>;
}
export type InstallResult='requested'|'dismissed'|'guide'|'running'|'busy';

/** Conserva la invitación del navegador aunque se cambie de pantalla. */
@Injectable({providedIn:'root'})
export class PwaInstallService {
  readonly installed=signal(window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & {standalone?:boolean}).standalone);
  readonly available=signal(false);
  readonly busy=signal(false);
  readonly message=signal('');
  readonly requested=signal(false);
  readonly platform=detectInstallPlatform(navigator);
  private invitation:InstallPromptEvent|null=null;

  constructor(private readonly zone:NgZone){
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault();
      this.zone.run(()=>{this.invitation=event as InstallPromptEvent;this.available.set(true);this.requested.set(false);this.message.set('')});
    });
    window.addEventListener('appinstalled',()=>this.zone.run(()=>{
      // En Android esta señal puede llegar antes de que termine de crearse la WebAPK.
      this.requested.set(true);this.available.set(false);this.invitation=null;
      this.message.set('El navegador aceptó la instalación. Busca Gatherly entre tus aplicaciones o en la pantalla de inicio; el icono puede tardar en aparecer.');
    }));
    const mode=window.matchMedia('(display-mode: standalone)');
    const updateMode=(event:MediaQueryListEvent)=>this.zone.run(()=>this.installed.set(event.matches));
    if(mode.addEventListener)mode.addEventListener('change',updateMode);else mode.addListener(updateMode);
  }

  async install():Promise<InstallResult>{
    if(this.installed())return 'running';
    if(this.busy())return 'busy';
    const invitation=this.invitation;
    if(!invitation)return 'guide';
    this.busy.set(true);this.message.set('');
    this.invitation=null;this.available.set(false);
    try{
      const choice=(await invitation.prompt())??(await invitation.userChoice);
      if(!choice)throw new Error('El navegador no confirmó la solicitud de instalación.');
      this.requested.set(choice.outcome==='accepted');
      this.message.set(choice.outcome==='accepted'?'Instalación solicitada. El navegador debe terminar de añadir Gatherly; busca su icono en tus aplicaciones o en la pantalla de inicio.':'Cancelaste la instalación. Puedes volver a intentarlo desde el menú de tu navegador.');
      return choice.outcome==='accepted'?'requested':'dismissed';
    }catch{
      this.message.set('No se pudo abrir la instalación. Puedes intentarlo desde el menú de tu navegador.');
      return 'guide';
    }finally{
      this.invitation=null;this.available.set(false);this.busy.set(false);
    }
  }
}
