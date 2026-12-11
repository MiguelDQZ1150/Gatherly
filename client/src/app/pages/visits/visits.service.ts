import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface VisitDestination { id:string; torre_id:string; torre:string; apartamento:string; residentes:string; }
export interface VisitRequest { id:string; visitante_nombre:string; identificacion:string; estado:string; solicitada_en:string; torre:string; apartamento:string; decision:string|null; ingreso_en:string|null; salida_en:string|null; }
export interface VisitResident { id:string; nombre:string; telefono:string|null; }
export interface VisitHistoryRecord extends VisitRequest { motivo_decision:string|null; decidida_en:string|null; registrada_por:string; decidida_por:string|null; ingreso_registrado_por:string|null; salida_registrada_por:string|null; }

@Injectable({ providedIn:'root' })
export class VisitsService {
  private readonly auth=inject(SUPABASE_CLIENT).auth;
  private async request<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const {data}=await this.auth.getSession();
    const token=data.session?.access_token;
    if(!token) throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response=await fetch(environment.apiUrl + '/admin-api/visits'+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(typeof result.message==='string'?result.message:'No se pudo completar la solicitud.');
    return result as T;
  }
  destinations(){return this.request<VisitDestination[]>('/destinations');}
  requests(){return this.request<VisitRequest[]>('/requests');}
  history(){return this.request<VisitHistoryRecord[]>('/history');}
  residents(id:string){return this.request<VisitResident[]>(`/requests/${id}/residents`);}
  phoneDecision(id:string,input:{residenteId:string;decision:'autorizada'|'denegada';motivo:string}){
    return this.request<{decision:string;residente:string}>(`/requests/${id}/phone-decision`,'PUT',input);
  }
  entry(id:string){return this.request<{estado:string}>(`/requests/${id}/entry`,'POST');}
  exit(id:string){return this.request<{estado:string}>(`/requests/${id}/exit`,'POST');}
  create(input:{nombreVisitante:string;identificacion:string;apartamentoId:string}){
    return this.request<{id:string;estado:string;residentesNotificados:number}>('/requests','POST',input);
  }
}
