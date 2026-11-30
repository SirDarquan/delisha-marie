import { effect, inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { TagManagerService } from './tag-manager.service';

@Service()
export class GtmPageViewService {
  private readonly router = inject(Router);
  private readonly gtm = inject(TagManagerService);

  readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  constructor() {
    effect(() => {
      const url = this.currentUrl();
      this.gtm
        .pushTag({
          event: 'page',
          pageName: url,
        })
        .catch(() => undefined);
    });
  }
}
