import type { VercelRequest, VercelResponse } from '@vercel/node';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

import sitemapRouter, {
  DEFAULT_RECIPES_PER_SITEMAP,
  ensureSectionPrefix,
  getRecipesPerSitemap,
  MAX_RECIPES_PER_SITEMAP,
} from './sitemap';
import { resetSupabaseClient } from './supabase';
import { createRequestMock } from './test-utils';

describe('sitemap', () => {
  const app = null;
  let request: ReturnType<typeof createRequestMock>;
  const mockSelect = vi.fn();
  const mockEq = vi.fn();
  const mockLte = vi.fn();
  const originalEnv = process.env;

  const mockPagesData = [
    { slug: 'home:about', updated_at: '2026-08-01T10:00:00.000Z' },
    { slug: 'home:story', updated_at: '2026-08-10T10:00:00.000Z' },
    { slug: 'kitchen:faq', updated_at: '2026-08-02T10:00:00.000Z' },
    { slug: 'kitchen:about', updated_at: '2026-08-15T10:00:00.000Z' },
    { slug: 'baking-guide', updated_at: null },
    { slug: 'thank-you', updated_at: null },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env['SUPABASE_URL'] = 'https://example.supabase.co';
    process.env['SUPABASE_KEY'] = 'test-key';
    process.env['OPTIMIZE_IMAGE'] = 'https://ik.imagekit.io/delishamarie';
    delete process.env['VERCEL_ENV'];
    delete process.env['VERCEL_URL'];
    delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
    resetSupabaseClient();

    request = createRequestMock(sitemapRouter);

    mockFrom.mockImplementation((table: string) => {
      if (table === 'pages') {
        return {
          select: vi.fn().mockResolvedValue({ data: mockPagesData, error: null }),
        };
      }

      const createBuilder = () => {
        let theBestFilter = false;
        const builder: Record<string, unknown> = {
          select: vi.fn().mockImplementation(() => builder),
          eq: vi.fn().mockImplementation((col: string, val: unknown) => {
            if (col === 'the_best' && val === true) {
              theBestFilter = true;
            }
            return builder;
          }),
          lte: vi.fn().mockImplementation(() => {
            if (table === 'categories') {
              return Promise.resolve({
                data: [
                  { url: '/recipes/dinner' },
                  { url: '/recipes/dinner/pasta' },
                  { url: '/recipes/desserts' },
                ],
                error: null,
              });
            }
            if (table === 'holidays') {
              return Promise.resolve({
                data: [{ slug: 'thanksgiving' }, { slug: 'christmas' }],
                error: null,
              });
            }
            if (table === 'methods') {
              return Promise.resolve({
                data: [{ slug: 'baking' }, { slug: 'air-fryer' }],
                error: null,
              });
            }
            if (table === 'special_diets') {
              return Promise.resolve({
                data: [{ slug: 'gluten-free' }, { slug: 'vegan' }],
                error: null,
              });
            }
            if (table === 'recipes' && theBestFilter) {
              return Promise.resolve({ count: 5, data: [], error: null });
            }
            return mockLte();
          }),
        };
        return builder;
      };

      if (
        table === 'categories' ||
        table === 'holidays' ||
        table === 'methods' ||
        table === 'special_diets'
      ) {
        return createBuilder();
      }

      return { select: mockSelect };
    });

    mockSelect.mockReturnValue({ eq: mockEq });
    mockEq.mockImplementation((col: string, val: unknown) => {
      if (col === 'the_best' && val === true) {
        return {
          lte: vi.fn().mockResolvedValue({ count: 5, data: [], error: null }),
        };
      }
      return { eq: mockEq, lte: mockLte };
    });
    mockLte.mockReturnValue({
      data: [],
      error: null,
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    resetSupabaseClient();
  });

  describe('Home section sitemaps (/sitemap.xml, /sitemap-pages.xml)', () => {
    it('should return Home urlset directly at /sitemap.xml without any /kitchen URLs', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.headers['cache-control']).toContain('public, max-age=3600');
      expect(res.text).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
      expect(res.text).toContain('<loc>https://custom-domain.com/</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/about</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/contact</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/story</loc>');
      expect(res.text).toContain('<lastmod>2026-08-10</lastmod>');
      expect(res.text).not.toContain('/kitchen');
      expect(res.text).not.toContain('thank-you');
    });

    it('should also return Home urlset at /sitemap-pages.xml', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/sitemap-pages.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/about</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/contact</loc>');
      expect(res.text).not.toContain('/kitchen');
    });

    it('should deduplicate duplicate dynamic slugs and gracefully handle pages DB failure', async () => {
      mockFrom.mockImplementationOnce(() => ({
        select: vi.fn().mockResolvedValue({
          data: [
            { slug: 'home:story', updated_at: null },
            { slug: 'home:story', updated_at: '2026-09-01T00:00:00Z' },
            { slug: 'home:home', updated_at: null },
            { slug: null, updated_at: null },
          ],
          error: null,
        }),
      }));

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const resDedup = await request(app).get('/sitemap.xml');
      expect(resDedup.status).toBe(200);
      expect(resDedup.text.match(/https:\/\/custom-domain\.com\/story/g)).toHaveLength(1);
      expect(resDedup.text).not.toContain('https://custom-domain.com/home<');

      mockFrom.mockImplementationOnce(() => ({
        select: vi.fn().mockRejectedValue(new Error('Pages query failed')),
      }));
      const resErr = await request(app).get('/sitemap.xml');
      expect(resErr.status).toBe(200);
      expect(resErr.text).toContain('<loc>https://custom-domain.com/</loc>');
      expect(resErr.text).toContain('<loc>https://custom-domain.com/about</loc>');
      expect(resErr.text).toContain('<loc>https://custom-domain.com/contact</loc>');
    });

    it('should return 404 for /sitemap-categories.xml and /sitemap-recipes.xml at root', async () => {
      const catRes = await request(app).get('/sitemap-categories.xml');
      expect(catRes.status).toBe(404);

      const recipeRes = await request(app).get('/sitemap-recipes.xml');
      expect(recipeRes.status).toBe(404);
    });
  });

  describe('GET /kitchen/sitemap.xml', () => {
    it('should return Kitchen master sitemap index XML', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.headers['cache-control']).toContain('public, max-age=3600');
      expect(res.text).toContain(
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      );
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/sitemap-pages.xml</loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-categories.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
    });

    it('should use VERCEL_PROJECT_PRODUCTION_URL in production', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'vercel-app.com';
      const res = await request(app).get('/kitchen/sitemap.xml');
      expect(res.text).toContain('<loc>https://vercel-app.com/kitchen/sitemap-pages.xml</loc>');
    });

    it('should use VERCEL_URL in preview', async () => {
      process.env['VERCEL_ENV'] = 'preview';
      process.env['VERCEL_URL'] = 'preview-app.vercel.app';
      const res = await request(app).get('/kitchen/sitemap.xml');
      expect(res.text).toContain(
        '<loc>https://preview-app.vercel.app/kitchen/sitemap-pages.xml</loc>',
      );
    });

    it('should use http://localhost:4200 when VERCEL_ENV is not set (local)', async () => {
      delete process.env['VERCEL_ENV'];
      delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
      delete process.env['VERCEL_URL'];
      const res = await request(app).get('/kitchen/sitemap.xml');
      expect(res.text).toContain('<loc>http://localhost:4200/kitchen/sitemap-pages.xml</loc>');
    });
  });

  describe('GET /kitchen/sitemap-pages.xml', () => {
    it('should return Kitchen-only pages XML without root Home/About/Contact', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-pages.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipe-index</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/faq</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/privacy-policy</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/about</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/baking-guide</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/about</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/contact</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/story</loc>');
      expect(res.text).not.toContain('search');
      expect(res.text).toContain('<changefreq>monthly</changefreq>');
      expect(res.text).toContain('<changefreq>yearly</changefreq>');
    });
  });

  describe('GET /kitchen/sitemap-categories.xml', () => {
    it('should return category hub and child pages XML for populated taxonomies', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-categories.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipes</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipes/desserts</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipes/dinner</loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipes/dinner/pasta</loc>',
      );
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/holidays</loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/holidays/thanksgiving</loc>',
      );
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/holidays/christmas</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/methods</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/methods/air-fryer</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/methods/baking</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/special-diets</loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/special-diets/gluten-free</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/special-diets/vegan</loc>',
      );
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/the-best-recipes</loc>');
    });

    it('should omit empty taxonomies when no recipes exist for them', async () => {
      mockFrom.mockImplementation(() => {
        const builder = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          lte: vi.fn().mockResolvedValue({ data: null, count: 0, error: null }),
        };
        return builder;
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-categories.xml');

      expect(res.status).toBe(200);
      expect(res.text).not.toContain('<loc>https://custom-domain.com/kitchen/recipes</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/kitchen/holidays</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/kitchen/methods</loc>');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/kitchen/special-diets</loc>');
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/the-best-recipes</loc>',
      );
      expect(res.text).not.toContain('<loc>');
    });

    it('should handle database exception in categories sitemap gracefully', async () => {
      mockFrom.mockImplementation(() => {
        const builder = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          lte: vi.fn().mockRejectedValue(new Error('Taxonomy failure')),
        };
        return builder;
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-categories.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
      expect(res.text).not.toContain('<loc>');
    });
  });

  describe('GET /kitchen/sitemap-recipes.xml', () => {
    it('should return dynamic recipe URLs with image tags and escaped XML', async () => {
      mockLte.mockResolvedValueOnce({
        data: [
          {
            slug: 'chocolate-cake',
            title: 'Chocolate & Caramel Cake',
            image: 'https://example.com/cake.jpg?a=1&b=2',
            updated_at: '2026-08-01T12:00:00.000Z',
          },
          {
            slug: 'simple-bread',
            title: null,
            image: null,
            created_at: '2026-07-15T08:00:00.000Z',
          },
          {
            slug: 'no-dates',
            title: 'No Dates',
            image: null,
            updated_at: null,
            created_at: null,
          },
        ],
        error: null,
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/chocolate-cake</loc>',
      );
      expect(res.text).toContain('<lastmod>2026-08-01</lastmod>');
      expect(res.text).toContain('<image:loc>https://example.com/cake.jpg?a=1&amp;b=2</image:loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/simple-bread</loc>',
      );
      expect(res.text).toContain('<lastmod>2026-07-15</lastmod>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipe/no-dates</loc>');
    });

    it('should escape xml characters', async () => {
      mockLte.mockResolvedValueOnce({
        data: [
          {
            slug: 'weird-slug-<>"\'&',
            title: 'Weird',
          },
        ],
        error: null,
      });
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/weird-slug-&lt;&gt;&quot;&apos;&amp;</loc>',
      );
    });

    it('should return empty XML if data array is empty', async () => {
      mockLte.mockResolvedValueOnce({
        data: [],
        error: null,
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).not.toContain('<loc>');
    });

    it('should handle database exception gracefully', async () => {
      mockLte.mockRejectedValueOnce(new Error('Database error'));

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    });

    it('should return empty XML if data is null', async () => {
      mockLte.mockResolvedValueOnce({
        data: null,
        error: null,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes.xml');
      expect(res.text).not.toContain('<loc>');
    });

    it('should throw an error if OPTIMIZE_IMAGE is not set', async () => {
      delete process.env['OPTIMIZE_IMAGE'];
      await expect(request(app).get('/kitchen/sitemap-recipes.xml')).rejects.toThrow(
        'OPTIMIZE_IMAGE is required',
      );
    });

    it('should rethrow error when OPTIMIZE_IMAGE is required is thrown inside recipes generator block', async () => {
      process.env['OPTIMIZE_IMAGE'] = 'https://ik.imagekit.io/delishamarie';
      mockLte.mockRejectedValueOnce(new Error('OPTIMIZE_IMAGE is required'));

      await expect(request(app).get('/kitchen/sitemap-recipes.xml')).rejects.toThrow(
        'OPTIMIZE_IMAGE is required',
      );
    });

    it('should prepend OPTIMIZE_IMAGE to relative recipe images', async () => {
      mockLte.mockResolvedValueOnce({
        data: [
          {
            slug: 'apple-pie',
            title: 'Apple Pie',
            image: '/images/recipes/apple-pie.jpg',
            updated_at: '2026-08-01T12:00:00.000Z',
          },
        ],
        error: null,
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['OPTIMIZE_IMAGE'] = 'https://ik.imagekit.io/delishamarie';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<image:loc>https://ik.imagekit.io/delishamarie/images/recipes/apple-pie.jpg</image:loc>',
      );
    });
  });

  describe('section prefix and rewrite validation', () => {
    it('should return 404 for unregistered prefix on master sitemap', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/blog/v2/sitemap.xml');

      expect(res.status).toBe(404);
    });

    it('should support rewrite via query param ?path=', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/api/sitemap?path=/kitchen/sitemap-pages.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipe-index</loc>');
    });
  });

  it('should handle undefined req.url and req.headers.host', async () => {
    const req = { headers: {} } as unknown as VercelRequest;
    const res = { setHeader: vi.fn(), send: vi.fn() } as unknown as VercelResponse;
    await sitemapRouter(req, res);
    expect(res.send).toHaveBeenCalled();
  });

  it('should return 404 for unknown sitemap route', async () => {
    const req = { url: '/unknown.xml', headers: {} } as unknown as VercelRequest;
    const res = { setHeader: vi.fn(), send: vi.fn(), statusCode: 200 } as unknown as VercelResponse;
    await sitemapRouter(req, res);
    expect(res.statusCode).toBe(404);
  });

  it('should trim trailing slash from VERCEL_PROJECT_PRODUCTION_URL', async () => {
    process.env['VERCEL_ENV'] = 'production';
    process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'https://custom-domain.com/';
    const res = await request(app).get('/kitchen/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/sitemap-pages.xml</loc>');
  });

  it('should use http://localhost:4200 when VERCEL_ENV is not set', async () => {
    delete process.env['VERCEL_ENV'];
    delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
    delete process.env['VERCEL_URL'];
    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<loc>http://localhost:4200/about</loc>');
  });

  describe('scalable recipe pagination and limits', () => {
    it('getRecipesPerSitemap respects limits and defaults', () => {
      delete process.env['RECIPES_PER_SITEMAP'];
      expect(getRecipesPerSitemap()).toBe(DEFAULT_RECIPES_PER_SITEMAP);
      expect(getRecipesPerSitemap()).toBe(1000);

      process.env['RECIPES_PER_SITEMAP'] = '2500';
      expect(getRecipesPerSitemap()).toBe(2500);

      process.env['RECIPES_PER_SITEMAP'] = '99999';
      expect(getRecipesPerSitemap()).toBe(MAX_RECIPES_PER_SITEMAP);
      expect(getRecipesPerSitemap()).toBe(50000);

      process.env['RECIPES_PER_SITEMAP'] = '-10';
      expect(getRecipesPerSitemap()).toBe(DEFAULT_RECIPES_PER_SITEMAP);

      process.env['RECIPES_PER_SITEMAP'] = 'invalid';
      expect(getRecipesPerSitemap()).toBe(DEFAULT_RECIPES_PER_SITEMAP);
    });

    it('should dynamically list multiple recipe chunks in Kitchen master sitemap when count exceeds limit', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['RECIPES_PER_SITEMAP'] = '1000';
      mockLte.mockResolvedValueOnce({ count: 2500, data: [], error: null });

      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-2.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-3.xml</loc>',
      );
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-1.xml</loc>',
      );
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-4.xml</loc>',
      );
    });

    it('should list single sitemap-recipes.xml in Kitchen master sitemap when count is within limit', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['RECIPES_PER_SITEMAP'] = '1000';
      mockLte.mockResolvedValueOnce({ count: 500, data: [], error: null });

      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-2.xml</loc>',
      );
    });

    it('should handle Kitchen master sitemap count error gracefully', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      mockLte.mockRejectedValueOnce(new Error('Count query failure'));

      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
    });

    it('should support requesting /kitchen/sitemap-recipes.xml as page 1 and /kitchen/sitemap-recipes-2.xml as page 2', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['RECIPES_PER_SITEMAP'] = '2';

      mockLte.mockResolvedValueOnce({
        data: [
          { slug: 'recipe-1', title: 'Recipe 1' },
          { slug: 'recipe-2', title: 'Recipe 2' },
          { slug: 'recipe-3', title: 'Recipe 3' },
          { slug: 'recipe-4', title: 'Recipe 4' },
        ],
        error: null,
      });

      const resPage1 = await request(app).get('/kitchen/sitemap-recipes.xml');
      expect(resPage1.status).toBe(200);
      expect(resPage1.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-1</loc>',
      );
      expect(resPage1.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-2</loc>',
      );
      expect(resPage1.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-3</loc>',
      );

      mockLte.mockResolvedValueOnce({
        data: [
          { slug: 'recipe-1', title: 'Recipe 1' },
          { slug: 'recipe-2', title: 'Recipe 2' },
          { slug: 'recipe-3', title: 'Recipe 3' },
          { slug: 'recipe-4', title: 'Recipe 4' },
        ],
        error: null,
      });

      const resPage2 = await request(app).get('/kitchen/sitemap-recipes-2.xml');
      expect(resPage2.status).toBe(200);
      expect(resPage2.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-3</loc>',
      );
      expect(resPage2.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-4</loc>',
      );
      expect(resPage2.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/recipe-1</loc>',
      );
    });

    it('should return 404 for /kitchen/sitemap-recipes-1.xml because numbering starts on 2', async () => {
      const res1 = await request(app).get('/kitchen/sitemap-recipes-1.xml');
      expect(res1.status).toBe(404);
    });

    it('should support pagination via ?page= query parameter', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['RECIPES_PER_SITEMAP'] = '2';

      mockLte.mockResolvedValueOnce({
        data: [{ slug: 'recipe-1' }, { slug: 'recipe-2' }, { slug: 'recipe-3' }],
        error: null,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes.xml?page=2');
      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipe/recipe-3</loc>');
    });

    it('should return 404 for invalid page number like 0 or negative', async () => {
      const res0 = await request(app).get('/kitchen/sitemap-recipes-0.xml');
      expect(res0.status).toBe(404);

      const resInvalid = await request(app).get('/kitchen/sitemap-recipes.xml?page=-1');
      expect(resInvalid.status).toBe(404);
    });

    it('should invoke order and range when provided on query builder', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const mockRange = vi.fn().mockResolvedValue({
        data: [{ slug: 'ranged-cake' }],
        error: null,
      });
      const mockOrderSlug = vi.fn().mockReturnValue({ range: mockRange });
      const mockOrderDate = vi.fn().mockReturnValue({ order: mockOrderSlug });

      mockLte.mockReturnValueOnce({
        order: mockOrderDate,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes-2.xml');
      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipe/ranged-cake</loc>');
      expect(mockOrderDate).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(mockOrderSlug).toHaveBeenCalledWith('slug', { ascending: true });
      expect(mockRange).toHaveBeenCalledWith(1000, 1999);
    });

    it('should return 404 when page requested is beyond total recipes', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      mockLte.mockResolvedValueOnce({
        data: [],
        error: null,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes-99.xml');
      expect(res.status).toBe(404);
    });

    it('should support page 10 and beyond when requesting /kitchen/sitemap-recipes-10.xml', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const mockRange = vi.fn().mockResolvedValue({
        data: [{ slug: 'recipe-page-10' }],
        error: null,
      });
      const mockOrderSlug = vi.fn().mockReturnValue({ range: mockRange });
      const mockOrderDate = vi.fn().mockReturnValue({ order: mockOrderSlug });

      mockLte.mockReturnValueOnce({
        order: mockOrderDate,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes-10.xml');
      expect(res.status).toBe(200);
      expect(mockRange).toHaveBeenCalledWith(9000, 9999);
    });

    it('should list all chunks in Kitchen master sitemap when there are 10 or more pages', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['RECIPES_PER_SITEMAP'] = '1000';
      mockLte.mockResolvedValueOnce({ count: 12000, data: [], error: null });

      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-2.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-9.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-10.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-11.xml</loc>',
      );
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-12.xml</loc>',
      );
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes-13.xml</loc>',
      );
    });

    it('should omit sitemap-recipes.xml in Kitchen master sitemap when recipe count is 0', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      mockLte.mockResolvedValueOnce({ count: 0, data: [], error: null });

      const res = await request(app).get('/kitchen/sitemap.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/sitemap-pages.xml</loc>');
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-categories.xml</loc>',
      );
      expect(res.text).not.toContain(
        '<loc>https://custom-domain.com/kitchen/sitemap-recipes.xml</loc>',
      );
    });

    it('should handle items with empty, unprefixed, or already-prefixed slugs/urls in taxonomies', async () => {
      mockFrom.mockImplementation((table: string) => {
        const builder: Record<string, unknown> = {
          select: vi.fn().mockImplementation(() => builder),
          eq: vi.fn().mockImplementation(() => builder),
          lte: vi.fn().mockImplementation(() => {
            if (table === 'categories') {
              return Promise.resolve({
                data: [
                  { url: null },
                  { url: '   ' },
                  { url: 'recipes' },
                  { url: 'dinner' },
                  { url: '/kitchen/recipes/pasta' },
                ],
                error: null,
              });
            }
            if (table === 'holidays') {
              return Promise.resolve({
                data: [{ slug: null }, { slug: '' }],
                error: null,
              });
            }
            return Promise.resolve({ data: null, count: 0, error: null });
          }),
        };
        return builder;
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-categories.xml');

      expect(res.status).toBe(200);
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/dinner</loc>');
      expect(res.text).toContain('<loc>https://custom-domain.com/kitchen/recipes/pasta</loc>');
      expect(res.text).not.toContain('/kitchen/kitchen/');
      expect(res.text).not.toContain('<loc>https://custom-domain.com/kitchen/holidays');
    });

    it('should return 404 when database query fails for page >= 2', async () => {
      mockLte.mockRejectedValueOnce(new Error('Pagination DB failure'));

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const res = await request(app).get('/kitchen/sitemap-recipes-2.xml');
      expect(res.status).toBe(404);
    });

    it('should handle query builder when order does not return second order function', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      const mockOrderDate = vi.fn().mockReturnValue({
        range: vi.fn().mockResolvedValue({
          data: [{ slug: 'single-order-cake' }],
          error: null,
        }),
      });

      mockLte.mockReturnValueOnce({
        order: mockOrderDate,
      });

      const res = await request(app).get('/kitchen/sitemap-recipes-2.xml');
      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/single-order-cake</loc>',
      );
    });

    it('should format relative recipe image using OPTIMIZE_IMAGE via buildRecipeImageTag', async () => {
      mockLte.mockResolvedValueOnce({
        data: [
          {
            slug: 'relative-img-cake',
            title: 'Cake',
            image: '/images/relative-cake.jpg',
            updated_at: '2026-08-01T12:00:00.000Z',
          },
        ],
        error: null,
      });

      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      process.env['OPTIMIZE_IMAGE'] = 'https://ik.imagekit.io/delishamarie';
      const res = await request(app).get('/kitchen/sitemap-recipes.xml');
      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<image:loc>https://ik.imagekit.io/delishamarie/images/relative-cake.jpg</image:loc>',
      );
    });

    it('should handle query builder without range function', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'custom-domain.com';
      mockLte.mockReturnValueOnce({
        order: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: [{ slug: 'no-range-cake' }],
            error: null,
          }),
        }),
      });

      const res = await request(app).get('/kitchen/sitemap-recipes-2.xml');
      expect(res.status).toBe(200);
      expect(res.text).toContain(
        '<loc>https://custom-domain.com/kitchen/recipe/no-range-cake</loc>',
      );
    });

    it('should normalize URL prefixes in ensureSectionPrefix', () => {
      expect(ensureSectionPrefix('about', '')).toBe('/about');
      expect(ensureSectionPrefix('/about', '')).toBe('/about');
      expect(ensureSectionPrefix('recipes', '/kitchen')).toBe('/kitchen/recipes');
      expect(ensureSectionPrefix('/kitchen', '/kitchen')).toBe('/kitchen');
      expect(ensureSectionPrefix('/kitchen/dinner', '/kitchen')).toBe('/kitchen/dinner');
    });
  });
});
