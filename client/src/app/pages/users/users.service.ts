import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export type UserRole = 'administrador' | 'residente' | 'mantenimiento' | 'portero';
export interface ManagedUser {
  id: string;
  nombre: string;
  correo: string;
  tipo_identificacion: string | null;
  numero_identificacion: string | null;
  telefono: string | null;
  rol: UserRole;
  activo: boolean;
  version: string;
}
export type UserInput = Pick<ManagedUser, 'nombre' | 'tipo_identificacion' | 'numero_identificacion' | 'telefono' | 'rol' | 'activo'>;
export interface ImportedUserInput extends UserInput { fila: number; correo: string; password: string; }
export interface ImportUsersResult { created: number; rejected: { fila: number; correo: string; motivo: string }[]; }

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly auth = inject(SUPABASE_CLIENT).auth;

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { data } = await this.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('SesiÃ³n expirada. Inicia sesiÃ³n nuevamente.');
    const response = await fetch(environment.apiUrl + '/admin-api/users' + path, {
      method,
      signal: AbortSignal.timeout(25000),
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'No se pudo completar la operaciÃ³n.');
    return result as T;
  }

  list() { return this.request<ManagedUser[]>(''); }
  create(user: UserInput & { correo: string; password: string }) {
    return this.request<ManagedUser>('', 'POST', user);
  }
  update(user: ManagedUser, changes: UserInput) {
    const { nombre, tipo_identificacion, numero_identificacion, telefono, rol, activo } = changes;
    return this.request<ManagedUser>('/' + user.id, 'PATCH', {
      nombre, tipo_identificacion, numero_identificacion, telefono, rol, activo, version: user.version,
    });
  }
  importUsers(rows: ImportedUserInput[]) {
    return this.request<ImportUsersResult>('/import', 'POST', rows);
  }
}
