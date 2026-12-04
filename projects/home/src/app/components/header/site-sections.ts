import { MenuLink } from '@dm/library';

export interface SiteSectionConfig {
  readonly id: string;
  readonly pathPrefix: string;
  readonly brandWord: string;
  readonly possessiveBase: boolean;
  readonly entryLink: MenuLink;
  readonly sectionLinks: readonly MenuLink[];
}

export const GLOBAL_MENU_LINKS: readonly MenuLink[] = [
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
];

export const SITE_SECTIONS: readonly SiteSectionConfig[] = [
  {
    id: 'kitchen',
    pathPrefix: '/kitchen',
    brandWord: 'Kitchen',
    possessiveBase: true,
    entryLink: {
      path: '/kitchen',
      label: 'Kitchen',
      icon: 'restaurant_menu',
      flipId: 'section-kitchen',
    },
    sectionLinks: [
      {
        path: '/kitchen/recipe-index',
        label: 'Recipes',
      },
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
