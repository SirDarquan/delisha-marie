import { provideImageKitLoader } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideExperimentalWebMcpTools,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  provideClientHydration,
  withEventReplay,
  withHttpTransferCacheOptions,
} from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { PluginRegistry, provideAppConfig, provideTagManager } from '@dm/library';
import { routes } from './app.routes';
import { provideSentry } from './provider/sentry';
import { TemplatePageTitleStrategy, provideTitleStrategy } from './services/title.strategy';
import { withRecipes } from './webmcp';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({
        scrollPositionRestoration: 'enabled',
        anchorScrolling: 'enabled',
      }),
    ),
    provideTitleStrategy(TemplatePageTitleStrategy),
    provideClientHydration(
      withHttpTransferCacheOptions({ filter: (request) => request.method === 'GET' }),
      withEventReplay(),
    ),
    provideHttpClient(),
    provideExperimentalWebMcpTools(withRecipes()),
    provideImageKitLoader('https://ik.imagekit.io/delishamarie'),
    provideAppInitializer(() => inject(PluginRegistry).initAll()),
    provideAppConfig(),
    provideTagManager(),
    provideSentry(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
      scope: '/',
    }),
  ],
};
