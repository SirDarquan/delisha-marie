import { ClassProvider, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TemplatePageTitleStrategy, provideTitleStrategy } from './title.strategy';

describe('TemplatePageTitleStrategy', () => {
  let strategy: TemplatePageTitleStrategy;
  let titleService: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TemplatePageTitleStrategy, { provide: Title, useValue: { setTitle: vi.fn() } }],
    });
    strategy = TestBed.inject(TemplatePageTitleStrategy);
    titleService = TestBed.inject(Title);
  });

  it('should set kitchen title with suffix when url starts with /kitchen', () => {
    const mockSnapshot = { url: '/kitchen/recipe-index' } as RouterStateSnapshot;
    vi.spyOn(strategy, 'buildTitle').mockReturnValue('Recipe Index');
    strategy.updateTitle(mockSnapshot);
    expect(titleService.setTitle).toHaveBeenCalledWith("Recipe Index | Delisha Marie's Kitchen");
  });

  it('should set default kitchen title when title is undefined or empty on /kitchen', () => {
    const mockSnapshot = { url: '/kitchen' } as RouterStateSnapshot;
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle');

    buildTitleSpy.mockReturnValue(undefined);
    strategy.updateTitle(mockSnapshot);
    expect(titleService.setTitle).toHaveBeenCalledWith(
      "From my table to yours | Delisha Marie's Kitchen",
    );

    buildTitleSpy.mockReturnValue('');
    strategy.updateTitle({ url: '/kitchen?q=cake' } as RouterStateSnapshot);
    expect(titleService.setTitle).toHaveBeenCalledWith(
      "From my table to yours | Delisha Marie's Kitchen",
    );
  });

  it('should set root title with Delisha Marie suffix or bare site name when empty', () => {
    const buildTitleSpy = vi.spyOn(strategy, 'buildTitle');

    buildTitleSpy.mockReturnValue('About Delisha Marie');
    strategy.updateTitle({ url: '/about' } as RouterStateSnapshot);
    expect(titleService.setTitle).toHaveBeenCalledWith('About Delisha Marie | Delisha Marie');

    buildTitleSpy.mockReturnValue(undefined);
    strategy.updateTitle({} as RouterStateSnapshot);
    expect(titleService.setTitle).toHaveBeenCalledWith('Delisha Marie');
  });

  it('should be injectable via TitleStrategy token when provided', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: Title, useValue: { setTitle: vi.fn() } },
        { provide: TemplatePageTitleStrategy, useClass: TemplatePageTitleStrategy },
      ],
    });
    const injected = TestBed.inject(TemplatePageTitleStrategy);
    expect(injected).toBeInstanceOf(TemplatePageTitleStrategy);
  });

  it('should have a provider helper that returns the correct provider configuration', () => {
    const provider = provideTitleStrategy(TemplatePageTitleStrategy) as ClassProvider;
    expect(provider.provide).toBe(TitleStrategy);
    expect(provider.useClass).toBe(TemplatePageTitleStrategy as Type<TemplatePageTitleStrategy>);
  });
});
