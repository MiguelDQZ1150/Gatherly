import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface Tower { id: number; codigo: string; nombre: string | null }
export function towerLabel(tower: Tower): string {
  return tower.nombre?.trim() || tower.codigo;
}
export interface Apartment { id: number; codigo: string; piso: number | null }

@Injectable({ providedIn: 'root' })
export class HousingService {
  private readonly db = inject(SUPABASE_CLIENT);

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
