import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export type UserRole = 'administrador' | 'residente' | 'mantenimiento' | 'portero';
export interface ManagedUser {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  activo: boolean;
  version: string;
}
export type UserInput = Pick<ManagedUser, 'nombre' | 'rol' | 'activo'>;
export interface ImportedUserInput extends UserInput { fila: number; correo: string; password: string; }
export interface ImportUsersResult { created: number; rejected: { fila: number; correo: string; motivo: string }[]; }

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly auth = inject(SUPABASE_CLIENT).auth;

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { data } = await this.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Sesión expirada. Inicia sesión nuevamente.');
    const response = await fetch('/admin-api/users' + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'No se pudo completar la operación.');
    return result as T;
  }

  list() { return this.request<ManagedUser[]>(''); }
  create(user: UserInput & { correo: string; password: string }) {
    return this.request<ManagedUser>('', 'POST', user);
  }
  update(user: ManagedUser, changes: UserInput) {
    return this.request<ManagedUser>('/' + user.id, 'PATCH', { ...changes, version: user.version });
  }
  importUsers(rows: ImportedUserInput[]) {
    return this.request<ImportUsersResult>('/import', 'POST', rows);
  }
}
