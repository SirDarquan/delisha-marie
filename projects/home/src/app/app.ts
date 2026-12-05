import { isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  TransferState,
  ViewEncapsulation,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { GtmPageViewService } from '@dm/library';
import { filter } from 'rxjs';
import { Footer } from './components/footer/footer';
import { Header } from './components/header/header';
import { isComingSoonSnapshot } from './components/header/site-sections';
import { Newsletter } from './components/newsletter/newsletter';
import { SeoService } from './services/seo.service';

export interface InitialShellState {
  isPrintPage: boolean;
  hideChrome: boolean;
  isKitchenRoute: boolean;
  isComingSoon?: boolean;
}

export const INITIAL_SHELL_STATE_KEY = makeStateKey<InitialShellState>('dm-initial-shell-state');

@Component({
  selector: 'app-root',
  imports: [Header, Footer, Newsletter, RouterOutlet],
  template: `
    <div
      class="flex flex-col min-h-screen min-h-[100dvh] w-full box-border"
      [class.bg-white]="isPrintPage()"
      [class.bg-[var(--mat-sys-surface)]]="!isPrintPage()">
      @if (!hideChrome()) {
        <dm-header class="sticky top-0 w-full shrink-0 z-50" [comingSoon]="isComingSoon()" />
      }
      <main
        [class]="
          isKitchenRoute() && !hideChrome()
            ? 'flex-grow container mx-auto px-4 py-8'
            : 'flex-1 flex flex-col w-full min-h-0'
        ">
        <router-outlet />
      </main>
      @if (!hideChrome()) {
        @if (isKitchenRoute()) {
          <div class="mt-16">
            <dm-newsletter />
            <dm-footer class="w-full shrink-0 z-10" [suppressSection]="isComingSoon()" />
          </div>
        } @else {
          <dm-footer class="w-full shrink-0 mt-auto z-10" [suppressSection]="isComingSoon()" />
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      min-height: 100dvh;
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);
  private readonly transferState = inject(TransferState);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly seoService = inject(SeoService);

  readonly isPrintPage = signal(false);
  readonly hideChrome = signal(false);
  readonly isKitchenRoute = signal(false);
  readonly isComingSoon = signal(false);

  constructor() {
    inject(GtmPageViewService);
    const initialShellState = this.transferState.get(INITIAL_SHELL_STATE_KEY, null);
    if (initialShellState) {
      this.transferState.remove(INITIAL_SHELL_STATE_KEY);
      this.isPrintPage.set(initialShellState.isPrintPage);
      this.hideChrome.set(initialShellState.hideChrome);
      this.isKitchenRoute.set(initialShellState.isKitchenRoute);
      this.isComingSoon.set(initialShellState.isComingSoon ?? false);
    } else {
      this.updateRouteState(this.router.url);
    }

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.updateRouteState(event.urlAfterRedirects);
      });
  }

  private updateRouteState(url: string): void {
    const isPrint = url.includes('/print');
    const rootRoute = this.router.routerState.snapshot.root;
    let route = rootRoute;
    while (route.firstChild) {
      route = route.firstChild;
    }
    const isKitchen =
      url === '/kitchen' || url.startsWith('/kitchen/') || url.startsWith('/kitchen?');
    const comingSoon = isComingSoonSnapshot(rootRoute, url);

    const nextHideChrome = isPrint || route.data?.['hideChrome'] === true;
    const nextIsKitchenRoute = isKitchen && !comingSoon;

    this.isPrintPage.set(isPrint);
    this.hideChrome.set(nextHideChrome);
    this.isKitchenRoute.set(nextIsKitchenRoute);
    this.isComingSoon.set(comingSoon);
    this.seoService.updateDiscoveryLinks(url);

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(INITIAL_SHELL_STATE_KEY, {
        isPrintPage: isPrint,
        hideChrome: nextHideChrome,
        isKitchenRoute: nextIsKitchenRoute,
        isComingSoon: comingSoon,
      });
    }
  }
}
