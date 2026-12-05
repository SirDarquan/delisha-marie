import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  inject,
  input,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { MenuLink } from '@dm/library';
import { filter } from 'rxjs';
import {
  getSectionMenuLinks,
  isComingSoonSnapshot,
  matchSiteSection,
  SiteSectionConfig,
} from '../header/site-sections';

@Component({
  selector: 'dm-footer',
  imports: [RouterLink],
  template: `
    <footer
      class="footer-bar w-full py-6 px-8 md:px-16 lg:px-24 xl:px-32 gap-6 border-t border-[var(--mat-sys-outline-variant)] bg-[var(--mat-sys-surface-container)] backdrop-blur-md text-[var(--mat-sys-on-surface-variant)]">
      <div
        class="footer-links flex flex-wrap items-center justify-center md:justify-start gap-x-6 gap-y-2">
        <a
          href="#"
          (click)="scrollToTop($event)"
          class="text-[var(--mat-sys-on-surface-variant)] hover:text-[var(--mat-sys-primary)] text-sm font-medium transition-colors no-underline">
          ^ Back to the top
        </a>
        <a
          routerLink="/"
          class="text-[var(--mat-sys-on-surface-variant)] hover:text-[var(--mat-sys-primary)] text-sm font-medium transition-colors no-underline">
          Home
        </a>
        @for (link of footerLinks(); track link.label) {
          <a
            [routerLink]="link.path"
            class="text-[var(--mat-sys-on-surface-variant)] hover:text-[var(--mat-sys-primary)] text-sm font-medium transition-colors no-underline">
            {{ link.label }}
          </a>
        }
      </div>

      <div
        class="footer-copyright text-[var(--mat-sys-on-surface-variant)]/80 text-xs whitespace-nowrap">
        © {{ year }} Delisha Marie. Designed by The One.
      </div>
    </footer>
  `,
  styles: `
    .footer-bar {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding-left: 2rem;
      padding-right: 2rem;
    }
    @media (min-width: 768px) {
      .footer-bar {
        flex-direction: row;
        padding-left: 8rem;
        padding-right: 8rem;
      }
    }
    @media (min-width: 1280px) {
      .footer-bar {
        padding-left: 16rem;
        padding-right: 16rem;
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  readonly year = new Date().getFullYear();
  readonly suppressSection = input(false);

  private resolveSection(url: string): SiteSectionConfig | null {
    if (isComingSoonSnapshot(this.router.routerState.snapshot.root, url)) {
      return null;
    }
    return matchSiteSection(url);
  }

  private readonly _activeSection = signal<SiteSectionConfig | null>(
    this.resolveSection(this.location.path() || this.router.url),
  );

  readonly activeSection = computed(() => (this.suppressSection() ? null : this._activeSection()));

  readonly footerLinks = computed<MenuLink[]>(() => {
    const active = this.activeSection();
    return [...getSectionMenuLinks(active), ...(active?.footerLinks ?? [])];
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this._activeSection.set(this.resolveSection(this.router.url));
      });
  }

  scrollToTop(event: Event): void {
    event.preventDefault();
    this.document.defaultView?.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
