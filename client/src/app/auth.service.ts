import { Injectable } from '@angular/core';
import { createClient, type AuthChangeEvent, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly client: SupabaseClient = createClient(environment.supabaseUrl, environment.supabasePublishableKey);
  signIn(email: string, password: string) { return this.client.auth.signInWithPassword({ email, password }); }
  sendRecovery(email: string) { return this.client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }); }
  updatePassword(password: string) { return this.client.auth.updateUser({ password }); }
  async getSession(): Promise<boolean> { const { data } = await this.client.auth.getSession(); return Boolean(data.session); }
  listenForRecovery(onRecovery: () => void) {
    const { data } = this.client.auth.onAuthStateChange((event: AuthChangeEvent, _session: Session | null) => {
      if (event === 'PASSWORD_RECOVERY') onRecovery();
    });
    return data.subscription;
  }
  async signOut(): Promise<void> { await this.client.auth.signOut(); }
}
