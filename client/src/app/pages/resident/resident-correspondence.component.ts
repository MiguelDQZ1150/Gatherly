import {Component,EventEmitter,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {ResidentService,type ResidentCorrespondence} from './resident.service';

@Component({selector:'app-resident-correspondence',standalone:true,imports: [BrandComponent, IconComponent],templateUrl:'./resident-correspondence.component.html',styleUrl:'./resident.component.css'})
export class ResidentCorrespondenceComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  items=signal<ResidentCorrespondence[]>([]);loading=signal(true);error=signal('');
  constructor(private readonly service:ResidentService){}
  ngOnInit(){void this.load()}
  get pendingCount(){return this.items().filter(item=>!item.entregada_en).length}
  async load(){this.loading.set(true);this.error.set('');try{this.items.set(await this.service.correspondence())}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar la correspondencia.')}finally{this.loading.set(false)}}
  formatDate(value:string){return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}
}
