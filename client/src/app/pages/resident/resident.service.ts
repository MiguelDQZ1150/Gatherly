import { environment } from '../../../environments/environment';
import {Injectable,inject} from '@angular/core';
import {SUPABASE_CLIENT} from '../../supabase-client';
import type {VisitHistoryRecord} from '../visits/visits.service';
import type {CorrespondenceHistoryRecord} from '../correspondence/correspondence.service';

export interface ResidentApartment{id:string;torre_id:string;torre:string;apartamento:string;piso:number|null;relacion:string}
export interface FamilyMember{id:string;nombre:string;identificacion:string;correo:string;registrado_en:string}
export interface PendingVisit{id:string;visitante_nombre:string;identificacion:string;solicitada_en:string;torre:string;apartamento:string;portero:string}
export interface ResidentCorrespondence{id:string;destinatario_nombre:string;descripcion:string;recibida_en:string;entregada_en:string|null;receptor_nombre:string|null;torre:string;apartamento:string;recibido_por:string;entregado_por:string|null}
export interface ApartmentMaintenanceRecord{id:string;descripcion:string;ubicacion:string;estado:string;reportada_en:string;categoria:string;iniciada_en:string|null;cerrada_en:string|null;resumen_consultable:string|null;tecnico:string|null;fotos_reporte:{path:string;url:string|null}[];bitacora:{id:string;tipo:string;descripcion:string;materiales:string|null;registrada_en:string;fotos:{path:string;url:string|null}[]}[]}
@Injectable({providedIn:'root'})
export class ResidentService{
  private readonly auth=inject(SUPABASE_CLIENT).auth;
  private async request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const {data}=await this.auth.getSession();const token=data.session?.access_token;
    if(!token)throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response=await fetch(environment.apiUrl + '/admin-api/resident'+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof result.message==='string'?result.message:'No se pudo completar la operaciÃ³n.');
    return result as T;
  }
  apartments(){return this.request<ResidentApartment[]>('/apartments')}
  family(apartmentId:string){return this.request<FamilyMember[]>(`/apartments/${apartmentId}/family`)}
  maintenance(apartmentId:string){return this.request<ApartmentMaintenanceRecord[]>(`/apartments/${apartmentId}/maintenance`)}
  addFamily(apartmentId:string,input:{nombre:string;identificacion:string;correo:string}){return this.request<FamilyMember>(`/apartments/${apartmentId}/family`,'POST',input)}
  removeFamily(apartmentId:string,memberId:string){return this.request<{id:string}>(`/apartments/${apartmentId}/family/${memberId}`,'DELETE')}
  pendingVisits(){return this.request<PendingVisit[]>('/visits/pending')}
  visitHistory(){return this.request<VisitHistoryRecord[]>('/visits/history')}
  correspondence(){return this.request<ResidentCorrespondence[]>('/correspondence')}
  correspondenceHistory(){return this.request<CorrespondenceHistoryRecord[]>('/correspondence/history')}
  decideVisit(id:string,decision:'autorizada'|'denegada',motivo:string){return this.request<{id:string;decision:string;decidida_en:string}>(`/visits/${id}/decision`,'PUT',{decision,motivo})}
}
