import { Component, EventEmitter, Input, OnInit, Output, signal } from '@angular/core';
import { UI, type Tone } from '../../shared/ui';
import { FormsModule } from '@angular/forms';
import type { GatherlyProfile } from '../../auth.service';
import { VisitsService, type VisitDestination, type VisitRequest, type VisitResident } from './visits.service';

@Component({selector:'app-visits',standalone:true,imports: [...UI, FormsModule],templateUrl:'./visits.component.html'})
export class VisitsComponent implements OnInit {
  @Input({required:true}) profile!:GatherlyProfile;
  @Output() back=new EventEmitter<void>();
  destinations=signal<VisitDestination[]>([]);
  requests=signal<VisitRequest[]>([]);
  loading=signal(true);
  saving=signal(false);
  error=signal('');
  success=signal('');
  selectedTower='';
  selectedApartment='';
  visitorName='';
  identification='';
  towers: Array<{id:string;name:string}> = [];
  // Registro de una autorización recibida por llamada (CU-016).
  callFor=signal<VisitRequest|null>(null);
  callResidents=signal<VisitResident[]>([]);
  callResident='';
  callDecision:'autorizada'|'denegada'='autorizada';
  callReason='';
  busyId=signal('');
  listError=signal('');
  listSuccess=signal('');

  constructor(private readonly service:VisitsService){}
  ngOnInit(){void this.load();}
  get filteredDestinations(){return this.destinations().filter(item=>item.torre_id===this.selectedTower);}
  async load(){
    this.loading.set(true);this.error.set('');
    try{
      const [destinations,requests]=await Promise.all([this.service.destinations(),this.service.requests()]);
      this.destinations.set(destinations);this.requests.set(requests);
      this.towers=Array.from(new Map(destinations.map(item=>[item.torre_id,{id:item.torre_id,name:item.torre}])).values());
      if(!this.selectedTower&&this.towers.length)this.selectedTower=this.towers[0].id;
    }catch(error){this.error.set(error instanceof Error?error.message:'No se pudieron cargar las visitas.');}
    finally{this.loading.set(false);}
  }
  towerChanged(){this.selectedApartment='';}
  async submit(){
    this.error.set('');this.success.set('');
    if(!this.selectedApartment){this.error.set('Selecciona el apartamento de destino.');return;}
    this.saving.set(true);
    try{
      const result=await this.service.create({nombreVisitante:this.visitorName.trim(),identificacion:this.identification.trim(),apartamentoId:this.selectedApartment});
      this.success.set(`Solicitud enviada a ${result.residentesNotificados} residente${result.residentesNotificados===1?'':'s'} del apartamento.`);
      this.visitorName='';this.identification='';this.selectedApartment='';
      await this.load();
    }catch(error){this.error.set(error instanceof Error?error.message:'No se pudo enviar la solicitud.');}
    finally{this.saving.set(false);}
  }
  async openCall(request:VisitRequest){
    this.listError.set('');this.listSuccess.set('');
    this.callFor.set(request);this.callResident='';this.callDecision='autorizada';this.callReason='';this.callResidents.set([]);
    try{
      const residents=await this.service.residents(request.id);
      this.callResidents.set(residents);
      if(residents.length===1)this.callResident=residents[0].id;
    }catch(error){this.listError.set(error instanceof Error?error.message:'No se pudieron cargar los residentes.');}
  }
  closeCall(){this.callFor.set(null);}
  async saveCall(){
    const request=this.callFor();if(!request)return;
    if(!this.callResident){this.listError.set('Selecciona con quién hablaste.');return;}
    if(this.callDecision==='denegada'&&this.callReason.trim().length<2){this.listError.set('Escribe el motivo que dio el residente.');return;}
    this.busyId.set(request.id);this.listError.set('');
    try{
      const result=await this.service.phoneDecision(request.id,{residenteId:this.callResident,decision:this.callDecision,motivo:this.callReason.trim()});
      this.listSuccess.set(`Decisión registrada: ${result.residente} ${result.decision==='autorizada'?'autorizó':'denegó'} la visita de ${request.visitante_nombre}.`);
      this.callFor.set(null);await this.load();
    }catch(error){this.listError.set(error instanceof Error?error.message:'No se pudo registrar la llamada.');}
    finally{this.busyId.set('');}
  }
  async registerEntry(request:VisitRequest){await this.move(request,'entry',`Ingreso de ${request.visitante_nombre} registrado.`);}
  async registerExit(request:VisitRequest){await this.move(request,'exit',`Salida de ${request.visitante_nombre} registrada.`);}
  private async move(request:VisitRequest,action:'entry'|'exit',message:string){
    this.busyId.set(request.id);this.listError.set('');this.listSuccess.set('');
    try{await this.service[action](request.id);this.listSuccess.set(message);await this.load();}
    catch(error){this.listError.set(error instanceof Error?error.message:'No se pudo actualizar la visita.');}
    finally{this.busyId.set('');}
  }
  statusTone(request:VisitRequest):Tone{
    if(request.salida_en)return 'neutral';
    if(request.ingreso_en)return 'success';
    if(request.decision==='autorizada')return 'info';
    if(request.decision==='denegada')return 'danger';
    return 'warning';
  }
  statusLabel(request:VisitRequest){
    if(request.salida_en)return 'Salió';
    if(request.ingreso_en)return 'Dentro del conjunto';
    if(request.decision==='autorizada')return 'Autorizada';
    if(request.decision==='denegada')return 'Denegada';
    return 'Esperando al residente';
  }
  formatDate(value:string){return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}
}
