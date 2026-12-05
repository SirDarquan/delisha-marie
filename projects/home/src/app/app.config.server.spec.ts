import { TestBed } from '@angular/core/testing';
import { ROUTES, Routes } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AppShell } from './app-shell/app-shell';
import { config } from './app.config.server';

describe('app.config.server', () => {
  it('should register ng-app-shell route before catch-all :slug and ** routes', () => {
    TestBed.configureTestingModule({
      providers: config.providers,
    });

    const routeGroups = TestBed.inject(ROUTES) as unknown as (Routes | Routes[number])[];
    const flatRoutes = routeGroups.flat();

    const appShellIndex = flatRoutes.findIndex(
      (route) => route.path === 'ng-app-shell' && route.component === AppShell,
    );
    const slugIndex = flatRoutes.findIndex((route) => route.path === ':slug');
    const wildcardIndex = flatRoutes.findIndex((route) => route.path === '**');

    expect(appShellIndex).toBeGreaterThanOrEqual(0);
    expect(slugIndex).toBeGreaterThan(appShellIndex);
    expect(wildcardIndex).toBeGreaterThan(appShellIndex);
  });
});
