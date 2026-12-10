import {Component,EventEmitter,HostListener,OnInit,Output,signal} from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { BrandComponent } from '../../shared/brand/brand.component';
import {FormsModule} from '@angular/forms';
import {ResidentService,type FamilyMember,type ResidentApartment,type ApartmentMaintenanceRecord} from './resident.service';

@Component({selector:'app-resident-apartment',standalone:true,imports: [BrandComponent, IconComponent, FormsModule],templateUrl:'./resident-apartment.component.html',styleUrl:'./resident.component.css'})
export class ResidentApartmentComponent implements OnInit{
  @Output() back=new EventEmitter<void>();
  apartments=signal<ResidentApartment[]>([]);family=signal<FamilyMember[]>([]);maintenance=signal<ApartmentMaintenanceRecord[]>([]);
  loading=signal(true);saving=signal(false);error=signal('');notice=signal('');
  selectedApartmentId='';name='';identification='';email='';
  showFamilyModal=false;
  constructor(private readonly service:ResidentService){}
  ngOnInit(){void this.loadApartments()}
  get selected(){return this.apartments().find(item=>item.id===this.selectedApartmentId)??null}
  async loadApartments(){this.loading.set(true);this.error.set('');try{const apartments=await this.service.apartments();this.apartments.set(apartments);if(!this.selectedApartmentId&&apartments.length)this.selectedApartmentId=apartments[0].id;if(this.selectedApartmentId)await Promise.all([this.loadFamily(),this.loadMaintenance()])}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar tu apartamento.')}finally{this.loading.set(false)}}
  async selectApartment(id:string){this.selectedApartmentId=id;this.notice.set('');await Promise.all([this.loadFamily(),this.loadMaintenance()])}
  async loadFamily(){if(!this.selectedApartmentId){this.family.set([]);return}try{this.family.set(await this.service.family(this.selectedApartmentId))}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar el grupo familiar.')}}
  async loadMaintenance(){if(!this.selectedApartmentId){this.maintenance.set([]);return}try{this.maintenance.set(await this.service.maintenance(this.selectedApartmentId))}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar el historial de mantenimiento.')}}
  maintenanceState(state:string){return ({reportada:'Reportada',asignada:'Asignada',en_proceso:'En proceso',pendiente_verificacion:'En verificación',cerrada:'Finalizada'} as Record<string,string>)[state]??state}
  formatDate(value:string|null){return value?new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—'}
  openFamilyModal(){this.error.set('');this.name='';this.identification='';this.email='';this.showFamilyModal=true}
  closeFamilyModal(){if(this.saving())return;this.showFamilyModal=false;this.error.set('')}
  @HostListener('document:keydown.escape') onEscape(){if(this.showFamilyModal)this.closeFamilyModal()}
  async add(){this.error.set('');this.notice.set('');if(!this.selectedApartmentId)return;this.saving.set(true);try{const member=await this.service.addFamily(this.selectedApartmentId,{nombre:this.name.trim(),identificacion:this.identification.trim(),correo:this.email.trim()});this.family.update(rows=>[...rows,member].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')));this.name='';this.identification='';this.email='';this.showFamilyModal=false;this.notice.set(`${member.nombre} quedó agregado al grupo familiar.`)}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo agregar a esta persona.')}finally{this.saving.set(false)}}
  async remove(member:FamilyMember){if(!this.selectedApartmentId||!window.confirm(`¿Desvincular a ${member.nombre} del grupo familiar?`))return;this.error.set('');this.notice.set('');try{await this.service.removeFamily(this.selectedApartmentId,member.id);this.family.update(rows=>rows.filter(row=>row.id!==member.id));this.notice.set(`${member.nombre} fue desvinculado del grupo familiar.`)}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo desvincular a esta persona.')}}
}
