import {Component,EventEmitter,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {FormsModule} from '@angular/forms';
import {ResidentService,type PendingVisit} from './resident.service';

@Component({selector:'app-resident-visits',standalone:true,imports: [BrandComponent, IconComponent, FormsModule],templateUrl:'./resident-visits.component.html',styleUrl:'./resident.component.css'})
export class ResidentVisitsComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  requests=signal<PendingVisit[]>([]);loading=signal(true);saving=signal(false);error=signal('');notice=signal('');
  rejectingId='';reason='';
  constructor(private readonly service:ResidentService){}
  ngOnInit(){void this.load()}
  async load(){this.loading.set(true);this.error.set('');try{this.requests.set(await this.service.pendingVisits())}catch(error){this.error.set(error instanceof Error?error.message:'No se pudieron cargar las solicitudes.')}finally{this.loading.set(false)}}
  reject(item:PendingVisit){this.rejectingId=item.id;this.reason='';this.error.set('')}
  cancelReject(){this.rejectingId='';this.reason=''}
  async decide(item:PendingVisit,decision:'autorizada'|'denegada'){
    this.saving.set(true);this.error.set('');this.notice.set('');
    try{await this.service.decideVisit(item.id,decision,this.reason.trim());this.requests.update(rows=>rows.filter(row=>row.id!==item.id));this.rejectingId='';this.notice.set(decision==='autorizada'?`Autorizaste la visita de ${item.visitante_nombre}.`:`Denegaste la visita de ${item.visitante_nombre}.`)}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo guardar tu respuesta.')}
    finally{this.saving.set(false)}
  }
  formatDate(value:string){return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}
}
