import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface CorrespondenceDestination{id:string;torre_id:string;torre:string;apartamento:string;residentes:string}
export interface CorrespondenceItem{id:string;tiene_fotos?:boolean;destinatario_nombre:string;descripcion:string;recibida_en:string;entregada_en:string|null;receptor_nombre:string|null;receptor_identificacion:string|null;torre:string|null;apartamento:string|null;recibido_por:string|null}
export interface CorrespondenceReceipt{ id:string; receptor_nombre:string; receptor_identificacion:string; entregada_en:string; firma_digital:string; }
export interface CorrespondenceHistoryRecord extends CorrespondenceItem { entregado_por: string|null; }
@Injectable({providedIn:'root'})
export class CorrespondenceService{
  private readonly auth=inject(SUPABASE_CLIENT).auth;
  private async request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const {data}=await this.auth.getSession();const token=data.session?.access_token;
    if(!token)throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response=await fetch(environment.apiUrl + '/admin-api/correspondence'+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof result.message==='string'?result.message:'No se pudo completar la operaciÃ³n.');
    return result as T;
  }
  destinations(){return this.request<CorrespondenceDestination[]>('/destinations')}
  items(){return this.request<CorrespondenceItem[]>('/items')}
  history(){return this.request<CorrespondenceHistoryRecord[]>('/history')}
  photos(id:string){return this.request<string[]>('/items/'+id+'/photos')}
  receive(input:{apartamentoId:string;destinatarioNombre:string;descripcion:string;fotos:string[]}){return this.request<{id:string;residentesNotificados:number}>('/items','POST',input)}
  deliver(id:string,receptorNombre:string,receptorIdentificacion:string,firmaDigital:string){return this.request<{id:string;entregada_en:string;receptor_nombre:string}>(`/items/${id}/delivery`,'PUT',{receptorNombre,receptorIdentificacion,firmaDigital})}
  receipt(id:string){return this.request<CorrespondenceReceipt>(`/items/${id}/receipt`)}
}
