import {ChangeDetectionStrategy,Component,inject,output} from '@angular/core';
import {BrandComponent} from '../../shared/brand/brand.component';
import {IconComponent} from '../../shared/icon/icon.component';
import {PwaInstallService} from '../../pwa-install.service';

@Component({selector:'app-landing',standalone:true,imports:[BrandComponent,IconComponent],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./landing.component.html',styleUrl:'./landing.component.css'})
export class LandingComponent {
  readonly enter=output<void>();
  readonly pwa=inject(PwaInstallService);
  async install(){
    if(!await this.pwa.install()){
      const guide=document.getElementById('instalar');
      guide?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
      guide?.focus({preventScroll:true});
    }
  }
}
