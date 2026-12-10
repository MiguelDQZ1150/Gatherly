import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import { database } from './config/database.js';
import { supabase } from './config/supabase.js';

export type Rol = 'administrador' | 'residente' | 'mantenimiento' | 'portero';

/** Perfil Gatherly de quien hace la petición, disponible en res.locals.profile. */
export interface SessionProfile { id: string; authId: string; nombre: string; rol: Rol; }

/** Error esperado: su mensaje se muestra tal cual al usuario. */
export class Problem extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/**
 * Valida el token de Supabase Auth y carga el perfil activo desde public.usuarios.
 * Con `roles`, rechaza con 403 y el mensaje `forbidden` a cualquier otro rol.
 */
export function requireSession(options: { roles?: Rol[]; forbidden?: string } = {}): RequestHandler {
  const inactive = 'Tu cuenta está inactiva o no tiene perfil Gatherly.';
  return async (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new Problem(401, 'Inicia sesión para continuar.');
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) throw new Problem(401, 'La sesión no es válida.');
    const { rows } = await database.query(
      'select id::text, nombre, rol::text from public.usuarios where auth_user_id=$1 and activo', [data.user.id]);
    const profile = rows[0] as Omit<SessionProfile, 'authId'> | undefined;
    if (!profile || (options.roles && !options.roles.includes(profile.rol))) {
      throw new Problem(403, options.roles ? options.forbidden ?? inactive : inactive);
    }
    res.locals.profile = { ...profile, authId: data.user.id } satisfies SessionProfile;
    res.locals.authId = data.user.id;
    next();
  };
}

type Answer = [status: number, message: string];

/**
 * Manejador de errores de un módulo: Problem → su estado y mensaje; ZodError → 400 con
 * `validation`; `translate` convierte errores de PostgreSQL conocidos; el resto → `fallback`.
 */
export function moduleErrors(options: {
  module: string;
  validation: string | ((error: z.ZodError) => string);
  fallback: Answer;
  translate?: (error: { code?: string; constraint?: string }) => Answer | undefined;
}): ErrorRequestHandler {
  return (error, _req, res, _next) => {
    if (error instanceof Problem) return res.status(error.status).json({ message: error.message });
    if (error instanceof z.ZodError) {
      const message = typeof options.validation === 'function' ? options.validation(error) : options.validation;
      return res.status(400).json({ message });
    }
    const known = options.translate?.(error ?? {});
    if (known) return res.status(known[0]).json({ message: known[1] });
    console.error(`Error en el módulo ${options.module}:`, error);
    return res.status(options.fallback[0]).json({ message: options.fallback[1] });
  };
}
