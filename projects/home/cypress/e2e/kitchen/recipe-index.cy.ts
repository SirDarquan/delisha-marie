describe('Recipe Index Page', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/recipe-index*', {
      statusCode: 200,
      body: {
        featuredCategories: [
          {
            name: 'Appetizers',
            url: '/kitchen/recipes/appetizers',
            image: '/images/categories/appetizers.png',
          },
          {
            name: 'Desserts',
            url: '/kitchen/recipes/desserts',
            image: '/images/categories/desserts.png',
          },
        ],
        cookingMethods: [
          {
            name: 'Air Fryer',
            url: '/kitchen/methods/air-fryer',
            image: '/images/methods/air-fryer.png',
          },
        ],
        categoriesList: [
          {
            name: 'Appetizers',
            url: '/kitchen/recipes/appetizers',
            children: [{ name: 'Dips', url: '/kitchen/recipes/appetizers/dips' }],
          },
          {
            name: 'Desserts',
            url: '/kitchen/recipes/desserts',
            children: [{ name: 'Cakes', url: '/kitchen/recipes/desserts/cakes' }],
          },
        ],
        methodsList: [{ name: 'Air Fryer', url: '/kitchen/methods/air-fryer' }],
        holidays: [{ name: 'Christmas', url: '/kitchen/holidays/christmas' }],
        specialDiets: [{ name: 'Gluten Free', url: '/kitchen/special-diets/gluten-free' }],
        bestRecipes: [
          {
            name: 'The Best Appetizers',
            url: '/kitchen/the-best-recipes/the-best-appetizers',
            children: [
              {
                name: 'The Best Dips',
                url: '/kitchen/the-best-recipes/the-best-appetizers/the-best-dips',
              },
            ],
          },
          {
            name: 'The Best Desserts',
            url: '/kitchen/the-best-recipes/the-best-desserts',
          },
        ],
        ingredients: [
          {
            name: 'Apple',
            url: '/kitchen/tag/apple',
            count: 5,
            children: [{ name: 'Apple Cider', url: '/kitchen/tag/apple-cider', count: 2 }],
          },
        ],
      },
    }).as('getRecipeIndex');

    cy.visit('/kitchen/recipe-index');
    cy.wait('@getRecipeIndex');
  });

  it('should render page layout header and breadcrumbs', () => {
    cy.get('dm-colored-header').should('contain.text', 'Recipe Index');
    cy.get('dml-breadcrumbs')
      .should('contain.text', 'Kitchen')
      .and('contain.text', 'Recipe Index')
      .and('not.contain.text', 'Home');
  });

  it('should render featured categories and methods with proper imagery', () => {
    cy.get('dm-category-images').within(() => {
      cy.get('span').should('contain.text', 'Appetizers').and('contain.text', 'Desserts');
    });

    cy.get('dm-recipe-index-method-images').within(() => {
      cy.get('span').should('contain.text', 'Air Fryer');
    });
  });

  it('should render categorizations lists for categories, methods, holidays, and special diets', () => {
    cy.get('#category-list-title').should('contain.text', 'Recipes By Category');
    cy.get('dm-recipe-index-link-list')
      .eq(0)
      .within(() => {
        cy.get('a')
          .contains('Appetizers')
          .should('have.attr', 'href', '/kitchen/recipes/appetizers');
        cy.get('a')
          .contains('Dips')
          .should('have.attr', 'href', '/kitchen/recipes/appetizers/dips');
      });

    cy.get('#methods-list-title').should('contain.text', 'Recipes By Method');
    cy.get('dm-recipe-index-link-list')
      .eq(1)
      .within(() => {
        cy.get('a').contains('Air Fryer').should('have.attr', 'href', '/kitchen/methods/air-fryer');
      });

    cy.get('#holidays-title').should('contain.text', 'Recipes By Holiday');
    cy.get('dm-recipe-index-link-list')
      .eq(2)
      .within(() => {
        cy.get('a')
          .contains('Christmas')
          .should('have.attr', 'href', '/kitchen/holidays/christmas');
      });

    cy.get('#diets-title').should('contain.text', 'Special Diets');
    cy.get('dm-recipe-index-link-list')
      .eq(3)
      .within(() => {
        cy.get('a')
          .contains('Gluten Free')
          .should('have.attr', 'href', '/kitchen/special-diets/gluten-free');
      });
  });

  it('should render the "The Best Recipes" section correctly', () => {
    cy.get('#best-recipes-title').should('contain.text', 'The Best Recipes');
    cy.get('dm-recipe-index-link-list')
      .eq(4)
      .within(() => {
        cy.get('a')
          .contains('The Best Appetizers')
          .should('have.attr', 'href', '/kitchen/the-best-recipes/the-best-appetizers');
        cy.get('a')
          .contains('The Best Dips')
          .should(
            'have.attr',
            'href',
            '/kitchen/the-best-recipes/the-best-appetizers/the-best-dips',
          );
        cy.get('a')
          .contains('The Best Desserts')
          .should('have.attr', 'href', '/kitchen/the-best-recipes/the-best-desserts');
      });
  });

  it('should render ingredients index with hierarchy', () => {
    cy.get('dm-recipe-index-ingredients').within(() => {
      cy.get('a').contains('Apple').should('contain.text', '(2)');
      cy.get('a')
        .contains('Apple Cider')
        .should('contain.text', '(2)')
        .and('have.attr', 'href', '/kitchen/tag/apple-cider');
    });
  });

  it('should render all link lists and not show loading skeletons', () => {
    cy.get('dm-recipe-index-link-list').should('have.length', 5);
    cy.get('.animate-pulse').should('not.exist');
  });
});
