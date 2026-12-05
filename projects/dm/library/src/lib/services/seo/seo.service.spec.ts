import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, Mock, vi } from 'vitest';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let metaService: Meta;
  let mockDocument: {
    location: { origin: string; href: string };
    querySelector: Mock;
    createElement: Mock;
    head: { appendChild: Mock };
  };

  beforeEach(() => {
    mockDocument = {
      location: { origin: 'https://test.com', href: 'https://test.com/page' },
      querySelector: vi.fn(),
      createElement: vi.fn().mockReturnValue({ setAttribute: vi.fn() }),
      head: { appendChild: vi.fn() },
    };

    TestBed.configureTestingModule({
      providers: [
        SeoService,
        { provide: Meta, useValue: { addTag: vi.fn(), removeTag: vi.fn() } },
        { provide: DOCUMENT, useValue: mockDocument },
      ],
    });
    service = TestBed.inject(SeoService);
    metaService = TestBed.inject(Meta);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should set full SEO config', () => {
    service.setSEO({
      title: 'Title',
      description: 'Desc',
      url: 'https://test.com/page',
      siteName: 'Site',
      keywords: ['key'],
      image: 'https://test.com/img.jpg',
    });

    expect(metaService.addTag).toHaveBeenCalledWith({ property: 'og:title', content: 'Title' });
    expect(metaService.addTag).toHaveBeenCalledWith({ name: 'description', content: 'Desc' });
    expect(metaService.addTag).toHaveBeenCalledWith({
      property: 'og:url',
      content: 'https://test.com/page',
    });
    expect(metaService.addTag).toHaveBeenCalledWith({ name: 'keywords', content: 'key' });
  });

  it('should update canonical url', () => {
    const mockLink = { setAttribute: vi.fn() };
    mockDocument.querySelector.mockReturnValue(null);
    mockDocument.createElement.mockReturnValue(mockLink as unknown as HTMLLinkElement);

    service.updateCanonicalUrl('https://test.com/canonical');

    expect(mockDocument.createElement).toHaveBeenCalledWith('link');
    expect(mockLink.setAttribute).toHaveBeenCalledWith('href', 'https://test.com/canonical');
  });

  it('should handle setSEO with default fallbacks and no image/keywords', () => {
    service.setSEO({
      title: '',
      image: '',
      description: 'Desc',
      url: 'https://test.com/page',
      siteName: 'My Custom Site',
    });

    expect(metaService.addTag).toHaveBeenCalledWith({
      property: 'og:title',
      content: 'My Custom Site',
    });
    expect(metaService.addTag).toHaveBeenCalledWith({ property: 'og:type', content: 'website' });
    expect(metaService.addTag).toHaveBeenCalledWith({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    expect(metaService.addTag).toHaveBeenCalledWith({ name: 'robots', content: 'index,follow' });

    expect(metaService.addTag).not.toHaveBeenCalledWith(
      expect.objectContaining({ property: 'og:image' }),
    );
    expect(metaService.addTag).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'keywords' }),
    );
  });

  it('should add image meta tags when image and optional sizes/types are present', () => {
    service.setSEO({
      title: 'Title',
      description: 'Desc',
      url: 'https://test.com/page',
      siteName: 'Site',
      image: 'https://test.com/img.jpg',
      imageWidth: '800',
      imageHeight: '600',
      imageType: 'image/jpeg',
    });

    expect(metaService.addTag).toHaveBeenCalledWith({
      property: 'og:image:width',
      content: '800',
    });
    expect(metaService.addTag).toHaveBeenCalledWith({
      property: 'og:image:height',
      content: '600',
    });
    expect(metaService.addTag).toHaveBeenCalledWith({
      property: 'og:image:type',
      content: 'image/jpeg',
    });
  });

  it('should reuse existing canonical link element if present', () => {
    const mockLink = { setAttribute: vi.fn() };
    mockDocument.querySelector.mockReturnValue(mockLink);

    service.updateCanonicalUrl('https://test.com/new-canonical');

    expect(mockDocument.createElement).not.toHaveBeenCalled();
    expect(mockLink.setAttribute).toHaveBeenCalledWith('href', 'https://test.com/new-canonical');
  });

  it('should not add description meta tags when description is not provided', () => {
    service.setSEO({
      title: 'No Desc',
      description: '',
      url: 'https://test.com/no-desc',
      siteName: 'Site',
      image: '',
    });

    expect(metaService.addTag).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'description' }),
    );
    expect(metaService.addTag).not.toHaveBeenCalledWith(
      expect.objectContaining({ property: 'og:description' }),
    );
    expect(metaService.addTag).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'twitter:description' }),
    );
  });

  it('should create and update discovery <link> elements in-place for root and /kitchen URLs', () => {
    const createdLinks = new Map<string, { setAttribute: Mock }>();
    mockDocument.querySelector.mockImplementation((selector: string) => {
      const match = /^link#dm-discovery-(.+)$/.exec(selector);
      return match ? (createdLinks.get(match[1]) ?? null) : null;
    });
    mockDocument.createElement.mockImplementation(() => {
      const attrs = new Map<string, string>();
      const mockEl = {
        setAttribute: vi.fn((k: string, v: string) => {
          attrs.set(k, v);
          if (k === 'id' && v.startsWith('dm-discovery-')) {
            createdLinks.set(v.slice('dm-discovery-'.length), mockEl);
          }
        }),
      };
      return mockEl;
    });

    service.updateDiscoveryLinks('https://delishamarie.com/about');

    expect(mockDocument.createElement).toHaveBeenCalledTimes(3);
    expect(createdLinks.get('sitemap')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://delishamarie.com/sitemap.xml',
    );
    expect(createdLinks.get('llms')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://delishamarie.com/llms.txt',
    );
    expect(createdLinks.get('llms-full')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://delishamarie.com/llms-full.txt',
    );

    mockDocument.createElement.mockClear();
    service.updateDiscoveryLinks('/kitchen/recipe/cake');

    expect(mockDocument.createElement).not.toHaveBeenCalled();
    expect(createdLinks.get('sitemap')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://test.com/kitchen/sitemap.xml',
    );
    expect(createdLinks.get('llms')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://test.com/kitchen/llms.txt',
    );
    expect(createdLinks.get('llms-full')?.setAttribute).toHaveBeenCalledWith(
      'href',
      'https://test.com/kitchen/llms-full.txt',
    );
  });

  it('should handle empty path and opaque or missing document.location.origin gracefully', () => {
    const createdLinks = new Map<string, { setAttribute: Mock }>();
    mockDocument.querySelector.mockReturnValue(null);
    mockDocument.createElement.mockImplementation(() => ({ setAttribute: vi.fn() }));
    (mockDocument as { location?: { origin?: string } }).location = { origin: 'null' };

    service.updateDiscoveryLinks('');
    const firstCreateCallResult = mockDocument.createElement.mock.results[0].value as {
      setAttribute: Mock;
    };
    expect(firstCreateCallResult.setAttribute).toHaveBeenCalledWith('href', '/sitemap.xml');

    delete (mockDocument as { location?: unknown }).location;
    service.updateDiscoveryLinks('/kitchen');
    const fourthCreateCallResult = mockDocument.createElement.mock.results[3].value as {
      setAttribute: Mock;
    };
    expect(fourthCreateCallResult.setAttribute).toHaveBeenCalledWith(
      'href',
      '/kitchen/sitemap.xml',
    );
    expect(createdLinks.size).toBe(0);
  });
});
