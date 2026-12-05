import { describe, expect, it } from 'vitest';
import {
  ALL_SITE_SECTIONS,
  CHILD_SECTIONS,
  getSectionDiscoveryLinks,
  KITCHEN_SECTION,
  matchRegisteredSiteSection,
  resolveSiteSection,
  ROOT_SECTION,
  sortSectionsByPrefixLength,
  stripSectionSuffix,
} from './site-sections';

describe('site-sections registry', () => {
  it('should define root and child sections and sort longest prefixes first', () => {
    expect(ROOT_SECTION.id).toBe('home');
    expect(ROOT_SECTION.pathPrefix).toBe('');
    expect(ROOT_SECTION.hasRecipes).toBe(false);
    expect(CHILD_SECTIONS).toEqual([KITCHEN_SECTION]);
    expect(KITCHEN_SECTION.id).toBe('kitchen');
    expect(KITCHEN_SECTION.pathPrefix).toBe('/kitchen');
    expect(KITCHEN_SECTION.hasRecipes).toBe(true);
    expect(ALL_SITE_SECTIONS).toEqual([ROOT_SECTION, ...CHILD_SECTIONS]);

    const sorted = sortSectionsByPrefixLength([
      ROOT_SECTION,
      { ...KITCHEN_SECTION, pathPrefix: '/a' },
      { ...KITCHEN_SECTION, pathPrefix: '/kitchen/recipes' },
      KITCHEN_SECTION,
    ]);
    expect(sorted.map((section) => section.pathPrefix)).toEqual([
      '/kitchen/recipes',
      '/kitchen',
      '/a',
      '',
    ]);
  });

  describe('stripSectionSuffix', () => {
    it('should strip trailing slashes and /kitchen suffix', () => {
      expect(stripSectionSuffix('https://delishamarie.com/kitchen')).toBe(
        'https://delishamarie.com',
      );
      expect(stripSectionSuffix('https://delishamarie.com/kitchen/')).toBe(
        'https://delishamarie.com',
      );
      expect(stripSectionSuffix('  https://delishamarie.com/  ')).toBe('https://delishamarie.com');
      expect(stripSectionSuffix('https://delishamarie.com/mykitchen')).toBe(
        'https://delishamarie.com/mykitchen',
      );
      expect(stripSectionSuffix('/kitchen/')).toBe('');
    });
  });

  describe('resolveSiteSection', () => {
    it('should resolve root paths to ROOT_SECTION and /kitchen paths to kitchen', () => {
      expect(resolveSiteSection('')).toEqual(ROOT_SECTION);
      expect(resolveSiteSection('/')).toEqual(ROOT_SECTION);
      expect(resolveSiteSection('/about')).toEqual(ROOT_SECTION);
      expect(resolveSiteSection('/kitchen-sink')).toEqual(ROOT_SECTION);
      expect(resolveSiteSection('/kitchen').id).toBe('kitchen');
      expect(resolveSiteSection('kitchen').id).toBe('kitchen');
      expect(resolveSiteSection('/kitchen?q=cake#top').id).toBe('kitchen');
      expect(resolveSiteSection('/kitchen/recipe/cake').id).toBe('kitchen');
    });
  });

  describe('matchRegisteredSiteSection', () => {
    it('should match exact registered prefixes and reject unknown prefixes', () => {
      expect(matchRegisteredSiteSection('')).toEqual(ROOT_SECTION);
      expect(matchRegisteredSiteSection('/')).toEqual(ROOT_SECTION);
      expect(matchRegisteredSiteSection('/kitchen')?.id).toBe('kitchen');
      expect(matchRegisteredSiteSection('/kitchen/')?.id).toBe('kitchen');
      expect(matchRegisteredSiteSection('kitchen?ref=1')?.id).toBe('kitchen');
      expect(matchRegisteredSiteSection('/blog/v2')).toBeNull();
      expect(matchRegisteredSiteSection('/kitchen/sub')).toBeNull();
    });
  });

  describe('getSectionDiscoveryLinks', () => {
    it('should build discovery URLs with and without origin', () => {
      expect(getSectionDiscoveryLinks(ROOT_SECTION, 'https://delishamarie.com/')).toEqual({
        sitemap: 'https://delishamarie.com/sitemap.xml',
        llms: 'https://delishamarie.com/llms.txt',
        llmsFull: 'https://delishamarie.com/llms-full.txt',
      });

      expect(getSectionDiscoveryLinks(CHILD_SECTIONS[0], 'https://delishamarie.com')).toEqual({
        sitemap: 'https://delishamarie.com/kitchen/sitemap.xml',
        llms: 'https://delishamarie.com/kitchen/llms.txt',
        llmsFull: 'https://delishamarie.com/kitchen/llms-full.txt',
      });

      expect(getSectionDiscoveryLinks(ROOT_SECTION)).toEqual({
        sitemap: '/sitemap.xml',
        llms: '/llms.txt',
        llmsFull: '/llms-full.txt',
      });
    });
  });
});
