// ***********************************************************
// This support/e2e.ts file is processed and
// loaded automatically before your test files.
// ***********************************************************

// When a command from ./commands is ready to use, import with `import './commands'` syntax
import './commands';

beforeEach(() => {
  cy.intercept('HEAD', '**/config*', {
    statusCode: 200,
    headers: { 'x-app-environment': 'local' },
    body: '',
  }).as('headConfig');

  cy.intercept('GET', '**/config*', {
    statusCode: 200,
    headers: { 'x-app-environment': 'local' },
    body: {
      GoogleTagManager: { id: 'GTM-TEST' },
      environment: 'local',
    },
  }).as('getConfig');

  cy.intercept('GET', 'https://www.googletagmanager.com/gtm.js*', {
    statusCode: 200,
    headers: { 'content-type': 'application/javascript' },
    body: '',
  }).as('getGtmScript');

  cy.intercept('GET', '**/api/recipes*', {
    statusCode: 200,
    body: { items: [], total: 0 },
  });

  cy.intercept('GET', '**/api/pages/home:about*', {
    statusCode: 200,
    body: {
      id: 'mock-about-id',
      slug: 'home:about',
      title: 'About Delisha Marie',
      description: 'The story behind the recipes and culinary passion.',
      content:
        '<p>Welcome to Delisha Marie! Explore recipes and <a href="/kitchen">Visit the Kitchen</a>.</p>',
      updated_at: new Date().toISOString(),
    },
  }).as('getAboutPage');

  cy.intercept('GET', '**/api/pages/kitchen:about*', {
    statusCode: 200,
    body: {
      id: 'mock-kitchen-about-id',
      slug: 'kitchen:about',
      title: "About Delisha Marie's Kitchen",
      description: 'Inside the Delisha Marie test kitchen.',
      content: '<p>Welcome to the Delisha Marie Kitchen.</p>',
      updated_at: new Date().toISOString(),
    },
  }).as('getKitchenAboutPage');
});
