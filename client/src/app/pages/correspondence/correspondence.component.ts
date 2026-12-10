import {Component,EventEmitter,Input,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {FormsModule} from '@angular/forms';
import type {GatherlyProfile} from '../../auth.service';
import {CorrespondenceService,type CorrespondenceDestination,type CorrespondenceItem,type CorrespondenceReceipt} from './correspondence.service';
import {SignaturePadComponent} from './signature-pad.component';

@Component({selector:'app-correspondence',standalone:true,imports: [BrandComponent, IconComponent, FormsModule,SignaturePadComponent],templateUrl:'./correspondence.component.html',styleUrl:'./correspondence.component.css'})
export class CorrespondenceComponent implements OnInit{
  @Input({required:true}) profile!:GatherlyProfile;
  @Output() back=new EventEmitter<void>();
  destinations=signal<CorrespondenceDestination[]>([]);items=signal<CorrespondenceItem[]>([]);
  loading=signal(true);saving=signal(false);error=signal('');success=signal('');deliveryError=signal('');
  towers:Array<{id:string;name:string}>=[];selectedTower='';selectedApartment='';recipient='';description='';
  deliveryId='';receiverName='';receiverIdentification='';signature='';
  receipt=signal<CorrespondenceReceipt|null>(null);receiptLoading=signal(false);
  constructor(private readonly service:CorrespondenceService){}
  ngOnInit(){void this.load()}
  get filteredDestinations(){return this.destinations().filter(item=>item.torre_id===this.selectedTower)}
  get pendingCount(){return this.items().filter(item=>!item.entregada_en).length}
  async load(){
    this.loading.set(true);this.error.set('');
    try{const [destinations,items]=await Promise.all([this.service.destinations(),this.service.items()]);this.destinations.set(destinations);this.items.set(items);this.towers=Array.from(new Map(destinations.map(item=>[item.torre_id,{id:item.torre_id,name:item.torre}])).values());if(!this.selectedTower&&this.towers.length)this.selectedTower=this.towers[0].id}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar la correspondencia.')}
    finally{this.loading.set(false)}
  }
  towerChanged(){this.selectedApartment=''}
  async receive(){
    this.error.set('');this.success.set('');if(!this.selectedApartment){this.error.set('Selecciona el apartamento de destino.');return}
    this.saving.set(true);
    try{const result=await this.service.receive({apartamentoId:this.selectedApartment,destinatarioNombre:this.recipient.trim(),descripcion:this.description.trim()});this.success.set(`Paquete registrado. Se notificó a ${result.residentesNotificados} residente${result.residentesNotificados===1?'':'s'}.`);this.recipient='';this.description='';this.selectedApartment='';await this.load()}
    catch(error){this.error.set(error instanceof Error?error.message:'No se pudo registrar el paquete.')}
    finally{this.saving.set(false)}
  }
  startDelivery(item:CorrespondenceItem){this.deliveryId=item.id;this.receiverName='';this.receiverIdentification='';this.signature='';this.deliveryError.set('')}
  cancelDelivery(){this.deliveryId='';this.receiverName='';this.receiverIdentification='';this.signature='';this.deliveryError.set('')}
  async confirmDelivery(item:CorrespondenceItem){
    this.deliveryError.set('');if(this.receiverName.trim().length<2){this.deliveryError.set('Escribe el nombre de quien recibe el paquete.');return}if(this.receiverIdentification.trim().length<3){this.deliveryError.set('Escribe el número de identificación de quien recibe.');return}if(!this.signature){this.deliveryError.set('Solicita la firma en el recuadro antes de confirmar.');return}
    this.saving.set(true);
    try{await this.service.deliver(item.id,this.receiverName.trim(),this.receiverIdentification.trim(),this.signature);this.success.set(`Entrega confirmada a ${this.receiverName.trim()}.`);this.cancelDelivery();await this.load()}
    catch(error){this.deliveryError.set(error instanceof Error?error.message:'No se pudo registrar la entrega.')}
    finally{this.saving.set(false)}
  }
  async toggleReceipt(item:CorrespondenceItem){if(this.receipt()?.id===item.id){this.receipt.set(null);return}this.receipt.set(null);this.receiptLoading.set(true);this.deliveryError.set('');try{this.receipt.set(await this.service.receipt(item.id))}catch(error){this.deliveryError.set(error instanceof Error?error.message:'No se pudo cargar el comprobante.')}finally{this.receiptLoading.set(false)}}
  formatDate(value:string){return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}
}
