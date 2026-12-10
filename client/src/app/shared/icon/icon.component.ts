import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/*
 * Iconos SVG de trazo uniforme. Los trazados provienen de Lucide (https://lucide.dev),
 * licencia ISC: Copyright (c) Lucide Contributors.
 * Cada icono es una lista de elementos SVG dentro de un lienzo de 24 × 24.
 */
type Shape = { path?: string; circle?: [number, number, number]; rect?: [number, number, number, number, number] };

const ICONS = {
  'arrow-left': [{ path: 'm12 19-7-7 7-7' }, { path: 'M19 12H5' }],
  'arrow-right': [{ path: 'M5 12h14' }, { path: 'm12 5 7 7-7 7' }],
  'chevron-right': [{ path: 'm9 18 6-6-6-6' }],
  check: [{ path: 'M20 6 9 17l-5-5' }],
  'circle-check': [{ circle: [12, 12, 10] }, { path: 'm9 12 2 2 4-4' }],
  x: [{ path: 'M18 6 6 18' }, { path: 'm6 6 12 12' }],
  plus: [{ path: 'M5 12h14' }, { path: 'M12 5v14' }],
  search: [{ circle: [11, 11, 8] }, { path: 'm21 21-4.3-4.3' }],
  users: [
    { path: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' },
    { circle: [9, 7, 4] },
    { path: 'M22 21v-2a4 4 0 0 0-3-3.87' },
    { path: 'M16 3.13a4 4 0 0 1 0 7.75' },
  ],
  user: [{ path: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }, { circle: [12, 7, 4] }],
  building: [
    { path: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z' },
    { path: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2' },
    { path: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2' },
    { path: 'M10 6h4' },
    { path: 'M10 10h4' },
    { path: 'M10 14h4' },
    { path: 'M10 18h4' },
  ],
  wrench: [
    {
      path: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
    },
  ],
  briefcase: [{ path: 'M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16' }, { rect: [2, 6, 20, 14, 2] }],
  calendar: [{ rect: [3, 4, 18, 18, 2] }, { path: 'M16 2v4' }, { path: 'M8 2v4' }, { path: 'M3 10h18' }],
  door: [
    { path: 'M13 4h3a2 2 0 0 1 2 2v14' },
    { path: 'M2 20h3' },
    { path: 'M13 20h9' },
    { path: 'M10 12v.01' },
    { path: 'M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z' },
  ],
  megaphone: [{ path: 'm3 11 18-5v12L3 14v-3z' }, { path: 'M11.6 16.8a3 3 0 1 1-5.8-1.6' }],
  more: [{ circle: [12, 12, 1] }, { circle: [19, 12, 1] }, { circle: [5, 12, 1] }],
  home: [
    { path: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' },
    {
      path: 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    },
  ],
  package: [
    {
      path: 'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z',
    },
    { path: 'M12 22V12' },
    { path: 'm3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7' },
    { path: 'm7.5 4.27 9 5.15' },
  ],
  history: [
    { path: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' },
    { path: 'M3 3v5h5' },
    { path: 'M12 7v5l4 2' },
  ],
  clock: [{ circle: [12, 12, 10] }, { path: 'M12 6v6l4 2' }],
  bell: [
    { path: 'M10.268 21a2 2 0 0 0 3.464 0' },
    {
      path: 'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    },
  ],
  'log-out': [{ path: 'm16 17 5-5-5-5' }, { path: 'M21 12H9' }, { path: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }],
  list: [
    { path: 'M3 12h.01' },
    { path: 'M3 18h.01' },
    { path: 'M3 6h.01' },
    { path: 'M8 12h13' },
    { path: 'M8 18h13' },
    { path: 'M8 6h13' },
  ],
  mail: [{ rect: [2, 4, 20, 16, 2] }, { path: 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }],
  clipboard: [
    { rect: [8, 2, 8, 4, 1] },
    { path: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' },
    { path: 'M12 11h4' },
    { path: 'M12 16h4' },
    { path: 'M8 11h.01' },
    { path: 'M8 16h.01' },
  ],
  alert: [
    { path: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' },
    { path: 'M12 9v4' },
    { path: 'M12 17h.01' },
  ],
  grid: [
    { rect: [3, 3, 7, 7, 1] },
    { rect: [14, 3, 7, 7, 1] },
    { rect: [14, 14, 7, 7, 1] },
    { rect: [3, 14, 7, 7, 1] },
  ],
  message: [{ path: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z' }],
  pencil: [
    {
      path: 'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    },
    { path: 'm15 5 4 4' },
  ],
  lock: [{ rect: [3, 11, 18, 11, 2] }, { path: 'M7 11V7a5 5 0 0 1 10 0v4' }],
  'id-card': [
    { path: 'M16 10h2' },
    { path: 'M16 14h2' },
    { path: 'M6.17 15a3 3 0 0 1 5.66 0' },
    { circle: [9, 11, 2] },
    { rect: [2, 5, 20, 14, 2] },
  ],
  'file-clock': [
    { path: 'M16 22h2a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3' },
    { path: 'M14 2v4a2 2 0 0 0 2 2h4' },
    { circle: [8, 16, 6] },
    { path: 'M9.5 17.5 8 16.25V14' },
  ],
  upload: [{ path: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }, { path: 'm17 8-5-5-5 5' }, { path: 'M12 3v12' }],
  download: [{ path: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }, { path: 'm7 10 5 5 5-5' }, { path: 'M12 15V3' }],
  link: [
    { path: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' },
    { path: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' },
  ],
  'play-circle': [{ circle: [12, 12, 10] }, { path: 'm10 8 6 4-6 4Z' }],
  'scan-search': [
    { path: 'M3 7V5a2 2 0 0 1 2-2h2' },
    { path: 'M17 3h2a2 2 0 0 1 2 2v2' },
    { path: 'M21 17v2a2 2 0 0 1-2 2h-2' },
    { path: 'M7 21H5a2 2 0 0 1-2-2v-2' },
    { circle: [12, 12, 3] },
    { path: 'm16 16-1.9-1.9' },
  ],
  eye: [
    { path: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0' },
    { circle: [12, 12, 3] },
  ],
  'eye-off': [
    { path: 'M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49' },
    { path: 'M14.084 14.158a3 3 0 0 1-4.242-4.242' },
    { path: 'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143' },
    { path: 'm2 2 20 20' },
  ],
  refresh: [
    { path: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' },
    { path: 'M21 3v5h-5' },
    { path: 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' },
    { path: 'M8 16H3v5' },
  ],
  menu: [{ path: 'M4 12h16' }, { path: 'M4 6h16' }, { path: 'M4 18h16' }],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'icon', 'aria-hidden': 'true' },
  styles: [
    ':host{display:inline-flex;width:1.25em;height:1.25em;flex:none;vertical-align:-.25em}svg{width:100%;height:100%}',
  ],
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    [attr.stroke-width]="strokeWidth()"
    stroke-linecap="round"
    stroke-linejoin="round"
    focusable="false"
  >
    @for (shape of shapes(); track $index) {
      @if (shape.path) {
        <path [attr.d]="shape.path" />
      }
      @if (shape.circle; as c) {
        <circle [attr.cx]="c[0]" [attr.cy]="c[1]" [attr.r]="c[2]" />
      }
      @if (shape.rect; as r) {
        <rect [attr.x]="r[0]" [attr.y]="r[1]" [attr.width]="r[2]" [attr.height]="r[3]" [attr.rx]="r[4]" />
      }
    }
  </svg>`,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly strokeWidth = input(2);
  protected readonly shapes = computed<Shape[]>(() => ICONS[this.name()] ?? []);
}
