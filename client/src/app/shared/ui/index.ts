/**
 * Kit de interfaz de Gatherly. Cada vista importa `UI` y usa solo estas piezas
 * para cabeceras, tarjetas, avisos, modales y formularios, de modo que todas compartan el mismo estándar.
 */
import { BrandComponent } from '../brand/brand.component';
import { IconComponent } from '../icon/icon.component';
import { AppBarComponent } from './app-bar.component';
import { AvatarComponent } from './avatar.component';
import { AlertComponent, EmptyStateComponent, LoadingComponent, ToastComponent } from './feedback.components';
import { FieldComponent, SearchFieldComponent, TabsComponent } from './form.components';
import { ListItemComponent } from './list-item.component';
import { ModalComponent } from './modal.component';
import { NavCardComponent } from './nav-card.component';
import { PageHeaderComponent } from './page-header.component';
import { PanelComponent } from './panel.component';
import { SectionTitleComponent } from './section-title.component';
import { StatCardComponent } from './stat-card.component';
import { StatusBadgeComponent } from './status-badge.component';
import { WelcomeBannerComponent } from './welcome-banner.component';

export const UI = [
  AlertComponent,
  AppBarComponent,
  AvatarComponent,
  BrandComponent,
  EmptyStateComponent,
  FieldComponent,
  IconComponent,
  ListItemComponent,
  LoadingComponent,
  ModalComponent,
  NavCardComponent,
  PageHeaderComponent,
  PanelComponent,
  SearchFieldComponent,
  SectionTitleComponent,
  StatCardComponent,
  StatusBadgeComponent,
  TabsComponent,
  ToastComponent,
  WelcomeBannerComponent,
] as const;

export { ROLE_LABELS } from './page-header.component';
export type { TabItem } from './form.components';
export type { Tone } from './tone';
