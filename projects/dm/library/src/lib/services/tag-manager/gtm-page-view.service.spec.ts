import { TestBed } from '@angular/core/testing';
import { Event, NavigationEnd, provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GtmPageViewService } from './gtm-page-view.service';
import { TagManagerService } from './tag-manager.service';

describe('GtmPageViewService', () => {
  let pushTagSpy: ReturnType<typeof vi.fn>;
  let router: Router;

  beforeEach(() => {
    TestBed.resetTestingModule();
    pushTagSpy = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TagManagerService, useValue: { pushTag: pushTagSpy } },
      ],
    });

    router = TestBed.inject(Router);
  });

  it('should push initial url and subsequent NavigationEnd urls to TagManagerService', () => {
    const service = TestBed.inject(GtmPageViewService);
    TestBed.flushEffects();

    expect(service.currentUrl()).toBe('/');
    expect(pushTagSpy).toHaveBeenCalledWith({ event: 'page', pageName: '/' });

    (router.events as Subject<Event>).next(new NavigationEnd(1, '/recipes', '/recipes'));
    TestBed.flushEffects();

    expect(service.currentUrl()).toBe('/recipes');
    expect(pushTagSpy).toHaveBeenCalledWith({ event: 'page', pageName: '/recipes' });
  });

  it('should swallow rejected pushTag promises without unhandled rejections', async () => {
    pushTagSpy.mockRejectedValueOnce(new Error('GTM failed'));
    TestBed.inject(GtmPageViewService);
    TestBed.flushEffects();

    await Promise.resolve();
    expect(pushTagSpy).toHaveBeenCalledTimes(1);
  });
});
