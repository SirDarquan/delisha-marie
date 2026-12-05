import { RenderMode, ServerRoute } from '@angular/ssr';
import { kitchenServerRoutes } from './pages/kitchen/kitchen.routes.server';

export const serverRoutes: ServerRoute[] = [
  // Home & root dynamic routes → SSR
  { path: '', renderMode: RenderMode.Server },
  { path: 'contact', renderMode: RenderMode.Server },

  ...kitchenServerRoutes,

  // Root 404, dynamic pages (/about, /:slug), and fallback
  {
    path: '404',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
  { path: ':slug', renderMode: RenderMode.Server },
  {
    path: '**',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
];
