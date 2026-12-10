import {Component,EventEmitter,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {ResidentService} from './resident.service';

@Component({selector:'app-resident-access',standalone:true,imports: [BrandComponent, IconComponent],templateUrl:'./resident-access.component.html',styleUrl:'./resident.component.css'})
export class ResidentAccessComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  @Output() visitsRequested=new EventEmitter<void>();
  @Output() correspondenceRequested=new EventEmitter<void>();
  pendingVisits=signal(0);pendingCorrespondence=signal(0);loading=signal(true);error=signal('');
  constructor(private readonly service:ResidentService){}
  ngOnInit(){void this.load()}
  async load(){this.loading.set(true);this.error.set('');const [visits,packages]=await Promise.allSettled([this.service.pendingVisits(),this.service.correspondence()]);if(visits.status==='fulfilled')this.pendingVisits.set(visits.value.length);if(packages.status==='fulfilled')this.pendingCorrespondence.set(packages.value.filter(item=>!item.entregada_en).length);if(visits.status==='rejected'&&packages.status==='rejected')this.error.set('No se pudieron cargar las solicitudes y la correspondencia.');this.loading.set(false)}
}
