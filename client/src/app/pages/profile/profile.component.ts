import {Component,EventEmitter,Input,OnInit,Output,signal,inject,effect} from '@angular/core';
import { UI } from '../../shared/ui';
import type { IconName } from '../../shared/icon/icon.component';
import {FormsModule} from '@angular/forms';
import type {GatherlyProfile} from '../../auth.service';
import {ProfileService,type ProfileDetails,type ProfileNotification} from './profile.service';
import {DeviceNotificationsService} from '../../device-notifications.service';

type ProfileSection='overview'|'edit'|'notifications'|'password';
@Component({selector:'app-profile',standalone:true,imports: [...UI, FormsModule],templateUrl:'./profile.component.html',styleUrl:'./profile.component.css'})
export class ProfileComponent implements OnInit{
  readonly devicePush=inject(DeviceNotificationsService);
  @Input({required:true}) profile!:GatherlyProfile;
  @Output() back=new EventEmitter<void>();
  @Output() signedOut=new EventEmitter<void>();
  @Output() profileUpdated=new EventEmitter<GatherlyProfile>();
  readonly menu:{key:ProfileSection;label:string;icon:IconName}[]=[{key:'overview',label:'Resumen',icon:'user'},{key:'edit',label:'Editar información',icon:'pencil'},{key:'notifications',label:'Notificaciones',icon:'bell'},{key:'password',label:'Cambiar contraseña',icon:'lock'}];
  account=signal<ProfileDetails|null>(null);notifications=signal<ProfileNotification[]>([]);
  loading=signal(true);saving=signal(false);error=signal('');success=signal('');section:ProfileSection='overview';
  nameDraft='';phoneDraft='';newPassword='';confirmPassword='';
  constructor(private readonly service:ProfileService){effect(()=>{this.devicePush.incoming();if(this.section==='notifications')void this.loadNotifications();});}
  ngOnInit(){if(new URLSearchParams(location.search).get('seccion')==='notifications')this.section='notifications';void this.loadProfile()}
  get displayName(){return this.account()?.name??this.profile.name}
  get roleLabel(){return ({administrador:'Administrador',residente:'Residente',mantenimiento:'Mantenimiento',portero:'Portero'} as Record<string,string>)[this.account()?.role??this.profile.role??'']??'Usuario'}
  get unreadCount(){return this.notifications().filter(item=>!item.leida_en).length}
  async loadProfile(){this.loading.set(true);this.error.set('');try{this.account.set(await this.service.details());void this.loadNotifications()}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo cargar tu perfil.')}finally{this.loading.set(false)}}
  open(section:ProfileSection){this.section=section;this.error.set('');this.success.set('');if(section==='edit'){this.nameDraft=this.account()?.name??this.profile.name;this.phoneDraft=this.account()?.telefono??''}if(section==='notifications')void this.loadNotifications()}
  async loadNotifications(){try{this.notifications.set(await this.service.notifications())}catch(error){this.error.set(error instanceof Error?error.message:'No se pudieron cargar las notificaciones.')}}
  async saveProfile(){this.error.set('');this.success.set('');this.saving.set(true);try{const saved=await this.service.save({nombre:this.nameDraft.trim(),telefono:this.phoneDraft.trim()});const current=this.account();if(current)this.account.set({...current,name:saved.nombre,telefono:saved.telefono});this.profileUpdated.emit({...this.profile,name:saved.nombre});this.success.set('Tu información quedó actualizada.');this.section='overview'}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo guardar tu perfil.')}finally{this.saving.set(false)}}
  async markRead(item:ProfileNotification){if(item.leida_en)return;try{await this.service.markRead(item.id);this.notifications.update(list=>list.map(note=>note.id===item.id?{...note,leida_en:new Date().toISOString()}:note));void this.devicePush.refreshUnread()}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo marcar la notificación como leída.')}}
  async changePassword(){this.error.set('');this.success.set('');if(this.newPassword.length<8){this.error.set('La contraseña debe tener al menos 8 caracteres.');return}if(this.newPassword!==this.confirmPassword){this.error.set('Las contraseñas no coinciden.');return}this.saving.set(true);try{const {error}=await this.service.updatePassword(this.newPassword);if(error)throw new Error(error.message);this.newPassword='';this.confirmPassword='';this.success.set('La contraseña se actualizó correctamente.')}catch(error){this.error.set(error instanceof Error?error.message:'No se pudo actualizar la contraseña.')}finally{this.saving.set(false)}}
  notificationLabel(item:ProfileNotification){const labels:Record<string,string>={solicitud_visita:'Solicitud de visita',decision_visita:'Respuesta de visita',correspondencia_recibida:'Correspondencia recibida',correspondencia_entregada:'Correspondencia entregada',reserva_solicitada:'Solicitud de reserva',reserva_aprobada:'Reserva aprobada',reserva_rechazada:'Reserva rechazada',reserva_cancelada:'Reserva cancelada',reserva_comunitaria:'Actividad comunitaria',comunicado_publicado:'Comunicado',novedad_reportada:'Novedad reportada',mantenimiento_asignado:'Trabajo asignado',mantenimiento_reasignado:'Trabajo reasignado',mantenimiento_revision:'Trabajo por verificar',mantenimiento_devuelto:'Trabajo devuelto',novedad_cerrada:'Novedad cerrada'};return labels[item.tipo]??'Notificación'}
}
