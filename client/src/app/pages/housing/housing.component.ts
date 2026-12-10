import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UI } from '../../shared/ui';
import { HousingService, towerLabel, type Apartment, type Tower } from './housing.service';

@Component({
  selector: 'app-housing',
  imports: [...UI, FormsModule],
  templateUrl: './housing.component.html',
  styleUrl: './housing.component.css',
})
export class HousingComponent implements OnInit {
  readonly back = output<void>();
  private readonly housing = inject(HousingService);
  readonly towers = signal<Tower[]>([]);
  readonly apartments = signal<Apartment[]>([]);
  readonly search = signal('');
  readonly visibleApartments = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return this.apartments().filter(apt => apt.codigo.toLocaleLowerCase().includes(term) ||
      String(apt.piso ?? 'Sin registrar').toLowerCase().includes(term));
  });
  editing: Apartment | null = null;
  deleting: number | null = null;
  readonly selectedId = signal<number | null>(null);
  readonly selected = computed(() => this.towers().find(t => t.id === this.selectedId()));
  readonly loading = signal(true);
  readonly loadingApartments = signal(false);
  readonly saving = signal(false);
  readonly towersFailed = signal(false);
  readonly apartmentsFailed = signal(false);
  readonly message = signal('');
  readonly towerLabel = towerLabel;
  towerName = '';
  apartmentCode = '';
  floor: number | null = null;

  ngOnInit() { void this.loadTowers(); }

  async loadTowers() {
    this.loading.set(true);
    this.towersFailed.set(false);
    const [towerResult] = await Promise.allSettled([this.housing.towers()]);
    if(towerResult.status==='fulfilled'){
      this.towers.set(towerResult.value);
      if(towerResult.value.length) await this.selectTower(towerResult.value[0].id);
    }else this.towersFailed.set(true);
    {
      this.loading.set(false);
    }
  }

  async selectTower(id: number) {
    this.search.set('');
    this.cancelAction();
    this.selectedId.set(id);
    this.apartments.set([]);
    this.apartmentCode = '';
    this.floor = null;
    this.message.set('');
    this.loadingApartments.set(true);
    this.apartmentsFailed.set(false);
    const [apartmentResult]=await Promise.allSettled([this.housing.apartments(id)]);
    if(id===this.selectedId()){
      if(apartmentResult.status==='fulfilled')this.apartments.set(apartmentResult.value);else this.apartmentsFailed.set(true);
      this.loadingApartments.set(false);
    }
  }

  async createTower() {
    const name = this.towerName.trim();
    if (!name || this.saving()) return;
    if (this.towers().some(tower => towerLabel(tower) === name)) {
      this.message.set('Ya existe una torre con ese nombre.');
      return;
    }
    this.saving.set(true);
    this.message.set('');
    try {
      const tower = await this.housing.addTower(name);
      this.towers.update(rows => [...rows, tower].sort((a,b) => towerLabel(a).localeCompare(towerLabel(b))));
      this.towerName = '';
      await this.selectTower(tower.id);
      this.message.set('Se creó «' + towerLabel(tower) + '».');
    } catch (error) {
      this.showError(error, 'Ya existe una torre con ese nombre.');
    } finally { this.saving.set(false); }
  }

  async createApartment() {
    const tower = this.selected();
    const code = this.apartmentCode.trim();
    if (!tower || !code || this.saving() || this.loadingApartments()) return;
    if (!this.validFloor(this.floor)) {
      this.message.set('Ingresa un piso entero válido.');
      return;
    }
    this.saving.set(true);
    this.message.set('');
    try {
      const apt = await this.housing.addApartment(tower.id, code, this.floor);
      this.apartments.update(rows => [...rows, apt].sort((a,b) => a.codigo.localeCompare(b.codigo)));
      this.apartmentCode = '';
      this.floor = null;
      this.message.set('Apartamento ' + apt.codigo + ' creado en ' + towerLabel(tower) + '.');
    } catch (error) {
      this.showError(error, 'Ya existe un apartamento con ese código en esta torre.');
    } finally { this.saving.set(false); }
  }

  private showError(error: unknown, duplicate: string) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : '';
    this.message.set(code === '23505' ? duplicate : 'No se pudo guardar. Revisa tu conexión y vuelve a intentarlo.');
  }

  cancelAction() {
    this.editing = null;
    this.deleting = null;
  }

  startEdit(apt: Apartment) {
    this.deleting = null;
    this.editing = { ...apt };
    this.message.set('');
  }

  private validFloor(value: number | null) {
    return value === null || (Number.isInteger(value) && value >= -2147483648 && value <= 2147483647);
  }

  async saveEdit() {
    const draft = this.editing;
    const tower = this.selected();
    if (!draft || !tower || this.saving() || !draft.codigo.trim()) return;
    if (!this.validFloor(draft.piso)) {
      this.message.set('Ingresa un piso entero válido.');
      return;
    }
    this.saving.set(true);
    try {
      const saved = await this.housing.updateApartment(tower.id, draft.id, draft.codigo.trim(), draft.piso);
      this.apartments.update(rows => rows.map(row => row.id === saved.id ? saved : row)
        .sort((a, b) => a.codigo.localeCompare(b.codigo)));
      this.cancelAction();
      this.message.set('Cambios guardados en el apartamento ' + saved.codigo + '.');
    } catch (error) {
      this.showError(error, 'Ya existe un apartamento con ese código en esta torre.');
    } finally { this.saving.set(false); }
  }

  async confirmDelete(apt: Apartment) {
    const tower = this.selected();
    if (!tower || this.deleting !== apt.id || this.saving()) return;
    this.saving.set(true);
    try {
      await this.housing.deleteApartment(tower.id, apt.id);
      this.apartments.update(rows => rows.filter(row => row.id !== apt.id));
      this.message.set('Se borró el apartamento ' + apt.codigo + '.');
    } catch (error) {
      const linked = error && typeof error === 'object' && 'code' in error && error.code === '23503';
      this.message.set(linked ? 'Este apartamento tiene registros asociados y no se puede borrar.'
        : 'No se pudo borrar el apartamento. Comprueba tu acceso y vuelve a intentarlo.');
    } finally {
      this.cancelAction();
      this.saving.set(false);
    }
  }
}
