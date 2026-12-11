import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface Tower { id: number; codigo: string; nombre: string | null }
export function towerLabel(tower: Tower): string {
  return tower.nombre?.trim() || tower.codigo;
}
export interface Apartment { id: number; codigo: string; piso: number | null }
export interface ResidentAccount { id: string; nombre: string; tipo_identificacion: string | null; numero_identificacion: string | null; telefono: string | null; correo: string; perfil_completo: boolean; }
export interface ApartmentResident { apartamento_id?: string; residente_id: string; nombre: string; tipo_identificacion: string | null; numero_identificacion: string | null; telefono: string | null; correo?: string; relacion: 'inquilino'|'propietario'; }

export interface OccupancyHistoryEntry { registro: 'ocupacion'|'titularidad'; relacion: string; nombre: string; desde: string; hasta: string|null; vigente: boolean; motivo_fin: string|null; registrada_por: string; finalizada_por: string|null; }

@Injectable({ providedIn: 'root' })
export class HousingService {
  private readonly db = inject(SUPABASE_CLIENT);

  private async adminRequest<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const {data}=await this.db.auth.getSession();const token=data.session?.access_token;
    if(!token)throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response=await fetch(environment.apiUrl + '/admin-api/housing'+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof result.message==='string'?result.message:'No se pudo completar la operaciÃ³n.');
    return result as T;
  }

  residents(){return this.adminRequest<ResidentAccount[]>('/residents');}
  associations(towerId:number){return this.adminRequest<ApartmentResident[]>(`/associations?towerId=${towerId}`);}
  endOccupancy(apartmentId:number,motivo:string,finalizarTitularidad:boolean){
    return this.adminRequest<{eliminada:boolean}>(`/apartments/${apartmentId}/end-occupancy`,'POST',{motivo,finalizarTitularidad});
  }
  history(apartmentId:number){return this.adminRequest<OccupancyHistoryEntry[]>(`/apartments/${apartmentId}/history`);}
  associateResident(apartmentId:number,residenteId:string,relacion:'inquilino'|'propietario'){
    return this.adminRequest<ApartmentResident>(`/apartments/${apartmentId}/resident`,'POST',{residenteId,relacion});
  }

  async importRows(filas: { torre: string; apartamento: string }[]) {
    const { data, error } = await this.db.rpc('importar_viviendas', { filas });
    if (error) throw error;
    return data as { torres: number; apartamentos: number; omitidos: number };
  }

  towers() {
    return this.readPages<Tower>((from, to) => this.db.from('torres')
      .select('id,codigo,nombre').order('codigo').range(from, to));
  }

  apartments(towerId: number) {
    return this.readPages<Apartment>((from, to) => this.db.from('apartamentos')
      .select('id,codigo,piso').eq('torre_id', towerId).order('codigo').range(from, to));
  }

  private async readPages<T>(page: (from: number, to: number) =>
    PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
    const rows: T[] = [];
    const size = 100;
    while (true) {
      const { data, error } = await page(rows.length, rows.length + size - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < size) return rows;
    }
  }

  async addTower(name: string): Promise<Tower> {
    const { data, error } = await this.db.from('torres').insert({ codigo: name })
      .select('id,codigo,nombre').single();
    if (error) throw error;
    return data;
  }

  async addApartment(torre_id: number, codigo: string, piso: number | null): Promise<Apartment> {
    const { data, error } = await this.db.from('apartamentos').insert({ torre_id, codigo, piso })
      .select('id,codigo,piso').single();
    if (error) throw error;
    return data;
  }

  async updateApartment(towerId: number, id: number, codigo: string, piso: number | null): Promise<Apartment> {
    const { data, error } = await this.db.from('apartamentos').update({ codigo, piso })
      .eq('torre_id', towerId).eq('id', id).select('id,codigo,piso').single();
    if (error) throw error;
    return data;
  }

  async deleteApartment(towerId: number, id: number): Promise<void> {
    const { error } = await this.db.from('apartamentos').delete()
      .eq('torre_id', towerId).eq('id', id).select('id').single();
    if (error) throw error;
  }
}
