import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { type IconName } from '../../shared/icon/icon.component';
import { UI, type Tone } from '../../shared/ui';
import type { GatherlyProfile, GatherlyRole } from '../../auth.service';
import { ResidentService } from '../resident/resident.service';
import {DeviceNotificationsService} from '../../device-notifications.service';

interface HomeModule {
  title: string;
  description: string;
  icon: IconName;
  tone: Tone;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [...UI],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  readonly deviceNotifications=inject(DeviceNotificationsService);
  @Input({ required: true }) profile!: GatherlyProfile;
  @Output() signedOut = new EventEmitter<void>();
  @Output() housingRequested = new EventEmitter<void>();
  @Output() usersRequested = new EventEmitter<void>();
  @Output() communityRequested = new EventEmitter<void>();
  @Output() reservationsRequested = new EventEmitter<void>();
  @Output() profileRequested = new EventEmitter<void>();
  @Output() residentAccessRequested = new EventEmitter<void>();
  @Output() apartmentRequested = new EventEmitter<void>();
  @Output() maintenanceRequested = new EventEmitter<void>();
  @Output() maintenanceReportRequested = new EventEmitter<void>();
  @Output() visitHistoryRequested = new EventEmitter<void>();

  private readonly residentService=inject(ResidentService);
  readonly pendingVisitCount=signal<number | null>(null);
  readonly pendingCorrespondenceCount=signal<number | null>(null);
  readonly apartmentSummary=signal('');
  readonly residentSummaryLoaded=signal(false);

  homeMessage = '';

  ngOnInit(){
    if(this.profile.role!=='residente')return;
    void Promise.allSettled([this.residentService.apartments(),this.residentService.pendingVisits(),this.residentService.correspondence()]).then(([apartments,visits,packages])=>{
      if(apartments.status==='fulfilled'){
        const first=apartments.value[0];
        this.apartmentSummary.set(first?`${first.torre} · ${first.apartamento}`:'Sin apartamento vinculado');
      }
      if(visits.status==='fulfilled')this.pendingVisitCount.set(visits.value.length);
      if(packages.status==='fulfilled')this.pendingCorrespondenceCount.set(packages.value.filter(item=>!item.entregada_en).length);
      this.residentSummaryLoaded.set(true);
    });
  }
  get userName(): string {
    return this.profile.name.split(/\s+/)[0] || 'Usuario';
  }

  get roleLabel(): string {
    const labels: Record<GatherlyRole, string> = {
      administrador: 'Administrador', residente: 'Residente', mantenimiento: 'Mantenimiento', portero: 'Portero',
    };
    return this.profile.role ? labels[this.profile.role] : 'Usuario';
  }

  get roleIntro(): string {
    switch (this.profile.role) {
      case 'administrador': return 'Gestiona las novedades y la operación de tu conjunto.';
      case 'residente': return 'Todo lo importante de tu comunidad, en un solo lugar.';
      case 'mantenimiento': return 'Consulta tus trabajos y registra cada avance.';
      default: return 'Bienvenido a Gatherly.';
    }
  }

  get homeModules(): HomeModule[] {
    const byRole: Record<Exclude<GatherlyRole, 'portero'>, HomeModule[]> = {
      administrador: [
        { title: 'Usuarios', description: 'Cuentas, roles y permisos', icon: 'users', tone: 'info' },
        { title: 'Viviendas', description: 'Torres, apartamentos y vínculos', icon: 'building', tone: 'info' },
        { title: 'Mantenimiento', description: 'Asigna y verifica trabajos', icon: 'wrench', tone: 'success' },
        { title: 'Reservas', description: 'Aprueba espacios comunes', icon: 'calendar', tone: 'teal' },
        { title: 'Visitas', description: 'Historial de ingresos y salidas', icon: 'door', tone: 'info' },
        { title: 'Comunidad', description: 'Comunicados y novedades', icon: 'megaphone', tone: 'info' },
      ],
      residente: [
        { title: 'Visitas', description: this.pendingVisitCount() || this.pendingCorrespondenceCount() ? `${this.pendingVisitCount()} por autorizar · ${this.pendingCorrespondenceCount()} paquetes` : 'Visitas y correspondencia', icon: 'door', tone: 'info' },
        { title: 'Mi apartamento', description: this.apartmentSummary() || 'Vivienda y grupo familiar', icon: 'home', tone: 'info' },
        { title: 'Reservas', description: 'Espacios comunes del conjunto', icon: 'calendar', tone: 'info' },
        { title: 'Comunidad', description: 'Noticias, avisos y actividades', icon: 'megaphone', tone: 'info' },
        { title: 'Servicios', description: 'Información y gestiones del conjunto', icon: 'grid', tone: 'teal' },
      ],
      mantenimiento: [
        { title: 'Mis trabajos', description: 'Órdenes asignadas y pendientes', icon: 'briefcase', tone: 'success' },
        { title: 'Novedades', description: 'Reporta riesgos o hallazgos', icon: 'alert', tone: 'info' },
        { title: 'Comunidad', description: 'Comunicados y publicaciones', icon: 'megaphone', tone: 'teal' },
      ],
    };
    const role = this.profile.role;
    return role && role !== 'portero' ? byRole[role] : [];
  }

  openModule(module: HomeModule): void {
    if (module.title === 'Reservas' && ['administrador', 'residente'].includes(this.profile.role ?? '')) {
      this.reservationsRequested.emit();
      return;
    }
    if (module.title === 'Comunidad') {
      this.communityRequested.emit();
      return;
    }
    if (module.title === 'Usuarios' && this.profile.role === 'administrador') {
      this.usersRequested.emit();
      return;
    }
    if (module.title === 'Viviendas' && this.profile.role === 'administrador') {
      this.housingRequested.emit();
      return;
    }
    if ((module.title === 'Mantenimiento' && this.profile.role === 'administrador') ||
        (module.title === 'Mis trabajos' && this.profile.role === 'mantenimiento')) {
      this.maintenanceRequested.emit();
      return;
    }
    if (module.title === 'Novedades' && this.profile.role === 'mantenimiento') {
      this.maintenanceReportRequested.emit();
      return;
    }
    if (module.title === 'Visitas' && this.profile.role === 'administrador') {
      this.visitHistoryRequested.emit();
      return;
    }
    if(module.title==='Visitas'&&this.profile.role==='residente'){
      this.residentAccessRequested.emit();return;
    }
    if(module.title==='Mi apartamento'&&this.profile.role==='residente'){
      this.apartmentRequested.emit();return;
    }
    this.homeMessage = `La vista de ${module.title.toLowerCase()} se habilitará en el siguiente paso.`;
  }
}
