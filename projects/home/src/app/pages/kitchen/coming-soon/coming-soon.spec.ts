import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { convertToParamMap, PartialMatchRouteSnapshot, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ComingSoon,
  calculateCountdown,
  COMING_SOON_TITLE,
  getAuthoritativeTime,
  isKitchenReleased,
  isLive,
  KITCHEN_RELEASE_TIMESTAMP,
  syncServerTime,
  TimeSyncState,
} from './coming-soon';

describe('coming-soon', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should define KITCHEN_RELEASE_TIMESTAMP as Jan 6, 2027 10:00 AM Panama time (UTC-5)', () => {
    expect(KITCHEN_RELEASE_TIMESTAMP).toBe(new Date('2027-01-06T10:00:00-05:00').getTime());
  });

  describe('syncServerTime', () => {
    it('should return synchronized state with parsed server time when date header exists', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Wed, 02 Dec 2026 15:00:00 GMT' }),
      } as Response);

      const state = await syncServerTime(mockFetch as unknown as typeof fetch);
      expect(state.synchronized).toBe(true);
      expect(state.initialServerTime).toBe(new Date('2026-12-02T15:00:00Z').getTime());
      expect(state.initialPerfTime).toBeGreaterThanOrEqual(0);
    });

    it('should return unsynchronized state when date header is missing', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({}),
      } as Response);

      const state = await syncServerTime(mockFetch as unknown as typeof fetch);
      expect(state.synchronized).toBe(false);
      expect(state.initialServerTime).toBeGreaterThan(0);
    });

    it('should return unsynchronized state when date header is invalid', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Invalid Date String' }),
      } as Response);

      const state = await syncServerTime(mockFetch as unknown as typeof fetch);
      expect(state.synchronized).toBe(false);
    });

    it('should return unsynchronized state when fetch rejects', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const state = await syncServerTime(mockFetch as unknown as typeof fetch);
      expect(state.synchronized).toBe(false);
    });

    it('should use global fetch by default', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        headers: new Headers({ date: 'Tue, 01 Dec 2026 00:00:00 GMT' }),
      } as Response);

      const state = await syncServerTime();
      expect(state.synchronized).toBe(true);
      expect(fetchSpy).toHaveBeenCalledWith('/config', { method: 'HEAD' });
    });
  });

  describe('getAuthoritativeTime', () => {
    it('should compute time based on initial server time plus elapsed monotonic performance time', () => {
      const state: TimeSyncState = {
        initialServerTime: 1000000,
        initialPerfTime: 500,
        synchronized: true,
      };

      vi.spyOn(performance, 'now').mockReturnValue(1500);

      const authTime = getAuthoritativeTime(state);
      expect(authTime).toBe(1000000 + (1500 - 500));
    });
  });

  describe('calculateCountdown', () => {
    it('should calculate remaining days, hours, minutes, and seconds correctly', () => {
      const target = 100000000;
      // 1 day, 2 hours, 3 minutes, 4 seconds before target
      const oneDayTwoHoursThreeMinFourSec =
        1 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000 + 3 * 60 * 1000 + 4 * 1000;
      const now = target - oneDayTwoHoursThreeMinFourSec;

      const breakdown = calculateCountdown(now, target);
      expect(breakdown.isReleased).toBe(false);
      expect(breakdown.days).toBe(1);
      expect(breakdown.hours).toBe(2);
      expect(breakdown.minutes).toBe(3);
      expect(breakdown.seconds).toBe(4);
      expect(breakdown.totalMs).toBe(oneDayTwoHoursThreeMinFourSec);
    });

    it('should set isReleased to true and units to zero when current time equals or exceeds target', () => {
      const target = 100000000;
      const now = target + 5000;

      const breakdown = calculateCountdown(now, target);
      expect(breakdown.isReleased).toBe(true);
      expect(breakdown.days).toBe(0);
      expect(breakdown.hours).toBe(0);
      expect(breakdown.minutes).toBe(0);
      expect(breakdown.seconds).toBe(0);
      expect(breakdown.totalMs).toBe(0);
    });
  });

  describe('isKitchenReleased', () => {
    it('should return true when server date is at or after release date', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Wed, 06 Jan 2027 15:00:00 GMT' }),
      } as Response);

      const result = await isKitchenReleased(mockFetch as unknown as typeof fetch);
      expect(result).toBe(true);
    });

    it('should return false when server date is before release date', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Wed, 06 Jan 2027 14:59:59 GMT' }),
      } as Response);

      const result = await isKitchenReleased(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
    });

    it('should return false when date header is missing or sync fails', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({}),
      } as Response);

      const result = await isKitchenReleased(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
    });

    it('should return false when fetch throws', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const result = await isKitchenReleased(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
    });
  });

  describe('isLive', () => {
    it('should return true on server when VERCEL_ENV is not set (local)', async () => {
      const originalWindow = globalThis.window;
      // @ts-expect-error simulating server
      delete globalThis.window;
      delete process.env['VERCEL_ENV'];

      const mockFetch = vi.fn();
      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(true);
      expect(mockFetch).not.toHaveBeenCalled();

      globalThis.window = originalWindow;
    });

    it('should return true on server when VERCEL_ENV is preview', async () => {
      const originalWindow = globalThis.window;
      // @ts-expect-error simulating server
      delete globalThis.window;
      process.env['VERCEL_ENV'] = 'preview';

      const mockFetch = vi.fn();
      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(true);
      expect(mockFetch).not.toHaveBeenCalled();

      delete process.env['VERCEL_ENV'];
      globalThis.window = originalWindow;
    });

    it('should return false on server when VERCEL_ENV is production (live) and before release', async () => {
      const originalWindow = globalThis.window;
      // @ts-expect-error simulating server
      delete globalThis.window;
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';

      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Wed, 06 Jan 2027 09:00:00 GMT' }),
      } as Response);

      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
      expect(mockFetch).toHaveBeenCalledWith('https://delishamarie.com/config', { method: 'HEAD' });

      delete process.env['VERCEL_ENV'];
      delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
      globalThis.window = originalWindow;
    });

    it('should return true on server when VERCEL_ENV is production (live) and released', async () => {
      const originalWindow = globalThis.window;
      // @ts-expect-error simulating server
      delete globalThis.window;
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';

      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ date: 'Wed, 06 Jan 2027 15:00:01 GMT' }),
      } as Response);

      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(true);

      delete process.env['VERCEL_ENV'];
      delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
      globalThis.window = originalWindow;
    });

    it('should return true in browser when x-app-environment header is preview or local', async () => {
      const mockFetchPreview = vi.fn().mockResolvedValue({
        headers: new Headers({
          'x-app-environment': 'preview',
          date: 'Wed, 06 Jan 2027 09:00:00 GMT',
        }),
      } as Response);

      expect(await isLive(mockFetchPreview as unknown as typeof fetch)).toBe(true);

      const mockFetchLocal = vi.fn().mockResolvedValue({
        headers: new Headers({ 'x-app-environment': 'local' }),
      } as Response);

      expect(await isLive(mockFetchLocal as unknown as typeof fetch)).toBe(true);
    });

    it('should return true in browser when live and kitchen is released', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({
          'x-app-environment': 'live',
          date: 'Wed, 06 Jan 2027 15:00:01 GMT',
        }),
      } as Response);

      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(true);
    });

    it('should return false in browser when live and kitchen is not released', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({
          'x-app-environment': 'live',
          date: 'Wed, 06 Jan 2027 09:00:00 GMT',
        }),
      } as Response);

      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
    });

    it('should return false in browser when live and server time cannot be synchronized', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({ 'x-app-environment': 'live' }),
      } as Response);

      const result = await isLive(mockFetch as unknown as typeof fetch);
      expect(result).toBe(false);
    });

    it('should enable in browser when live, before release, x-kitchen-allowed-ip is true, and search is ?allgood=true', async () => {
      const originalLocation = window.location;
      Object.defineProperty(window, 'location', {
        value: { search: '?allgood=true' },
        writable: true,
        configurable: true,
      });

      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({
          'x-app-environment': 'live',
          'x-kitchen-allowed-ip': 'true',
          date: 'Wed, 06 Jan 2027 09:00:00 GMT',
        }),
      } as Response);

      expect(await isLive(mockFetch as unknown as typeof fetch)).toBe(true);

      Object.defineProperty(window, 'location', {
        value: { search: '?allgood=false' },
        writable: true,
        configurable: true,
      });
      expect(await isLive(mockFetch as unknown as typeof fetch)).toBe(false);

      Object.defineProperty(window, 'location', {
        value: { search: '?allgood=true&extra=1' },
        writable: true,
        configurable: true,
      });
      expect(await isLive(mockFetch as unknown as typeof fetch)).toBe(false);

      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    });

    it('should stay disabled in browser when search is ?allgood=true but x-kitchen-allowed-ip is missing', async () => {
      const originalLocation = window.location;
      Object.defineProperty(window, 'location', {
        value: { search: '?allgood=true' },
        writable: true,
        configurable: true,
      });

      const mockFetch = vi.fn().mockResolvedValue({
        headers: new Headers({
          'x-app-environment': 'live',
          date: 'Wed, 06 Jan 2027 09:00:00 GMT',
        }),
      } as Response);

      expect(await isLive(mockFetch as unknown as typeof fetch)).toBe(false);

      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    });

    it('should return false on server in local and preview when currentSnapshot has ?allgood=false', async () => {
      const originalWindow = globalThis.window;
      // @ts-expect-error simulating server
      delete globalThis.window;

      const snapshotFalse = {
        queryParamMap: convertToParamMap({ allgood: 'false' }),
      } as unknown as PartialMatchRouteSnapshot;
      const snapshotTrue = {
        queryParamMap: convertToParamMap({ allgood: 'true' }),
      } as unknown as PartialMatchRouteSnapshot;

      delete process.env['VERCEL_ENV'];
      expect(await isLive(vi.fn() as unknown as typeof fetch, snapshotFalse)).toBe(false);
      expect(await isLive(vi.fn() as unknown as typeof fetch, snapshotTrue)).toBe(true);

      process.env['VERCEL_ENV'] = 'preview';
      expect(await isLive(vi.fn() as unknown as typeof fetch, snapshotFalse)).toBe(false);
      expect(await isLive(vi.fn() as unknown as typeof fetch)).toBe(true);

      delete process.env['VERCEL_ENV'];
      globalThis.window = originalWindow;
    });

    it('should return false in browser in local and preview when ?allgood=false is present', async () => {
      const originalLocation = window.location;
      const mockFetchPreview = vi.fn().mockResolvedValue({
        headers: new Headers({ 'x-app-environment': 'preview' }),
      } as Response);
      const mockFetchLocal = vi.fn().mockResolvedValue({
        headers: new Headers({ 'x-app-environment': 'local' }),
      } as Response);

      try {
        Object.defineProperty(window, 'location', {
          value: { search: '?allgood=false' },
          writable: true,
          configurable: true,
        });

        expect(await isLive(mockFetchPreview as unknown as typeof fetch)).toBe(false);
        expect(await isLive(mockFetchLocal as unknown as typeof fetch)).toBe(false);

        const snapshotWithoutFlag = {
          queryParamMap: convertToParamMap({}),
        } as unknown as PartialMatchRouteSnapshot;
        expect(await isLive(mockFetchPreview as unknown as typeof fetch, snapshotWithoutFlag)).toBe(
          true,
        );

        const snapshotWithFlag = {
          queryParamMap: convertToParamMap({ allgood: 'false' }),
        } as unknown as PartialMatchRouteSnapshot;
        Object.defineProperty(window, 'location', {
          value: { search: '' },
          writable: true,
          configurable: true,
        });
        expect(await isLive(mockFetchLocal as unknown as typeof fetch, snapshotWithFlag)).toBe(
          false,
        );
      } finally {
        Object.defineProperty(window, 'location', {
          value: originalLocation,
          writable: true,
          configurable: true,
        });
      }
    });
  });

  describe('ComingSoon Component', () => {
    let fixture: ComponentFixture<ComingSoon>;
    let component: ComingSoon;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ComingSoon],
        providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
      }).compileComponents();

      fixture = TestBed.createComponent(ComingSoon);
      component = fixture.componentInstance;
    });

    it('should create ComingSoon component and render header elements', () => {
      expect(component).toBeTruthy();
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const header = compiled.querySelector('header');
      expect(header).toBeTruthy();
      expect(compiled.textContent).toContain('Delisha');
      expect(compiled.textContent).toContain('Marie');
      expect(compiled.textContent).toContain('Return to Home');

      const headerLinks = header?.querySelectorAll('a');
      expect(headerLinks?.[0]?.getAttribute('href')).toBe('/kitchen');
      expect(headerLinks?.[1]?.getAttribute('href')).toBe('/');
    });

    it('should render padded countdown cards and accessible screen reader text when not released', () => {
      // Advance to 67 days, 7 hours, 5 minutes, 3 seconds before target
      const target = KITCHEN_RELEASE_TIMESTAMP;
      const msBefore = 67 * 24 * 60 * 60 * 1000 + 7 * 60 * 60 * 1000 + 5 * 60 * 1000 + 3 * 1000;
      component.authoritativeNow.set(target - msBefore);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Grand Opening Countdown');
      expect(compiled.textContent).toContain('The Kitchen is');
      expect(compiled.textContent).toContain('Coming Soon');

      // Check formatted zero padding
      expect(component.formattedCountdown().days).toBe('67');
      expect(component.formattedCountdown().hours).toBe('07');
      expect(component.formattedCountdown().minutes).toBe('05');
      expect(component.formattedCountdown().seconds).toBe('03');

      // Check screen reader accessible element
      const srText = compiled.querySelector('.sr-only');
      expect(srText).toBeTruthy();
      expect(srText?.textContent).toContain('January 6, 2027 at 10:00 AM');
      expect(srText?.textContent).toContain('67 days');
      expect(srText?.textContent).toContain('7 hours');
      expect(srText?.textContent).toContain('5 minutes');
    });

    it('should render released state when countdown isReleased is true', () => {
      component.authoritativeNow.set(KITCHEN_RELEASE_TIMESTAMP + 10000);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('The Kitchen Doors Are Open!');
      expect(compiled.textContent).toContain('Enter Kitchen');
    });

    it('should set document title and initialize timer on ngOnInit in browser', async () => {
      vi.useFakeTimers();
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        headers: new Headers({ date: 'Thu, 25 Sep 2026 12:00:00 GMT' }),
      } as Response);

      component.ngOnInit();
      expect(TestBed.inject(Title).getTitle()).toBe(COMING_SOON_TITLE);
      expect(COMING_SOON_TITLE).toBe("Coming Soon | Delisha Marie's Kitchen");
      await Promise.resolve();
      expect(fetchSpy).toHaveBeenCalled();

      // Fast forward 1 second
      vi.advanceTimersByTime(1000);
      expect(component.countdown().totalMs).toBeGreaterThan(0);
    });

    it('should set document title but not initialize timer when platform is not browser', () => {
      const serverFixture = TestBed.resetTestingModule()
        .configureTestingModule({
          imports: [ComingSoon],
          providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
        })
        .createComponent(ComingSoon);

      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      serverFixture.componentInstance.ngOnInit();
      expect(TestBed.inject(Title).getTitle()).toBe("Coming Soon | Delisha Marie's Kitchen");
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('should invoke reloadPage when reload button is clicked', () => {
      const reloadSpy = vi.spyOn(component, 'reloadPage').mockReturnValue(undefined);
      component.authoritativeNow.set(KITCHEN_RELEASE_TIMESTAMP + 5000);
      fixture.detectChanges();

      const enterBtn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      expect(enterBtn).toBeTruthy();
      enterBtn.click();

      expect(reloadSpy).toHaveBeenCalled();
    });

    it('should trigger reload in tick when released', () => {
      const reloadSpy = vi.spyOn(component, 'reloadPage').mockReturnValue(undefined);
      component['syncState'] = {
        initialServerTime: KITCHEN_RELEASE_TIMESTAMP + 1000,
        initialPerfTime: performance.now(),
        synchronized: true,
      };

      component.tick();
      expect(reloadSpy).toHaveBeenCalled();
    });

    it('should safely reload via injected Document defaultView', () => {
      const mockReload = vi.fn();
      const mockDoc = {
        defaultView: {
          location: { reload: mockReload },
        },
      };
      (component as unknown as { document: typeof mockDoc }).document = mockDoc;

      component.reloadPage();
      expect(mockReload).toHaveBeenCalled();
    });
  });
});
