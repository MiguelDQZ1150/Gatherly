import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { AuthService, type GatherlyProfile } from './auth.service';
import { IconComponent, type IconName } from './shared/icon/icon.component';
import { AccessDeniedComponent } from './pages/access-denied/access-denied.component';
import { HomeComponent } from './pages/home/home.component';
import { HousingMenuComponent } from './pages/housing/housing-menu.component';
import { LoginComponent } from './pages/login/login.component';
import { PasswordRecoveryComponent } from './pages/password-recovery/password-recovery.component';
import { PasswordResetComponent } from './pages/password-reset/password-reset.component';
import { PorterHomeComponent } from './pages/porter-home/porter-home.component';
import { UsersComponent } from './pages/users/users.component';
import { CommunityComponent } from './pages/community/community.component';
import { ReservationsComponent } from './pages/reservations/reservations.component';
import { VisitsComponent } from './pages/visits/visits.component';
import { CorrespondenceComponent } from './pages/correspondence/correspondence.component';
import { VisitHistoryComponent } from './pages/visit-history/visit-history.component';
import { ProfileComponent } from './pages/profile/profile.component';
import { ResidentVisitsComponent } from './pages/resident/resident-visits.component';
import { ResidentApartmentComponent } from './pages/resident/resident-apartment.component';
import { ResidentAccessComponent } from './pages/resident/resident-access.component';
import { ResidentCorrespondenceComponent } from './pages/resident/resident-correspondence.component';
import { MaintenanceComponent } from './pages/maintenance/maintenance.component';
import {LandingComponent} from './pages/landing/landing.component';
import {PwaInstallService} from './pwa-install.service';
import {DeviceNotificationsService} from './device-notifications.service';

type GatherlyPage = 'landing' | 'login' | 'recovery' | 'reset' | 'home' | 'housing' | 'users' | 'community' | 'reservations' | 'maintenance' | 'visits' | 'correspondence' | 'visit-history' | 'profile' | 'resident-access' | 'resident-visits' | 'resident-correspondence' | 'resident-apartment' | 'porter-home' | 'access-denied';
type Role = NonNullable<GatherlyProfile['role']>;

// Cada vista tiene su URL: se puede recargar, compartir y usar el botón Atrás del navegador.
const PAGE_PATHS: Record<GatherlyPage, string> = {
  landing: '/', login: '/ingresar', recovery: '/recuperar-contrasena', reset: '/restablecer-contrasena', home: '/inicio',
  housing: '/viviendas', users: '/usuarios', community: '/comunidad', reservations: '/reservas',
  maintenance: '/mantenimiento', visits: '/visitas', correspondence: '/correspondencia', 'visit-history': '/historial-visitas',
  profile: '/perfil', 'resident-access': '/accesos', 'resident-visits': '/accesos/visitas',
  'resident-correspondence': '/accesos/correspondencia', 'resident-apartment': '/mi-apartamento',
  'porter-home': '/porteria', 'access-denied': '/sin-acceso',
};

// Roles que pueden abrir cada vista (null = cualquiera con sesión).
const PAGE_ROLES: Partial<Record<GatherlyPage, Role[] | null>> = {
  home: ['administrador', 'residente', 'mantenimiento'], housing: ['administrador'], users: ['administrador'],
  community: null, reservations: ['administrador', 'residente'], maintenance: ['administrador', 'mantenimiento'],
  visits: ['portero'], correspondence: ['portero'], 'visit-history': ['portero', 'administrador', 'residente'], profile: null,
  'resident-access': ['residente'], 'resident-visits': ['residente'], 'resident-correspondence': ['residente'],
  'resident-apartment': ['residente'], 'porter-home': ['portero'],
};

function pageFromPath(path: string): GatherlyPage | null {
  const clean = path.replace(/\/+$/, '') || '/';
  return (Object.entries(PAGE_PATHS).find(([, value]) => value === clean)?.[0] as GatherlyPage | undefined) ?? null;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [LandingComponent, IconComponent, AccessDeniedComponent, HomeComponent, HousingMenuComponent, LoginComponent, PasswordRecoveryComponent, PasswordResetComponent, PorterHomeComponent, UsersComponent, CommunityComponent, ReservationsComponent, VisitsComponent, CorrespondenceComponent, VisitHistoryComponent, ProfileComponent, ResidentAccessComponent, ResidentVisitsComponent, ResidentCorrespondenceComponent, ResidentApartmentComponent, MaintenanceComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
  private currentPage: GatherlyPage = 'landing';
  private readonly pwaInstall=inject(PwaInstallService);
  private readonly deviceNotifications=inject(DeviceNotificationsService);
  private readonly requestedPage = pageFromPath(window.location.pathname);
  private readonly onPopState = () => this.zone.run(() => this.restoreFromUrl());
  profile: GatherlyProfile | null = null;

  get page(): GatherlyPage { return this.currentPage; }
  set page(next: GatherlyPage) { this.go(next); }

  private go(next: GatherlyPage, replace = false): void {
    const allowed = this.canOpen(next) ? next : this.landingPage();
    this.currentPage = allowed;
    const path = PAGE_PATHS[allowed];
    if (window.location.pathname !== path) window.history[replace ? 'replaceState' : 'pushState']({ page: allowed }, '', path);
  }

  private canOpen(page: GatherlyPage): boolean {
    if (['landing', 'login', 'recovery', 'reset'].includes(page)) return true;
    if (!this.profile) return false;
    if (page === 'access-denied') return !this.profile.role;
    const roles = PAGE_ROLES[page];
    return roles === null || (!!this.profile.role && !!roles?.includes(this.profile.role));
  }

  private landingPage(): GatherlyPage {
    if (!this.profile) return 'landing';
    if (!this.profile.role) return 'access-denied';
    return this.profile.role === 'portero' ? 'porter-home' : 'home';
  }

  private restoreFromUrl(): void {
    const target = pageFromPath(window.location.pathname);
    this.go(target ?? this.landingPage(), true);
    this.changeDetector.detectChanges();
  }
  maintenanceReportOnOpen = false;
  private authSubscription?: { unsubscribe: () => void };

  constructor(
    private readonly auth: AuthService,
    private readonly zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    window.addEventListener('popstate', this.onPopState);
    // La recuperación de contraseña no necesita sesión: un enlace directo la abre.
    if(this.requestedPage && ['landing','login','recovery','reset'].includes(this.requestedPage))this.currentPage=this.requestedPage;
    this.authSubscription = this.auth.listenForRecovery(() => this.zone.run(() => {
      this.clearRecoveryUrl();
      this.page = 'reset';
    }));

    this.auth.getCurrentProfile().then((profile) => this.zone.run(() => {
      if(profile){
        this.profile=profile;
        void this.deviceNotifications.sync(profile.id);
        if(this.page==='login' || (this.page==='landing' && this.requestedPage && !['landing','recovery','reset'].includes(this.requestedPage)))this.openProfile(profile);
      }else if(this.requestedPage && !['landing','login','recovery','reset'].includes(this.requestedPage)){
        this.go('login',true);
      }
    }));
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
    window.removeEventListener('popstate', this.onPopState);
  }

  openProfile(profile: GatherlyProfile): void {
    this.profile = profile;
    void this.deviceNotifications.sync(profile.id);
    // Si se entró por un enlace directo (p. ej. /reservas) y el rol lo permite, se abre esa vista.
    const requested = this.requestedPage;
    const deepLink = requested && !['landing', 'login', 'recovery', 'reset'].includes(requested) && this.canOpen(requested);
    this.go(deepLink ? requested : this.landingPage(), true);
    this.changeDetector.detectChanges();
  }

  enterApp():void{this.page=this.profile?this.landingPage():'login';}

  openCommunity(): void {
    if (!this.profile) return;
    this.page = 'community';
    this.changeDetector.detectChanges();
  }

  openReservations(): void {
    if (!this.profile || !['administrador', 'residente'].includes(this.profile.role ?? '')) return;
    this.page = 'reservations';
    this.changeDetector.detectChanges();
  }

  openMaintenance(): void {
    if (!this.profile || !['administrador','mantenimiento'].includes(this.profile.role ?? '')) return;
    this.page = 'maintenance';
    this.changeDetector.detectChanges();
  }

  openMaintenanceReport(): void {
    if (!this.profile || this.profile.role !== 'mantenimiento') return;
    this.maintenanceReportOnOpen = true;
    this.page = 'maintenance';
    this.changeDetector.detectChanges();
  }

  clearMaintenanceReportIntent(): void { this.maintenanceReportOnOpen = false; }

  get mobileNavigation(): { key: string; label: string; icon: IconName }[] {
    switch (this.profile?.role) {
      case 'administrador': return [
        { key:'home',label:'Inicio',icon:'home' },{ key:'users',label:'Usuarios',icon:'users' },{ key:'housing',label:'Viviendas',icon:'building' },{ key:'maintenance',label:'Mantenimiento',icon:'wrench' },{ key:'profile',label:'Perfil',icon:'user' },
      ];
      case 'residente': return [
        { key:'home',label:'Inicio',icon:'home' },{ key:'resident-access',label:'Visitas',icon:'door' },{ key:'resident-apartment',label:'Apartamento',icon:'home' },{ key:'reservations',label:'Reservas',icon:'calendar' },{ key:'profile',label:'Perfil',icon:'user' },
      ];
      case 'mantenimiento': return [
        { key:'home',label:'Inicio',icon:'home' },{ key:'maintenance',label:'Mis trabajos',icon:'briefcase' },{ key:'maintenance-report',label:'Novedad',icon:'plus' },{ key:'community',label:'Comunidad',icon:'megaphone' },{ key:'profile',label:'Perfil',icon:'user' },
      ];
      case 'portero': return [
        { key:'porter-home',label:'Inicio',icon:'home' },{ key:'visits',label:'Visitas',icon:'id-card' },{ key:'correspondence',label:'Paquetes',icon:'package' },{ key:'visit-history',label:'Historial',icon:'history' },{ key:'profile',label:'Perfil',icon:'user' },
      ];
      default: return [];
    }
  }

  isMobileTabActive(key:string) {
    if (key === 'maintenance-report') return this.page === 'maintenance' && this.maintenanceReportOnOpen;
    return key === this.page || (key === 'resident-access' && ['resident-visits','resident-correspondence','visit-history'].includes(this.page));
  }

  navigateMobileTab(key:string) {
    switch (key) {
      case 'home': this.page = this.profile?.role === 'portero' ? 'porter-home' : 'home'; break;
      case 'users': this.page = 'users'; break;
      case 'housing': this.page = 'housing'; break;
      case 'maintenance': this.openMaintenance(); break;
      case 'maintenance-report': this.openMaintenanceReport(); break;
      case 'community': this.openCommunity(); break;
      case 'resident-access': this.openResidentAccess(); break;
      case 'resident-apartment': this.openResidentApartment(); break;
      case 'reservations': this.openReservations(); break;
      case 'visits': this.openVisits(); break;
      case 'correspondence': this.openCorrespondence(); break;
      case 'visit-history': this.openVisitHistory(); break;
      case 'profile': this.openUserProfile(); break;
    }
    this.changeDetector.detectChanges();
  }

  openVisits(): void {
    if (this.profile?.role !== 'portero') return;
    this.page = 'visits';
    this.changeDetector.detectChanges();
  }

  openCorrespondence(): void {
    if (this.profile?.role !== 'portero') return;
    this.page = 'correspondence';
    this.changeDetector.detectChanges();
  }

  openVisitHistory(): void {
    if (!['portero', 'administrador', 'residente'].includes(this.profile?.role ?? '')) return;
    this.page = 'visit-history';
    this.changeDetector.detectChanges();
  }

  openUserProfile(): void {
    if (!this.profile) return;
    this.page = 'profile';
    this.changeDetector.detectChanges();
  }

  backFromProfile(): void {
    this.page = this.profile?.role === 'portero' ? 'porter-home' : 'home';
    this.changeDetector.detectChanges();
  }

  openResidentAccess(): void {
    if (this.profile?.role !== 'residente') return;
    this.page = 'resident-access';
    this.changeDetector.detectChanges();
  }

  openResidentVisits(): void {
    if (this.profile?.role !== 'residente') return;
    this.page = 'resident-visits';
    this.changeDetector.detectChanges();
  }

  openResidentCorrespondence(): void {
    if (this.profile?.role !== 'residente') return;
    this.page = 'resident-correspondence';
    this.changeDetector.detectChanges();
  }

  openResidentApartment(): void {
    if (this.profile?.role !== 'residente') return;
    this.page = 'resident-apartment';
    this.changeDetector.detectChanges();
  }

  async signOut(): Promise<void> {
    await this.deviceNotifications.signOut();
    await this.auth.signOut();
    this.profile = null;
    this.go('login', true);
  }

  private clearRecoveryUrl(): void {
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }
}
