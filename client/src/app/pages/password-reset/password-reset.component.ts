import { Component, EventEmitter, NgZone, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth.service';
import { AuthLayoutComponent } from '../../shared/auth-layout/auth-layout.component';

@Component({
  selector: 'app-password-reset',
  standalone: true,
  imports: [AuthLayoutComponent, FormsModule],
  templateUrl: './password-reset.component.html',
  styleUrl: './password-reset.component.css',
})
export class PasswordResetComponent {
  @Output() backToLogin = new EventEmitter<void>();

  newPassword = '';
  confirmPassword = '';
  showNewPassword = false;
  showConfirmPassword = false;
  busy = false;
  errorMessage = '';

  constructor(private readonly auth: AuthService, private readonly zone: NgZone) {}

  async changePassword(): Promise<void> {
    this.errorMessage = '';
    if (this.newPassword.length < 8) {
      this.errorMessage = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }

    this.busy = true;
    try {
      const { error } = await this.auth.updatePassword(this.newPassword);
      if (error) {
        this.zone.run(() => { this.errorMessage = 'No se pudo actualizar la contraseña. Solicita un enlace nuevo e inténtalo otra vez.'; });
        return;
      }
      await this.auth.signOut();
      this.zone.run(() => this.backToLogin.emit());
    } catch {
      this.zone.run(() => { this.errorMessage = 'No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.'; });
    } finally {
      this.zone.run(() => { this.busy = false; });
    }
  }
}
