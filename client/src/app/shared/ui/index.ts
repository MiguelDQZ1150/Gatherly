/**
 * Kit de interfaz de Gatherly. Cada vista importa `UI` y usa solo estas piezas
 * para cabeceras, tarjetas, avisos, modales y formularios, de modo que todas compartan el mismo estándar.
 */
import { BrandComponent } from '../brand/brand.component';
import { IconComponent } from '../icon/icon.component';
import { AppBarComponent } from './app-bar.component';
import { AvatarComponent } from './avatar.component';
import { DateTimePipe } from './date-time.pipe';
import { AlertComponent, EmptyStateComponent, LoadingComponent, ToastComponent } from './feedback.components';
import { FieldComponent, SearchFieldComponent, TabsComponent } from './form.components';
import { ListItemComponent } from './list-item.component';
import { ModalComponent } from './modal.component';
import { NavCardComponent } from './nav-card.component';
import { PageHeaderComponent } from './page-header.component';
import { PaginationComponent } from './pagination.component';
import { PanelComponent } from './panel.component';
import { PasswordInputComponent } from './password-input.component';
import { PhotoGridComponent } from './photo-grid.component';
import { SectionTitleComponent } from './section-title.component';
import { StatCardComponent } from './stat-card.component';
import { StatusBadgeComponent } from './status-badge.component';
import { WelcomeBannerComponent } from './welcome-banner.component';
import { WorkLogComponent } from './work-log.component';

export const UI = [
  AlertComponent,
  AppBarComponent,
  AvatarComponent,
  BrandComponent,
  DateTimePipe,
  EmptyStateComponent,
  FieldComponent,
  IconComponent,
  ListItemComponent,
  LoadingComponent,
  ModalComponent,
  NavCardComponent,
  PageHeaderComponent,
  PaginationComponent,
  PanelComponent,
  PasswordInputComponent,
  PhotoGridComponent,
  SearchFieldComponent,
  SectionTitleComponent,
  StatCardComponent,
  StatusBadgeComponent,
  TabsComponent,
  ToastComponent,
  WelcomeBannerComponent,
  WorkLogComponent,
] as const;

export { ROLE_LABELS } from './page-header.component';
export type { TabItem } from './form.components';
export type { Tone } from './tone';
export type { Photo } from './photo-grid.component';
export type { WorkLogEntry } from './work-log.component';
