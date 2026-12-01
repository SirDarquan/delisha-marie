import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { makeStateKey, TransferState } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppConfig, AppConfigService } from './app-config.service';

describe('AppConfigService', () => {
  let service: AppConfigService;
  let httpMock: HttpTestingController;
  let transferState: TransferState;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AppConfigService],
    });

    service = TestBed.inject(AppConfigService);
    httpMock = TestBed.inject(HttpTestingController);
    transferState = TestBed.inject(TransferState);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with plugin id and order', () => {
    expect(service).toBeTruthy();
    expect(service.id).toBe('AppConfigService');
    expect(service.order).toBe(1);
    expect(service.config()).toBeNull();
  });

  it('should fetch /api/config, update config signal, and populate TransferState', async () => {
    const mockConfig: AppConfig = {
      GoogleTagManager: { id: 'GTM-123' },
      Sentry: {
        dsn: 'https://test@sentry.io/123',
        tracesSampleRate: 0.1,
        tracePropagationTargets: ['localhost'],
      },
      KitchenHome: {
        featuredRecipes: ['r1', 'r2'],
        kitchen_about: 'pic1.png',
        sidebar_about: 'pic2.png',
      },
      environment: 'live',
    };

    const initPromise = service.init();
    const req = httpMock.expectOne('/api/config');
    expect(req.request.method).toBe('GET');
    req.flush(mockConfig);

    await initPromise;

    expect(service.config()).toEqual(mockConfig);
    expect(service.GoogleTagManagerConfig()).toEqual({ id: 'GTM-123' });
    expect(service.SentryConfig()).toEqual(mockConfig.Sentry);
    expect(service.KitchenHomeConfig()).toEqual(mockConfig.KitchenHome);

    const key = makeStateKey<AppConfig>('API_GET_/api/config');
    expect(transferState.hasKey(key)).toBe(true);
    expect(transferState.get(key, null)).toEqual(mockConfig);
  });

  it('should hydrate from TransferState without issuing an HTTP request', async () => {
    const mockConfig: AppConfig = {
      GoogleTagManager: { id: 'GTM-CACHED' },
    };
    const key = makeStateKey<AppConfig>('API_GET_/api/config');
    transferState.set(key, mockConfig);

    await service.init();

    httpMock.expectNone('/api/config');
    expect(service.config()).toEqual(mockConfig);
    expect(service.GoogleTagManagerConfig()).toEqual({ id: 'GTM-CACHED' });
    expect(transferState.hasKey(key)).toBe(false);
  });

  it('should log and rethrow when /api/config request fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const initPromise = service.init();
    const req = httpMock.expectOne('/api/config');
    req.flush('Server error', { status: 500, statusText: 'Internal Server Error' });

    await expect(initPromise).rejects.toThrow();
    expect(consoleSpy).toHaveBeenCalledWith(
      'CRITICAL: Failed to fetch application configuration!',
      expect.anything(),
    );
    expect(service.config()).toBeNull();

    consoleSpy.mockRestore();
  });

  it('should return undefined for config accessors when config is not loaded', () => {
    expect(service.GoogleTagManagerConfig()).toBeUndefined();
    expect(service.SentryConfig()).toBeUndefined();
    expect(service.KitchenHomeConfig()).toBeUndefined();
  });
});
