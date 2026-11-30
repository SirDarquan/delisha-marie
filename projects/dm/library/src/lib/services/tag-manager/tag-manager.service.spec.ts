import { DOCUMENT, PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAG_MANAGER_CONFIG, TagManagerConfigSource } from './tag-manager.config';
import { TagManagerService } from './tag-manager.service';

interface MockScript {
  async: boolean;
  src: string;
  listeners: Record<string, (arg?: unknown) => void>;
  addEventListener: (event: string, cb: (arg?: unknown) => void) => void;
}

describe('TagManagerService', () => {
  let mockWindow: { dataLayer?: Record<string, unknown>[] };
  let mockDocument: {
    defaultView: typeof mockWindow | null;
    createElement: ReturnType<typeof vi.fn>;
    querySelector: ReturnType<typeof vi.fn>;
    head: {
      firstChild: unknown;
      insertBefore: ReturnType<typeof vi.fn>;
    };
  };
  let createdScripts: MockScript[];

  function setup(config?: TagManagerConfigSource, platformId = 'browser'): TagManagerService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: mockDocument },
        { provide: PLATFORM_ID, useValue: platformId },
        ...(config !== undefined ? [{ provide: TAG_MANAGER_CONFIG, useValue: config }] : []),
      ],
    });
    return TestBed.inject(TagManagerService);
  }

  beforeEach(() => {
    createdScripts = [];
    mockWindow = { dataLayer: undefined };
    mockDocument = {
      defaultView: mockWindow,
      createElement: vi.fn().mockImplementation(() => {
        const script: MockScript = {
          async: false,
          src: '',
          listeners: {},
          addEventListener(event: string, cb: (arg?: unknown) => void) {
            script.listeners[event] = cb;
          },
        };
        createdScripts.push(script);
        return script;
      }),
      querySelector: vi.fn().mockReturnValue(null),
      head: {
        firstChild: null,
        insertBefore: vi.fn(),
      },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should expose AppPlugin metadata', () => {
    const service = setup({ id: 'GTM-TEST' });
    expect(service.id).toBe('tag-manager');
    expect(service.order).toBe(10);
    expect(service.isEnabled()).toBe(true);
  });

  it('should return empty dataLayer when window is unavailable', () => {
    mockDocument.defaultView = null;
    const service = setup({ id: 'GTM-TEST' });
    expect(service.getDataLayer()).toEqual([]);
  });

  it('should no-op on server platform (SSR) even when document.defaultView is truthy', async () => {
    const service = setup({ id: 'GTM-SSR' }, 'server');
    expect(service.getDataLayer()).toEqual([]);
    await expect(service.addGtmToDom()).resolves.toBe(false);
    await service.init();
    await service.pushTag({ event: 'page', pageName: '/' });
    expect(mockDocument.createElement).not.toHaveBeenCalled();
  });

  it('should not inject duplicate script if gtm.js script already exists in DOM', async () => {
    mockDocument.querySelector.mockReturnValue({ tagName: 'SCRIPT' });
    const service = setup({ id: 'GTM-EXISTING' });
    await expect(service.addGtmToDom()).resolves.toBe(true);
    expect(mockDocument.createElement).not.toHaveBeenCalled();
  });

  it('should resolve false in addGtmToDom when config id is missing', async () => {
    const service = setup();
    await expect(service.addGtmToDom()).resolves.toBe(false);
    expect(mockDocument.createElement).not.toHaveBeenCalled();
  });

  it('should load gtm.js script once and push gtm.start onto dataLayer', async () => {
    const service = setup({ id: 'GTM-TEST' });

    const p1 = service.addGtmToDom();
    const p2 = service.addGtmToDom();

    expect(createdScripts).toHaveLength(1);
    expect(createdScripts[0].async).toBe(true);
    expect(createdScripts[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-TEST');
    expect(mockDocument.head.insertBefore).toHaveBeenCalledTimes(1);
    expect(mockWindow.dataLayer).toHaveLength(1);
    expect(mockWindow.dataLayer?.[0]).toMatchObject({ event: 'gtm.js' });

    createdScripts[0].listeners['load']();
    await expect(p1).resolves.toBe(true);
    await expect(p2).resolves.toBe(true);

    // Subsequent call resolves immediately without injecting another script
    await expect(service.addGtmToDom()).resolves.toBe(true);
    expect(createdScripts).toHaveLength(1);
  });

  it('should support reactive signal/getter config in TAG_MANAGER_CONFIG', async () => {
    const cfgSignal = signal<{ id?: string | null } | undefined>(undefined);
    const service = setup(cfgSignal);

    await service.init();
    expect(createdScripts).toHaveLength(0);

    cfgSignal.set({ id: 'GTM-DYNAMIC' });
    const initPromise = service.init();
    expect(createdScripts).toHaveLength(1);
    expect(createdScripts[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-DYNAMIC');

    createdScripts[0].listeners['load']();
    await expect(initPromise).resolves.toBeUndefined();
  });

  it('should warn and resolve in init() when script fails to load', async () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const service = setup({ id: 'GTM-FAIL' });

    const initPromise = service.init();
    const err = new Error('load failed');
    createdScripts[0].listeners['error'](err);

    await expect(initPromise).resolves.toBeUndefined();
    expect(consoleSpy).toHaveBeenCalledWith('GTM Script failed to load', err);
  });

  it('should wrap non-Error script error events in an Error', async () => {
    const service = setup({ id: 'GTM-FAIL-EVT' });

    const promise = service.addGtmToDom();
    createdScripts[0].listeners['error']({ type: 'error' });

    await expect(promise).rejects.toThrow('Failed to load GTM script');
  });

  it('should reject addGtmToDom on timeout', async () => {
    vi.useFakeTimers();
    const service = setup({ id: 'GTM-SLOW' });

    const promise = service.addGtmToDom();
    vi.advanceTimersByTime(3000);

    await expect(promise).rejects.toThrow('GTM timeout');
  });

  it('should push tags onto dataLayer after ensuring GTM is loaded', async () => {
    const service = setup({ id: 'GTM-PUSH' });

    const pushPromise = service.pushTag({ event: 'page', pageName: '/recipes' });
    createdScripts[0].listeners['load']();
    await pushPromise;

    expect(mockWindow.dataLayer).toHaveLength(2);
    expect(mockWindow.dataLayer?.[1]).toEqual({ event: 'page', pageName: '/recipes' });

    await service.pushTag({ event: 'page', pageName: '/about' });
    expect(mockWindow.dataLayer).toHaveLength(3);
    expect(mockWindow.dataLayer?.[2]).toEqual({ event: 'page', pageName: '/about' });
  });

  it('should no-op pushTag when id is missing', async () => {
    const service = setup({ id: null });
    await service.pushTag({ event: 'page', pageName: '/' });
    expect(mockWindow.dataLayer).toBeUndefined();
  });
});
