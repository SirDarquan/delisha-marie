import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Page {
  id: string;
  slug: string;
  title: string;
  content: string;
  description?: string;
  keywords?: string[];
  updated_at: string;
}

interface CachedPageEntry {
  promise: Promise<Page | null>;
  expiresAt: number;
}

const PAGE_CACHE_TTL_MS = 5000;

@Service()
export class PagesService {
  private readonly http = inject(HttpClient);
  private readonly pageCache = new Map<string, CachedPageEntry>();

  getPage(slug: string, namespace: 'home' | 'kitchen' = 'home'): Promise<Page | null> {
    const namespacedSlug =
      slug.startsWith('home:') || slug.startsWith('kitchen:') ? slug : `${namespace}:${slug}`;

    const now = Date.now();
    const cached = this.pageCache.get(namespacedSlug);
    if (cached && now < cached.expiresAt) {
      return cached.promise;
    }

    const promise = firstValueFrom(this.http.get<Page>(`/api/pages/${namespacedSlug}`)).catch(
      () => null,
    );
    this.pageCache.set(namespacedSlug, { promise, expiresAt: now + PAGE_CACHE_TTL_MS });
    return promise;
  }
}
