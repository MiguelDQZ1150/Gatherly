import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

// Publishable key para operaciones normales sujetas a RLS. La secret nunca se usa aquí.
export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);
