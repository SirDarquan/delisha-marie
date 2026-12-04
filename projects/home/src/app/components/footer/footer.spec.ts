import { DOCUMENT } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Footer } from './footer';

@Component({ template: '' })
class DummyRouteComponent {}

describe('Footer', () => {
  let component: Footer;
  let fixture: ComponentFixture<Footer>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Footer],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'kitchen', component: DummyRouteComponent },
          { path: 'about', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Footer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render copyright with current year', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const currentYear = new Date().getFullYear();
    expect(compiled.textContent).toContain(`© ${currentYear} Delisha Marie. Designed by The One.`);
  });

  it('should render Home, Kitchen, About, Contact on root routes and swap to Recipes + Kitchen footer links on /kitchen', async () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const getLinkPairs = () =>
      Array.from(compiled.querySelectorAll('a'))
        .slice(1) // skip "^ Back to the top"
        .map((a) => [a.textContent?.trim(), a.getAttribute('href')]);

    expect(getLinkPairs()).toEqual([
      ['Home', '/'],
      ['Kitchen', '/kitchen'],
      ['About', '/about'],
      ['Contact', '/contact'],
    ]);

    await router.navigateByUrl('/kitchen');
    fixture.detectChanges();

    expect(getLinkPairs()).toEqual([
      ['Home', '/'],
      ['Recipes', '/kitchen/recipe-index'],
      ['About', '/about'],
      ['Contact', '/contact'],
      ['FAQ', '/kitchen/faq'],
      ['Privacy Policy', '/kitchen/privacy-policy'],
    ]);

    await router.navigateByUrl('/about');
    fixture.detectChanges();

    expect(getLinkPairs()).toEqual([
      ['Home', '/'],
      ['Kitchen', '/kitchen'],
      ['About', '/about'],
      ['Contact', '/contact'],
    ]);
  });

  it('should scroll to top when "^ Back to the top" is clicked', () => {
    const doc = TestBed.inject(DOCUMENT);
    const scrollToSpy = vi.fn();
    const origDefaultView = doc.defaultView;
    Object.defineProperty(doc, 'defaultView', {
      value: { scrollTo: scrollToSpy },
      configurable: true,
    });

    const mockEvent = { preventDefault: vi.fn() } as unknown as Event;
    component.scrollToTop(mockEvent);

    expect(mockEvent.preventDefault).toHaveBeenCalled();
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    Object.defineProperty(doc, 'defaultView', { value: origDefaultView, configurable: true });
  });

  it('should trigger scrollToTop when clicking "^ Back to the top" link in template', () => {
    const scrollSpy = vi.spyOn(component, 'scrollToTop');
    const compiled = fixture.nativeElement as HTMLElement;
    const backToTopLink = compiled.querySelector('a');

    backToTopLink?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(scrollSpy).toHaveBeenCalled();
  });
});
