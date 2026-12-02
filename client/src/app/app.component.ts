import { Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService, type GatherlyProfile, type GatherlyRole } from './auth.service';

type AuthView = 'login' | 'recovery' | 'reset' | 'authenticated' | 'forbidden';

interface HomeModule {
  title: string;
  description: string;
  icon: string;
  tone: string;
}

@Component({ selector: 'app-root', standalone: true, imports: [FormsModule], templateUrl: './app.component.html', styleUrl: './app.component.css' })
export class AppComponent implements OnInit, OnDestroy {
  view: AuthView = 'login';
  email = '';
  password = '';
  newPassword = '';
  confirmPassword = '';
  showPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  busy = false;
  errorMessage = '';
  successMessage = '';
  userName = 'Usuario';
  userEmail = '';
  userRole: GatherlyRole | null = null;
  homeMessage = '';
  private authSubscription?: { unsubscribe: () => void };

  constructor(private readonly auth: AuthService, private readonly zone: NgZone) {}

  ngOnInit(): void {
    this.authSubscription = this.auth.listenForRecovery(() => this.zone.run(() => this.beginPasswordRecovery()));
    this.auth.getCurrentProfile().then((profile) => {
      this.zone.run(() => {
        if (profile && this.view === 'login') this.applyProfile(profile);
      });
    });
  }

  ngOnDestroy(): void { this.authSubscription?.unsubscribe(); }
  show(view: AuthView): void { this.clearMessages(); this.view = view; }

  async signIn(): Promise<void> {
    this.clearMessages();
    if (!this.email.trim() || !this.password) { this.errorMessage = 'Ingresa tu correo y contraseña para continuar.'; return; }
    this.busy = true;
    try {
      const { profile, error } = await this.auth.signIn(this.email.trim(), this.password);
      this.zone.run(() => {
        if (error || !profile) { this.errorMessage = 'No pudimos iniciar sesión. Revisa tus datos o solicita recuperar tu contraseña.'; return; }
        this.applyProfile(profile);
      });
    } catch {
      this.zone.run(() => { this.errorMessage = 'No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.'; });
    } finally {
      this.zone.run(() => { this.busy = false; });
    }
  }

  async requestRecovery(): Promise<void> {
    this.clearMessages();
    if (!this.email.trim()) { this.errorMessage = 'Escribe el correo asociado a tu cuenta.'; return; }
    this.busy = true;
    const { error } = await this.auth.sendRecovery(this.email.trim());
    this.busy = false;
    if (error) { this.errorMessage = 'No se pudo enviar el enlace. Verifica el correo e inténtalo de nuevo.'; return; }
    this.successMessage = 'Si el correo está registrado, recibirás un enlace para crear una nueva contraseña.';
  }

  async changePassword(): Promise<void> {
    this.clearMessages();
    if (this.newPassword.length < 8) { this.errorMessage = 'La contraseña debe tener al menos 8 caracteres.'; return; }
    if (this.newPassword !== this.confirmPassword) { this.errorMessage = 'Las contraseñas no coinciden.'; return; }
    this.busy = true;
    const { error } = await this.auth.updatePassword(this.newPassword);
    this.busy = false;
    if (error) { this.errorMessage = 'No se pudo actualizar la contraseña. Solicita un enlace nuevo e inténtalo otra vez.'; return; }
    await this.auth.signOut();
    this.clearRecoveryUrl();
    this.password = ''; this.newPassword = ''; this.confirmPassword = '';
    this.userRole = null; this.userEmail = ''; this.userName = 'Usuario';
    this.successMessage = 'Tu contraseña se actualizó correctamente.';
    this.view = 'login';
  }

  async signOut(): Promise<void> {
    await this.auth.signOut();
    this.password = '';
    this.userRole = null;
    this.userEmail = '';
    this.userName = 'Usuario';
    this.homeMessage = '';
    this.show('login');
  }

  get roleLabel(): string {
    const labels: Record<GatherlyRole, string> = {
      administrador: 'Administrador',
      residente: 'Residente',
      mantenimiento: 'Mantenimiento',
      portero: 'Portero',
    };
    return this.userRole ? labels[this.userRole] : 'Usuario';
  }

  get roleIntro(): string {
    switch (this.userRole) {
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
        { title: 'Historial técnico', description: 'Consulta intervenciones autorizadas', icon: '🏢', tone: 'cyan' },
      ],
    };
    const role = this.userRole;
    return role && role !== 'portero' ? byRole[role] : [];
  }

  openModule(module: HomeModule): void {
    this.homeMessage = `La vista de ${module.title.toLowerCase()} se habilitará en el siguiente paso.`;
  }

  private applyProfile(profile: GatherlyProfile): void {
    this.userRole = profile.role;
    this.userEmail = profile.email;
    this.userName = profile.name.split(/\s+/)[0] || 'Usuario';
    this.homeMessage = '';
    this.view = profile.role && profile.role !== 'portero' ? 'authenticated' : 'forbidden';
  }

  private beginPasswordRecovery(): void {
    this.clearMessages();
    this.clearRecoveryUrl();
    this.view = 'reset';
  }

  private clearRecoveryUrl(): void {
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  private clearMessages(): void { this.errorMessage = ''; this.successMessage = ''; }
}
