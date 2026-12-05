import type { VercelRequest } from '@vercel/node';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  extractRequestPath,
  filterPagesForSection,
  resolveCanonicalOrigin,
  resolveSectionFromPath,
  resolveSectionPageUrl,
  setDiscoveryCacheHeaders,
  stripPagePrefix,
} from './discovery-utils';
import { createMockResponse } from './test-utils';

describe('discovery-utils', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env['VERCEL_ENV'];
    delete process.env['VERCEL_URL'];
    delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('extractRequestPath', () => {
    it('should prefer query path, then x-forwarded-uri, then req.url pathname', () => {
      expect(
        extractRequestPath({
          query: { path: 'kitchen/llms.txt?foo=1' },
          headers: { 'x-forwarded-uri': '/ignored' },
          url: '/api/llms',
        } as unknown as VercelRequest),
      ).toBe('/kitchen/llms.txt');

      expect(
        extractRequestPath({
          query: { path: ['/llms.txt'] },
          headers: {},
          url: '/api/llms',
        } as unknown as VercelRequest),
      ).toBe('/llms.txt');

      expect(
        extractRequestPath({
          query: {},
          headers: { 'x-forwarded-uri': ['kitchen/llms-full.txt#hash'] },
          url: '/api/llms',
        } as unknown as VercelRequest),
      ).toBe('/kitchen/llms-full.txt');

      expect(
        extractRequestPath({
          query: {},
          headers: { 'x-forwarded-uri': '/kitchen/sitemap.xml' },
          url: '/api/sitemap',
        } as unknown as VercelRequest),
      ).toBe('/kitchen/sitemap.xml');

      expect(
        extractRequestPath({
          headers: {},
        } as unknown as VercelRequest),
      ).toBe('/');
    });
  });

  describe('resolveSectionFromPath', () => {
    const sitemapRegex = /\/sitemap[^/]*\.xml$/;
    const llmsRegex = /\/llms(?:-full)?\.txt$/;

    it('should resolve root, kitchen, defaultRootPath, and reject unknown prefixes', () => {
      expect(resolveSectionFromPath('/sitemap.xml?page=2', sitemapRegex)?.section.id).toBe('home');
      expect(resolveSectionFromPath('/kitchen/sitemap-recipes.xml', sitemapRegex)?.section.id).toBe(
        'kitchen',
      );
      expect(resolveSectionFromPath('/unknown/sitemap.xml', sitemapRegex)).toBeNull();
      expect(resolveSectionFromPath('/unknown.xml', sitemapRegex)).toBeNull();

      expect(resolveSectionFromPath('/llms.txt', llmsRegex)?.section.id).toBe('home');
      expect(resolveSectionFromPath('/kitchen/llms-full.txt', llmsRegex)?.section.id).toBe(
        'kitchen',
      );
      expect(
        resolveSectionFromPath('/api/llms', llmsRegex, {
          defaultRootPath: '/api/llms',
        })?.section.id,
      ).toBe('home');
      expect(resolveSectionFromPath('/blog/llms.txt', llmsRegex)).toBeNull();
    });
  });

  describe('resolveCanonicalOrigin', () => {
    it('should strip /kitchen suffix from base URL', () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'https://delishamarie.com/kitchen/';
      expect(resolveCanonicalOrigin()).toBe('https://delishamarie.com');
    });
  });

  describe('stripPagePrefix and resolveSectionPageUrl', () => {
    it('should strip namespace prefixes and resolve URLs per section', () => {
      expect(stripPagePrefix('home:about')).toBe('about');
      expect(stripPagePrefix('kitchen:faq')).toBe('faq');
      expect(stripPagePrefix('baking-guide')).toBe('baking-guide');

      expect(resolveSectionPageUrl('home:story', 'home', 'https://delishamarie.com/kitchen')).toBe(
        'https://delishamarie.com/story',
      );
      expect(resolveSectionPageUrl('about', 'home', 'https://delishamarie.com')).toBe(
        'https://delishamarie.com/about',
      );
      expect(resolveSectionPageUrl('kitchen:about', 'kitchen', 'https://delishamarie.com')).toBe(
        'https://delishamarie.com/kitchen/about',
      );
      expect(resolveSectionPageUrl('baking-guide', 'kitchen', 'https://delishamarie.com')).toBe(
        'https://delishamarie.com/kitchen/baking-guide',
      );
    });
  });

  describe('filterPagesForSection', () => {
    it('should strictly partition home vs kitchen pages and deduplicate legacy unprefixed slugs', () => {
      const allPages = [
        { slug: 'home:about' },
        { slug: 'about' },
        { slug: 'contact' },
        { slug: 'home:story' },
        { slug: 'kitchen:faq' },
        { slug: 'faq' },
        { slug: 'kitchen:about' },
        { slug: 'baking-guide' },
        { slug: 'home' },
        { slug: 'home:thank-you' },
        { slug: 'kitchen:404' },
        { slug: 'not-found' },
      ];

      expect(filterPagesForSection(allPages, 'home').map((p) => p.slug)).toEqual([
        'home:about',
        'contact',
        'home:story',
      ]);

      expect(filterPagesForSection(allPages, 'kitchen').map((p) => p.slug)).toEqual([
        'kitchen:faq',
        'kitchen:about',
        'baking-guide',
      ]);
    });
  });

  describe('setDiscoveryCacheHeaders', () => {
    it('should use no-store locally and public caching in production/preview', () => {
      const localRes = createMockResponse();
      setDiscoveryCacheHeaders(localRes as never);
      expect(localRes.headers['cache-control']).toBe('no-cache, no-store, must-revalidate');

      process.env['VERCEL_ENV'] = 'production';
      const prodRes = createMockResponse();
      setDiscoveryCacheHeaders(prodRes as never, 1800);
      expect(prodRes.headers['cache-control']).toBe(
        'public, max-age=1800, s-maxage=86400, stale-while-revalidate=86400',
      );
    });
  });
});
