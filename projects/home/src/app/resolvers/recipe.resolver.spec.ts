import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeListService } from '../pages/kitchen/recipe-list/recipe-list.service';
import { Recipe, RecipeService } from '../services/recipe.service';
import { recipeListTitleResolver, recipeResolver, recipeTitleResolver } from './recipe.resolver';

describe('Recipe Resolvers', () => {
  let recipeListService: RecipeListService;
  let recipeService: RecipeService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RecipeListService,
          useValue: { getTitle: vi.fn().mockReturnValue('Mock Title') },
        },
        {
          provide: RecipeService,
          useValue: {
            getRecipeBySlug: vi.fn().mockResolvedValue({ title: 'Mock Recipe' } as Recipe),
            getTitle: vi.fn().mockResolvedValue('Mock Recipe'),
          },
        },
      ],
    });
    recipeListService = TestBed.inject(RecipeListService);
    recipeService = TestBed.inject(RecipeService);
  });

  describe('recipeListTitleResolver', () => {
    it('should call recipeListService.getTitle with correct parameters', () => {
      const route = {
        paramMap: {
          get: vi.fn().mockImplementation((key) => {
            if (key === 'category') return 'test-cat';
            if (key === 'subcategory') return 'test-sub';
            if (key === 'page') return '2';
            return null;
          }),
        },
        routeConfig: { path: 'recipes/:category/:subcategory' },
      } as unknown as ActivatedRouteSnapshot;

      const result = TestBed.runInInjectionContext(() => {
        return recipeListTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeListService.getTitle).toHaveBeenCalledWith({
        url: 'recipes',
        category: 'test-cat',
        subCategory: 'test-sub',
        page: '2',
      });
      expect(result).toBe('Mock Title');
    });
  });

  describe('recipeResolver', () => {
    it('should call recipeService.getRecipeBySlug', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue('test-slug') },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeService.getRecipeBySlug).toHaveBeenCalledWith('test-slug');
      expect(result).toEqual({ title: 'Mock Recipe' });
    });

    it('should pass preview token to getRecipeBySlug when present in queryParamMap', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue('test-slug') },
        queryParamMap: { get: vi.fn().mockReturnValue('tok-123') },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeService.getRecipeBySlug).toHaveBeenCalledWith('test-slug', false, 'tok-123');
      expect(result).toEqual({ title: 'Mock Recipe' });
    });

    it('should return null if no slug', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue(null) },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeResolver(route, {} as RouterStateSnapshot);
      });

      expect(result).toBeNull();
    });
  });

  describe('recipeTitleResolver', () => {
    it('should return recipe title', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue('test-slug') },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(result).toBe('Mock Recipe');
    });

    it('should pass preview token to getTitle when present in queryParamMap', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue('test-slug') },
        queryParamMap: { get: vi.fn().mockReturnValue('tok-123') },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeService.getTitle).toHaveBeenCalledWith('test-slug', 'tok-123');
      expect(result).toBe('Mock Recipe');
    });

    it('should return default title if no slug', async () => {
      const route = {
        paramMap: { get: vi.fn().mockReturnValue(null) },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(result).toBe('Recipe Not Found');
    });

    it('should return default title if recipe has no title or is null', async () => {
      vi.mocked(recipeService.getTitle).mockResolvedValueOnce(null);
      const route = {
        paramMap: { get: vi.fn().mockReturnValue('test-slug') },
      } as unknown as ActivatedRouteSnapshot;

      const result = await TestBed.runInInjectionContext(() => {
        return recipeTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(result).toBe('Recipe Not Found');
    });
  });

  describe('recipeListTitleResolver fallback', () => {
    it('should handle undefined routeConfig, category, subcategory, page parameters', () => {
      const route = {
        paramMap: {
          get: vi.fn().mockReturnValue(null),
        },
      } as unknown as ActivatedRouteSnapshot;

      TestBed.runInInjectionContext(() => {
        recipeListTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeListService.getTitle).toHaveBeenCalledWith({
        url: '',
        category: undefined,
        subCategory: undefined,
        page: undefined,
      });
    });

    it('should strip leading kitchen/ from routeConfig.path', () => {
      const route = {
        paramMap: {
          get: vi.fn().mockImplementation((key) => (key === 'category' ? 'desserts' : null)),
        },
        routeConfig: { path: 'kitchen/recipes/:category' },
      } as unknown as ActivatedRouteSnapshot;

      TestBed.runInInjectionContext(() => {
        recipeListTitleResolver(route, {} as RouterStateSnapshot);
      });

      expect(recipeListService.getTitle).toHaveBeenCalledWith({
        url: 'recipes',
        category: 'desserts',
        subCategory: undefined,
        page: undefined,
      });
    });
  });
});
