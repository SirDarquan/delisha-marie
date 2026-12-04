import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { RecipeListService } from '../pages/kitchen/recipe-list/recipe-list.service';
import { Recipe, RecipeService } from '../services/recipe.service';

export const recipeResolver: ResolveFn<Recipe | null> = (route) => {
  const slug = route.paramMap.get('slug');
  if (!slug) return null;

  const preview = route.queryParamMap?.get('preview') || undefined;
  const service = inject(RecipeService);
  return preview ? service.getRecipeBySlug(slug, false, preview) : service.getRecipeBySlug(slug);
};

export const recipeListTitleResolver: ResolveFn<string> = (route) => {
  const category = route.paramMap.get('category') || undefined;
  const subCategory = route.paramMap.get('subcategory') || undefined;
  const page = route.paramMap.get('page') || undefined;
  const cleanConfigPath = (route.routeConfig?.path || '').replace(/^kitchen\//, '');
  const url = cleanConfigPath.split('/')[0] || '';

  return inject(RecipeListService).getTitle({ url, category, subCategory, page });
};

export const recipeTitleResolver: ResolveFn<string> = (route) => {
  const slug = route.paramMap.get('slug');
  if (!slug) return 'Recipe Not Found';

  const preview = route.queryParamMap?.get('preview') || undefined;
  const service = inject(RecipeService);
  return (preview ? service.getTitle(slug, preview) : service.getTitle(slug)).then(
    (title) => title || 'Recipe Not Found',
  );
};
