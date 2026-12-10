import { Component, Input, OnDestroy, OnInit, computed, inject, output, signal } from '@angular/core';
import { ROLE_LABELS, UI, type Tone } from '../../shared/ui';
import { FormsModule } from '@angular/forms';
import type { GatherlyProfile, GatherlyRole } from '../../auth.service';
import { type Announcement, type AnnouncementInput, type CommunityPost, type CommunityReaction, type CommunityTower, CommunityService } from './community.service';

interface SelectedPhoto { id: string; name: string; previewUrl: string; dataUrl: string; size: number; }

@Component({
  selector: 'app-community',
  standalone: true,
  imports: [...UI, FormsModule],
  templateUrl: './community.component.html',
  styleUrl: './community.component.css',
})
export class CommunityComponent implements OnInit, OnDestroy {
  @Input({ required: true }) profile!: GatherlyProfile;
  readonly back = output<void>();
  private readonly service = inject(CommunityService);
  readonly tab = signal<'comunicados' | 'foro'>('comunicados');
  readonly announcements = signal<Announcement[]>([]);
  readonly posts = signal<CommunityPost[]>([]);
  readonly towers = signal<CommunityTower[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly announcementMode = signal<'closed' | 'create' | 'edit'>('closed');
  readonly editingAnnouncement = signal<Announcement | null>(null);
  readonly validPostCount = computed(() => this.posts().length);
  readonly roleOptions: { value: GatherlyRole; label: string }[] = [
    { value: 'administrador', label: 'Administradores' },
    { value: 'residente', label: 'Residentes' },
    { value: 'mantenimiento', label: 'Mantenimiento' },
    { value: 'portero', label: 'Portería' },
  ];
  readonly typeOptions = [
    { value: 'general' as const, label: 'Novedad', emoji: '📣', description: 'Algo para compartir', color: 'blue' },
    { value: 'pregunta' as const, label: 'Pregunta', emoji: '❓', description: 'Consulta al conjunto', color: 'amber' },
    { value: 'actividad' as const, label: 'Actividad', emoji: '🎉', description: 'Invita a participar', color: 'green' },
    { value: 'recomendacion' as const, label: 'Recomendación', emoji: '💡', description: 'Una idea útil', color: 'violet' },
  ];
  readonly reactionOptions: { value: CommunityReaction; label: string; emoji: string }[] = [
    { value: 'me_gusta', label: 'Me gusta', emoji: '👍' },
    { value: 'me_encanta', label: 'Me encanta', emoji: '❤️' },
    { value: 'me_divierte', label: 'Me divierte', emoji: '😂' },
    { value: 'enojo', label: 'Enojo', emoji: '😡' },
  ];
  draft: AnnouncementInput = this.newAnnouncement();
  postDraft = { tipo: 'general' as CommunityPost['tipo'], titulo: '', contenido: '' };
  selectedPhotos: SelectedPhoto[] = [];
  commentDrafts: Record<string, string> = {};

  get isAdmin() { return this.profile.role === 'administrador'; }
  get roleName() { return ROLE_LABELS[this.profile.role ?? ''] ?? 'Comunidad'; }
  get selectedPhotoUrls() { return this.selectedPhotos.map(photo => photo.previewUrl); }
  typeTone(type: CommunityPost['tipo']): Tone {
    return ({ general: 'info', pregunta: 'warning', actividad: 'success', recomendacion: 'teal' } as Record<string, Tone>)[type] ?? 'neutral';
  }
  get firstName() { return this.profile.name.split(/\s+/)[0] || 'Comunidad'; }

  ngOnInit() { void this.reload(); }

  ngOnDestroy() { this.clearSelectedPhotos(); }

  private newAnnouncement(): AnnouncementInput {
    return { titulo: '', contenido: '', audienciaRol: null, audienciaTorreId: null };
  }

  async reload() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [announcements, posts, towers] = await Promise.all([
        this.service.announcements(), this.service.posts(), this.isAdmin ? this.service.towers() : Promise.resolve([]),
      ]);
      this.announcements.set(announcements);
      this.posts.set(posts);
      this.towers.set(towers);
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.loading.set(false); }
  }

  openAnnouncement() {
    this.draft = this.newAnnouncement();
    this.editingAnnouncement.set(null);
    this.error.set('');
    this.announcementMode.set('create');
  }

  editAnnouncement(item: Announcement) {
    this.draft = { titulo: item.titulo, contenido: item.contenido, audienciaRol: item.audiencia_rol,
      audienciaTorreId: item.audiencia_torre_id };
    this.editingAnnouncement.set(item);
    this.error.set('');
    this.announcementMode.set('edit');
  }

  closeAnnouncement() { this.announcementMode.set('closed'); this.editingAnnouncement.set(null); }

  async saveAnnouncement() {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const current = this.editingAnnouncement();
      if (current) await this.service.updateAnnouncement(current.id, { ...this.draft, version: current.version });
      else await this.service.publishAnnouncement(this.draft);
      this.closeAnnouncement();
      this.notice.set(current ? 'Comunicado actualizado con historial de versiones.' : 'Comunicado publicado.');
      await this.reload();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async archiveAnnouncement(item: Announcement) {
    if (!window.confirm(`¿Archivar el comunicado “${item.titulo}”? Se conservará en el historial.`)) return;
    this.saving.set(true);
    this.error.set('');
    try { await this.service.archiveAnnouncement(item.id); this.announcements.update(rows => rows.filter(row => row.id !== item.id)); this.notice.set('Comunicado archivado.'); }
    catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async markRead(item: Announcement) {
    try {
      await this.service.markAnnouncementRead(item.id);
      this.announcements.update(rows => rows.map(row => row.id === item.id ? { ...row, leido: true } : row));
    } catch (error) { this.error.set(this.errorText(error)); }
  }

  async publishPost() {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const post = await this.service.publishPost({ ...this.postDraft, titulo: this.postDraft.titulo.trim(),
        contenido: this.postDraft.contenido.trim(), fotos: this.selectedPhotos.map(photo => photo.dataUrl) });
      this.posts.update(rows => [post, ...rows]);
      this.postDraft = { tipo: 'general', titulo: '', contenido: '' };
      this.clearSelectedPhotos();
      this.notice.set('Tu publicación ya está en la comunidad.');
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async selectPhotos(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    if (this.selectedPhotos.length + files.length > 2) {
      this.error.set('Puedes adjuntar máximo 2 fotos por publicación.');
      return;
    }
    this.error.set('');
    const prepared: SelectedPhoto[] = [];
    try {
      for (const file of files) prepared.push(await this.preparePhoto(file));
      this.selectedPhotos = [...this.selectedPhotos, ...prepared];
    } catch (error) {
      for (const photo of prepared) URL.revokeObjectURL(photo.previewUrl);
      this.error.set(this.errorText(error));
    }
  }

  removeSelectedPhoto(id: string) {
    const photo = this.selectedPhotos.find(item => item.id === id);
    if (photo) URL.revokeObjectURL(photo.previewUrl);
    this.selectedPhotos = this.selectedPhotos.filter(item => item.id !== id);
  }

  clearSelectedPhotos() {
    for (const photo of this.selectedPhotos) URL.revokeObjectURL(photo.previewUrl);
    this.selectedPhotos = [];
  }

  private async preparePhoto(file: File): Promise<SelectedPhoto> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Adjunta imágenes JPG, PNG o WebP.');
    }
    if (file.size > 12 * 1024 * 1024) throw new Error('La imagen original no puede superar 12 MB.');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) { bitmap.close(); throw new Error('No se pudo preparar la imagen.'); }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .82));
    if (!blob) throw new Error('No se pudo preparar la imagen.');
    if (blob.size > 2 * 1024 * 1024) {
      blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .62));
    }
    if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('La foto optimizada supera el máximo de 2 MB.');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('No se pudo leer la imagen.'));
      reader.readAsDataURL(blob);
    });
    return { id: crypto.randomUUID(), name: file.name, previewUrl: URL.createObjectURL(blob), dataUrl, size: blob.size };
  }

  async publishComment(post: CommunityPost) {
    const contenido = (this.commentDrafts[post.id] ?? '').trim();
    if (!contenido || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const comment = await this.service.publishComment(post.id, contenido);
      this.posts.update(rows => rows.map(row => row.id === post.id ? { ...row, comentarios: [...row.comentarios, comment] } : row));
      this.commentDrafts[post.id] = '';
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async setReaction(post: CommunityPost, reaction: CommunityReaction) {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const selected = post.mi_reaccion === reaction ? null : reaction;
      const result = await this.service.setReaction(post.id, selected);
      this.posts.update(rows => rows.map(row => row.id === post.id
        ? { ...row, reacciones: result.reacciones, mi_reaccion: result.mi_reaccion } : row));
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async archivePost(post: CommunityPost) {
    if (!window.confirm(`¿Retirar la publicación “${post.titulo}”? Se mantendrá en el historial.`)) return;
    this.saving.set(true);
    this.error.set('');
    try { await this.service.archivePost(post.id); this.posts.update(rows => rows.filter(row => row.id !== post.id)); }
    catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async deleteComment(post: CommunityPost, commentId: string) {
    if (!window.confirm('¿Quitar este comentario?')) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.deleteComment(post.id, commentId);
      this.posts.update(rows => rows.map(row => row.id === post.id
        ? { ...row, comentarios: row.comentarios.filter(comment => comment.id !== commentId) } : row));
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  roleLabel(role: GatherlyRole | null) { return role ? this.roleOptions.find(option => option.value === role)?.label ?? role : 'Todo el conjunto'; }
  towerLabel(id: string | null) { return id ? this.towers().find(tower => tower.id === id)?.nombre ?? 'Torre seleccionada' : 'Todas las torres'; }
  typeLabel(type: CommunityPost['tipo']) { return this.typeOptions.find(option => option.value === type)?.label ?? 'Conversación'; }
  typeEmoji(type: CommunityPost['tipo']) { return this.typeOptions.find(option => option.value === type)?.emoji ?? '💬'; }
  formatFileSize(bytes: number) { return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
  private errorText(error: unknown) { return error instanceof Error ? error.message : 'No se pudo completar la operación.'; }

}
