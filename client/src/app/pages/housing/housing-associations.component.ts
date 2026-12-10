import { Component, OnInit, computed, inject, output, signal, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HousingService, towerLabel, type Apartment, type ApartmentResident, type ResidentAccount, type Tower, type OccupancyHistoryEntry } from './housing.service';

@Component({
  selector: 'app-housing-associations',
  imports: [FormsModule],
  templateUrl: './housing-associations.component.html',
  styleUrl: './housing.component.css',
})
export class HousingAssociationsComponent implements OnInit {
  readonly back = output<void>();
  readonly towerLabel = towerLabel;
  private readonly housing = inject(HousingService);
  readonly towers = signal<Tower[]>([]);
  readonly apartments = signal<Apartment[]>([]);
  readonly residents = signal<ResidentAccount[]>([]);
  readonly associations = signal<Record<string, ApartmentResident>>({});
  readonly selectedId = signal<number | null>(null);
  readonly search = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = 15;
  readonly loading = signal(true);
  readonly loadingApartments = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly modalOpen = signal(false);
  readonly modalTowerId = signal<number | null>(null);
  readonly modalApartments = signal<Apartment[]>([]);
  readonly occupiedApartmentIds = signal<Set<string>>(new Set());
  readonly modalApartmentId = signal<number | null>(null);
  readonly residentSearch = signal('');
  readonly residentId = signal('');
  readonly modalLoading = signal(false);
  readonly modalError = signal('');
  readonly selectableResidents = computed(() => this.residents().filter(resident => resident.perfil_completo));
  readonly availableModalApartments = computed(() => this.modalApartments()
    .filter(apartment => !this.occupiedApartmentIds().has(String(apartment.id))));
  readonly modalTower = computed(() => this.towers().find(tower => tower.id === this.modalTowerId()));
  readonly modalApartment = computed(() => this.availableModalApartments()
    .find(apartment => apartment.id === this.modalApartmentId()) ?? null);
  readonly selectedResident = computed(() => this.residents().find(resident => resident.id === this.residentId()) ?? null);
  readonly filteredResidents = computed(() => {
    const query = this.residentSearch().trim().toLocaleLowerCase();
    return this.residents().filter(resident => !query ||
      resident.nombre.toLocaleLowerCase().includes(query) ||
      (resident.numero_identificacion ?? '').toLocaleLowerCase().includes(query));
  });
  readonly selected = computed(() => this.towers().find(tower => tower.id === this.selectedId()));
  readonly visibleApartments = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.apartments().filter(apartment => apartment.codigo.toLocaleLowerCase().includes(query) ||
      String(apartment.piso ?? '').toLocaleLowerCase().includes(query) ||
      (this.associations()[String(apartment.id)]?.nombre ?? '').toLocaleLowerCase().includes(query) ||
      (this.associations()[String(apartment.id)]?.numero_identificacion ?? '').toLocaleLowerCase().includes(query));
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.visibleApartments().length / this.pageSize)));
  readonly paginatedApartments = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.visibleApartments().slice(start, start + this.pageSize);
  });
  readonly pageStart = computed(() => this.visibleApartments().length ? (this.currentPage() - 1) * this.pageSize + 1 : 0);
  readonly pageEnd = computed(() => Math.min(this.currentPage() * this.pageSize, this.visibleApartments().length));
  relationship: 'inquilino' | 'propietario' = 'inquilino';
  residentsFailed = false;
  associationsFailed = false;
  private backdropPointerStarted = false;

  ngOnInit() { void this.load(); }

  async load() {
    this.loading.set(true);
    this.error.set('');
    const [towerResult, residentResult] = await Promise.allSettled([this.housing.towers(), this.housing.residents()]);
    if (towerResult.status === 'fulfilled') {
      this.towers.set(towerResult.value);
      if (towerResult.value.length) await this.selectTower(towerResult.value[0].id);
    } else this.error.set('No se pudieron cargar las torres. Comprueba tu conexión y reintenta.');
    if (residentResult.status === 'fulfilled') this.residents.set(residentResult.value);
    else this.residentsFailed = true;
    this.loading.set(false);
  }

  async selectTower(id: number) {
    this.selectedId.set(id);
    this.search.set('');
    this.currentPage.set(1);
    this.apartments.set([]);
    this.associations.set({});
    this.loadingApartments.set(true);
    this.associationsFailed = false;
    this.error.set('');
    const [apartmentResult, associationResult] = await Promise.allSettled([
      this.housing.apartments(id), this.housing.associations(id),
    ]);
    if (id === this.selectedId()) {
      if (apartmentResult.status === 'fulfilled') this.apartments.set(apartmentResult.value);
      else this.error.set('No se pudieron cargar los apartamentos de esta torre.');
      if (associationResult.status === 'fulfilled') {
        this.associations.set(Object.fromEntries(associationResult.value.map(item => [item.apartamento_id!, item])));
      } else this.associationsFailed = true;
      this.loadingApartments.set(false);
    }
  }

  setSearch(query: string) {
    this.search.set(query);
    this.currentPage.set(1);
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages()) return;
    this.currentPage.set(page);
  }

  async openAssociationModal() {
    if (this.residentsFailed) return;
    this.modalOpen.set(true);
    this.modalError.set('');
    this.notice.set('');
    this.residentSearch.set('');
    this.residentId.set('');
    this.relationship = 'inquilino';
    const towerId = this.selectedId() ?? this.towers()[0]?.id ?? null;
    this.modalTowerId.set(towerId);
    if (towerId !== null) await this.loadModalApartments(towerId);
  }

  async changeModalTower(towerId: number) {
    this.modalTowerId.set(towerId);
    this.modalApartmentId.set(null);
    this.residentId.set('');
    await this.loadModalApartments(towerId);
  }

  private async loadModalApartments(towerId: number) {
    this.modalLoading.set(true);
    this.modalError.set('');
    this.modalApartments.set([]);
    this.occupiedApartmentIds.set(new Set());
    try {
      const [apartments, associations] = await Promise.all([
        this.housing.apartments(towerId), this.housing.associations(towerId),
      ]);
      if (towerId !== this.modalTowerId()) return;
      this.modalApartments.set(apartments);
      this.occupiedApartmentIds.set(new Set(associations.map(item => item.apartamento_id!)));
      const stillAvailable = apartments.some(apartment => apartment.id === this.modalApartmentId() &&
        !this.occupiedApartmentIds().has(String(apartment.id)));
      this.modalApartmentId.set(stillAvailable ? this.modalApartmentId() : this.availableApartmentId(apartments, associations));
    } catch {
      if (towerId === this.modalTowerId()) this.modalError.set('No se pudieron cargar los apartamentos. Inténtalo de nuevo.');
    } finally {
      if (towerId === this.modalTowerId()) this.modalLoading.set(false);
    }
  }

  private availableApartmentId(apartments: Apartment[], associations: ApartmentResident[]) {
    const occupied = new Set(associations.map(item => item.apartamento_id));
    return apartments.find(apartment => !occupied.has(String(apartment.id)))?.id ?? null;
  }

  chooseResident(resident: ResidentAccount) {
    if (!resident.perfil_completo) return;
    this.residentId.set(resident.id);
    this.modalError.set('');
  }

  closeAssociationModal(force = false) {
    if (this.saving() && !force) return;
    this.modalOpen.set(false);
    this.residentId.set('');
    this.backdropPointerStarted = false;
  }

  backdropPointerDown(event: PointerEvent) {
    this.backdropPointerStarted = event.target === event.currentTarget;
  }

  backdropPointerUp(event: PointerEvent) {
    const close = this.backdropPointerStarted && event.target === event.currentTarget;
    this.backdropPointerStarted = false;
    if (close) this.closeAssociationModal();
  }

  cancelBackdropPointer() { this.backdropPointerStarted = false; }

  linkedResident(id: number): ApartmentResident | undefined { return this.associations()[String(id)]; }
  // CU-013 y CU-046: finalizar ocupación e historial del apartamento.
  readonly endingApartment = signal<Apartment | null>(null);
  readonly historyApartment = signal<Apartment | null>(null);
  readonly history = signal<OccupancyHistoryEntry[]>([]);
  readonly historyLoading = signal(false);
  endReason = '';
  endTitle = false;

  openEnd(apartment: Apartment) { this.endingApartment.set(apartment); this.endReason = ''; this.endTitle = false; this.modalError.set(''); }
  closeEnd() { if (!this.saving()) this.endingApartment.set(null); }
  async confirmEnd() {
    const apartment = this.endingApartment();
    if (!apartment || this.saving() || this.endReason.trim().length < 3) return;
    this.saving.set(true); this.modalError.set('');
    try {
      const result = await this.housing.endOccupancy(apartment.id, this.endReason.trim(), this.endTitle);
      this.endingApartment.set(null);
      this.notice.set(result.eliminada ? `Vinculación del apartamento ${apartment.codigo} corregida (se había registrado hoy).` : `Ocupación del apartamento ${apartment.codigo} finalizada; queda en el historial.`);
      const towerId = this.selectedId();
      if (towerId) await this.selectTower(towerId);
    } catch (error) { this.modalError.set(error instanceof Error ? error.message : 'No se pudo finalizar la ocupación.'); }
    finally { this.saving.set(false); }
  }
  async openHistory(apartment: Apartment) {
    this.historyApartment.set(apartment); this.history.set([]); this.historyLoading.set(true); this.modalError.set('');
    try { this.history.set(await this.housing.history(apartment.id)); }
    catch (error) { this.modalError.set(error instanceof Error ? error.message : 'No se pudo cargar el historial.'); }
    finally { this.historyLoading.set(false); }
  }
  closeHistory() { this.historyApartment.set(null); }
  formatDay(value: string | null) { return value ? new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`)) : 'Actualidad'; }

  relationshipLabel(value: 'inquilino' | 'propietario') { return value === 'inquilino' ? 'Inquilino' : 'Propietario residente'; }
  identificationLabel(value: string | null) { return ({ cc: 'C.C.', ce: 'C.E.', pasaporte: 'Pasaporte', otro: 'Otro' } as Record<string, string>)[value ?? ''] ?? 'Identificación'; }

  async saveLink() {
    const apartment = this.modalApartment();
    const towerId = this.modalTowerId();
    if (!apartment || towerId === null || !this.residentId() || this.saving()) return;
    this.saving.set(true);
    this.modalError.set('');
    this.notice.set('');
    try {
      const link = await this.housing.associateResident(apartment.id, this.residentId(), this.relationship);
      if (towerId === this.selectedId()) {
        this.associations.update(current => ({ ...current, [String(apartment.id)]: { ...link, apartamento_id: String(apartment.id) } }));
      }
      this.notice.set(`${link.nombre} quedó vinculado a ${towerLabel(this.modalTower()!)} · apartamento ${apartment.codigo}.`);
      this.closeAssociationModal(true);
      if (towerId !== this.selectedId()) await this.selectTower(towerId);
    } catch (error) {
      this.modalError.set(error instanceof Error ? error.message : 'No se pudo vincular el residente.');
    } finally { this.saving.set(false); }
  }

  /** Esc cierra el modal abierto, igual que el botón Cancelar. */
  @HostListener('document:keydown.escape') onEscape() { if (this.historyApartment()) this.closeHistory(); else if (this.endingApartment()) this.closeEnd(); else if (this.modalOpen()) this.closeAssociationModal(); }
}
