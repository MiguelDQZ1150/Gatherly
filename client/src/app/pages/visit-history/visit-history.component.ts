import {Component,EventEmitter,Input,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {FormsModule} from '@angular/forms';
import {VisitsService,type VisitHistoryRecord} from '../visits/visits.service';

@Component({selector:'app-visit-history',standalone:true,imports: [BrandComponent, IconComponent, FormsModule],templateUrl:'./visit-history.component.html',styleUrl:'./visit-history.component.css'})
export class VisitHistoryComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  /** Rol de quien consulta: el historial también lo abre la administración. */
  @Input() role: string | null = 'portero';
  records=signal<VisitHistoryRecord[]>([]);loading=signal(true);error=signal('');
  search='';statusFilter='';dateFrom='';dateTo='';
  constructor(private readonly service:VisitsService){}
  ngOnInit(){void this.load()}
  async load(){this.loading.set(true);this.error.set('');try{this.records.set(await this.service.history())}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar el historial.')}finally{this.loading.set(false)}}
  get filtered(){
    const needle=this.search.trim().toLocaleLowerCase('es');
    return this.records().filter(record=>{
      const text=[record.visitante_nombre,record.identificacion,record.torre,record.apartamento,record.registrada_por,record.decidida_por].filter(Boolean).join(' ').toLocaleLowerCase('es');
      const date=this.localDate(record.solicitada_en);
      return (!needle||text.includes(needle))&&(!this.statusFilter||this.statusCode(record)===this.statusFilter)&&(!this.dateFrom||date>=this.dateFrom)&&(!this.dateTo||date<=this.dateTo);
    });
  }
  statusCode(record:VisitHistoryRecord){if(record.salida_en)return 'salida';if(record.ingreso_en)return 'ingreso';if(record.decision==='autorizada')return 'autorizada';if(record.decision==='denegada')return 'denegada';return 'pendiente'}
  statusLabel(record:VisitHistoryRecord){switch(this.statusCode(record)){case 'salida':return 'Salida registrada';case 'ingreso':return 'Ingreso registrado';case 'autorizada':return 'Autorizada · pendiente ingreso';case 'denegada':return 'Denegada';default:return 'Pendiente autorización'}}
  formatDate(value:string|null){return value?new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—'}
  localDate(value:string){const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
}
