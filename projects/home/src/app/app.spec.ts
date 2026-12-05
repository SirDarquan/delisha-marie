import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, PLATFORM_ID, signal, TransferState } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Event, NavigationEnd, provideRouter, Router } from '@angular/router';
import { GtmPageViewService, ThemeService } from '@dm/library';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App, INITIAL_SHELL_STATE_KEY } from './app';
import { SeoService } from './services/seo.service';

@Component({ template: '<p>Dummy</p>' })
class DummyComponent {}

describe('App', () => {
  let component: App;
  let fixture: ComponentFixture<App>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: '', component: DummyComponent },
          { path: 'kitchen', component: DummyComponent },
          { path: 'kitchen/coming-soon', component: DummyComponent, data: { hideChrome: true } },
          { path: '**', component: DummyComponent },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ThemeService,
          useValue: { isDark: signal(false), toggle: vi.fn() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the app', () => {
    expect(component).toBeTruthy();
    expect(TestBed.inject(GtmPageViewService)).toBeTruthy();
  });

  it('should render header and footer on root routes without newsletter', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('dm-header')).toBeTruthy();
    expect(compiled.querySelector('dm-footer')).toBeTruthy();
    expect(compiled.querySelector('dm-newsletter')).toBeFalsy();
  });

  it('should render a router-outlet', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });

  it('should render newsletter and container layout on /kitchen routes and update discovery links in-place', () => {
    expect(document.querySelectorAll('link[data-dm-discovery="sitemap"]')).toHaveLength(1);
    expect(
      document.querySelector('link[data-dm-discovery="sitemap"]')?.getAttribute('href'),
    ).toMatch(/\/sitemap\.xml$/);
    expect(document.querySelector('link[data-dm-discovery="llms"]')?.getAttribute('href')).toMatch(
      /\/llms\.txt$/,
    );

    const router = TestBed.inject(Router);
    const urlSpy = vi.spyOn(router, 'url', 'get').mockReturnValue('/kitchen/recipe-index');
    (router.events as Subject<Event>).next(
      new NavigationEnd(1, '/kitchen/recipe-index', '/kitchen/recipe-index'),
    );
    fixture.detectChanges();

    expect(component.isKitchenRoute()).toBe(true);
    expect(component.hideChrome()).toBe(false);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('dm-newsletter')).toBeTruthy();
    expect(compiled.querySelector('main')?.className).toContain('container');

    expect(document.querySelectorAll('link[data-dm-discovery="sitemap"]')).toHaveLength(1);
    expect(
      document.querySelector('link[data-dm-discovery="sitemap"]')?.getAttribute('href'),
    ).toMatch(/\/kitchen\/sitemap\.xml$/);
    expect(document.querySelector('link[data-dm-discovery="llms"]')?.getAttribute('href')).toMatch(
      /\/kitchen\/llms\.txt$/,
    );
    expect(
      document.querySelector('link[data-dm-discovery="llms-full"]')?.getAttribute('href'),
    ).toMatch(/\/kitchen\/llms-full\.txt$/);

    urlSpy.mockReturnValue('/');
    (router.events as Subject<Event>).next(new NavigationEnd(2, '/', '/'));
    fixture.detectChanges();
    expect(component.isKitchenRoute()).toBe(false);
    expect(compiled.querySelector('dm-newsletter')).toBeFalsy();
    expect(document.querySelectorAll('link[data-dm-discovery="sitemap"]')).toHaveLength(1);
    expect(
      document.querySelector('link[data-dm-discovery="sitemap"]')?.getAttribute('href'),
    ).not.toContain('/kitchen/');
  });

  it('should hide header, newsletter, and footer on print pages and hideChrome routes', async () => {
    const router = TestBed.inject(Router);
    const urlSpy = vi.spyOn(router, 'url', 'get').mockReturnValue('/kitchen/recipe/cake/print');
    (router.events as Subject<Event>).next(
      new NavigationEnd(1, '/kitchen/recipe/cake/print', '/kitchen/recipe/cake/print'),
    );
    fixture.detectChanges();

    expect(component.isPrintPage()).toBe(true);
    expect(component.hideChrome()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('dm-header')).toBeFalsy();
    expect(compiled.querySelector('dm-footer')).toBeFalsy();

    urlSpy.mockRestore();
    await router.navigateByUrl('/kitchen/coming-soon');
    fixture.detectChanges();
    expect(component.isPrintPage()).toBe(false);
    expect(component.hideChrome()).toBe(true);
    expect(compiled.querySelector('dm-header')).toBeFalsy();
  });

  it('should hydrate hideChrome from TransferState without flashing header or footer', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: '**', component: DummyComponent }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ThemeService,
          useValue: { isDark: signal(false), toggle: vi.fn() },
        },
      ],
    }).compileComponents();

    const seoService = TestBed.inject(SeoService);
    const discoverySpy = vi.spyOn(seoService, 'updateDiscoveryLinks');

    const transferState = TestBed.inject(TransferState);
    transferState.set(INITIAL_SHELL_STATE_KEY, {
      isPrintPage: false,
      hideChrome: true,
      isKitchenRoute: true,
    });

    const hydratedFixture = TestBed.createComponent(App);
    const hydratedApp = hydratedFixture.componentInstance;
    hydratedFixture.detectChanges();

    expect(hydratedApp.hideChrome()).toBe(true);
    expect(hydratedApp.isKitchenRoute()).toBe(true);
    expect(hydratedApp.isPrintPage()).toBe(false);
    expect(transferState.hasKey(INITIAL_SHELL_STATE_KEY)).toBe(false);
    expect(discoverySpy).not.toHaveBeenCalled();

    const compiled = hydratedFixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('dm-header')).toBeFalsy();
    expect(compiled.querySelector('dm-footer')).toBeFalsy();
  });

  it('should store initial shell state into TransferState on server', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'kitchen/coming-soon', component: DummyComponent, data: { hideChrome: true } },
          { path: '**', component: DummyComponent },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: ThemeService,
          useValue: { isDark: signal(false), toggle: vi.fn() },
        },
      ],
    }).compileComponents();

    const serverFixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const transferState = TestBed.inject(TransferState);

    await router.navigateByUrl('/kitchen/coming-soon');
    serverFixture.detectChanges();

    expect(transferState.get(INITIAL_SHELL_STATE_KEY, null)).toEqual({
      isPrintPage: false,
      hideChrome: true,
      isKitchenRoute: true,
      isComingSoon: false,
    });
  });

  it('should keep Home header/footer and suppress Kitchen chrome on /kitchen?allgood=false before child route matches', async () => {
    const router = TestBed.inject(Router);
    const urlSpy = vi.spyOn(router, 'url', 'get').mockReturnValue('/kitchen?allgood=false');

    (router.events as Subject<Event>).next(
      new NavigationEnd(3, '/kitchen?allgood=false', '/kitchen?allgood=false'),
    );
    fixture.detectChanges();

    expect(component.isComingSoon()).toBe(true);
    expect(component.isKitchenRoute()).toBe(false);
    expect(component.hideChrome()).toBe(false);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('dm-header')).toBeTruthy();
    expect(compiled.querySelector('dm-footer')).toBeTruthy();
    expect(compiled.querySelector('dm-newsletter')).toBeFalsy();

    urlSpy.mockReturnValue('/kitchen');
    const originalLocation = window.location;
    try {
      Object.defineProperty(window, 'location', {
        value: { search: '?allgood=false' },
        writable: true,
        configurable: true,
      });

      (router.events as Subject<Event>).next(new NavigationEnd(4, '/kitchen', '/kitchen'));
      fixture.detectChanges();

      expect(component.isComingSoon()).toBe(true);
      expect(component.isKitchenRoute()).toBe(false);
      expect(component.hideChrome()).toBe(false);
    } finally {
      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
  });
});
