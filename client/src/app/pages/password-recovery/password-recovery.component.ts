import { Component, EventEmitter, NgZone, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth.service';
import { AuthLayoutComponent } from '../../shared/auth-layout/auth-layout.component';

@Component({
  selector: 'app-password-recovery',
  standalone: true,
  imports: [AuthLayoutComponent, FormsModule],
  templateUrl: './password-recovery.component.html',
  styleUrl: './password-recovery.component.css',
})
export class PasswordRecoveryComponent {
  @Output() backToLogin = new EventEmitter<void>();

  email = '';
  busy = false;
  errorMessage = '';
  successMessage = '';

  constructor(private readonly auth: AuthService, private readonly zone: NgZone) {}

  async requestRecovery(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';
    if (!this.email.trim()) {
      this.errorMessage = 'Escribe el correo asociado a tu cuenta.';
      return;
    }

    this.busy = true;
    try {
      const { error } = await this.auth.sendRecovery(this.email.trim());
      this.zone.run(() => {
        if (error) {
          this.errorMessage = 'No se pudo enviar el enlace. Verifica el correo e inténtalo de nuevo.';
          return;
        }
        this.successMessage = 'Si el correo está registrado, recibirás un enlace para crear una nueva contraseña.';
      });
    } catch {
      this.zone.run(() => { this.errorMessage = 'No pudimos conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.'; });
    } finally {
      this.zone.run(() => { this.busy = false; });
    }
  }
}
