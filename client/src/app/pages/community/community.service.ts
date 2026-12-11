import { environment } from '../../../environments/environment';
import { Injectable, inject } from '@angular/core';
import { SUPABASE_CLIENT } from '../../supabase-client';
import type { GatherlyRole } from '../../auth.service';

export interface CommunityTower { id: string; codigo: string; nombre: string; }
export interface Announcement {
  id: string; version: number; titulo: string; contenido: string; publicado_en: string; autor: string;
  audiencia_torre_id: string | null; audiencia_rol: GatherlyRole | null; leido: boolean;
}
export interface CommunityComment { id: string; contenido: string; publicado_en: string; autor: string; propio: boolean; }
export interface CommunityPostPhoto { url: string; expira_en: string; }
export type CommunityReaction = 'enojo' | 'me_gusta' | 'me_divierte' | 'me_encanta';
export type CommunityReactionCounts = Partial<Record<CommunityReaction, number>>;
export interface CommunityPost {
  id: string; tipo: 'general' | 'pregunta' | 'actividad' | 'recomendacion'; titulo: string; contenido: string;
  publicada_en: string; autor: string; propia: boolean; comentarios: CommunityComment[]; fotos: CommunityPostPhoto[];
  reacciones: CommunityReactionCounts; mi_reaccion: CommunityReaction | null;
}
export interface AnnouncementInput { titulo: string; contenido: string; audienciaRol: GatherlyRole | null; audienciaTorreId: string | null; }

@Injectable({ providedIn: 'root' })
export class CommunityService {
  private readonly auth = inject(SUPABASE_CLIENT).auth;

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const { data } = await this.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Tu sesiÃ³n terminÃ³. Inicia sesiÃ³n nuevamente.');
    const response = await fetch(environment.apiUrl + '/admin-api/community' + path, {
      method,
      signal: AbortSignal.timeout(25000),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.message === 'string' ? result.message : 'No se pudo completar la operaciÃ³n.');
    return result as T;
  }

  towers() { return this.request<CommunityTower[]>('/towers'); }
  announcements() { return this.request<Announcement[]>('/announcements'); }
  posts() { return this.request<CommunityPost[]>('/posts'); }
  publishAnnouncement(input: AnnouncementInput) { return this.request<Announcement>('/announcements', 'POST', input); }
  updateAnnouncement(id: string, input: AnnouncementInput & { version: number }) {
    return this.request<Announcement>(`/announcements/${id}`, 'PATCH', input);
  }
  archiveAnnouncement(id: string) { return this.request<{ archived: boolean }>(`/announcements/${id}/archive`, 'POST', {}); }
  markAnnouncementRead(id: string) { return this.request<{ read: boolean }>(`/announcements/${id}/read`, 'POST', {}); }
  publishPost(input: Pick<CommunityPost, 'tipo' | 'titulo' | 'contenido'> & { fotos: string[] }) {
    return this.request<CommunityPost>('/posts', 'POST', input);
  }
  publishComment(id: string, contenido: string) {
    return this.request<CommunityComment>(`/posts/${id}/comments`, 'POST', { contenido });
  }
  setReaction(id: string, reaccion: CommunityReaction | null) {
    return this.request<{ reacciones: CommunityReactionCounts; mi_reaccion: CommunityReaction | null }>(
      `/posts/${id}/reaction`, 'PUT', { reaccion });
  }
  archivePost(id: string) { return this.request<{ archived: boolean }>(`/posts/${id}/archive`, 'POST', {}); }
  deleteComment(postId: string, commentId: string) {
    return this.request<{ deleted: boolean }>(`/posts/${postId}/comments/${commentId}`, 'DELETE');
  }
}
