import { environment } from '../../../environments/environment';
import {Injectable,inject} from '@angular/core';
import {SUPABASE_CLIENT} from '../../supabase-client';
import type {GatherlyProfile,GatherlyRole} from '../../auth.service';

export interface ProfileResidence{conjunto:string;torre:string;apartamento:string;relacion:string}
export interface ProfileDetails extends GatherlyProfile{telefono:string;residencias:ProfileResidence[]}
export interface ProfileNotification{id:string;tipo:string;mensaje:string;creada_en:string;leida_en:string|null;visita_id:string|null;correspondencia_id:string|null;reserva_id:string|null;comunicado_id:string|null;novedad_id:string|null}
interface ProfileResponse{id:string;nombre:string;correo:string;rol:GatherlyRole;telefono:string;residencias:ProfileResidence[]}
@Injectable({providedIn:'root'})
export class ProfileService{
  private readonly auth=inject(SUPABASE_CLIENT).auth;
  private async request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const {data}=await this.auth.getSession();const token=data.session?.access_token;
    if(!token)throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response=await fetch(environment.apiUrl + '/admin-api/profile'+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof result.message==='string'?result.message:'No se pudo completar la operaciÃ³n.');
    return result as T;
  }
  async details(){const data=await this.request<ProfileResponse>('/');return {id:data.id,name:data.nombre,email:data.correo,role:data.rol,telefono:data.telefono,residencias:data.residencias} as ProfileDetails}
  save(input:{nombre:string;telefono:string}){return this.request<{nombre:string;telefono:string}>('/','PATCH',input)}
  notifications(){return this.request<ProfileNotification[]>('/notifications')}
  markRead(id:string){return this.request<{id:string;leida_en?:string;yaLeida?:boolean}>(`/notifications/${id}/read`,'PUT')}
  updatePassword(password:string){return this.auth.updateUser({password})}
  refreshAuthProfile(){return this.auth.getUser()}
}
