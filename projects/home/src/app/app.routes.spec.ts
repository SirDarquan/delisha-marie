import { convertToParamMap, PartialMatchRouteSnapshot, Route } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './app.routes';
import { kitchenComingSoonRoutes, kitchenRoutes } from './pages/kitchen/kitchen.routes';
import { dynamicPageResolver } from './resolvers/dynamic-page.resolver';

type CanMatchFn = (
  route: Route,
  segments: unknown[],
  snapshot: PartialMatchRouteSnapshot,
) => boolean | Promise<boolean>;

const snapshotWith = (params: Record<string, string>) =>
  ({ queryParamMap: convertToParamMap(params) }) as unknown as PartialMatchRouteSnapshot;

describe('app.routes', () => {
  it('should define root, contact, kitchen (live + coming-soon fallback), 404, :slug, and ** in order', () => {
    expect(routes).toHaveLength(7);
    expect(routes.map((r) => r.path)).toEqual([
      '',
      'contact',
      'kitchen',
      'kitchen',
      '404',
      ':slug',
      '**',
    ]);

    // Dynamic :slug must follow kitchen
    expect(routes[5].path).toBe(':slug');
    expect(routes[5].title).toBe(dynamicPageResolver);
    expect(routes[5].data).toEqual({ namespace: 'home', showSidebar: false });
  });

  it('should guard live kitchen route with isLive canMatch and allow ?allgood=false override in local mode', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(null, { status: 200, headers: { 'x-app-environment': 'local' } }),
      );

    try {
      const kitchenLiveRoute = routes[2];
      const guard = kitchenLiveRoute.canMatch![0] as CanMatchFn;
      expect(await guard(kitchenLiveRoute, [], snapshotWith({}))).toBe(true);
      expect(await guard(kitchenLiveRoute, [], snapshotWith({ allgood: 'false' }))).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('should delegate kitchen routes and coming-soon fallback via loadChildren', async () => {
    expect(routes[2].loadChildren).toBeTypeOf('function');
    expect(routes[3].loadChildren).toBeTypeOf('function');

    const liveLoaded = await routes[2].loadChildren!();
    const fallbackLoaded = await routes[3].loadChildren!();

    expect(liveLoaded).toBe(kitchenRoutes);
    expect(fallbackLoaded).toBe(kitchenComingSoonRoutes);
  });

  it('should lazy load all top-level route components', async () => {
    const lazyRoutes = routes.filter((r) => typeof r.loadComponent === 'function');
    expect(lazyRoutes).toHaveLength(5);

    for (const route of lazyRoutes) {
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component).toBeDefined();
    }
  }, 40000);
});
