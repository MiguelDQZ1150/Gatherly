import {Component,EventEmitter,OnInit,Output,signal} from '@angular/core';
import { UI } from '../../shared/ui';
import {FormsModule} from '@angular/forms';
import {ResidentService,type PendingVisit} from './resident.service';

@Component({selector:'app-resident-visits',standalone:true,imports:[...UI, FormsModule],templateUrl:'./resident-visits.component.html'})
export class ResidentVisitsComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  @Output() historyRequested=new EventEmitter<void>();
  requests=signal<PendingVisit[]>([]);loading=signal(true);saving=signal(false);error=signal('');notice=signal('');
  rejectingId='';reason='';
  constructor(private readonly service:ResidentService){}
  ngOnInit(){void this.load()}
  async load(){this.loading.set(true);this.error.set('');try{this.requests.set(await this.service.pendingVisits())}catch(error){this.error.set(error instanceof Error?error.message:'No se pudieron cargar las solicitudes.')}finally{this.loading.set(false)}}
  get rejecting(){return this.rejectingId?this.requests().find(row=>row.id===this.rejectingId)??null:null}
  reject(item:PendingVisit){this.rejectingId=item.id;this.reason='';this.error.set('')}
  cancelReject(){this.rejectingId='';this.reason=''}
  async decide(item:PendingVisit,decision:'autorizada'|'denegada'){
    this.saving.set(true);this.error.set('');this.notice.set('');
    try{await this.service.decideVisit(item.id,decision,this.reason.trim());this.requests.update(rows=>rows.filter(row=>row.id!==item.id));this.rejectingId='';this.notice.set(decision==='autorizada'?`Autorizaste la visita de ${item.visitante_nombre}.`:`Denegaste la visita de ${item.visitante_nombre}.`)}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo guardar tu respuesta.')}
    finally{this.saving.set(false)}
  }
}
