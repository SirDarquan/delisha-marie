describe('Kitchen Global Navigation', () => {
  beforeEach(() => {
    cy.intercept('GET', '**/rest/v1/recipes*', {
      statusCode: 200,
      body: [],
    }).as('getEmptyRecipes');

    cy.intercept('GET', '**/api/pages/kitchen:about*', {
      statusCode: 200,
      body: {
        id: '1',
        slug: 'kitchen:about',
        title: 'About',
        content: '<p>About Delisha Marie Kitchen</p>',
      },
    }).as('getKitchenAboutPage');

    cy.intercept('GET', '**/api/pages/*non-existent-route-goes-here*', {
      statusCode: 404,
      body: { error: 'Not found' },
    }).as('getMissingPage');

    cy.visit('/kitchen');
  });

  it("should render the Kitchen homepage with split Delisha Marie's Kitchen logo and contextual nav", () => {
    cy.get('dm-header').should('be.visible');
    cy.get('dml-header-logo').should('be.visible');
    cy.get('dml-header-logo a[href="/"]').should('contain.text', "Marie's");
    cy.get('dml-header-logo a[href="/kitchen"]').should('contain.text', 'Kitchen');
    cy.get('dml-header-nav')
      .contains('a', 'Recipes')
      .should('have.attr', 'href', '/kitchen/recipe-index');
    cy.get('dml-header-nav').should('not.contain.text', 'Kitchen');
    cy.get('dm-footer').should('exist');

    cy.title().should('eq', "Home | Delisha Marie's Kitchen");
  });

  it('should link to the About page from the unified header navigation menu', () => {
    cy.get('dm-header').then(($header) => {
      const desktopLink = $header.find('a:contains("About")');
      if (desktopLink.length && desktopLink.is(':visible')) {
        cy.wrap(desktopLink).should('have.attr', 'href').and('eq', '/about');
      } else {
        cy.get('button[aria-label="Open navigation menu"]').click();
        cy.get('.mat-mdc-menu-panel')
          .contains('a', 'About')
          .should('have.attr', 'href')
          .and('eq', '/about');
      }
    });
  });

  it('should navigate to the Recipes Index and confirm rendering', () => {
    cy.get('dm-header').within(() => {
      cy.get('a').contains('Recipes').click({ force: true });
    });
    cy.url().should('include', '/kitchen/recipe-index');
    cy.title().should('eq', "Recipe Index | Delisha Marie's Kitchen");
  });

  it('should link to the Contact page from the unified header navigation menu', () => {
    cy.get('dm-header').then(($header) => {
      const desktopLink = $header.find('a:contains("Contact")');
      if (desktopLink.length && desktopLink.is(':visible')) {
        cy.wrap(desktopLink).should('have.attr', 'href').and('eq', '/contact');
      } else {
        cy.get('button[aria-label="Open navigation menu"]').click();
        cy.get('.mat-mdc-menu-panel')
          .contains('a', 'Contact')
          .should('have.attr', 'href')
          .and('eq', '/contact');
      }
    });
  });

  it('should render unified footer navigation links', () => {
    cy.get('dm-footer').within(() => {
      cy.contains('a', 'Home').should('have.attr', 'href', '/');
      cy.contains('a', 'Kitchen').should('have.attr', 'href', '/kitchen');
      cy.contains('a', 'Recipes').should('have.attr', 'href', '/kitchen/recipe-index');
      cy.contains('a', 'About').should('have.attr', 'href', '/about');
      cy.contains('a', 'Contact').should('have.attr', 'href', '/contact');
      cy.contains('a', 'FAQ').should('have.attr', 'href', '/kitchen/faq');
      cy.contains('a', 'Privacy Policy').should('have.attr', 'href', '/kitchen/privacy-policy');
    });
  });

  it('should render 404 Not Found page if an unknown Kitchen URL is specified', () => {
    cy.visit('/kitchen/non-existent-route-goes-here', { failOnStatusCode: false });
    cy.title().should('eq', "Page Not Found | Delisha Marie's Kitchen");
    cy.get('dm-not-found').should('be.visible');
    cy.contains("Something is simmering, but this page isn't on the menu!").should('be.visible');
  });

  it('should render the sidebar at 350px width on 404 Not Found page on desktop viewport', () => {
    cy.viewport(1280, 800);
    cy.visit('/kitchen/non-existent-route-goes-here', { failOnStatusCode: false });
    cy.get('dm-not-found aside').should('be.visible');
    cy.get('dm-not-found aside dml-sidebar').should('be.visible');
    cy.get('dm-not-found aside').invoke('width').should('be.closeTo', 350, 1);
  });

  it('should render the sidebar at 350px width on kitchen dynamic page on desktop viewport', () => {
    cy.viewport(1280, 800);
    cy.visit('/kitchen/about');
    cy.get('dm-dynamic-page aside').should('be.visible');
    cy.get('dm-dynamic-page aside dml-sidebar').should('be.visible');
    cy.get('dm-dynamic-page aside').invoke('width').should('be.closeTo', 350, 1);
  });
});
