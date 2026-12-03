import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// Publishable key para operaciones normales sujetas a RLS. La secret nunca se usa aquí.
export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);

// Solo el servidor usa esta clave para guardar, firmar y purgar fotos privadas.
export const supabaseAdmin = env.SUPABASE_SECRET_KEY
  ? createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;
