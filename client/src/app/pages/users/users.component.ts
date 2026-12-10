import { Component, OnInit, computed, inject, output, signal, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import readXlsxFile from 'read-excel-file';
import { type ImportedUserInput, type ManagedUser, type UserInput, type UserRole, UsersService } from './users.service';

interface ImportPreviewRow extends ImportedUserInput { errors: string[]; }

@Component({
  selector: 'app-users',
  imports: [FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.css',
})
export class UsersComponent implements OnInit {
  readonly back = output<void>();
  private readonly service = inject(UsersService);
  readonly users = signal<ManagedUser[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly parsingFile = signal(false);
  readonly importing = signal(false);
  readonly importRows = signal<ImportPreviewRow[]>([]);
  readonly validImportCount = computed(() => this.importRows().filter(row => !row.errors.length).length);
  readonly importRejected = signal<{ fila: number; correo: string; motivo: string }[]>([]);
  readonly importSummary = signal('');
  readonly error = signal('');
  readonly notice = signal('');
  readonly section = signal<'residents'|'staff'>('residents');
  readonly query = signal('');
  readonly roleFilter = signal('todos');
  readonly statusFilter = signal('todos');
  readonly mode = signal<'closed' | 'create' | 'edit'>('closed');
  readonly selected = signal<ManagedUser | null>(null);
  private overlayPointerStarted = false;
  readonly residentCount = computed(() => this.users().filter(user => user.rol === 'residente').length);
  readonly operationalCount = computed(() => this.users().filter(user => user.rol !== 'residente').length);
  get sectionRoleOptions(){return this.section()==='residents'?this.roles.filter(role=>role.value==='residente'):this.roles.filter(role=>role.value!=='residente')}
  get sectionTitle(){return this.section()==='residents'?'Directorio de residentes':'Personal operativo del conjunto'}
  get sectionDescription(){return this.section()==='residents'?'Cuentas con acceso al espacio residencial.':'Administración, mantenimiento y portería.'}
  readonly visible = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    return this.users().filter(user =>
      (this.section()==='residents'?user.rol==='residente':user.rol!=='residente') &&
      (!query || (user.nombre + ' ' + user.correo + ' ' + user.rol + ' ' + user.numero_identificacion + ' ' + user.telefono).toLocaleLowerCase().includes(query)) &&
      (this.roleFilter() === 'todos' || user.rol === this.roleFilter()) &&
      (this.statusFilter() === 'todos' || String(user.activo) === this.statusFilter()));
  });

  readonly roles: { value: UserRole; label: string }[] = [
    { value: 'administrador', label: 'Administrador' },
    { value: 'residente', label: 'Residente' },
    { value: 'mantenimiento', label: 'Mantenimiento' },
    { value: 'portero', label: 'Portero' },
  ];
  readonly identificationTypes = [
    { value: 'cc', label: 'Cédula de ciudadanía' },
    { value: 'ce', label: 'Cédula de extranjería' },
    { value: 'pasaporte', label: 'Pasaporte' },
    { value: 'otro', label: 'Otro' },
  ];
  get formRoleOptions(){return this.mode()==='create'?this.sectionRoleOptions:this.roles}
  draft: UserInput & { correo: string; password: string } = this.newDraft();

  roleLabel(role: UserRole): string {
    return this.roles.find(item => item.value === role)?.label ?? role;
  }
  identificationLabel(value: string | null): string {
    return this.identificationTypes.find(item => item.value === value)?.label ?? '—';
  }

  changeSection(section:'residents'|'staff'){
    this.section.set(section);this.roleFilter.set('todos');this.query.set('');
    if(this.mode()!=='closed')this.closeForm();
  }

  downloadTemplate() { window.location.href = '/plantillas/plantilla-usuarios.xlsx'; }

  async readImportFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    this.importSummary.set('');
    this.importRejected.set([]);
    this.parsingFile.set(true);
    try {
      const rows = await readXlsxFile(file);
      if (!rows.length) throw new Error('El archivo no tiene encabezados ni filas para importar.');
      const headers = rows[0].map(value => this.cellText(value).trim().toLocaleLowerCase());
      const required = ['nombre', 'correo', 'contrasena', 'rol', 'activo'];
      const indexes = required.map(header => headers.indexOf(header));
      if (indexes.some(index => index < 0)) {
        throw new Error('La hoja debe tener las columnas: nombre, correo, contrasena, rol y activo. Descarga la plantilla para ver el formato.');
      }
      const parsed: ImportPreviewRow[] = rows.slice(1).flatMap((row, offset) => {
        if (row.every(cell => this.cellText(cell).trim() === '')) return [];
        const [nombreCell, correoCell, passwordCell, roleCell, activeCell] = indexes.map(index => row[index]);
        const nombre = this.cellText(nombreCell).trim();
        const correo = this.cellText(correoCell).trim().toLowerCase();
        const password = this.cellText(passwordCell).trim();
        const roleText = this.cellText(roleCell).trim().toLocaleLowerCase();
        const activeText = this.cellText(activeCell).trim().toLocaleLowerCase();
        const errors: string[] = [];
        const validRoles: UserRole[] = ['administrador', 'residente', 'mantenimiento', 'portero'];
        const activeValues: Record<string, boolean> = { activo: true, activa: true, si: true, sí: true, true: true, '1': true,
          inactivo: false, inactiva: false, no: false, false: false, '0': false };
        if (!nombre || nombre.length > 150) errors.push('Nombre requerido (máximo 150 caracteres).');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errors.push('Correo inválido.');
        if (password.length < 8 || password.length > 72) errors.push('Contraseña de 8 a 72 caracteres.');
        if (!validRoles.includes(roleText as UserRole)) errors.push('Rol inválido.');
        if (!(activeText in activeValues)) errors.push('Activo debe ser si/no o activo/inactivo.');
        return [{ fila: offset + 2, nombre, correo, password, tipo_identificacion: null,
          numero_identificacion: null, telefono: null, rol: roleText as UserRole,
          activo: activeValues[activeText] ?? true, errors }];
      });
      if (!parsed.length) throw new Error('No hay filas con usuarios en el archivo.');
      if (parsed.length > 100) throw new Error('El archivo puede tener hasta 100 usuarios por importación.');
      const emailRows = new Map<string, number[]>();
      for (const row of parsed) emailRows.set(row.correo, [...(emailRows.get(row.correo) ?? []), row.fila]);
      for (const row of parsed) if (emailRows.get(row.correo)!.length > 1) row.errors.push('Correo repetido en el archivo.');
      this.importRows.set(parsed);
    } catch (error) {
      this.importRows.set([]);
      this.error.set(this.errorText(error));
    } finally { this.parsingFile.set(false); }
  }

  async submitImport() {
    const rows = this.importRows();
    const validRows = rows.filter(row => !row.errors.length)
      .map(({ errors: _errors, ...row }) => row);
    if (!validRows.length || this.importing()) return;
    this.importing.set(true);
    this.error.set('');
    this.importSummary.set('');
    try {
      const result = await this.service.importUsers(validRows);
      this.importRejected.set(result.rejected);
      this.importSummary.set(`Importación terminada: ${result.created} creados y ${result.rejected.length} rechazados.`);
      this.importRows.set([]);
      await this.reload();
    } catch (error) { this.error.set(this.errorText(error)); }
    finally { this.importing.set(false); }
  }

  clearImport() { this.importRows.set([]); this.importRejected.set([]); this.importSummary.set(''); }

  private cellText(value: unknown): string { return value === null || value === undefined ? '' : String(value); }

  ngOnInit() { void this.reload(); }

  private newDraft(): UserInput & { correo: string; password: string } {
    return { nombre: '', correo: '', password: '', tipo_identificacion: 'cc', numero_identificacion: '', telefono: '', rol: this.section()==='residents'?'residente':'mantenimiento', activo: true };
  }

  async reload() {
    this.loading.set(true);
    this.error.set('');
    try { this.users.set(await this.service.list()); }
    catch (error) { this.error.set(this.errorText(error)); }
    finally { this.loading.set(false); }
  }

  startCreate() {
    this.selected.set(null);
    this.draft = this.newDraft();
    this.error.set('');
    this.notice.set('');
    this.mode.set('create');
  }

  startEdit(user: ManagedUser) {
    this.selected.set(user);
    this.draft = { nombre: user.nombre, correo: user.correo, password: '', tipo_identificacion: user.tipo_identificacion ?? 'cc', numero_identificacion: user.numero_identificacion ?? '', telefono: user.telefono ?? '', rol: user.rol, activo: user.activo };
    this.error.set('');
    this.notice.set('');
    this.mode.set('edit');
  }

  closeForm() {
    this.mode.set('closed');
    this.selected.set(null);
    this.draft = this.newDraft();
  }

  overlayPointerDown(event: PointerEvent) {
    this.overlayPointerStarted = event.target === event.currentTarget;
  }

  overlayPointerUp(event: PointerEvent) {
    const shouldClose = this.overlayPointerStarted && event.target === event.currentTarget;
    this.overlayPointerStarted = false;
    if (shouldClose) this.closeForm();
  }

  overlayPointerCancel() { this.overlayPointerStarted = false; }

  async save() {
    if (this.saving()) return;
    this.error.set('');
    this.saving.set(true);
    const normalized = {
      ...this.draft,
      nombre: this.draft.nombre.trim(),
      correo: this.draft.correo.trim().toLowerCase(),
      numero_identificacion: this.draft.numero_identificacion?.trim() ?? '',
      telefono: this.draft.telefono?.trim() ?? '',
    };
    try {
      if (this.mode() === 'create') {
        const created = await this.service.create(normalized);
        this.users.update(rows => [...rows, created].sort((a, b) => a.nombre.localeCompare(b.nombre)));
        this.notice.set('Se creó el usuario ' + created.nombre + '.');
      } else {
        const current = this.selected();
        if (!current) return;
        const updated = await this.service.update(current, normalized);
        this.users.update(rows => rows.map(row => row.id === updated.id ? updated : row));
        this.notice.set('Se actualizaron los datos de ' + updated.nombre + '.');
      }
      this.closeForm();
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally { this.saving.set(false); }
  }

  async toggle(user: ManagedUser) {
    if (this.saving()) return;
    const action = user.activo ? 'desactivar' : 'activar';
    if (!window.confirm('¿Deseas ' + action + ' la cuenta de ' + user.nombre + '?')) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const updated = await this.service.update(user, { nombre: user.nombre, tipo_identificacion: user.tipo_identificacion, numero_identificacion: user.numero_identificacion, telefono: user.telefono, rol: user.rol, activo: !user.activo });
      this.users.update(rows => rows.map(row => row.id === updated.id ? updated : row));
      this.notice.set('Cuenta ' + (updated.activo ? 'activada' : 'desactivada') + '.');
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally { this.saving.set(false); }
  }

  private errorText(error: unknown) {
    return error instanceof Error ? error.message : 'No se pudo completar la operación.';
  }

  /** Esc cierra el modal abierto, igual que el botón Cancelar. */
  @HostListener('document:keydown.escape') onEscape() { if (this.mode() !== 'closed' && !this.saving()) this.closeForm(); }
}
