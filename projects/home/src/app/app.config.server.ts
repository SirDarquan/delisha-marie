import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  mergeApplicationConfig,
  provideAppInitializer,
} from '@angular/core';
import { ROUTES } from '@angular/router';
import { provideServerRendering, withAppShell, withRoutes } from '@angular/ssr';
import { PluginRegistry, vercelAbsoluteUrlInterceptor } from '@dm/library';
import { AppShell } from './app-shell/app-shell';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const appShellRouteConfig: ApplicationConfig = {
  providers: [
    {
      provide: ROUTES,
      useValue: { path: 'ng-app-shell', component: AppShell },
      multi: true,
    },
  ],
};

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes), withAppShell(AppShell)),
    provideHttpClient(withInterceptors([vercelAbsoluteUrlInterceptor])),
    provideAppInitializer(() => inject(PluginRegistry).initAll(true)),
  ],
};

export const config = mergeApplicationConfig(appShellRouteConfig, appConfig, serverConfig);
