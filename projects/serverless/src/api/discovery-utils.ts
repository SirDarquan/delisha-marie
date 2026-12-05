import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAppBaseUrl, getAppEnvironment } from '../../../dm/library/src/lib/utils/environment';
import {
  matchRegisteredSiteSection,
  ROOT_SECTION,
  type SiteSectionDefinition,
  type SiteSectionId,
  stripSectionSuffix,
} from '../../../dm/library/src/lib/utils/site-sections';

export interface DiscoveryPage {
  title?: string | null;
  slug: string;
  description?: string | null;
  content?: string | null;
  updated_at?: string | null;
}

export const NON_INDEXABLE_SLUGS = new Set(['thank-you', '404', 'not-found']);

function firstStringValue(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && value.length > 0) {
    return value[0];
  }
  return undefined;
}

function normalizePathname(value: string): string {
  const clean = value.split(/[?#]/)[0].trim();
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function extractRequestPath(req: VercelRequest): string {
  const queryPath = firstStringValue(req.query?.['path']);
  if (queryPath?.trim()) {
    return normalizePathname(queryPath);
  }

  const forwardedUri = firstStringValue(req.headers?.['x-forwarded-uri']);
  if (forwardedUri?.trim()) {
    return normalizePathname(forwardedUri);
  }

  const host = firstStringValue(req.headers?.['host']) || 'localhost';
  const url = new URL(req.url || '/', `http://${host}`);
  return url.pathname;
}

export function resolveSectionFromPath(
  rawPath: string,
  fileRegex: RegExp,
  options?: { defaultRootPath?: string },
): { section: SiteSectionDefinition; filename: string } | null {
  const cleanPath = rawPath.split(/[?#]/)[0].trim() || '/';
  if (options?.defaultRootPath && cleanPath === options.defaultRootPath) {
    return { section: ROOT_SECTION, filename: '' };
  }

  const match = fileRegex.exec(cleanPath);
  if (!match) {
    return null;
  }

  const prefix = cleanPath.slice(0, match.index);

  const section = matchRegisteredSiteSection(prefix);
  return section ? { section, filename: match[0] } : null;
}

export function resolveCanonicalOrigin(): string {
  return stripSectionSuffix(getAppBaseUrl());
}

export function stripPagePrefix(slug: string): string {
  return slug.replace(/^(home|kitchen):/, '');
}

export function filterPagesForSection<T extends { slug: string }>(
  pages: readonly T[],
  sectionId: SiteSectionId,
): T[] {
  const valid = pages.filter((page) => !NON_INDEXABLE_SLUGS.has(stripPagePrefix(page.slug)));

  if (sectionId === 'home') {
    const prefixedHomeSlugs = new Set(
      valid.filter((p) => p.slug.startsWith('home:')).map((p) => p.slug.slice(5)),
    );
    return valid.filter(
      (page) =>
        page.slug.startsWith('home:') ||
        ((page.slug === 'about' || page.slug === 'contact') && !prefixedHomeSlugs.has(page.slug)),
    );
  }

  const prefixedKitchenSlugs = new Set(
    valid.filter((p) => p.slug.startsWith('kitchen:')).map((p) => p.slug.slice(8)),
  );
  return valid.filter(
    (page) =>
      page.slug.startsWith('kitchen:') ||
      (!page.slug.includes(':') &&
        page.slug !== 'about' &&
        page.slug !== 'contact' &&
        page.slug !== 'home' &&
        !prefixedKitchenSlugs.has(page.slug)),
  );
}

export function resolveSectionPageUrl(
  slug: string,
  sectionId: SiteSectionId,
  rootUrl: string,
): string {
  const cleanRoot = stripSectionSuffix(rootUrl);
  const cleanSlug = stripPagePrefix(slug);
  return sectionId === 'kitchen'
    ? `${cleanRoot}/kitchen/${cleanSlug}`
    : `${cleanRoot}/${cleanSlug}`;
}

export function setDiscoveryCacheHeaders(res: VercelResponse, maxAgeSeconds = 3600): void {
  const isDev = getAppEnvironment() === 'local';
  res.setHeader(
    'Cache-Control',
    isDev
      ? 'no-cache, no-store, must-revalidate'
      : `public, max-age=${maxAgeSeconds}, s-maxage=86400, stale-while-revalidate=86400`,
  );
}
