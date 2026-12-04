import { DOCUMENT, IMAGE_LOADER, PathLocationStrategy } from '@angular/common';
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { SeoContent } from '../models/seo-content';
import { RecipeListService } from '../pages/kitchen/recipe-list/recipe-list.service';
import { PagesService } from '../services/pages.service';
import { SeoService } from '../services/seo.service';

export const seoResolver: ResolveFn<Partial<SeoContent>> = (route, state) => {
  const seoService = inject(SeoService);
  const document = inject(DOCUMENT);
  const locationStrategy = inject(PathLocationStrategy);
  const loader = inject(IMAGE_LOADER);

  const data = route.data as Partial<SeoContent>;
  const origin = document.location.origin;
  let image = data.image
    ? loader({
        src: data.image,
        width: Number.parseInt(data.imageWidth || '800', 10),
      })
    : '';
  if (image && !image.startsWith('http')) {
    image = `${origin}${image.startsWith('/') ? '' : '/'}${image}`;
  }

  // Construct perfect canonical URL
  const path = state.url.split('?')[0].split('#')[0];
  const isKitchen = path === '/kitchen' || path.startsWith('/kitchen/');
  const baseHref =
    locationStrategy.getBaseHref() === '/' ? '' : locationStrategy.getBaseHref().replace(/\/$/, '');
  const url = `${origin}${baseHref}${path === '/' ? '' : path}`;
  const siteName = isKitchen ? "Delisha Marie's Kitchen" : 'Delisha Marie';
  const title = route.paramMap.get('slug') || route.title;

  const seoConfig: SeoContent = {
    title: title ? `${title} | ${siteName}` : siteName,
    description: data.description || '',
    url,
    siteName: siteName,
    keywords: data.keywords,
    image,
    imageWidth: data.imageWidth,
    imageHeight: data.imageHeight,
    imageType: data.imageType,
    type: data.type || 'website',
    twitterCard: data.twitterCard || 'summary_large_image',
    content: data.content || 'index,follow',
  };

  // Recursively resolve dynamic origin placeholders
  const resolvedSeo = resolveDynamicOrigin(seoConfig, origin);

  // Trigger earliest possible SEO update
  seoService.setSEO(resolvedSeo);

  return resolvedSeo;
};

/**
 * Recursively replaces {{origin}} placeholders with the actual origin.
 */
export function resolveDynamicOrigin<T>(target: T, origin: string): T {
  if (typeof target === 'string') {
    return target.replaceAll('{{origin}}', origin) as T;
  }

  if (Array.isArray(target)) {
    return target.map((item) => resolveDynamicOrigin(item, origin)) as T;
  }

  if (target !== null && typeof target === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(target)) {
      result[key] = resolveDynamicOrigin(value, origin);
    }
    return result as T;
  }

  return target;
}

export const seoRecipeListResolver: ResolveFn<SeoContent> = (route, state) => {
  const seoService = inject(SeoService);
  const recipeListService = inject(RecipeListService);
  const document = inject(DOCUMENT);
  const locationStrategy = inject(PathLocationStrategy);

  const origin = document.location.origin;
  const path = state.url.split('?')[0].split('#')[0];
  const siteName = "Delisha Marie's Kitchen";
  const category = route.paramMap.get('category') || undefined;
  const subCategory = route.paramMap.get('subcategory') || undefined;
  const cleanConfigPath = (route.routeConfig?.path || '').replace(/^kitchen\//, '');
  let url = cleanConfigPath.split('/')[0] || '';

  const recipeList = recipeListService.getInfo({ url, category, subCategory });
  const baseHref =
    locationStrategy.getBaseHref() === '/' ? '' : locationStrategy.getBaseHref().replace(/\/$/, '');
  url = `${origin}${baseHref}${path}`;
  const resolvedSeo = { ...resolveDynamicOrigin(recipeList, origin), url, siteName };

  // Trigger earliest possible SEO update
  seoService.setSEO(resolvedSeo);

  return resolvedSeo;
};

export * from './recipe-seo.resolver';

export const seoDynamicPageResolver: ResolveFn<SeoContent> = async (route, state) => {
  const seoService = inject(SeoService);
  const dynamicPageService = inject(PagesService);
  const document = inject(DOCUMENT);
  const locationStrategy = inject(PathLocationStrategy);

  const data = (route.data || {}) as Partial<SeoContent>;
  const origin = document.location.origin;
  const path = state.url.split('?')[0].split('#')[0];
  const namespace =
    (route.data?.['namespace'] as 'home' | 'kitchen' | undefined) ??
    (path === '/kitchen' || path.startsWith('/kitchen/') ? 'kitchen' : 'home');
  const siteName = namespace === 'kitchen' ? "Delisha Marie's Kitchen" : 'Delisha Marie';
  const slug = route.paramMap.get('slug') || route.data?.['slug'] || undefined;
  const appBaseHref =
    locationStrategy.getBaseHref() === '/' ? '' : locationStrategy.getBaseHref().replace(/\/$/, '');
  const url = `${origin}${appBaseHref}${path === '/' ? '' : path}`;

  const seoConfig404: SeoContent = {
    title: `Not Found | ${siteName}`,
    description: '',
    url,
    siteName,
    keywords: [],
    image: '',
    type: 'website',
    twitterCard: 'summary_large_image',
    content: 'noindex,nofollow',
  };

  if (!slug) {
    return seoConfig404;
  }
  const page = await dynamicPageService.getPage(slug, namespace);

  if (!page) {
    return seoConfig404;
  }

  const seoConfig: SeoContent = {
    title: `${page.title} | ${siteName}`,
    description: page.description || '',
    url,
    siteName,
    keywords: page.keywords,
    image: '',
    type: 'website',
    twitterCard: 'summary_large_image',
    content: data.content || 'index,follow',
  };

  const resolvedSeo = resolveDynamicOrigin(seoConfig, origin);

  // Trigger earliest possible SEO update
  seoService.setSEO(resolvedSeo);

  return resolvedSeo;
};
