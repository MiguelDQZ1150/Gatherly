import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { AuthService, type GatherlyProfile } from './auth.service';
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

type GatherlyPage = 'login' | 'recovery' | 'reset' | 'home' | 'housing' | 'users' | 'community' | 'reservations' | 'maintenance' | 'visits' | 'correspondence' | 'visit-history' | 'profile' | 'resident-access' | 'resident-visits' | 'resident-correspondence' | 'resident-apartment' | 'porter-home' | 'access-denied';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AccessDeniedComponent, HomeComponent, HousingMenuComponent, LoginComponent, PasswordRecoveryComponent, PasswordResetComponent, PorterHomeComponent, UsersComponent, CommunityComponent, ReservationsComponent, VisitsComponent, CorrespondenceComponent, VisitHistoryComponent, ProfileComponent, ResidentAccessComponent, ResidentVisitsComponent, ResidentCorrespondenceComponent, ResidentApartmentComponent, MaintenanceComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
  page: GatherlyPage = 'login';
  profile: GatherlyProfile | null = null;
  maintenanceReportOnOpen = false;
  private authSubscription?: { unsubscribe: () => void };

  constructor(
    private readonly auth: AuthService,
    private readonly zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.authSubscription = this.auth.listenForRecovery(() => this.zone.run(() => {
      this.clearRecoveryUrl();
      this.page = 'reset';
    }));

    this.auth.getCurrentProfile().then((profile) => this.zone.run(() => {
      if (profile && this.page === 'login') this.openProfile(profile);
    }));
  }

  ngOnDestroy(): void { this.authSubscription?.unsubscribe(); }

  openProfile(profile: GatherlyProfile): void {
    this.profile = profile;
    if (profile.role === 'portero') this.page = 'porter-home';
    else this.page = profile.role ? 'home' : 'access-denied';
    this.changeDetector.detectChanges();
  }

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

  get mobileNavigation() {
    switch (this.profile?.role) {
      case 'administrador': return [
        { key:'home',label:'Inicio',icon:'⌂' },{ key:'users',label:'Usuarios',icon:'♙' },{ key:'housing',label:'Viviendas',icon:'▦' },{ key:'maintenance',label:'Mantenimiento',icon:'⚒' },{ key:'more',label:'Más',icon:'•••' },
      ];
      case 'residente': return [
        { key:'home',label:'Inicio',icon:'⌂' },{ key:'resident-access',label:'Visitas',icon:'♧' },{ key:'resident-apartment',label:'Apartamento',icon:'⌂' },{ key:'reservations',label:'Reservas',icon:'▦' },{ key:'more',label:'Más',icon:'•••' },
      ];
      case 'mantenimiento': return [
        { key:'home',label:'Inicio',icon:'⌂' },{ key:'maintenance',label:'Mis trabajos',icon:'⚒' },{ key:'maintenance-report',label:'Novedad',icon:'＋' },{ key:'community',label:'Comunidad',icon:'♧' },{ key:'more',label:'Más',icon:'•••' },
      ];
      case 'portero': return [
        { key:'porter-home',label:'Inicio',icon:'⌂' },{ key:'visits',label:'Visitas',icon:'▤' },{ key:'correspondence',label:'Paquetes',icon:'✉' },{ key:'visit-history',label:'Historial',icon:'◷' },{ key:'more',label:'Más',icon:'•••' },
      ];
      default: return [];
    }
  }

  isMobileTabActive(key:string) {
    if (key === 'more') return false;
    if (key === 'maintenance-report') return this.page === 'maintenance' && this.maintenanceReportOnOpen;
    return key === this.page || (key === 'resident-access' && ['resident-visits','resident-correspondence'].includes(this.page));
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
      case 'more': this.page = this.profile?.role === 'portero' ? 'porter-home' : 'home'; break;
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
    if (this.profile?.role !== 'portero') return;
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
    await this.auth.signOut();
    this.profile = null;
    this.page = 'login';
  }

  private clearRecoveryUrl(): void {
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }
}
