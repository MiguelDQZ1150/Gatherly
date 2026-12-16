import { MaintenancePhotosComponent } from './photo-picker.component';
import { convertToWebp } from '../../shared/convert-to-webp';
import { Component, Input, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UI } from '../../shared/ui';
import { maintenanceLogLabel, maintenanceStateLabel, maintenanceStateTone } from '../../shared/maintenance-status';
import type { GatherlyProfile } from '../../auth.service';
import { MaintenanceService, type MaintenanceLookups, type MaintenanceTask, type MaintenanceLog } from './maintenance.service';

@Component({
  selector: 'app-maintenance',
  imports: [...UI, FormsModule, MaintenancePhotosComponent],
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
  readonly detailId = signal<string|null>(null);
  readonly detail = computed(() => this.tasks().find(t => t.novedad_id === this.detailId()));
  readonly timeline = computed(() => {
    const task = this.detail();
    if (!task) return [];
    const changes = (task.historial ?? []).map(h => ({
      key: 'h' + h.id, date: h.fecha, author: h.autor, text: h.observaciones,
      title: h.anterior === h.estado ? 'Cambio de asignación o fecha'
        : h.anterior === 'pendiente_verificacion' && h.estado === 'en_proceso' ? 'Corrección solicitada'
        : h.estado === 'pendiente_verificacion' ? 'Enviado a verificación'
        : h.estado === 'asignada' ? 'Trabajo asignado'
        : h.estado === 'reportada' ? 'Novedad reportada' : maintenanceStateLabel(h.estado),
      materials: null, photos: [],
    }));
    const logs = task.bitacora.map(log => ({
      key: 'b' + log.id, date: log.registrada_en, author: log.tecnico, text: log.descripcion,
      title: maintenanceLogLabel(log.tipo), materials: log.materiales, photos: log.fotos,
    }));
    return [...logs, ...changes].sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  });

  correction(task: MaintenanceTask) {
    if (task.estado !== 'en_proceso') return null;
    // Una reprogramación conserva el estado y no resuelve la devolución.
    const change = task.historial?.find(h => h.anterior !== h.estado);
    return change?.anterior === 'pendiente_verificacion' && change.estado === 'en_proceso' ? change : null;
  }

  readonly corrections = computed(() => this.tasks().filter(t => this.correction(t)));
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
        (state === 'correcciones' && !!this.correction(task)) ||
        (state === 'por_iniciar' && ['asignada','reportada','en_revision'].includes(task.estado)) ||
        (state === 'en_proceso' && ['en_proceso','pendiente','pendiente_informacion'].includes(task.estado)) ||
        (state === 'revision' && task.estado === 'pendiente_verificacion') ||
        (state === 'cerrada' && task.estado === 'cerrada');
      const searchText = ['#' + task.novedad_id,task.descripcion,task.ubicacion,task.categoria,task.prioridad,this.apartmentLabel(task),task.tecnico,task.reportada_por,
        ...task.bitacora.flatMap(log => [log.descripcion,log.materiales]), ...(task.historial ?? []).map(h => h.observaciones)]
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
  readonly currentActionTask = computed(() => this.tasks().find(task => task.novedad_id === this.actionTaskId()) ?? null);
  readonly currentLogTask = computed(() => {
    const id = this.logTaskId();
    // Sin modal abierto no hay tarea: comparar null con asignacion_id null abría el modal con cualquier reporte sin asignar.
    return id ? this.tasks().find(task => task.asignacion_id === id) ?? null : null;
  });

  draft = { categoriaId: '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', tecnicoId: '', descripcion: '', ubicacion: '', programadaEn: '' };
  reportDraft = { categoriaId: '', tipoUbicacion: 'area_comun', torreId: '', apartamentoId: '', descripcion: '', ubicacion: '' };
  logDraft: { tipo: MaintenanceLog['tipo']; descripcion: string; materiales: string } = { tipo: 'actividad', descripcion: '', materiales: '' };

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

  closeReport() { if (!this.saving() && !this.processingPhotos()) this.reportOpen.set(false); }

  apartmentsForTower(towerId: string) { return this.lookups().apartamentos.filter(item => item.torre_id === towerId); }
  setDraftTower(towerId: string) { this.draft.torreId = towerId; this.draft.apartamentoId = ''; }
  setReportTower(towerId: string) { this.reportDraft.torreId = towerId; this.reportDraft.apartamentoId = ''; }

  readonly processingPhotos = signal(false);

  async onPhotosSelected(event: Event, target: 'report'|'create'|'log') {
    const input = event.target as HTMLInputElement;
    if (this.processingPhotos() || this.saving() || !input.files?.length) return;
    this.processingPhotos.set(true);
    this.error.set('');
    try {
      const files = Array.from(input.files ?? []);
      const targetSignal = target === 'report' ? this.reportPhotos : target === 'create' ? this.createPhotos : this.logPhotos;
      if (files.length + targetSignal().length > 3) throw new Error('Puedes adjuntar máximo 3 fotografías por registro.');
      const converted: string[] = [];
      for (const file of files) converted.push(await convertToWebp(file, true));
      targetSignal.set([...targetSignal(), ...converted]);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron procesar las fotografías.'); }
    finally { input.value = ''; this.processingPhotos.set(false); }
  }

  removePhoto(target: 'report'|'create'|'log', index: number) {
    const targetSignal = target === 'report' ? this.reportPhotos : target === 'create' ? this.createPhotos : this.logPhotos;
    targetSignal.set(targetSignal().filter((_photo, photoIndex) => photoIndex !== index));
  }

  async submitReport() {
    if (this.processingPhotos()) return;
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

  closeCreate() { if (!this.saving() && !this.processingPhotos()) this.createOpen.set(false); }

  async createTask() {
    if (this.processingPhotos()) return;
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
    this.detailId.set(null);
    this.logDraft = { tipo: 'actividad', descripcion: '', materiales: '' };
    this.logPhotos.set([]);
    this.logTaskId.set(task.asignacion_id);
    this.error.set('');
  }

  closeLog() { if (!this.saving() && !this.processingPhotos()) this.logTaskId.set(null); }

  async saveLog() {
    if (this.processingPhotos()) return;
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
    this.detailId.set(null);
    this.actionTaskId.set(task.novedad_id);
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

  readonly stateLabel = maintenanceStateLabel;
  readonly stateTone = maintenanceStateTone;



  readonly actionCopy = computed(() => {
    const copies: Record<string, { eyebrow: string; title: string; notesLabel: string; submit: string }> = {
      submit: { eyebrow: 'Entrega de trabajo', title: 'Enviar a verificación', notesLabel: 'Resumen del trabajo realizado', submit: 'Enviar a administración' },
      assign: { eyebrow: 'Asignación operativa', title: 'Asignar reporte', notesLabel: '', submit: 'Asignar trabajo' },
      reassign: { eyebrow: 'Asignación operativa', title: 'Reasignar o reprogramar', notesLabel: 'Motivo del cambio', submit: 'Guardar cambio' },
      close: { eyebrow: 'Revisión del reporte', title: 'Cerrar sin mantenimiento', notesLabel: 'Por qué no requiere mantenimiento', submit: 'Cerrar reporte' },
      approve: { eyebrow: 'Control de calidad', title: 'Verificar y cerrar', notesLabel: 'Observación de verificación', submit: 'Confirmar cierre' },
      return: { eyebrow: 'Control de calidad', title: 'Devolver para ajustes', notesLabel: 'Qué debe corregirse', submit: 'Devolver al técnico' },
    };
    return copies[this.actionMode() ?? 'submit'];
  });

  taskTitle(task: MaintenanceTask) { return `${task.categoria} · ${task.ubicacion}`; }
  apartmentLabel(task: MaintenanceTask) { return task.apartamento ? `${task.torre ?? ''} · Apartamento ${task.apartamento}` : 'Zona común'; }

}
