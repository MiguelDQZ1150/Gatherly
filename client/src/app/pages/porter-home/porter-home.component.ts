import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BrandComponent } from '../../shared/brand/brand.component';
import { IconComponent } from '../../shared/icon/icon.component';
import type { GatherlyProfile } from '../../auth.service';

interface PorterAction {
  title: string;
  subtitle: string;
  icon: string;
  description: string;
}

@Component({
  selector: 'app-porter-home',
  standalone:true,imports:[BrandComponent, IconComponent],
  templateUrl: './porter-home.component.html',
  styleUrl: './porter-home.component.css',
})
export class PorterHomeComponent {
  @Input({ required: true }) profile!: GatherlyProfile;
  @Output() signedOut = new EventEmitter<void>();
  @Output() communityRequested = new EventEmitter<void>();
  @Output() visitsRequested = new EventEmitter<void>();
  @Output() correspondenceRequested = new EventEmitter<void>();
  @Output() historyRequested = new EventEmitter<void>();
  @Output() profileRequested = new EventEmitter<void>();

  activeAction = '';

  readonly actions: PorterAction[] = [
    { title: 'Visitas', subtitle: 'Registrar ingresos y salidas', icon: '▤', description: 'El registro de visitas estará disponible en el siguiente paso.' },
    { title: 'Correspondencia', subtitle: 'Recibir y entregar paquetes', icon: '▣', description: 'La gestión de correspondencia estará disponible en el siguiente paso.' },
    { title: 'Historial de visitas', subtitle: 'Consultar movimientos registrados', icon: '◷', description: 'El historial estará disponible en el siguiente paso.' },
    { title: 'Comunidad', subtitle: 'Comunicados y publicaciones', icon: '◎', description: 'Abrir comunidad.' },
  ];

  get firstName(): string {
    return this.profile.name.split(/\s+/)[0] || 'Portero';
  }

  openAction(title: string): void {
    if (title === 'Abrir comunidad.') { this.communityRequested.emit(); return; }
    this.activeAction = title;
  }
}
