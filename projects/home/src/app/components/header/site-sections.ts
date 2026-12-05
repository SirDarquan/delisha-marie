import { ActivatedRouteSnapshot } from '@angular/router';
import { KITCHEN_SECTION, MenuLink } from '@dm/library';

export interface SiteSectionConfig {
  readonly id: string;
  readonly pathPrefix: string;
  readonly brandWord: string;
  readonly possessiveBase: boolean;
  readonly entryLink: MenuLink;
  readonly sectionLinks: readonly MenuLink[];
  readonly footerLinks?: readonly MenuLink[];
}

export const GLOBAL_MENU_LINKS: readonly MenuLink[] = [
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
];

export const SITE_SECTIONS: readonly SiteSectionConfig[] = [
  {
    id: KITCHEN_SECTION.id,
    pathPrefix: KITCHEN_SECTION.pathPrefix,
    brandWord: 'Kitchen',
    possessiveBase: true,
    entryLink: {
      path: KITCHEN_SECTION.pathPrefix,
      label: 'Kitchen',
      icon: 'restaurant_menu',
      flipId: 'section-kitchen',
    },
    sectionLinks: [
      {
        path: `${KITCHEN_SECTION.pathPrefix}/recipe-index`,
        label: 'Recipes',
      },
    ],
    footerLinks: [
      { path: `${KITCHEN_SECTION.pathPrefix}/faq`, label: 'FAQ' },
      { path: `${KITCHEN_SECTION.pathPrefix}/privacy-policy`, label: 'Privacy Policy' },
    ],
  },
];

export function matchSiteSection(url: string): SiteSectionConfig | null {
  const cleanPath = url.split(/[?#]/)[0] || '/';
  for (const section of SITE_SECTIONS) {
    if (cleanPath === section.pathPrefix || cleanPath.startsWith(`${section.pathPrefix}/`)) {
      return section;
    }
  }
  return null;
}

export function getSectionMenuLinks(active: SiteSectionConfig | null): MenuLink[] {
  const otherSectionEntries = SITE_SECTIONS.filter((s) => s.id !== active?.id).map(
    (s) => s.entryLink,
  );
  const activeSectionLinks = active ? [...active.sectionLinks] : [];
  return [...activeSectionLinks, ...otherSectionEntries, ...GLOBAL_MENU_LINKS];
}

export function isComingSoonSnapshot(rootRoute: ActivatedRouteSnapshot, url: string): boolean {
  let route = rootRoute;
  while (route.firstChild) {
    route = route.firstChild;
  }
  if (route.data?.['isComingSoon'] === true) {
    return true;
  }
  const hasMatchedChild = route !== rootRoute;
  const isKitchen =
    url === '/kitchen' || url.startsWith('/kitchen/') || url.startsWith('/kitchen?');
  if (!hasMatchedChild && isKitchen) {
    const queryPart = url.includes('?') ? url.split('?')[1] : '';
    const fromUrl = new URLSearchParams(queryPart).get('allgood') === 'false';
    const fromWindow =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('allgood') === 'false';
    return fromUrl || fromWindow;
  }
  return false;
}
