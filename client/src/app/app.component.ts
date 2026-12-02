import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

type AuthView = 'login' | 'recovery' | 'reset' | 'authenticated';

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
  private authSubscription?: { unsubscribe: () => void };

  constructor(private readonly auth: AuthService) {}

  ngOnInit(): void {
    this.authSubscription = this.auth.listenForRecovery(() => { this.clearMessages(); this.view = 'reset'; });
    this.auth.getSession().then((hasSession) => { if (hasSession && this.view === 'login') this.view = 'authenticated'; });
  }

  ngOnDestroy(): void { this.authSubscription?.unsubscribe(); }
  show(view: AuthView): void { this.clearMessages(); this.view = view; }

  async signIn(): Promise<void> {
    this.clearMessages();
    if (!this.email.trim() || !this.password) { this.errorMessage = 'Ingresa tu correo y contraseña para continuar.'; return; }
    this.busy = true;
    const { error } = await this.auth.signIn(this.email.trim(), this.password);
    this.busy = false;
    if (error) { this.errorMessage = 'No pudimos iniciar sesión. Revisa tus datos o solicita recuperar tu contraseña.'; return; }
    this.view = 'authenticated';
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
    this.password = ''; this.newPassword = ''; this.confirmPassword = '';
    this.successMessage = 'Tu contraseña se actualizó correctamente.';
    this.view = 'login';
  }

  async signOut(): Promise<void> { await this.auth.signOut(); this.password = ''; this.show('login'); }
  private clearMessages(): void { this.errorMessage = ''; this.successMessage = ''; }
}
