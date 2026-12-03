import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HousingService, towerLabel, type Apartment, type Tower } from './housing.service';

@Component({
  selector: 'app-housing',
  imports: [FormsModule],
  templateUrl: './housing.component.html',
  styleUrl: './housing.component.css',
})
export class HousingComponent implements OnInit {
  readonly back = output<void>();
  private readonly housing = inject(HousingService);
  readonly towers = signal<Tower[]>([]);
  readonly apartments = signal<Apartment[]>([]);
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
    try {
      const towers = await this.housing.towers();
      this.towers.set(towers);
      if (towers.length) await this.selectTower(towers[0].id);
    } catch {
      this.towersFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async selectTower(id: number) {
    this.selectedId.set(id);
    this.apartments.set([]);
    this.apartmentCode = '';
    this.floor = null;
    this.message.set('');
    this.loadingApartments.set(true);
    this.apartmentsFailed.set(false);
    try {
      const rows = await this.housing.apartments(id);
      if (id === this.selectedId()) this.apartments.set(rows);
    } catch {
      if (id === this.selectedId()) this.apartmentsFailed.set(true);
    } finally {
      if (id === this.selectedId()) this.loadingApartments.set(false);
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
    if (this.floor !== null && (!Number.isInteger(this.floor) || this.floor < -2147483648 || this.floor > 2147483647)) {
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
}
