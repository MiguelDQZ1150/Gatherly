/** Tonos de color compartidos por tarjetas, insignias y avisos. */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'teal';

/** Fondo y color de texto de cada tono, como declaraciones CSS para `:host([data-tone=…])`. */
export const TONE_STYLES = `
  :host { --tone-bg: var(--color-brand-50); --tone-fg: var(--color-brand-700); }
  :host([data-tone='neutral']) { --tone-bg: #eef2f7; --tone-fg: var(--color-text-soft); }
  :host([data-tone='success']) { --tone-bg: var(--color-success-bg); --tone-fg: var(--color-success); }
  :host([data-tone='warning']) { --tone-bg: var(--color-warning-bg); --tone-fg: var(--color-warning); }
  :host([data-tone='danger']) { --tone-bg: var(--color-danger-bg); --tone-fg: var(--color-danger); }
  :host([data-tone='teal']) { --tone-bg: #e5f7f6; --tone-fg: #0b6f6a; }
`;
