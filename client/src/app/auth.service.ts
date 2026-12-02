import { Injectable } from '@angular/core';
import { createClient, type AuthChangeEvent, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../environments/environment';

export type GatherlyRole = 'administrador' | 'residente' | 'mantenimiento' | 'portero';

export interface GatherlyProfile {
  id: string;
  email: string;
  name: string;
  role: GatherlyRole | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly client: SupabaseClient = createClient(environment.supabaseUrl, environment.supabasePublishableKey);
  signIn(email: string, password: string) { return this.client.auth.signInWithPassword({ email, password }); }
  sendRecovery(email: string) { return this.client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }); }
  updatePassword(password: string) { return this.client.auth.updateUser({ password }); }
  async getCurrentProfile(): Promise<GatherlyProfile | null> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) return null;

    const metadata = data.user.user_metadata ?? {};
    const roleValue = data.user.app_metadata?.['rol'];
    const validRoles: GatherlyRole[] = ['administrador', 'residente', 'mantenimiento', 'portero'];
    const role = validRoles.includes(roleValue) ? roleValue as GatherlyRole : null;
    const email = data.user.email ?? '';
    const metadataName = metadata['nombre'];

    return {
      id: data.user.id,
      email,
      name: typeof metadataName === 'string' && metadataName.trim()
        ? metadataName.trim()
        : email.split('@')[0] || 'Usuario',
      role,
    };
  }
  listenForRecovery(onRecovery: () => void) {
    const { data } = this.client.auth.onAuthStateChange((event: AuthChangeEvent, _session: Session | null) => {
      if (event === 'PASSWORD_RECOVERY') onRecovery();
    });
    return data.subscription;
  }
  async signOut(): Promise<void> { await this.client.auth.signOut(); }
}
