import { RenderMode, ServerRoute } from '@angular/ssr';

export const kitchenServerRoutes: ServerRoute[] = [
  // Kitchen SEO-critical routes → SSR (resolvers fetch data at runtime on Vercel)
  { path: 'kitchen', renderMode: RenderMode.Server },
  { path: 'kitchen/page/:page', renderMode: RenderMode.Server },
  { path: 'kitchen/recipe-index', renderMode: RenderMode.Server },
  { path: 'kitchen/recipes', renderMode: RenderMode.Server },
  { path: 'kitchen/recipes/**', renderMode: RenderMode.Server },
  { path: 'kitchen/methods', renderMode: RenderMode.Server },
  { path: 'kitchen/methods/**', renderMode: RenderMode.Server },
  { path: 'kitchen/holidays', renderMode: RenderMode.Server },
  { path: 'kitchen/holidays/**', renderMode: RenderMode.Server },
  { path: 'kitchen/special-diets', renderMode: RenderMode.Server },
  { path: 'kitchen/special-diets/**', renderMode: RenderMode.Server },
  { path: 'kitchen/the-best-recipes', renderMode: RenderMode.Server },
  { path: 'kitchen/the-best-recipes/**', renderMode: RenderMode.Server },
  {
    path: 'kitchen/tag',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
  { path: 'kitchen/tag/**', renderMode: RenderMode.Server },
  { path: 'kitchen/recipe/:slug', renderMode: RenderMode.Server },
  { path: 'kitchen/recipe/:slug/page/:page', renderMode: RenderMode.Server },
  {
    path: 'kitchen/recipe',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
  { path: 'kitchen/faq', renderMode: RenderMode.Server },
  { path: 'kitchen/privacy-policy', renderMode: RenderMode.Server },
  { path: 'kitchen/about', renderMode: RenderMode.Server },
  { path: 'kitchen/thank-you', renderMode: RenderMode.Server },

  // Print route → CSR (no SEO value, skip server work)
  { path: 'kitchen/recipe/:slug/print', renderMode: RenderMode.Client },

  // Kitchen 404 & catch-all
  {
    path: 'kitchen/404',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
  {
    path: 'kitchen/**',
    renderMode: RenderMode.Server,
    status: 404,
    headers: { CacheControl: 'no-cache, no-store, must-revalidate' },
  },
];
