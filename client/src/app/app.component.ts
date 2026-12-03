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

type GatherlyPage = 'login' | 'recovery' | 'reset' | 'home' | 'housing' | 'users' | 'community' | 'reservations' | 'porter-home' | 'access-denied';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AccessDeniedComponent, HomeComponent, HousingMenuComponent, LoginComponent, PasswordRecoveryComponent, PasswordResetComponent, PorterHomeComponent, UsersComponent, CommunityComponent, ReservationsComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
  page: GatherlyPage = 'login';
  profile: GatherlyProfile | null = null;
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
