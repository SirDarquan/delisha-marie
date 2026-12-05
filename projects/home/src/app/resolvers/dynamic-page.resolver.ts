import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { PagesService } from '../services/pages.service';

export const dynamicPageResolver: ResolveFn<string> = async (route) => {
  const slug = route.paramMap.get('slug') || (route.data?.['slug'] as string | undefined);
  if (!slug) return 'Page not found';
  const namespace = (route.data?.['namespace'] as 'home' | 'kitchen' | undefined) ?? 'home';
  const page = await inject(PagesService).getPage(slug, namespace);
  return page?.title || 'Page Not Found';
};
