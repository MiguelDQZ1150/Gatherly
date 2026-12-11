import {Component,Input,OnInit,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {UI} from '../../shared/ui';
import {CorrespondenceService,type CorrespondenceHistoryRecord} from '../correspondence/correspondence.service';
import {ResidentService} from '../resident/resident.service';

@Component({selector:'app-correspondence-history',standalone:true,imports:[...UI,FormsModule],templateUrl:'./correspondence-history.component.html'})
export class CorrespondenceHistoryComponent implements OnInit {
  @Input() role:string|null='portero';
  readonly records=signal<CorrespondenceHistoryRecord[]>([]);
  readonly loading=signal(true);
  readonly error=signal('');
  search='';statusFilter='';dateFrom='';dateTo='';
  constructor(private readonly service:CorrespondenceService,private readonly residentService:ResidentService){}
  ngOnInit(){void this.load()}
  async load(){
    this.loading.set(true);this.error.set('');
    try{this.records.set(await(this.role==='residente'?this.residentService.correspondenceHistory():this.service.history()))}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar el historial de correspondencia.')}
    finally{this.loading.set(false)}
  }
  get filtered(){
    const needle=this.search.trim().toLocaleLowerCase('es');
    return this.records().filter(record=>{
      const text=[record.destinatario_nombre,record.descripcion,record.torre,record.apartamento,record.receptor_nombre,record.recibido_por,record.entregado_por].filter(Boolean).join(' ').toLocaleLowerCase('es');
      const date=new Date(record.recibida_en);
      const day=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      const status=record.entregada_en?'entregada':'pendiente';
      return(!needle||text.includes(needle))&&(!this.statusFilter||status===this.statusFilter)&&(!this.dateFrom||day>=this.dateFrom)&&(!this.dateTo||day<=this.dateTo);
    });
  }
}
