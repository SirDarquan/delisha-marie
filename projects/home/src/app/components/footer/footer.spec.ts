import { DOCUMENT } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Footer } from './footer';

describe('Footer', () => {
  let component: Footer;
  let fixture: ComponentFixture<Footer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Footer],
      providers: [provideRouter([])],
    }).compileComponents();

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

  it('should render links for Home, Kitchen, Recipes, About, Contact, FAQ, and Privacy Policy', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = Array.from(compiled.querySelectorAll('a'));

    const expected: [string, string][] = [
      ['Home', '/'],
      ['Kitchen', '/kitchen'],
      ['Recipes', '/kitchen/recipe-index'],
      ['About', '/about'],
      ['Contact', '/contact'],
      ['FAQ', '/kitchen/faq'],
      ['Privacy Policy', '/kitchen/privacy-policy'],
    ];

    for (const [label, href] of expected) {
      const link = links.find((a) => a.textContent?.trim() === label);
      expect(link).toBeTruthy();
      expect(link?.getAttribute('href')).toBe(href);
    }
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
