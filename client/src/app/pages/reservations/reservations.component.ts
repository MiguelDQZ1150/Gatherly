import { Component, Input, OnInit, computed, inject, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UI, type Tone } from '../../shared/ui';
import { FormsModule } from '@angular/forms';
import type { GatherlyProfile } from '../../auth.service';
import { type ReservableSpace, type ReservationApartment, type ReservationAvailability, type ReservationOccupancy, type ReservationRequest, ReservationsService } from './reservations.service';

@Component({
  selector: 'app-reservations',
  standalone: true,
  imports: [...UI, FormsModule, NgTemplateOutlet],
  templateUrl: './reservations.component.html',
  styleUrl: './reservations.component.css',
})
export class ReservationsComponent implements OnInit {
  @Input({ required: true }) profile!: GatherlyProfile;
  readonly back = output<void>();
  private readonly service = inject(ReservationsService);
  readonly spaces = signal<ReservableSpace[]>([]);
  readonly apartments = signal<ReservationApartment[]>([]);
  readonly requests = signal<ReservationRequest[]>([]);
  readonly availability = signal<ReservationAvailability | null>(null);
  readonly availabilityLoading = signal(false);
  readonly availabilityError = signal('');
  readonly adminTab = signal<'spaces' | 'requests' | 'community'>('spaces');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly rejectingId = signal<string | null>(null);
  reasonDraft = '';
  editingSpaceId: string | null = null;
  spaceDraft = { nombre: '', capacidad: '', reglas: '' };
  reservationDraft = { espacioId: '', apartamentoId: '', fecha: this.defaultDate(), inicia: '18:00', termina: '20:00', asistentes: '' };
  communityReservationDraft = { motivo: 'Reunión comunitaria' };
  private availabilityKey = '';
  private availabilityRequestId = 0;

  get isAdmin() { return this.profile.role === 'administrador'; }
  get activeSpaces() { return this.spaces().filter(space => space.activo); }
  get dateMin() { return this.localDate(new Date()); }
  get pendingCount() { return this.requests().filter(item => item.estado === 'solicitada').length; }
  get selectedSlotAvailable() {
    const availability = this.availability();
    if (!availability || this.availabilityLoading() || this.availabilityError() ||
      this.availabilityKey !== `${this.reservationDraft.espacioId}|${this.reservationDraft.fecha}`) return false;
    const start = this.selectedStart();
    const end = this.selectedEnd();
    if (!start || !end || start <= Date.now() || end <= start) return false;
    return !availability.ocupaciones.some(occupancy => this.blocksSlot(occupancy, availability) &&
      this.overlaps(start, end, occupancy));
  }
  get selectedSlotMessage() {
    if (!this.reservationDraft.espacioId || !this.reservationDraft.fecha) return 'Selecciona un espacio y una fecha para consultar la disponibilidad.';
    if (this.availabilityLoading()) return 'Consultando la disponibilidad…';
    if (this.availabilityError()) return this.availabilityError();
    const availability = this.availability();
    if (!availability) return 'No se pudo consultar la disponibilidad.';
    const start = this.selectedStart();
    const end = this.selectedEnd();
    if (!start || !end || start <= Date.now() || end <= start) return 'Selecciona una hora futura de inicio y una hora final posterior.';
    const conflict = availability.ocupaciones.find(occupancy => this.blocksSlot(occupancy, availability) && this.overlaps(start, end, occupancy));
    if (conflict?.estado === 'aprobada') return 'Ese horario ya está ocupado por una reserva aprobada.';
    if (conflict?.estado === 'solicitada' && (this.isAdmin || !availability.permite_pendientes_coincidentes)) return 'Ese horario tiene una solicitud pendiente y no está disponible.';
    if (conflict?.estado === 'solicitada') return 'Hay otra solicitud en revisión para ese horario. Puedes solicitarlo, pero la administración decidirá.';
    if (this.isAdmin) return 'Horario disponible para reservar en nombre de la comunidad.';
    return 'Horario disponible para solicitar. La reserva se confirma cuando la administración la aprueba.';
  }

  ngOnInit() { void this.reload(); }

  async reload() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [spaces, requests, apartments] = await Promise.all([
        this.service.spaces(), this.service.requests(), this.isAdmin ? Promise.resolve([]) : this.service.apartments(),
      ]);
      this.spaces.set(spaces);
      this.requests.set(requests);
      this.apartments.set(apartments);
      if (!this.reservationDraft.espacioId) this.reservationDraft.espacioId = spaces.find(space => space.activo)?.id ?? '';
      if (!this.reservationDraft.apartamentoId) this.reservationDraft.apartamentoId = apartments[0]?.id ?? '';
      if (this.reservationDraft.espacioId && (!this.isAdmin || this.adminTab() === 'community')) await this.loadAvailability();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.loading.set(false); }
  }

  resetSpaceDraft() {
    this.editingSpaceId = null;
    this.spaceDraft = { nombre: '', capacidad: '', reglas: '' };
  }

  editSpace(space: ReservableSpace) {
    this.editingSpaceId = space.id;
    this.spaceDraft = { nombre: space.nombre, capacidad: space.capacidad?.toString() ?? '', reglas: space.reglas ?? '' };
    this.adminTab.set('spaces');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async saveSpace() {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const current = this.spaces().find(space => space.id === this.editingSpaceId);
    const input = {
      nombre: this.spaceDraft.nombre.trim(),
      capacidad: this.spaceDraft.capacidad ? Number(this.spaceDraft.capacidad) : null,
      reglas: this.spaceDraft.reglas.trim() || null,
    };
    try {
      if (this.editingSpaceId && current) {
        const updated = await this.service.updateSpace(this.editingSpaceId, { ...input, activo: current.activo });
        this.spaces.update(rows => rows.map(row => row.id === updated.id ? updated : row));
        this.notice.set('Espacio actualizado.');
      } else {
        const created = await this.service.createSpace(input);
        this.spaces.update(rows => [...rows, created].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
        this.notice.set('Espacio agregado a las opciones de reserva.');
      }
      this.resetSpaceDraft();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async toggleSpace(space: ReservableSpace) {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const updated = await this.service.updateSpace(space.id, {
        nombre: space.nombre, capacidad: space.capacidad, reglas: space.reglas, activo: !space.activo,
      });
      this.spaces.update(rows => rows.map(row => row.id === updated.id ? updated : row));
      this.notice.set(updated.activo ? 'Espacio habilitado para reservas.' : 'Espacio desactivado; se conserva su historial.');
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async requestSpace() {
    if (this.saving()) return;
    if (!this.selectedSlotAvailable) {
      this.error.set(this.selectedSlotMessage);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const [year, month, day] = this.reservationDraft.fecha.split('-').map(Number);
      const [startHour, startMinute] = this.reservationDraft.inicia.split(':').map(Number);
      const [endHour, endMinute] = this.reservationDraft.termina.split(':').map(Number);
      const starts = new Date(year, month - 1, day, startHour, startMinute);
      const ends = new Date(year, month - 1, day, endHour, endMinute);
      await this.service.createRequest({
        espacioId: this.reservationDraft.espacioId,
        apartamentoId: this.reservationDraft.apartamentoId,
        iniciaEn: starts.toISOString(),
        terminaEn: ends.toISOString(),
        asistentes: this.reservationDraft.asistentes ? Number(this.reservationDraft.asistentes) : null,
      });
      this.notice.set('Solicitud enviada. La administración debe aprobarla para confirmar el espacio.');
      this.reservationDraft.asistentes = '';
      await Promise.all([this.refreshRequests(), this.loadAvailability()]);
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  openCommunityBookingTab() {
    this.adminTab.set('community');
    if (this.reservationDraft.espacioId) void this.loadAvailability();
  }

  async createCommunityBooking() {
    if (this.saving()) return;
    if (!this.selectedSlotAvailable) {
      this.error.set(this.selectedSlotMessage);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const [year, month, day] = this.reservationDraft.fecha.split('-').map(Number);
      const [startHour, startMinute] = this.reservationDraft.inicia.split(':').map(Number);
      const [endHour, endMinute] = this.reservationDraft.termina.split(':').map(Number);
      const starts = new Date(year, month - 1, day, startHour, startMinute);
      const ends = new Date(year, month - 1, day, endHour, endMinute);
      await this.service.createCommunityBooking({
        espacioId: this.reservationDraft.espacioId,
        iniciaEn: starts.toISOString(),
        terminaEn: ends.toISOString(),
        asistentes: this.reservationDraft.asistentes ? Number(this.reservationDraft.asistentes) : null,
        motivo: this.communityReservationDraft.motivo.trim(),
      });
      this.notice.set('Reserva comunitaria confirmada y visible para los residentes.');
      await Promise.all([this.refreshRequests(), this.loadAvailability()]);
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  async loadAvailability() {
    const spaceId = this.reservationDraft.espacioId;
    const date = this.reservationDraft.fecha;
    const requestId = ++this.availabilityRequestId;
    if (!spaceId || !date) {
      this.availabilityKey = '';
      this.availability.set(null);
      this.availabilityLoading.set(false);
      return;
    }
    this.availabilityKey = `${spaceId}|${date}`;
    this.availability.set(null);
    this.availabilityError.set('');
    this.availabilityLoading.set(true);
    try {
      const response = await this.service.availability(spaceId, date);
      if (requestId === this.availabilityRequestId) this.availability.set(response);
    } catch (error) {
      if (requestId === this.availabilityRequestId) this.availabilityError.set(this.errorText(error));
    } finally {
      if (requestId === this.availabilityRequestId) this.availabilityLoading.set(false);
    }
  }

  onSpaceChange(spaceId: string) {
    this.reservationDraft.espacioId = spaceId;
    void this.loadAvailability();
  }

  onDateChange(date: string) {
    this.reservationDraft.fecha = date;
    void this.loadAvailability();
  }

  startReject(item: ReservationRequest) {
    this.rejectingId.set(item.id);
    this.reasonDraft = '';
  }

  // CU-039: cancelación con motivo, antes de que la reserva empiece.
  cancellingId = signal<string | null>(null);
  cancelDraft = '';
  canCancel(item: ReservationRequest) {
    return ['solicitada', 'aprobada'].includes(item.estado) && new Date(item.inicia_en).getTime() > Date.now()
      && (this.isAdmin || item.propia);
  }
  startCancel(item: ReservationRequest) { this.cancellingId.set(item.id); this.cancelDraft = ''; }
  stopCancel() { this.cancellingId.set(null); this.cancelDraft = ''; }
  async confirmCancel(item: ReservationRequest) {
    if (this.saving() || this.cancelDraft.trim().length < 2) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.cancelRequest(item.id, this.cancelDraft.trim());
      this.notice.set('Reserva cancelada.');
      this.stopCancel();
      await this.refreshRequests();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  cancelReject() { this.rejectingId.set(null); this.reasonDraft = ''; }

  async decide(item: ReservationRequest, decision: 'aprobada' | 'rechazada') {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.service.decideRequest(item.id, decision, decision === 'rechazada' ? this.reasonDraft.trim() : null);
      this.notice.set(decision === 'aprobada' ? 'Reserva aprobada.' : 'Solicitud rechazada; se notificó el motivo.');
      this.cancelReject();
      await this.refreshRequests();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.saving.set(false); }
  }

  private async refreshRequests() { this.requests.set(await this.service.requests()); }

  private selectedStart() {
    if (!this.reservationDraft.fecha || !this.reservationDraft.inicia) return null;
    const value = new Date(`${this.reservationDraft.fecha}T${this.reservationDraft.inicia}:00`).getTime();
    return Number.isFinite(value) ? value : null;
  }

  private selectedEnd() {
    if (!this.reservationDraft.fecha || !this.reservationDraft.termina) return null;
    const value = new Date(`${this.reservationDraft.fecha}T${this.reservationDraft.termina}:00`).getTime();
    return Number.isFinite(value) ? value : null;
  }

  private blocksSlot(occupancy: ReservationOccupancy, availability: ReservationAvailability) {
    return occupancy.estado === 'aprobada' || this.isAdmin || !availability.permite_pendientes_coincidentes;
  }

  private overlaps(start: number, end: number, occupancy: ReservationOccupancy) {
    return start < new Date(occupancy.termina_en).getTime() && end > new Date(occupancy.inicia_en).getTime();
  }

  readonly rejectingItem = computed(() => this.requests().find(item => item.id === this.rejectingId()) ?? null);
  readonly cancellingItem = computed(() => this.requests().find(item => item.id === this.cancellingId()) ?? null);

  statusTone(status: ReservationRequest['estado']): Tone {
    return ({ solicitada: 'warning', aprobada: 'success', rechazada: 'danger', cancelada: 'neutral', finalizada: 'info' } as const)[status];
  }

  /** Quién reservó y los motivos, en una sola línea. */
  requestMeta(item: ReservationRequest) {
    const who = item.alcance === 'comunidad' ? (this.isAdmin ? 'Administración · Reserva para toda la comunidad' : 'Reserva de la administración · Comunidad') : this.isAdmin ? `${item.solicitante} · ${item.apartamento}` : item.apartamento;
    return [
      who + (item.asistentes ? ` · ${item.asistentes} asistentes` : ''),
      item.motivo_reserva && `Actividad: ${item.motivo_reserva}`,
      item.motivo_decision && `Motivo: ${item.motivo_decision}`,
      item.motivo_cancelacion && `Cancelación: ${item.motivo_cancelacion}`,
    ].filter(Boolean).join(' · ');
  }

  statusLabel(status: ReservationRequest['estado']) {
    return { solicitada: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada', cancelada: 'Cancelada', finalizada: 'Finalizada' }[status];
  }


  private defaultDate() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return this.localDate(tomorrow);
  }

  private localDate(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private errorText(error: unknown) { return error instanceof Error ? error.message : 'No se pudo completar la operación.'; }
}
