import { isPlatformBrowser, Location } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  PLATFORM_ID,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { HeaderLogo, HeaderNav, MenuLink } from '@dm/library';
import {
  GLOBAL_MENU_LINKS,
  matchSiteSection,
  SITE_SECTIONS,
  SiteSectionConfig,
} from './site-sections';

interface PendingFlip {
  flipId: string;
  rect: DOMRect;
}

@Component({
  selector: 'dm-header',
  imports: [MatToolbarModule, HeaderLogo, HeaderNav],
  template: `
    <mat-toolbar
      class="header-toolbar w-full !bg-[var(--mat-sys-surface)]/80 backdrop-blur-md h-20 px-4 sm:px-8 md:px-16 lg:px-24 xl:px-32 flex justify-between items-center border-b border-[var(--mat-sys-outline-variant)] transition-all">
      <dml-header-logo
        [words]="logoWords()"
        routerLink="/"
        [sectionWord]="sectionWord()"
        [sectionRouterLink]="sectionRouterLink()"
        [sectionFlipId]="sectionFlipId()" />

      <span class="spacer"></span>

      <dml-header-nav [menuLinks]="menuLinks()" />
    </mat-toolbar>
  `,
  styles: `
    .header-toolbar {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-sizing: border-box;
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);

  readonly activeSection = signal<SiteSectionConfig | null>(
    matchSiteSection(this.location.path() || this.router.url),
  );

  readonly logoWords = computed(() => [
    'Delisha',
    this.activeSection()?.possessiveBase ? "Marie's" : 'Marie',
  ]);

  readonly sectionWord = computed(() => this.activeSection()?.brandWord ?? null);
  readonly sectionRouterLink = computed(() => this.activeSection()?.pathPrefix ?? null);
  readonly sectionFlipId = computed(() => {
    const section = this.activeSection();
    return section ? `section-${section.id}` : null;
  });

  readonly menuLinks = computed<MenuLink[]>(() => {
    const active = this.activeSection();
    const otherSectionEntries = SITE_SECTIONS.filter((s) => s.id !== active?.id).map(
      (s) => s.entryLink,
    );
    const activeSectionLinks = active ? [...active.sectionLinks] : [];
    return [...activeSectionLinks, ...otherSectionEntries, ...GLOBAL_MENU_LINKS];
  });

  private pendingFlip: PendingFlip | null = null;
  private activeAnimation: Animation | null = null;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.captureFlipOrigin(event.url);
      } else if (event instanceof NavigationEnd) {
        this.handleNavigationEnd(this.router.url);
      }
    });
  }

  private prefersReducedMotion(): boolean {
    if (!isPlatformBrowser(this.platformId) || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private captureFlipOrigin(targetUrl: string): void {
    if (!isPlatformBrowser(this.platformId) || this.prefersReducedMotion()) {
      this.pendingFlip = null;
      return;
    }

    const currentSection = this.activeSection();
    const nextSection = matchSiteSection(targetUrl);
    if (currentSection?.id === nextSection?.id) {
      this.pendingFlip = null;
      return;
    }

    const flyingSection = nextSection ?? currentSection;
    if (!flyingSection) {
      return;
    }

    const flipId = `section-${flyingSection.id}`;
    const originEl = this.elementRef.nativeElement.querySelector(
      `[data-flip-id="${flipId}"]`,
    ) as HTMLElement | null;
    if (!originEl) {
      this.pendingFlip = null;
      return;
    }

    const rect = originEl.getBoundingClientRect();
    this.pendingFlip = rect.width > 0 && rect.height > 0 ? { flipId, rect } : null;
  }

  private handleNavigationEnd(url: string): void {
    this.activeSection.set(matchSiteSection(url));

    if (!this.pendingFlip || !isPlatformBrowser(this.platformId)) {
      return;
    }

    afterNextRender(() => this.playPendingFlip(), { injector: this.injector });
  }

  private playPendingFlip(): void {
    const flip = this.pendingFlip;
    this.pendingFlip = null;
    if (!flip) {
      return;
    }

    this.activeAnimation?.cancel();
    this.activeAnimation = null;

    const destEl = this.elementRef.nativeElement.querySelector(
      `[data-flip-id="${flip.flipId}"]`,
    ) as HTMLElement | null;
    if (!destEl || typeof destEl.animate !== 'function') {
      return;
    }

    const lastRect = destEl.getBoundingClientRect();
    if (lastRect.width <= 0 || lastRect.height <= 0) {
      return;
    }

    const dx = flip.rect.left - lastRect.left;
    const dy = flip.rect.top - lastRect.top;
    const sx = flip.rect.width / lastRect.width;
    const sy = flip.rect.height / lastRect.height;

    const animation = destEl.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
          opacity: 0.85,
        },
        {
          transform: 'translate(0, 0) scale(1, 1)',
          opacity: 1,
        },
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    );

    this.activeAnimation = animation;
    const clearAnimation = () => {
      if (this.activeAnimation === animation) {
        this.activeAnimation = null;
      }
    };
    animation.addEventListener?.('finish', clearAnimation, { once: true });
    animation.addEventListener?.('cancel', clearAnimation, { once: true });
  }
}
