import { DOCUMENT, inject, Service } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { SeoContent } from '../../types/seo';
import { getSectionDiscoveryLinks, resolveSiteSection } from '../../utils/site-sections';

@Service()
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);

  public setSEO(config: SeoContent): void {
    const formattedTitle = config.title || config.siteName;

    // 1. Canonical URL & Section Discovery Links
    this.updateCanonicalUrl(config.url);
    this.updateDiscoveryLinks(config.url);

    // 2. Clear then Set Meta Tags
    this.removeAllMetaTags();

    // OpenGraph / Basic
    this.meta.addTag({ property: 'og:title', content: formattedTitle });
    if (config.description) {
      this.meta.addTag({ name: 'description', content: config.description });
      this.meta.addTag({ property: 'og:description', content: config.description });
    }
    this.meta.addTag({ property: 'og:url', content: config.url });
    this.meta.addTag({ property: 'og:site_name', content: config.siteName });
    this.meta.addTag({ property: 'og:type', content: config.type || 'website' });

    // Twitter
    this.meta.addTag({ name: 'twitter:title', content: formattedTitle });
    if (config.description) {
      this.meta.addTag({ name: 'twitter:description', content: config.description });
    }
    this.meta.addTag({
      name: 'twitter:card',
      content: config.twitterCard || 'summary_large_image',
    });

    // Images
    if (config.image) {
      this.meta.addTag({ property: 'og:image', content: config.image });
      this.meta.addTag({ name: 'twitter:image', content: config.image });
      if (config.imageWidth)
        this.meta.addTag({ property: 'og:image:width', content: config.imageWidth });
      if (config.imageHeight)
        this.meta.addTag({ property: 'og:image:height', content: config.imageHeight });
      if (config.imageType)
        this.meta.addTag({ property: 'og:image:type', content: config.imageType });
    }

    // Keywords
    if (config.keywords && config.keywords.length > 0) {
      this.meta.addTag({ name: 'keywords', content: config.keywords.join(', ') });
    }

    // Robots
    this.meta.addTag({ name: 'robots', content: config.content || 'index,follow' });
  }

  public updateCanonicalUrl(url: string): void {
    let link: HTMLLinkElement | null = this.document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  public updateDiscoveryLinks(urlOrPath: string): void {
    let origin: string;
    let pathname: string;
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')) {
      const parsed = new URL(urlOrPath);
      origin = parsed.origin;
      pathname = parsed.pathname;
    } else {
      pathname = urlOrPath || '/';
      const rawOrigin = this.document.location?.origin;
      origin = rawOrigin && rawOrigin !== 'null' ? rawOrigin : '';
    }

    const section = resolveSiteSection(pathname);
    const links = getSectionDiscoveryLinks(section, origin);

    this.upsertDiscoveryLink(
      'sitemap',
      'sitemap',
      'application/xml',
      `${section.name} Sitemap`,
      links.sitemap,
    );
    this.upsertDiscoveryLink(
      'llms',
      'alternate',
      'text/markdown',
      `${section.name} LLMs Context`,
      links.llms,
    );
    this.upsertDiscoveryLink(
      'llms-full',
      'alternate',
      'text/markdown',
      `${section.name} LLMs Full Context`,
      links.llmsFull,
    );
  }

  private upsertDiscoveryLink(
    key: string,
    rel: string,
    type: string,
    title: string,
    href: string,
  ): void {
    let link: HTMLLinkElement | null = this.document.querySelector(
      `link[data-dm-discovery="${key}"]`,
    );
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('data-dm-discovery', key);
      this.document.head.appendChild(link);
    }
    link.setAttribute('rel', rel);
    link.setAttribute('type', type);
    link.setAttribute('title', title);
    link.setAttribute('href', href);
  }

  private removeAllMetaTags(): void {
    this.meta.removeTag('property="og:title"');
    this.meta.removeTag('name="description"');
    this.meta.removeTag('property="og:description"');
    this.meta.removeTag('property="og:url"');
    this.meta.removeTag('property="og:site_name"');
    this.meta.removeTag('property="og:image"');
    this.meta.removeTag('property="og:image:width"');
    this.meta.removeTag('property="og:image:height"');
    this.meta.removeTag('property="og:image:type"');
    this.meta.removeTag('property="og:type"');
    this.meta.removeTag('name="twitter:title"');
    this.meta.removeTag('name="twitter:description"');
    this.meta.removeTag('name="twitter:image"');
    this.meta.removeTag('name="twitter:card"');
    this.meta.removeTag('name="keywords"');
    this.meta.removeTag('name="robots"');
  }
}
