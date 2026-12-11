import 'zone.js';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideServiceWorker } from '@angular/service-worker';
import { AppComponent } from './app/app.component';
import {isDevMode} from '@angular/core';

bootstrapApplication(AppComponent, {
  providers: [provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode(), registrationStrategy:'registerWhenStable:30000' })],
}).catch((error: unknown) => {
  console.error('Gatherly no pudo iniciar Angular:', error);
  const detail = error instanceof Error ? error.message : String(error);
  document.body.innerHTML = `<main style="max-width:640px;margin:10vh auto;padding:24px;font:16px system-ui;color:#03173C"><h1>No se pudo cargar Gatherly</h1><pre style="white-space:pre-wrap;color:#a92e3a">${detail}</pre></main>`;
});
