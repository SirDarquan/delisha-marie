import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  calculateCountdown,
  type CountdownBreakdown,
  getAuthoritativeTime,
  syncServerTime,
  type TimeSyncState,
} from './kitchen-live.guard';

export {
  calculateCountdown,
  getAuthoritativeTime,
  isKitchenReleased,
  isLive,
  KITCHEN_RELEASE_TIMESTAMP,
  syncServerTime,
  type CountdownBreakdown,
  type TimeSyncState,
} from './kitchen-live.guard';

export const COMING_SOON_TITLE = "Coming Soon | Delisha Marie's Kitchen";

@Component({
  selector: 'dm-coming-soon',
  imports: [RouterLink],
  template: `
    <section
      class="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center relative overflow-hidden w-full text-[var(--mat-sys-on-surface)] font-sans select-none">
      <!-- Ambient background luxury glow -->
      <div
        class="absolute -top-32 left-1/2 -translate-x-1/2 w-[550px] sm:w-[750px] h-[450px] bg-[var(--mat-sys-primary)]/10 rounded-full blur-[140px] pointer-events-none"></div>

      <div class="relative z-10 flex flex-col items-center justify-center w-full">
        <!-- Status Badge -->
        <div
          class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--mat-sys-primary)]/15 border border-[var(--mat-sys-primary)]/30 text-[var(--mat-sys-primary)] text-xs font-semibold uppercase tracking-widest mb-6 animate-pulse">
          <span class="w-2 h-2 rounded-full bg-[var(--mat-sys-primary)]"></span>
          Grand Opening Countdown
        </div>

        <!-- Heading -->
        <h1
          class="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-[var(--mat-sys-on-surface)] mb-4 max-w-3xl leading-tight">
          The Kitchen is <br /><span class="text-[var(--mat-sys-primary)]">Coming Soon</span>
        </h1>

        <!-- Subtitle -->
        <p
          class="text-base sm:text-lg text-[var(--mat-sys-on-surface-variant)] max-w-xl mx-auto mb-10 leading-relaxed">
          We are crafting an elevated culinary collection with handcrafted recipes, pairing guides,
          and kitchen stories. Doors unlock January 6, 2027 at 10:00 AM.
        </p>

        @if (!countdown().isReleased) {
          <!-- Screen reader announcement (avoids repetitive per-second vocalization) -->
          <p class="sr-only" aria-live="polite">
            The Kitchen opens on January 6, 2027 at 10:00 AM. {{ countdown().days }} days,
            {{ countdown().hours }} hours, and {{ countdown().minutes }} minutes remaining.
          </p>

          <!-- Countdown Grid (Days, Hours, Minutes, Seconds) with padded numbers -->
          <div
            class="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 max-w-2xl mx-auto w-full mb-10"
            aria-hidden="true">
            <div
              class="flex flex-col items-center justify-center p-5 sm:p-6 rounded-2xl bg-[var(--mat-sys-surface-container)] backdrop-blur-md border border-[var(--mat-sys-outline-variant)] shadow-2xl">
              <span
                class="text-3xl sm:text-5xl font-black text-[var(--mat-sys-primary)] tabular-nums font-mono">
                {{ formattedCountdown().days }}
              </span>
              <span
                class="text-xs uppercase tracking-widest text-[var(--mat-sys-on-surface-variant)] mt-1 font-semibold"
                >Days</span
              >
            </div>

            <div
              class="flex flex-col items-center justify-center p-5 sm:p-6 rounded-2xl bg-[var(--mat-sys-surface-container)] backdrop-blur-md border border-[var(--mat-sys-outline-variant)] shadow-2xl">
              <span
                class="text-3xl sm:text-5xl font-black text-[var(--mat-sys-primary)] tabular-nums font-mono">
                {{ formattedCountdown().hours }}
              </span>
              <span
                class="text-xs uppercase tracking-widest text-[var(--mat-sys-on-surface-variant)] mt-1 font-semibold"
                >Hours</span
              >
            </div>

            <div
              class="flex flex-col items-center justify-center p-5 sm:p-6 rounded-2xl bg-[var(--mat-sys-surface-container)] backdrop-blur-md border border-[var(--mat-sys-outline-variant)] shadow-2xl">
              <span
                class="text-3xl sm:text-5xl font-black text-[var(--mat-sys-primary)] tabular-nums font-mono">
                {{ formattedCountdown().minutes }}
              </span>
              <span
                class="text-xs uppercase tracking-widest text-[var(--mat-sys-on-surface-variant)] mt-1 font-semibold"
                >Minutes</span
              >
            </div>

            <div
              class="flex flex-col items-center justify-center p-5 sm:p-6 rounded-2xl bg-[var(--mat-sys-surface-container)] backdrop-blur-md border border-[var(--mat-sys-outline-variant)] shadow-2xl">
              <span
                class="text-3xl sm:text-5xl font-black text-[var(--mat-sys-primary)] tabular-nums font-mono">
                {{ formattedCountdown().seconds }}
              </span>
              <span
                class="text-xs uppercase tracking-widest text-[var(--mat-sys-on-surface-variant)] mt-1 font-semibold"
                >Seconds</span
              >
            </div>
          </div>
        } @else {
          <!-- Released State -->
          <div
            class="p-6 rounded-2xl bg-[var(--mat-sys-primary)]/15 border border-[var(--mat-sys-primary)]/40 text-[var(--mat-sys-primary)] max-w-md mx-auto mb-10">
            <h2 class="text-xl font-bold mb-2">The Kitchen Doors Are Open!</h2>
            <p class="text-[var(--mat-sys-on-surface-variant)] text-sm mb-4">
              The wait is over. Experience our full recipe library today.
            </p>
            <button
              type="button"
              (click)="reloadPage()"
              class="px-6 py-2.5 rounded-full bg-[var(--mat-sys-primary)] text-[var(--mat-sys-on-primary)] font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer">
              Enter Kitchen
            </button>
          </div>
        }

        <!-- Secondary action link -->
        <a
          routerLink="/"
          class="text-sm font-medium text-[var(--mat-sys-on-surface-variant)] hover:text-[var(--mat-sys-primary)] transition-colors underline underline-offset-4">
          Explore her stories on Delisha Marie Home &rarr;
        </a>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      flex: 1 0 auto;
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoon implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);

  private syncState: TimeSyncState = {
    initialServerTime: Date.now(),
    initialPerfTime: typeof performance !== 'undefined' ? performance.now() : 0,
    synchronized: false,
  };

  readonly authoritativeNow = signal<number>(Date.now());
  readonly countdown = computed<CountdownBreakdown>(() =>
    calculateCountdown(this.authoritativeNow()),
  );

  readonly formattedCountdown = computed(() => {
    const cd = this.countdown();
    return {
      days: String(cd.days),
      hours: String(cd.hours).padStart(2, '0'),
      minutes: String(cd.minutes).padStart(2, '0'),
      seconds: String(cd.seconds).padStart(2, '0'),
      totalMs: cd.totalMs,
      isReleased: cd.isReleased,
    };
  });

  ngOnInit(): void {
    this.title.setTitle(COMING_SOON_TITLE);

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    void syncServerTime().then((state) => {
      this.syncState = state;
      this.tick();
    });

    const intervalId = setInterval(() => {
      this.tick();
    }, 1000);

    this.destroyRef.onDestroy(() => {
      clearInterval(intervalId);
    });
  }

  tick(): void {
    const authoritativeTime = getAuthoritativeTime(this.syncState);
    this.authoritativeNow.set(authoritativeTime);

    if (this.countdown().isReleased) {
      this.reloadPage();
    }
  }

  reloadPage(): void {
    this.document.defaultView?.location.reload();
  }
}
