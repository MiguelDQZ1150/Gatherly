import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface MaintenanceLog {
  id: string; tipo: 'diagnostico'|'actividad'|'impedimento'|'resultado'; descripcion: string;
  materiales: string|null; registrada_en: string; tecnico: string; fotos: { path: string; url: string|null }[];
}
export interface MaintenanceEvent {
  id: string; fecha: string; autor: string; anterior: string|null; estado: string; observaciones: string|null;
}
export interface MaintenanceTask {
  asignada_en: string|null; historial: MaintenanceEvent[];
  novedad_id: string; estado: string; descripcion: string; ubicacion: string; reportada_en: string;
  apartamento_id: string|null; categoria: string; prioridad: string|null; apartamento: string|null; torre: string|null;
  reportada_por: string; intervencion_id: string|null; iniciada_en: string|null; cerrada_en: string|null;
  resumen_consultable: string|null; asignacion_id: string|null; programada_en: string|null; finalizada_en: string|null;
  tecnico_id: string|null; tecnico: string|null; bitacora: MaintenanceLog[]; fotos_reporte: { path: string; url: string|null }[];
}
export interface MaintenanceLookups {
  categorias: { id: string; nombre: string }[];
  tecnicos: { id: string; nombre: string; correo: string }[];
  apartamentos: { id: string; torre_id: string; codigo: string; torre: string; piso: number|null }[];
}

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly auth = inject(SUPABASE_CLIENT).auth;

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { data } = await this.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('SesiÃ³n expirada. Inicia sesiÃ³n nuevamente.');
    const response = await fetch(environment.apiUrl + '/admin-api/maintenance' + path, {
      method,
      signal: AbortSignal.timeout(method === 'POST' && body && typeof body === 'object' && 'fotos' in body ? 90000 : 25000),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'No se pudo completar la operaciÃ³n.');
    return result as T;
  }

  tasks() { return this.request<MaintenanceTask[]>('/tasks'); }
  lookups() { return this.request<MaintenanceLookups>('/lookups'); }
  createTask(task: { categoriaId: string; apartamentoId: string|null; tecnicoId: string; descripcion: string; ubicacion: string; programadaEn: string|null; fotos: string[] }) {
    return this.request<{ id: string }>('/tasks', 'POST', task);
  }
  reportTask(report: { categoriaId: string; apartamentoId: string|null; descripcion: string; ubicacion: string; fotos: string[] }) {
    return this.request<{ id: string }>('/reports', 'POST', report);
  }
  assignReport(id: string, assignment: { tecnicoId: string; programadaEn: string|null }) {
    return this.request<{ id: string }>(`/tasks/${id}/assign`, 'POST', assignment);
  }
  addLog(id: string, log: { tipo: MaintenanceLog['tipo']; descripcion: string; materiales: string|null; fotos: string[] }) {
    return this.request<{ id: string; registrada_en: string }>(`/assignments/${id}/log`, 'POST', log);
  }
  closeWithoutMaintenance(id: string, observaciones: string) {
    return this.request<{ id: string; estado: string }>(`/tasks/${id}/close`, 'POST', { observaciones });
  }
  reassign(id: string, input: { tecnicoId: string; programadaEn: string|null; motivo: string }) {
    return this.request<{ id: string }>(`/tasks/${id}/assignment`, 'PUT', input);
  }
  submitForReview(id: string, resumen: string) {
    return this.request<{ enviado: boolean }>(`/assignments/${id}/submit`, 'POST', { resumen });
  }
  review(id: string, decision: 'aprobar'|'devolver', observaciones: string) {
    return this.request<{ decision: string }>(`/assignments/${id}/review`, 'POST', { decision, observaciones });
  }
}
