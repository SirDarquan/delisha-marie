import { Location } from '@angular/common';
import { Component, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ThemeService } from '@dm/library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from './header';
import { matchSiteSection } from './site-sections';

@Component({ template: '' })
class DummyRouteComponent {}

describe('Header', () => {
  let component: Header;
  let fixture: ComponentFixture<Header>;
  let router: Router;
  let themeServiceMock: {
    isDark: WritableSignal<boolean>;
    toggle: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    themeServiceMock = {
      isDark: signal(false),
      toggle: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'about', component: DummyRouteComponent },
          { path: 'contact', component: DummyRouteComponent },
          { path: 'kitchen', component: DummyRouteComponent },
          { path: 'kitchen/recipe-index', component: DummyRouteComponent },
        ]),
        { provide: ThemeService, useValue: themeServiceMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Header);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should match kitchen section only on /kitchen routes', () => {
    expect(matchSiteSection('/')).toBeNull();
    expect(matchSiteSection('/about')).toBeNull();
    expect(matchSiteSection('/kitchen-sink')).toBeNull();
    expect(matchSiteSection('/kitchen')?.id).toBe('kitchen');
    expect(matchSiteSection('/kitchen?q=pasta')?.id).toBe('kitchen');
    expect(matchSiteSection('/kitchen/recipe-index')?.id).toBe('kitchen');
  });

  it('should render the Delisha Marie logo and root nav (Kitchen, About, Contact — without Recipes)', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const logoLinks = compiled.querySelectorAll('a.logo-container');
    expect(logoLinks).toHaveLength(1);
    expect(logoLinks[0].getAttribute('href')).toBe('/');
    expect(logoLinks[0].textContent).toContain('Delisha');
    expect(logoLinks[0].textContent).toContain('Marie');
    expect(logoLinks[0].textContent).not.toContain('Kitchen');

    const navLinks = compiled.querySelectorAll('nav a');
    expect(navLinks).toHaveLength(3);
    expect(navLinks[0].textContent).toContain('Kitchen');
    expect(navLinks[0].getAttribute('href')).toBe('/kitchen');
    expect(navLinks[0].getAttribute('data-flip-id')).toBe('section-kitchen');

    expect(navLinks[1].textContent).toContain('About');
    expect(navLinks[1].getAttribute('href')).toBe('/about');

    expect(navLinks[2].textContent).toContain('Contact');
    expect(navLinks[2].getAttribute('href')).toBe('/contact');
    expect(compiled.querySelector('nav')?.textContent).not.toContain('Recipes');
  });

  it('should morph logo to split "Delisha Marie\'s" + "Kitchen" and swap nav to Recipes on /kitchen', async () => {
    await router.navigateByUrl('/kitchen');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const logoLinks = compiled.querySelectorAll('a.logo-container');
    expect(logoLinks).toHaveLength(2);
    expect(logoLinks[0].getAttribute('href')).toBe('/');
    expect(logoLinks[0].textContent).toContain('Delisha');
    expect(logoLinks[0].textContent).toContain("Marie's");

    expect(logoLinks[1].getAttribute('href')).toBe('/kitchen');
    expect(logoLinks[1].getAttribute('data-flip-id')).toBe('section-kitchen');
    expect(logoLinks[1].textContent).toContain('Kitchen');

    const navLinks = compiled.querySelectorAll('nav a');
    expect(navLinks).toHaveLength(3);
    expect(navLinks[0].textContent).toContain('Recipes');
    expect(navLinks[0].getAttribute('href')).toBe('/kitchen/recipe-index');
    expect(navLinks[1].textContent).toContain('About');
    expect(navLinks[2].textContent).toContain('Contact');
    expect(compiled.querySelector('nav')?.textContent).not.toContain('Kitchen');

    // Leaving Kitchen restores Delisha Marie logo and Kitchen nav link
    await router.navigateByUrl('/');
    fixture.detectChanges();

    const restoredLogos = compiled.querySelectorAll('a.logo-container');
    expect(restoredLogos).toHaveLength(1);
    expect(restoredLogos[0].textContent).toContain('Marie');
    expect(restoredLogos[0].textContent).not.toContain("Marie's");

    const restoredNav = compiled.querySelectorAll('nav a');
    expect(restoredNav[0].textContent).toContain('Kitchen');
    expect(compiled.querySelector('nav')?.textContent).not.toContain('Recipes');
  });

  it('should show only current right-side links in mobile menu when opened', async () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hamburgerBtn = compiled.querySelector(
      'button[aria-label="Open navigation menu"]',
    ) as HTMLButtonElement;
    expect(hamburgerBtn).toBeTruthy();

    hamburgerBtn.click();
    fixture.detectChanges();
    let overlayLabels = Array.from(document.querySelectorAll('.mat-mdc-menu-item')).map(
      (el) => el.textContent?.trim() ?? '',
    );
    expect(overlayLabels.some((t) => t.includes('Kitchen'))).toBe(true);
    expect(overlayLabels.some((t) => t.includes('Recipes'))).toBe(false);

    await router.navigateByUrl('/kitchen');
    fixture.detectChanges();
    overlayLabels = Array.from(document.querySelectorAll('.mat-mdc-menu-item')).map(
      (el) => el.textContent?.trim() ?? '',
    );
    expect(overlayLabels.some((t) => t.includes('Recipes'))).toBe(true);
    expect(overlayLabels.some((t) => t.includes('Kitchen'))).toBe(false);
  });

  it('should run FLIP Web Animation when transitioning between root and /kitchen with visible rects', async () => {
    const mockAnimation = {
      cancel: vi.fn(),
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'finish') cb();
      }),
    };
    const animateSpy = vi.fn().mockReturnValue(mockAnimation);

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('logo-section-link')) {
        return { left: 120, top: 20, width: 90, height: 32 } as DOMRect;
      }
      return { left: 700, top: 22, width: 100, height: 36 } as DOMRect;
    });
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      value: animateSpy,
      configurable: true,
      writable: true,
    });

    await router.navigateByUrl('/kitchen');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(animateSpy).toHaveBeenCalled();

    // Navigating within the same section does not re-trigger FLIP
    animateSpy.mockClear();
    await router.navigateByUrl('/kitchen/recipe-index');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(animateSpy).not.toHaveBeenCalled();
  });

  it('should skip FLIP animation when prefers-reduced-motion is enabled', async () => {
    const animateSpy = vi.fn();
    Object.defineProperty(window, 'matchMedia', {
      value: vi.fn().mockReturnValue({ matches: true }),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      value: animateSpy,
      configurable: true,
      writable: true,
    });

    await router.navigateByUrl('/kitchen');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(animateSpy).not.toHaveBeenCalled();
  });

  it('should render theme toggle and respond to toggle changes', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const toggle = compiled.querySelector('mat-slide-toggle button');
    expect(toggle).toBeTruthy();

    toggle?.dispatchEvent(new MouseEvent('click'));
    expect(themeServiceMock.toggle).toHaveBeenCalled();
  });

  it('should reflect dark mode icon when dark mode is active', () => {
    themeServiceMock.isDark.set(true);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const icon = compiled.querySelector('mat-slide-toggle mat-icon');
    expect(icon?.textContent?.trim()).toBe('dark_mode');
  });

  it('should initialize activeSection from Location.path() before router finishes initial navigation', async () => {
    const location = TestBed.inject(Location);
    vi.spyOn(location, 'path').mockReturnValue('/kitchen/recipes');

    const directFixture = TestBed.createComponent(Header);
    directFixture.detectChanges();

    const compiled = directFixture.nativeElement as HTMLElement;
    const logoLinks = compiled.querySelectorAll('a.logo-container');
    expect(logoLinks).toHaveLength(2);
    expect(logoLinks[0].textContent).toContain("Marie's");
    expect(logoLinks[1].textContent).toContain('Kitchen');
    expect(compiled.querySelector('nav')?.textContent).toContain('Recipes');
    expect(compiled.querySelector('nav')?.textContent).not.toContain('Kitchen');
  });

  it("should render Delisha Marie's Kitchen logo and only a Return to Home link in comingSoon mode", async () => {
    await router.navigateByUrl('/kitchen');
    fixture.componentRef.setInput('comingSoon', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const logoLinks = compiled.querySelectorAll('a.logo-container');
    expect(logoLinks).toHaveLength(2);
    expect(logoLinks[0].textContent).toContain("Marie's");
    expect(logoLinks[1].textContent).toContain('Kitchen');

    expect(compiled.querySelector('dml-header-nav')).toBeFalsy();
    const returnLink = compiled.querySelector('a[href="/"]:not(.logo-container)');
    expect(returnLink?.textContent).toContain('Return to Home');
  });
});
