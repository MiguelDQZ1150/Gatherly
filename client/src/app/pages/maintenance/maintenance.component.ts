import { Component, Input, OnInit, computed, inject, output, signal, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GatherlyProfile } from '../../auth.service';
import { MaintenanceService, type MaintenanceLookups, type MaintenanceTask, type MaintenanceLog } from './maintenance.service';

@Component({
  selector: 'app-maintenance',
  imports: [FormsModule],
  templateUrl: './maintenance.component.html',
  styleUrl: './maintenance.component.css',
})
export class MaintenanceComponent implements OnInit {
  readonly back = output<void>();
  readonly reportOpened = output<void>();
  private readonly currentProfile = signal<GatherlyProfile|null>(null);
  @Input({ required: true }) set profile(value: GatherlyProfile) { this.currentProfile.set(value); }
  @Input() reportOnOpen = false;
  private readonly service = inject(MaintenanceService);
  readonly tasks = signal<MaintenanceTask[]>([]);
  readonly lookups = signal<MaintenanceLookups>({ categorias: [], tecnicos: [], apartamentos: [] });
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly search = signal('');
  readonly stateFilter = signal('todos');
  readonly currentPage = signal(1);
  readonly pageSize = 15;
  readonly createOpen = signal(false);
  readonly reportOpen = signal(false);
  readonly reportPhotos = signal<string[]>([]);
  readonly createPhotos = signal<string[]>([]);
  readonly logPhotos = signal<string[]>([]);
  readonly logTaskId = signal<string|null>(null);
  readonly actionTaskId = signal<string|null>(null);
  readonly actionMode = signal<'submit'|'approve'|'return'|'assign'|'close'|'reassign'|null>(null);
  readonly actionNotes = signal('');
  assignmentDraft = { tecnicoId: '', programadaEn: '' };
  readonly isAdmin = computed(() => this.currentProfile()?.role === 'administrador');
  readonly myName = computed(() => this.currentProfile()?.name.split(/\s+/)[0] ?? 'Técnico');
  readonly todoTasks = computed(() => this.tasks().filter(task => task.estado === 'asignada' || task.estado === 'reportada' || task.estado === 'en_revision'));
  readonly inProgressTasks = computed(() => this.tasks().filter(task => task.estado === 'en_proceso' || task.estado === 'pendiente' || task.estado === 'pendiente_informacion'));
  readonly reviewTasks = computed(() => this.tasks().filter(task => task.estado === 'pendiente_verificacion'));
  readonly closedTasks = computed(() => this.tasks().filter(task => task.estado === 'cerrada'));
  readonly openTasks = computed(() => this.tasks().filter(task => task.estado !== 'cerrada'));
  readonly towers = computed(() => [...new Map(this.lookups().apartamentos.map(item => [item.torre_id, item.torre])).entries()].map(([id,nombre]) => ({id,nombre})));
  readonly filteredTasks = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const state = this.stateFilter();
    return this.tasks().filter(task => {
      const stateMatch = state === 'todos' ||
        (state === 'por_iniciar' && ['asignada','reportada','en_revision'].includes(task.estado)) ||
        (state === 'en_proceso' && ['en_proceso','pendiente','pendiente_informacion'].includes(task.estado)) ||
        (state === 'revision' && task.estado === 'pendiente_verificacion') ||
        (state === 'cerrada' && task.estado === 'cerrada');
      const searchText = [task.descripcion,task.ubicacion,task.categoria,task.prioridad,task.apartamento,task.torre,task.tecnico,task.reportada_por]
        .filter(Boolean).join(' ').toLocaleLowerCase();
      return stateMatch && (!query || searchText.includes(query));
    });
  });
  readonly totalPages = computed(() => Math.max(1,Math.ceil(this.filteredTasks().length/this.pageSize)));
  readonly pagedTasks = computed(() => {
    const page = Math.min(this.currentPage(),this.totalPages());
    const start = (page-1)*this.pageSize;
    return this.filteredTasks().slice(start,start+this.pageSize);
  });
  readonly pageStart = computed(() => this.filteredTasks().length ? (Math.min(this.currentPage(),this.totalPages())-1)*this.pageSize+1 : 0);
  readonly pageEnd = computed(() => Math.min(this.pageStart()+this.pageSize-1,this.filteredTasks().length));
  readonly currentActionTask = computed(() => this.tasks().find(task => (task.asignacion_id ?? task.novedad_id) === this.actionTaskId()) ?? null);
  readonly currentLogTask = computed(() => {
    const id = this.logTaskId();
    // Sin modal abierto no hay tarea: comparar null con asignacion_id null abría el modal con cualquier reporte sin asignar.
    return id ? this.tasks().find(task => task.asignacion_id === id) ?? null : null;
  });

  draft = { categoriaId: '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', tecnicoId: '', descripcion: '', ubicacion: '', programadaEn: '' };
  reportDraft = { categoriaId: '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', descripcion: '', ubicacion: '' };
  logDraft: { tipo: MaintenanceLog['tipo']; descripcion: string; materiales: string } = { tipo: 'actividad', descripcion: '', materiales: '' };
  private backdropPointerStarted = false;

  ngOnInit() {
    void this.load();
    if (this.reportOnOpen && !this.isAdmin()) { this.openReport(); this.reportOpened.emit(); }
  }

  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [tasks, lookups] = await Promise.all([
        this.service.tasks(), this.service.lookups(),
      ]);
      this.tasks.set(tasks);
      this.currentPage.set(1);
      if (lookups) {
        this.lookups.set(lookups);
        if (!this.reportDraft.categoriaId && lookups.categorias.length) this.reportDraft.categoriaId = lookups.categorias[0].id;
        if (!this.draft.categoriaId && lookups.categorias.length) this.draft.categoriaId = lookups.categorias[0].id;
        if (!this.draft.tecnicoId && lookups.tecnicos.length) this.draft.tecnicoId = lookups.tecnicos[0].id;
      }
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo cargar el tablero de mantenimiento.'); }
    finally { this.loading.set(false); }
  }

  setSearch(value: string) { this.search.set(value); this.currentPage.set(1); }
  setStateFilter(value: string) { this.stateFilter.set(value); this.currentPage.set(1); }
  goToPage(page: number) { if (page >= 1 && page <= this.totalPages()) this.currentPage.set(page); }

  openCreate() {
    this.error.set(''); this.notice.set('');
    this.draft = { categoriaId: this.lookups().categorias[0]?.id ?? '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', tecnicoId: this.lookups().tecnicos[0]?.id ?? '', descripcion: '', ubicacion: '', programadaEn: '' };
    this.createPhotos.set([]);
    this.createOpen.set(true);
  }

  openReport() {
    this.error.set(''); this.notice.set(''); this.reportPhotos.set([]);
    this.reportDraft = { categoriaId: this.lookups().categorias[0]?.id ?? '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', descripcion: '', ubicacion: '' };
    this.reportOpen.set(true);
  }

  closeReport() { if (!this.saving()) this.reportOpen.set(false); }

  apartmentsForTower(towerId: string) { return this.lookups().apartamentos.filter(item => item.torre_id === towerId); }
  setDraftTower(towerId: string) { this.draft.torreId = towerId; this.draft.apartamentoId = ''; }
  setReportTower(towerId: string) { this.reportDraft.torreId = towerId; this.reportDraft.apartamentoId = ''; }

  async onPhotosSelected(event: Event, target: 'report'|'create'|'log') {
    const input = event.target as HTMLInputElement;
    this.error.set('');
    try {
      const files = Array.from(input.files ?? []);
      const targetSignal = target === 'report' ? this.reportPhotos : target === 'create' ? this.createPhotos : this.logPhotos;
      if (files.length + targetSignal().length > 3) throw new Error('Puedes adjuntar máximo 3 fotografías por registro.');
      const converted = await Promise.all(files.map(file => this.convertToWebp(file)));
      targetSignal.set([...targetSignal(), ...converted]);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron procesar las fotografías.'); }
    finally { input.value = ''; }
  }

  private async convertToWebp(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Selecciona archivos de imagen.');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('El navegador no pudo procesar la fotografía.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let quality = .84;
    let blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    while (blob && blob.size > 1024 * 1024 && quality > .45) {
      quality -= .1;
      blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    }
    if (!blob || blob.type !== 'image/webp' || blob.size > 1024 * 1024) throw new Error('Cada fotografía debe pesar menos de 1 MB.');
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
      reader.readAsDataURL(blob);
    });
  }

  removePhoto(target: 'report'|'create'|'log', index: number) {
    const targetSignal = target === 'report' ? this.reportPhotos : target === 'create' ? this.createPhotos : this.logPhotos;
    targetSignal.set(targetSignal().filter((_photo, photoIndex) => photoIndex !== index));
  }

  async submitReport() {
    if (this.saving()) return;
    if (!this.reportPhotos().length) { this.error.set('Adjunta al menos una fotografía de la novedad.'); return; }
    this.saving.set(true); this.error.set('');
    try {
      await this.service.reportTask({ categoriaId: this.reportDraft.categoriaId, apartamentoId: this.reportDraft.tipoUbicacion === 'apartamento' ? this.reportDraft.apartamentoId || null : null, descripcion: this.reportDraft.descripcion.trim(), ubicacion: this.reportDraft.ubicacion.trim(), fotos: this.reportPhotos() });
      this.reportOpen.set(false); this.notice.set('La novedad y sus fotografías se reportaron a administración.');
      await this.load();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo reportar la novedad.'); }
    finally { this.saving.set(false); }
  }

  closeCreate() { if (!this.saving()) this.createOpen.set(false); }

  async createTask() {
    if (this.saving()) return;
    this.error.set(''); this.saving.set(true);
    try {
      const scheduled = this.draft.programadaEn ? new Date(this.draft.programadaEn).toISOString() : null;
      await this.service.createTask({ categoriaId: this.draft.categoriaId, apartamentoId: this.draft.tipoUbicacion === 'apartamento' ? this.draft.apartamentoId || null : null, tecnicoId: this.draft.tecnicoId, descripcion: this.draft.descripcion, ubicacion: this.draft.ubicacion, programadaEn: scheduled, fotos: this.createPhotos() });
      this.createOpen.set(false); this.notice.set('El trabajo se creó y asignó correctamente.');
      await this.load();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo crear la asignación.'); }
    finally { this.saving.set(false); }
  }

  openLog(task: MaintenanceTask) {
    this.logDraft = { tipo: 'actividad', descripcion: '', materiales: '' };
    this.logPhotos.set([]);
    this.logTaskId.set(task.asignacion_id);
    this.error.set('');
  }

  closeLog() { if (!this.saving()) this.logTaskId.set(null); }

  async saveLog() {
    const task = this.currentLogTask();
    if (!task?.asignacion_id || this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      await this.service.addLog(task.asignacion_id, { ...this.logDraft, descripcion: this.logDraft.descripcion.trim(), materiales: this.logDraft.materiales.trim() || null, fotos: this.logPhotos() });
      this.logTaskId.set(null); this.notice.set('El avance quedó registrado en la bitácora.');
      await this.load();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo guardar el avance.'); }
    finally { this.saving.set(false); }
  }

  openAction(task: MaintenanceTask, mode: 'submit'|'approve'|'return'|'assign'|'close'|'reassign') {
    this.actionTaskId.set(task.asignacion_id ?? task.novedad_id);
    this.actionMode.set(mode);
    this.actionNotes.set('');
    this.assignmentDraft = mode === 'reassign'
      ? { tecnicoId: task.tecnico_id ?? '', programadaEn: task.programada_en ? this.toLocalInput(task.programada_en) : '' }
      : { tecnicoId: this.lookups().tecnicos[0]?.id ?? '', programadaEn: '' };
    this.error.set('');
  }

  private toLocalInput(value: string) {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  closeAction() { if (!this.saving()) { this.actionTaskId.set(null); this.actionMode.set(null); } }

  backdropPointerDown(event: PointerEvent) { this.backdropPointerStarted = event.target === event.currentTarget; }
  backdropPointerUp(event: PointerEvent) {
    const shouldClose = this.backdropPointerStarted && event.target === event.currentTarget;
    this.backdropPointerStarted = false;
    if (!shouldClose) return;
    if (this.createOpen()) this.closeCreate();
    else if (this.reportOpen()) this.closeReport();
    else if (this.logTaskId()) this.closeLog();
    else if (this.actionTaskId()) this.closeAction();
  }
  cancelBackdropPointer() { this.backdropPointerStarted = false; }

  async confirmAction() {
    const task = this.currentActionTask();
    const mode = this.actionMode();
    if (!task || !mode || (!['assign','close'].includes(mode) && !task.asignacion_id) || this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      if (mode === 'assign') {
        const scheduled = this.assignmentDraft.programadaEn ? new Date(this.assignmentDraft.programadaEn).toISOString() : null;
        await this.service.assignReport(task.novedad_id, { tecnicoId: this.assignmentDraft.tecnicoId, programadaEn: scheduled });
      } else if (mode === 'close') await this.service.closeWithoutMaintenance(task.novedad_id, this.actionNotes().trim());
      else if (mode === 'reassign') {
        const scheduled = this.assignmentDraft.programadaEn ? new Date(this.assignmentDraft.programadaEn).toISOString() : null;
        await this.service.reassign(task.novedad_id, { tecnicoId: this.assignmentDraft.tecnicoId, programadaEn: scheduled, motivo: this.actionNotes().trim() });
      } else if (mode === 'submit') await this.service.submitForReview(task.asignacion_id!, this.actionNotes().trim());
      else await this.service.review(task.asignacion_id!, mode === 'approve' ? 'aprobar' : 'devolver', this.actionNotes().trim());
      this.actionTaskId.set(null); this.actionMode.set(null);
      this.notice.set(mode === 'close' ? 'Reporte cerrado sin intervención técnica; se avisó a quien lo reportó.' : mode === 'reassign' ? 'Asignación actualizada; se avisó al personal de mantenimiento.' : mode === 'assign' ? 'Reporte asignado al personal de mantenimiento.' : mode === 'approve' ? 'Trabajo verificado y cerrado.' : mode === 'return' ? 'Trabajo devuelto al técnico para ajustes.' : 'Trabajo enviado a verificación.');
      await this.load();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo actualizar el estado del trabajo.'); }
    finally { this.saving.set(false); }
  }

  labelForState(state: string) {
    const labels: Record<string,string> = { reportada:'Sin asignar', en_revision:'Sin asignar', pendiente_informacion:'Pendiente', asignada:'Por iniciar', en_proceso:'En ejecución', pendiente:'Pendiente', pendiente_verificacion:'Por verificar', cerrada:'Cerrada' };
    return labels[state] ?? state;
  }

  logTypeLabel(type: string) {
    return ({ diagnostico:'Diagnóstico', actividad:'Actividad', impedimento:'Impedimento', resultado:'Resultado' } as Record<string,string>)[type] ?? type;
  }

  formatDate(value: string|null) {
    if (!value) return 'Sin programar';
    return new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
  }

  taskTitle(task: MaintenanceTask) { return `${task.categoria} · ${task.ubicacion}`; }
  apartmentLabel(task: MaintenanceTask) { return task.apartamento ? `${task.torre ?? ''} · Apartamento ${task.apartamento}` : 'Zona común'; }
  photoPreview(dataUrl: string) { return dataUrl; }

  /** Esc cierra el modal abierto, igual que el botón Cancelar. */
  @HostListener('document:keydown.escape') onEscape() { if (this.actionTaskId()) this.closeAction(); else if (this.logTaskId()) this.closeLog(); else if (this.createOpen()) this.closeCreate(); else if (this.reportOpen()) this.closeReport(); }
}
