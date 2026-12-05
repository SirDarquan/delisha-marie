describe('Search Page', () => {
  it('should display search input and handle searching', () => {
    cy.visit('/kitchen?q=pasta');

    cy.get('h1').should('contain', 'Recipe Search');

    cy.get('input[placeholder*="craving"]').clear().type('chicken');

    cy.get('form').first().find('button[type="submit"]').click();

    cy.url().should('include', '/kitchen?q=chicken');

    cy.get('main').should('be.visible');
  });

  it('should load initial search from url params', () => {
    cy.visit('/kitchen?q=beef');

    cy.get('input[placeholder*="craving"]').should('have.value', 'beef');

    cy.get('dm-search').should('be.visible');
  });

  it('should render the sidebar at 350px width on desktop viewport', () => {
    cy.viewport(1280, 800);
    cy.visit('/kitchen?q=pasta');
    cy.get('dm-search aside').should('be.visible');
    cy.get('dm-search aside dml-sidebar').should('be.visible');
    cy.get('dm-search aside').invoke('width').should('be.closeTo', 350, 1);
  });

  it('should display empty message when query returns no live recipes (e.g. scheduled recipes excluded)', () => {
    cy.intercept('POST', '/api/search', {
      statusCode: 200,
      body: {
        items: [],
        total: 0,
      },
    }).as('scheduledSearch');

    cy.visit('/kitchen?q=waffle');
    cy.wait('@scheduledSearch');
    cy.contains('No matching recipes found. Try a different search term!').should('be.visible');
  });
});
