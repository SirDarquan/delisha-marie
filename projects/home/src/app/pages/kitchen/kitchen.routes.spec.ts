import { TestBed } from '@angular/core/testing';
import {
  convertToParamMap,
  PartialMatchRouteSnapshot,
  provideRouter,
  Route,
  UrlTree,
} from '@angular/router';
import { describe, expect, it } from 'vitest';
import { kitchenComingSoonRoutes, kitchenRoutes } from './kitchen.routes';

type CanMatchFn = (
  route: Route,
  segments: unknown[],
  snapshot: PartialMatchRouteSnapshot,
) => boolean | UrlTree | Promise<boolean | UrlTree>;

const snapshotWith = (params: Record<string, string>) =>
  ({ queryParamMap: convertToParamMap(params) }) as unknown as PartialMatchRouteSnapshot;

describe('kitchen.routes', () => {
  const searchRoutes = kitchenRoutes.filter((r) => r.canMatch?.length);

  it('should define search routes at "" and "page/:page" guarded by canMatch', () => {
    expect(searchRoutes.map((r) => r.path)).toEqual(['', 'page/:page']);
  });

  for (const path of ['', 'page/:page']) {
    describe(`search route "${path}"`, () => {
      const route = searchRoutes.find((r) => r.path === path)!;
      const guard = route.canMatch![0] as CanMatchFn;

      it('should match when a q query param is present', () => {
        expect(guard(route, [], snapshotWith({ q: 'chicken' }))).toBe(true);
      });

      it('should not match when q is missing or empty', () => {
        expect(guard(route, [], snapshotWith({}))).toBe(false);
        expect(guard(route, [], snapshotWith({ q: '' }))).toBe(false);
      });

      it('should fallback to true when ng.form or .query key is present outside injection context', () => {
        expect(guard(route, [], snapshotWith({ 'ng.form.q': 'soup' }))).toBe(true);
        expect(guard(route, [], snapshotWith({ 'search.query': 'salad' }))).toBe(true);
        expect(guard(route, [], snapshotWith({ 'search.query': '   ' }))).toBe(false);
      });

      it('should return a UrlTree to /kitchen when ng.form or .query key runs in injection context', () => {
        TestBed.configureTestingModule({ providers: [provideRouter([])] });
        const tree = TestBed.runInInjectionContext(() =>
          guard(route, [], snapshotWith({ 'ng.form.q': '  pasta  ' })),
        );
        expect(tree).toBeInstanceOf(UrlTree);
        expect((tree as UrlTree).toString()).toBe('/kitchen?q=pasta');
      });
    });
  }

  it('should fall through to the KitchenHome route when not searching', () => {
    const kitchenHome = kitchenRoutes.find((r) => r.path === '' && !r.canMatch);
    expect(kitchenHome?.title).toBe('Home');
  });

  it('should define a non-search page/:page route pointing to LatestRecipesPage', () => {
    const latestRoute = kitchenRoutes.find((r) => r.path === 'page/:page' && !r.canMatch);
    expect(latestRoute).toBeDefined();
    expect(latestRoute?.title).toBe('Latest Recipes');
  });

  it('should mark kitchen print with hideChrome: true and coming-soon routes with isComingSoon: true', () => {
    const printRoute = kitchenRoutes.find((r) => r.path === 'recipe/:slug/print');
    expect(printRoute?.data?.['hideChrome']).toBe(true);

    expect(kitchenComingSoonRoutes).toHaveLength(2);
    for (const child of kitchenComingSoonRoutes) {
      expect(child.data?.['isComingSoon']).toBe(true);
      expect(child.data?.['hideChrome']).toBeUndefined();
    }
  });

  it('should lazy load all kitchen and coming-soon route components', async () => {
    const lazyRoutes = [...kitchenRoutes, ...kitchenComingSoonRoutes].filter(
      (r) => typeof r.loadComponent === 'function',
    );
    expect(lazyRoutes.length).toBeGreaterThan(10);

    for (const route of lazyRoutes) {
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component).toBeDefined();
    }
  }, 40000);
});
