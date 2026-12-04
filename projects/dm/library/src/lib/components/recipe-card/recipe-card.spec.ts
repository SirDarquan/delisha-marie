import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { BaseRecipe } from '../../types/recipe';
import { RecipeCard } from './recipe-card';

describe('RecipeCard Component', () => {
  let component: RecipeCard;
  let fixture: ComponentFixture<RecipeCard>;

  const mockRecipe: BaseRecipe = {
    id: 1,
    title: 'Delicious Lemon Tart',
    slug: 'delicious-lemon-tart',
    description: 'A zesty and buttery classic lemon tart.',
    image: '/images/lemon-tart.webp',
    status: 'published',
    location: '/the-best-recipes/the-best-dessert',
    locationName: 'Desserts',
    rating: 4.8,
    reviewCount: 24,
    ingredients: [],
    instructions: [],
    prepTime: '20m',
    cookTime: '30m',
    totalTime: '50m',
    difficulty: 'Easy',
    yield: '8 servings',
    author: 'Delisha Marie',
    content: '',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeCard],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(RecipeCard);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('recipe', mockRecipe);
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should render individual-links variant correctly', () => {
    fixture.componentRef.setInput('variant', 'individual-links');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const matCard = compiled.querySelector('mat-card');
    expect(matCard).toBeTruthy();

    const locationLink = compiled.querySelector('a[href*="/the-best-recipes"]');
    expect(locationLink?.textContent?.trim()).toBe('Desserts');

    const titleLink = compiled.querySelector('mat-card-content h3');
    expect(titleLink?.textContent?.trim()).toBe('Delicious Lemon Tart');

    const desc = compiled.querySelector('p');
    expect(desc?.textContent).toContain('A zesty and buttery classic lemon tart.');

    const img = compiled.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('Delicious Lemon Tart');
  });

  it('should render card-link variant correctly', () => {
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const matCard = compiled.querySelector('mat-card');
    expect(matCard).toBeTruthy();

    const outerLink = compiled.querySelector('a');
    expect(outerLink?.getAttribute('href')).toContain('/kitchen/recipe/delicious-lemon-tart');

    const title = compiled.querySelector('h3');
    expect(title?.textContent?.trim()).toBe('Delicious Lemon Tart');
  });

  it('should render ranked-stars variant with ranking', () => {
    fixture.componentRef.setInput('variant', 'ranked-stars');
    fixture.componentRef.setInput('rank', 1);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const rankEl = compiled.querySelector('.text-\\[64px\\]');
    expect(rankEl?.textContent?.trim()).toBe('#1');

    const starsEl = compiled.querySelector('dml-stars');
    expect(starsEl).toBeTruthy();
    expect(compiled.textContent).toContain('4.8 stars');
    expect(compiled.textContent).toContain('(24 comments)');
  });

  it('should render destination-link variant correctly', () => {
    fixture.componentRef.setInput('variant', 'destination-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector('button');
    expect(button?.textContent?.trim()).toBe('Read Full Recipe');
  });

  it('should render similarity percentage badge when similarity is present', () => {
    fixture.componentRef.setInput('recipe', { ...mockRecipe, similarity: 0.95 });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('95% Match');
  });

  it('should truncate description to 140 characters and append an ellipsis when length exceeds 140', () => {
    const longDescription = 'A'.repeat(150);
    fixture.componentRef.setInput('recipe', { ...mockRecipe, description: longDescription });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const desc = compiled.querySelector('p');
    expect(desc?.textContent?.trim()).toBe(`${'A'.repeat(140)}...`);
  });

  it('should not append an ellipsis when description is exactly 140 characters', () => {
    const exact140Description = 'B'.repeat(140);
    fixture.componentRef.setInput('recipe', { ...mockRecipe, description: exact140Description });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const desc = compiled.querySelector('p');
    expect(desc?.textContent?.trim()).toBe('B'.repeat(140));
  });

  it('should not append an ellipsis when description is less than 140 characters', () => {
    const shortDescription = 'Short delicious recipe.';
    fixture.componentRef.setInput('recipe', { ...mockRecipe, description: shortDescription });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const desc = compiled.querySelector('p');
    expect(desc?.textContent?.trim()).toBe(shortDescription);
  });

  it('should handle empty or undefined description gracefully', () => {
    fixture.componentRef.setInput('recipe', { ...mockRecipe, description: '' });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const desc = compiled.querySelector('p');
    expect(desc?.textContent?.trim()).toBe('');
  });

  it('should respect custom maxDescriptionLength input', () => {
    const text = '12345678901234567890';
    fixture.componentRef.setInput('maxDescriptionLength', 10);
    fixture.componentRef.setInput('recipe', { ...mockRecipe, description: text });
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const desc = compiled.querySelector('p');
    expect(desc?.textContent?.trim()).toBe('1234567890...');
  });

  it('should respect custom recipeBasePath input', () => {
    fixture.componentRef.setInput('recipeBasePath', '/custom/recipe');
    fixture.componentRef.setInput('variant', 'card-link');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const link = compiled.querySelector('a');
    expect(link?.getAttribute('href')).toContain('/custom/recipe/delicious-lemon-tart');
  });
});
