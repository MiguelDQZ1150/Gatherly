import { Component, EventEmitter, Input, OnInit, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GatherlyProfile } from '../../auth.service';
import { VisitsService, type VisitDestination, type VisitRequest } from './visits.service';

@Component({selector:'app-visits',standalone:true,imports:[FormsModule],templateUrl:'./visits.component.html',styleUrl:'./visits.component.css'})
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
  statusLabel(request:VisitRequest){
    if(request.decision==='autorizada')return 'Autorizada';
    if(request.decision==='denegada')return 'Denegada';
    return 'Esperando al residente';
  }
  formatDate(value:string){return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}
}
