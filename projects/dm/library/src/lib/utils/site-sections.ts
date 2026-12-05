import { trimTrailingSlashes } from './url-utils';

export type SiteSectionId = 'home' | 'kitchen';

export interface SiteDiscoveryLinks {
  readonly sitemap: string;
  readonly llms: string;
  readonly llmsFull: string;
}

export interface SiteSectionDefinition {
  readonly id: SiteSectionId;
  readonly pathPrefix: string;
  readonly name: string;
  readonly description: string;
  readonly hasRecipes: boolean;
}

export const ROOT_SECTION: SiteSectionDefinition = {
  id: 'home',
  pathPrefix: '',
  name: 'Delisha Marie',
  description:
    'Discover authentic flavors, culinary artistry, and refined living with Delisha Marie.',
  hasRecipes: false,
};

export const KITCHEN_SECTION: SiteSectionDefinition = {
  id: 'kitchen',
  pathPrefix: '/kitchen',
  name: "Delisha Marie's Kitchen",
  description:
    'A premier modern cooking and baking blog offering tested recipes, culinary inspiration, and step-by-step guides by Delisha Marie.',
  hasRecipes: true,
};

export const CHILD_SECTIONS: readonly SiteSectionDefinition[] = [KITCHEN_SECTION];

export const ALL_SITE_SECTIONS: readonly SiteSectionDefinition[] = [
  ROOT_SECTION,
  ...CHILD_SECTIONS,
];

export function sortSectionsByPrefixLength(
  sections: readonly SiteSectionDefinition[],
): readonly SiteSectionDefinition[] {
  const sorted = [...sections];
  sorted.sort((a, b) => b.pathPrefix.length - a.pathPrefix.length);
  return sorted;
}

const SORTED_CHILD_SECTIONS: readonly SiteSectionDefinition[] =
  sortSectionsByPrefixLength(CHILD_SECTIONS);

/**
 * Strips any trailing slashes and registered child section suffix (e.g. `/kitchen`)
 * from a base URL so origin resolution never double-prefixes paths.
 */
export function stripSectionSuffix(url: string): string {
  let clean = trimTrailingSlashes(url.trim());
  for (const section of SORTED_CHILD_SECTIONS) {
    if (clean.endsWith(section.pathPrefix)) {
      clean = trimTrailingSlashes(clean.slice(0, -section.pathPrefix.length));
      break;
    }
  }
  return clean;
}

/**
 * Resolves a request path or route URL to its owning registered site section,
 * matching the longest child section prefix and falling back to `ROOT_SECTION`.
 */
export function resolveSiteSection(pathOrPrefix: string): SiteSectionDefinition {
  const withoutQuery = pathOrPrefix.split(/[?#]/)[0].trim();
  const cleanPath = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  for (const section of SORTED_CHILD_SECTIONS) {
    if (cleanPath === section.pathPrefix || cleanPath.startsWith(`${section.pathPrefix}/`)) {
      return section;
    }
  }
  return ROOT_SECTION;
}

/**
 * Matches an exact registered section prefix (`''`, `'/'`, or a registered child prefix such as `'/kitchen'`).
 * Returns `null` for unregistered prefixes.
 */
export function matchRegisteredSiteSection(prefix: string): SiteSectionDefinition | null {
  const withoutQuery = prefix.split(/[?#]/)[0].trim();
  const trimmed = trimTrailingSlashes(withoutQuery);
  if (!trimmed) {
    return ROOT_SECTION;
  }
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return CHILD_SECTIONS.find((section) => section.pathPrefix === normalized) ?? null;
}

/**
 * Builds canonical discovery document URLs (`sitemap.xml`, `llms.txt`, `llms-full.txt`)
 * scoped to the provided site section.
 */
export function getSectionDiscoveryLinks(
  section: SiteSectionDefinition,
  origin = '',
): SiteDiscoveryLinks {
  const cleanOrigin = trimTrailingSlashes(origin.trim());
  const base = `${cleanOrigin}${section.pathPrefix}`;
  return {
    sitemap: `${base}/sitemap.xml`,
    llms: `${base}/llms.txt`,
    llmsFull: `${base}/llms-full.txt`,
  };
}
