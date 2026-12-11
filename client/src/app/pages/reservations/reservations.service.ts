import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';

export interface ReservableSpace { id: string; nombre: string; activo: boolean; capacidad: number | null; reglas: string | null; }
export interface ReservationApartment { id: string; etiqueta: string; }
export interface ReservationOccupancy { inicia_en: string; termina_en: string; estado: 'solicitada' | 'aprobada'; }
export interface ReservationAvailability {
  espacio: ReservableSpace;
  fecha: string;
  permite_pendientes_coincidentes: boolean;
  ocupaciones: ReservationOccupancy[];
}
export interface ReservationRequest {
  id: string; espacio_id: string; apartamento_id: string | null; alcance: 'apartamento' | 'comunidad'; motivo_reserva: string | null;
  espacio: string; apartamento: string | null; solicitante: string;
  propia: boolean; inicia_en: string; termina_en: string; asistentes: number | null; solicitada_en: string;
  estado: 'solicitada' | 'aprobada' | 'rechazada' | 'cancelada' | 'finalizada'; decision: 'aprobada' | 'rechazada' | null;
  motivo_decision: string | null; motivo_cancelacion?: string | null; cancelada_en?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ReservationsService {
  private readonly auth = inject(SUPABASE_CLIENT).auth;

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { data } = await this.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response = await fetch(environment.apiUrl + '/admin-api/reservations' + path, {
      method,
      signal: AbortSignal.timeout(25000),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'No se pudo completar la operaciÃ³n.');
    return result as T;
  }

  spaces() { return this.request<ReservableSpace[]>('/spaces'); }
  apartments() { return this.request<ReservationApartment[]>('/apartments'); }
  requests() { return this.request<ReservationRequest[]>('/requests'); }
  availability(spaceId: string, date: string) {
    const query = new URLSearchParams({ espacioId: spaceId, fecha: date });
    return this.request<ReservationAvailability>(`/availability?${query.toString()}`);
  }
  createSpace(input: Pick<ReservableSpace, 'nombre' | 'capacidad' | 'reglas'>) {
    return this.request<ReservableSpace>('/spaces', 'POST', input);
  }
  updateSpace(id: string, input: Pick<ReservableSpace, 'nombre' | 'capacidad' | 'reglas' | 'activo'>) {
    return this.request<ReservableSpace>(`/spaces/${id}`, 'PATCH', input);
  }
  createRequest(input: { espacioId: string; apartamentoId: string; iniciaEn: string; terminaEn: string; asistentes: number | null }) {
    return this.request<{ id: string; estado: ReservationRequest['estado'] }>('/requests', 'POST', input);
  }
  createCommunityBooking(input: { espacioId: string; iniciaEn: string; terminaEn: string; asistentes: number | null; motivo: string }) {
    return this.request<{ id: string; estado: ReservationRequest['estado']; alcance: 'comunidad' }>('/community-bookings', 'POST', input);
  }
  cancelRequest(id: string, motivo: string) {
    return this.request<{ id: string; estado: ReservationRequest['estado'] }>(`/requests/${id}/cancel`, 'PUT', { motivo });
  }
  decideRequest(id: string, decision: 'aprobada' | 'rechazada', motivo: string | null) {
    return this.request<{ id: string; estado: ReservationRequest['estado']; motivo_decision: string | null }>(
      `/requests/${id}/decision`, 'PUT', { decision, motivo });
  }
}
