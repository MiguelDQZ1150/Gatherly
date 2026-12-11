import {ChangeDetectionStrategy,Component,inject,output,signal} from '@angular/core';
import {BrandComponent} from '../../shared/brand/brand.component';
import {IconComponent} from '../../shared/icon/icon.component';
import {PwaInstallService} from '../../pwa-install.service';
import {ModalComponent} from '../../shared/ui/modal.component';

@Component({selector:'app-landing',standalone:true,imports:[BrandComponent,IconComponent,ModalComponent],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./landing.component.html',styleUrl:'./landing.component.css'})
export class LandingComponent {
  readonly enter=output<void>();
  readonly pwa=inject(PwaInstallService);
  readonly guideOpen=signal(false);
  readonly copyMessage=signal('');
  readonly installUrl=new URL('/',location.href).href;
  get guideTitle(){
    if(this.pwa.requested())return 'Instalación solicitada';
    if(this.pwa.platform.embedded)return 'Abre Gatherly en tu navegador';
    return this.pwa.platform.os==='ios'?'Instalar en iPhone o iPad':this.pwa.platform.os==='android'?'Instalar en Android':this.pwa.platform.os==='macos'?'Instalar en Mac':'Instalar en este computador';
  }
  get steps():string[]{
    const {os,browser}=this.pwa.platform;
    if(os==='ios')return ['Abre este enlace en Safari. Si estás dentro de otra aplicación, copia el enlace y pégalo en Safari.','Toca Compartir y elige «Añadir a pantalla de inicio». Si no aparece, revisa «Editar acciones» o las opciones adicionales del menú.','Si aparece «Abrir como app web», déjalo activado y pulsa «Añadir». Abre Gatherly desde el icono de la pantalla de inicio.'];
    if(os==='android'){
      if(browser==='samsung')return ['Abre este enlace en Samsung Internet, fuera de WhatsApp u otras aplicaciones.','Abre el menú del navegador y busca «Añadir página a» o «Añadir a pantalla de inicio». Si aparece la opción de instalar como aplicación, selecciónala.','Confirma la instalación y busca Gatherly en tus aplicaciones o en la pantalla de inicio. Si tu navegador no ofrece instalar, abre el enlace en Chrome.'];
      if(browser==='firefox')return ['Abre este enlace directamente en Firefox para Android.','Abre el menú del navegador y elige «Instalar» o «Añadir a pantalla de inicio», según la versión.','Confirma la acción y busca el icono de Gatherly en la pantalla de inicio. Si tu versión no ofrece instalar, abre el enlace en Chrome.'];
      return ['Abre este enlace directamente en Chrome o Edge, fuera del navegador integrado de otras aplicaciones.','Abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio». Si se ofrecen aplicación y acceso directo, elige instalar la aplicación.','Confirma la acción y espera a que aparezca Gatherly en tus aplicaciones o en la pantalla de inicio. Si ya estaba instalada, ábrela desde su icono.'];
    }
    if(os==='macos'&&browser==='safari')return ['Abre este enlace en Safari actualizado.','En el menú Archivo o Compartir, elige «Añadir al Dock», si está disponible.','Confirma el nombre Gatherly y pulsa «Añadir». Si no aparece esta opción, abre el enlace en Chrome o Edge y usa su opción de instalar.'];
    return ['Abre este enlace directamente en Chrome o Edge.','Pulsa el icono de instalación de la barra de direcciones o busca la opción de instalar Gatherly en el menú del navegador.','Confirma la instalación. Si tu navegador no permite instalar aplicaciones web, puedes usar Gatherly desde el navegador.'];
  }
  async install(){
    if(this.pwa.installed()){this.enter.emit();return;}
    const result=await this.pwa.install();
    if(result==='guide'||result==='requested'){this.copyMessage.set('');this.guideOpen.set(true);}
  }
  async copyLink(){
    try{await navigator.clipboard.writeText(this.installUrl);this.copyMessage.set('Enlace copiado. Pégalo en el navegador de tu dispositivo.');}
    catch{this.copyMessage.set('Mantén pulsado el enlace de abajo o selecciónalo para copiarlo y abrirlo en tu navegador.');}
  }
}
