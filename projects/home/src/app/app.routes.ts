import { Routes } from '@angular/router';

import { isLive } from './pages/kitchen/coming-soon/kitchen-live.guard';
import { dynamicPageResolver } from './resolvers/dynamic-page.resolver';
import { schemaDynamicPageResolver, schemaResolver } from './resolvers/schema.resolver';
import { seoDynamicPageResolver, seoResolver } from './resolvers/seo.resolver';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
    pathMatch: 'full',
    resolve: { seo: seoResolver, schema: schemaResolver },
    data: {
      description:
        'Discover authentic flavors, culinary artistry, and refined living with Delisha Marie.',
      keywords: ['delisha marie', 'culinary', 'lifestyle', 'recipes'],
      image: '/delisha-marie.jpg',
      imageType: 'image/jpeg',
    },
  },
  {
    path: 'contact',
    title: 'Contact',
    loadComponent: () => import('./pages/contact/contact').then((m) => m.Contact),
    resolve: { seo: seoResolver, schema: schemaResolver },
    data: {
      description:
        'Have a recipe question, culinary collaboration, press inquiry, or just want to share a kitchen story? Contact Delisha Marie.',
      keywords: ['contact delisha marie', 'culinary collaborations', 'recipe questions'],
    },
  },
  {
    path: 'kitchen',
    canMatch: [(_, __, currentSnapshot) => isLive(undefined, currentSnapshot)],
    loadChildren: () => import('./pages/kitchen/kitchen.routes').then((m) => m.kitchenRoutes),
  },
  {
    path: 'kitchen',
    loadChildren: () =>
      import('./pages/kitchen/kitchen.routes').then((m) => m.kitchenComingSoonRoutes),
  },
  {
    path: '404',
    title: 'Page Not Found',
    loadComponent: () => import('./pages/kitchen/not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: {
      title: 'Page Not Found',
      itemType: 'page',
      description: "Sorry, this page doesn't exist or has moved.",
      content: 'noindex,nofollow',
    },
  },
  {
    path: ':slug',
    title: dynamicPageResolver,
    loadComponent: () => import('./pages/dynamic-page/dynamic-page').then((m) => m.DynamicPage),
    resolve: { seo: seoDynamicPageResolver, schema: schemaDynamicPageResolver },
    data: { namespace: 'home', showSidebar: false },
  },
  {
    path: '**',
    loadComponent: () => import('./pages/kitchen/not-found/not-found').then((m) => m.NotFoundPage),
    resolve: { seo: seoResolver },
    data: { content: 'noindex,nofollow' },
  },
];
