import { inject } from '@angular/core';
import { PartialMatchRouteSnapshot, Router, Routes } from '@angular/router';

import { dynamicPageResolver } from '../../resolvers/dynamic-page.resolver';
import { schemaRecipeResolver } from '../../resolvers/recipe-schema.resolver';
import { seoRecipeResolver } from '../../resolvers/recipe-seo.resolver';
import {
  recipeListTitleResolver,
  recipeResolver,
  recipeTitleResolver,
} from '../../resolvers/recipe.resolver';
import { schemaDynamicPageResolver, schemaResolver } from '../../resolvers/schema.resolver';
import {
  seoDynamicPageResolver,
  seoRecipeListResolver,
  seoResolver,
} from '../../resolvers/seo.resolver';

function isSearch(snapshot: PartialMatchRouteSnapshot) {
  const query = snapshot.queryParamMap.get('q');
  if (query) {
    return true;
  }
  for (const key of snapshot.queryParamMap.keys) {
    if (key.includes('ng.form') || key.endsWith('.query') || key.endsWith('.q')) {
      const val = snapshot.queryParamMap.get(key);
      if (val?.trim()) {
        try {
          const router = inject(Router);
          return router.createUrlTree(['/kitchen'], { queryParams: { q: val.trim() } });
        } catch {
          return true;
        }
      }
    }
  }
  return false;
}

export const kitchenRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./search/search').then((m) => m.SearchPage),
    title: 'Search Recipes',
    resolve: { seo: seoResolver, schema: schemaResolver },
    canMatch: [(_, __, currentSnapshot) => isSearch(currentSnapshot)],
    data: {
      description: 'Search for semantic matches across all Delisha Marie recipes.',
      keywords: ['recipe search', 'find recipe'],
      content: 'noindex,nofollow',
    },
  },
  {
    path: 'page/:page',
    loadComponent: () => import('./search/search').then((m) => m.SearchPage),
    title: 'Search Recipes',
    resolve: { seo: seoResolver, schema: schemaResolver },
    canMatch: [(_, __, currentSnapshot) => isSearch(currentSnapshot)],
    data: {
      description: 'Search for semantic matches across all Delisha Marie recipes.',
      keywords: ['recipe search', 'find recipe'],
      content: 'noindex,nofollow',
    },
  },
  {
    path: 'page/:page',
    loadComponent: () => import('./latest-recipes/latest-recipes').then((m) => m.LatestRecipesPage),
    title: 'Latest Recipes',
    resolve: { seo: seoRecipeListResolver, schema: schemaResolver },
  },
  {
    path: '',
    loadComponent: () => import('./kitchen-home/kitchen-home').then((m) => m.KitchenHome),
    title: 'Home',
    resolve: { seo: seoResolver, schema: schemaResolver },
    data: {
      description:
        'Discover authentic flavors and handcrafted recipes with Delisha Marie. Join our culinary journey for simple yet elegant dishes.',
      keywords: ['food blog', 'delisha marie', 'authentic recipes', 'home cooking', 'dallas food'],
      image: 'delisha_marie_hero_widescreen.png',
      imageType: 'image/png',
    },
  },
  {
    path: 'recipe-index',
    loadComponent: () => import('./recipe-index/recipe-index').then((m) => m.RecipeIndex),
    title: 'Recipe Index',
    resolve: { seo: seoResolver, schema: schemaResolver },
    data: {
      description:
        'Explore Delisha Marie’s recipe index for handcrafted, seasonal recipes. Simple, elegant dishes for elevated home cooking.',
      keywords: ['recipe index', 'food categories', 'delisha marie masterlist'],
      image: 'delisha_marie_profile.png',
      imageType: 'image/png',
    },
  },
  // Top-level & nested Recipe Collection Routes
  ...[
    'recipes',
    'methods',
    'holidays',
    'special-diets',
    'the-best-recipes',
    'recipes/:category',
    'recipes/:category/:subcategory',
    'methods/:category',
    'holidays/:category',
    'special-diets/:category',
    'the-best-recipes/:category',
    'the-best-recipes/:category/:subcategory',
    'tag/:category',
    'tag/:category/:subcategory',
  ].flatMap((path) => [
    {
      path,
      title: recipeListTitleResolver,
      loadComponent: () => import('./recipe-list/recipe-list').then((m) => m.RecipeList),
      resolve: { seo: seoRecipeListResolver, schema: schemaResolver },
    },
    {
      path: `${path}/page/:page`,
      title: recipeListTitleResolver,
      loadComponent: () => import('./recipe-list/recipe-list').then((m) => m.RecipeList),
      resolve: { seo: seoRecipeListResolver, schema: schemaResolver },
    },
  ]),
  {
    path: 'tag',
    title: 'Tag Not Found',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: { content: 'noindex,nofollow', itemType: 'tag', title: 'Tag Not Found' },
  },
  {
    path: 'recipe/:slug/print',
    title: recipeTitleResolver,
    loadComponent: () => import('./recipe-print/recipe-print').then((m) => m.RecipePrint),
    resolve: { recipe: recipeResolver },
    data: { content: 'noindex,nofollow', hideChrome: true },
  },
  {
    path: 'recipe/:slug',
    title: recipeTitleResolver,
    loadComponent: () => import('./recipe-detail/recipe-detail').then((m) => m.RecipeDetail),
    resolve: {
      seo: seoRecipeResolver,
      schema: schemaRecipeResolver,
    },
  },
  {
    path: 'recipe/:slug/page/:page',
    title: recipeTitleResolver,
    loadComponent: () => import('./recipe-detail/recipe-detail').then((m) => m.RecipeDetail),
    resolve: {
      seo: seoRecipeResolver,
      schema: schemaRecipeResolver,
    },
  },
  {
    path: 'recipe',
    title: 'Recipe Not Found',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: { content: 'noindex,nofollow', itemType: 'recipe', title: 'Recipe Not Found' },
  },
  {
    path: 'thank-you',
    loadComponent: () => import('./thank-you/thank-you').then((m) => m.ThankYouPage),
    title: dynamicPageResolver,
    resolve: { seo: seoDynamicPageResolver, schema: schemaDynamicPageResolver },
    data: { slug: 'thank-you', namespace: 'kitchen', content: 'noindex,nofollow' },
  },
  ...['faq', 'privacy-policy', 'about'].map((slug) => ({
    path: slug,
    loadComponent: () => import('../dynamic-page/dynamic-page').then((m) => m.DynamicPage),
    title: dynamicPageResolver,
    resolve: { seo: seoDynamicPageResolver, schema: schemaDynamicPageResolver },
    data: { slug, namespace: 'kitchen', showSidebar: true },
  })),
  {
    path: '404',
    title: 'Page Not Found',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: {
      title: 'Page Not Found',
      itemType: 'page',
      description:
        "Sorry, this page doesn't exist or has moved. Something is always cooking in Delisha Marie's Kitchen!",
      content: 'noindex,nofollow',
    },
  },
  {
    path: '**',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: { content: 'noindex,nofollow' },
  },
];

export const kitchenComingSoonRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./coming-soon/coming-soon').then((m) => m.ComingSoon),
    data: { isComingSoon: true, content: 'noindex,nofollow' },
  },
  {
    path: '**',
    loadComponent: () => import('./coming-soon/coming-soon').then((m) => m.ComingSoon),
    data: { isComingSoon: true, content: 'noindex,nofollow' },
  },
];
