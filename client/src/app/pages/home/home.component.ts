import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { GatherlyProfile, GatherlyRole } from '../../auth.service';

interface HomeModule {
  title: string;
  description: string;
  icon: string;
  tone: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  @Input({ required: true }) profile!: GatherlyProfile;
  @Output() signedOut = new EventEmitter<void>();
  @Output() housingRequested = new EventEmitter<void>();
  @Output() usersRequested = new EventEmitter<void>();
  @Output() communityRequested = new EventEmitter<void>();
  @Output() reservationsRequested = new EventEmitter<void>();

  homeMessage = '';
  readonly moreModule: HomeModule = {
    title: 'Más gestiones',
    description: 'Otros accesos de tu rol',
    icon: '•••',
    tone: 'blue',
  };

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
        { title: 'Usuarios', description: 'Cuentas, roles y permisos', icon: '👥', tone: 'blue' },
        { title: 'Viviendas', description: 'Torres, apartamentos y vínculos', icon: '🏢', tone: 'sky' },
        { title: 'Mantenimiento', description: 'Asigna y verifica trabajos', icon: '🛠️', tone: 'green' },
        { title: 'Reservas', description: 'Aprueba espacios comunes', icon: '📅', tone: 'cyan' },
        { title: 'Comunidad', description: 'Comunicados y novedades', icon: '📣', tone: 'blue' },
      ],
      residente: [
        { title: 'Reservas', description: 'Espacios comunes del conjunto', icon: '📅', tone: 'blue' },
        { title: 'Mantenimientos', description: 'Reporta y consulta solicitudes', icon: '🛠️', tone: 'green' },
        { title: 'Comunidad', description: 'Noticias, avisos y actividades', icon: '👥', tone: 'sky' },
        { title: 'Servicios', description: 'Información y gestiones del conjunto', icon: '⚙️', tone: 'cyan' },
      ],
      mantenimiento: [
        { title: 'Mis trabajos', description: 'Órdenes asignadas y pendientes', icon: '🧰', tone: 'green' },
        { title: 'Actividades', description: 'Registra avances y evidencias', icon: '📝', tone: 'blue' },
        { title: 'Novedades', description: 'Reporta riesgos o hallazgos', icon: '🔔', tone: 'sky' },
        { title: 'Comunidad', description: 'Comunicados y publicaciones', icon: '📣', tone: 'cyan' },
        { title: 'Historial técnico', description: 'Consulta intervenciones autorizadas', icon: '🏢', tone: 'cyan' },
      ],
    };
    const role = this.profile.role;
    return role && role !== 'portero' ? [...byRole[role], this.moreModule] : [];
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
    this.homeMessage = `La vista de ${module.title.toLowerCase()} se habilitará en el siguiente paso.`;
  }
}
