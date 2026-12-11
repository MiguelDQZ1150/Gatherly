import {Injectable,NgZone,signal} from '@angular/core';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{outcome:'accepted'|'dismissed'}>;
}

/** Conserva la invitación del navegador aunque se cambie de pantalla. */
@Injectable({providedIn:'root'})
export class PwaInstallService {
  readonly installed=signal(window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & {standalone?:boolean}).standalone);
  readonly available=signal(false);
  readonly busy=signal(false);
  readonly message=signal('');
  private invitation:InstallPromptEvent|null=null;

  constructor(private readonly zone:NgZone){
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault();
      this.zone.run(()=>{this.invitation=event as InstallPromptEvent;this.available.set(true)});
    });
    window.addEventListener('appinstalled',()=>this.zone.run(()=>{
      this.installed.set(true);this.available.set(false);this.invitation=null;
      this.message.set('Gatherly ya está instalada. Puedes abrirla desde su icono.');
    }));
  }

  async install():Promise<boolean>{
    if(this.installed()||this.busy())return true;
    const invitation=this.invitation;
    if(!invitation)return false;
    this.busy.set(true);this.message.set('');
    try{
      await invitation.prompt();
      const choice=await invitation.userChoice;
      this.message.set(choice.outcome==='accepted'?'Instalación solicitada. Sigue las indicaciones de tu dispositivo.':'Puedes instalar Gatherly cuando quieras desde esta página o el menú de tu navegador.');
    }catch{
      this.message.set('No se pudo abrir la instalación. Puedes intentarlo desde el menú de tu navegador.');
    }finally{
      this.invitation=null;this.available.set(false);this.busy.set(false);
    }
    return true;
  }
}
