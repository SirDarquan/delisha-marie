import { createRequestMock, createMockRequest } from './test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env['SUPABASE_URL'] = 'https://example.supabase.co';
  process.env['SUPABASE_KEY'] = 'test-key';
});

const { mockFrom, mockInvoke, mockRpc, mockChannel, mockRemoveChannel, mockCheckBotId } =
  vi.hoisted(() => ({
    mockFrom: vi.fn(),
    mockInvoke: vi.fn(),
    mockRpc: vi.fn(),
    mockChannel: vi.fn(),
    mockRemoveChannel: vi.fn(),
    mockCheckBotId: vi.fn().mockResolvedValue({ isBot: false }),
  }));

vi.mock('botid/server', () => ({
  checkBotId: () => mockCheckBotId(),
}));

vi.mock('@supabase/supabase-js', () => {
  const wrapQueryChain = (chain: unknown): unknown => {
    if (!chain || typeof chain !== 'object') return chain;
    if (chain instanceof Promise) return chain;
    return new Proxy(chain as Record<string | symbol, unknown>, {
      get(target, prop) {
        if (prop === 'then') {
          return target['then']
            ? (target['then'] as (...args: unknown[]) => unknown).bind(target)
            : undefined;
        }
        if (prop in target) {
          const val = target[prop];
          if (typeof val === 'function') {
            return (...args: unknown[]) => {
              const res = val.apply(target, args);
              return wrapQueryChain(res);
            };
          }
          return val;
        }
        // Fallback for missing methods (returns a function that returns the proxied chain itself)
        return () => wrapQueryChain(target);
      },
    });
  };

  return {
    createClient: vi.fn(() => ({
      from: (table: string) => {
        const activeMockFrom =
          (globalThis as typeof globalThis & { supabaseMockFrom?: (table: string) => unknown })
            .supabaseMockFrom || mockFrom;
        return wrapQueryChain(activeMockFrom(table));
      },
      functions: {
        invoke: mockInvoke,
      },
      rpc: (...args: unknown[]) => wrapQueryChain(mockRpc(...args)),
      channel: (...args: unknown[]) => mockChannel(...args),
      removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
    })),
  };
});

import express from 'express';
import recipesRouter, { clearRecipesCache } from './recipes';
import { resetSupabaseClient } from './supabase';

describe('Recipes Router API', () => {
  const app = express();
  app.use(express.json());
  app.use('/api', (req, res, next) => {
    const parts = req.url.split('?')[0].split('/').filter(Boolean);
    if (parts[0] === 'recipes') {
      req.query['slug'] = parts.slice(1);
    }
    next();
  });
  app.use('/api', recipesRouter as unknown as import('express').RequestHandler);

  let shouldFail = false;
  let shouldReturnNullData: boolean | string = false;
  let mockIngredientsData: { id: string; name: string }[] = [];

  const mockRecipes = [
    { id: '1', title: 'Recipe 1', slug: 'r1', status: 'published', the_best: true },
    { id: '2', title: 'Recipe 2', slug: 'r2', status: 'published', the_best: false },
  ];

  beforeEach(() => {
    (globalThis as typeof globalThis & { supabaseMockFrom?: unknown }).supabaseMockFrom = mockFrom;
    vi.clearAllMocks();
    clearRecipesCache();
    shouldFail = false;
    shouldReturnNullData = false;
    mockIngredientsData = [];
    mockCheckBotId.mockResolvedValue({ isBot: false });
    mockRpc.mockImplementation((rpcName: string) => {
      if (rpcName === 'get_top_rated_recipes') {
        const activeMockFrom =
          (globalThis as typeof globalThis & { supabaseMockFrom?: (table: string) => unknown })
            .supabaseMockFrom || mockFrom;
        return activeMockFrom('recipes');
      }
      return Promise.resolve({
        data: [{ review_count: 0, rating_count: 0, average_rating: 0 }],
        error: null,
      });
    });

    mockFrom.mockImplementation((table: string) => {
      return {
        select: () => {
          const resultPromise = (() => {
            if (shouldFail) {
              return Promise.resolve({ data: null, error: new Error('Query failed') });
            }

            if (
              shouldReturnNullData === true ||
              (typeof shouldReturnNullData === 'string' && table === shouldReturnNullData)
            ) {
              return Promise.resolve({ data: null, error: null, count: 0 });
            }

            if (table === 'recipes') {
              const formattedRecipes = mockRecipes.map((r) => ({
                ...r,
                recipe_categories: [{ categories: { name: 'Dinner', url: '/recipes/dinner' } }],
                recipe_methods: [{ methods: { name: 'Baking' } }],
                recipe_holidays: [{ holidays: { name: 'Christmas' } }],
                recipe_special_diets: [{ special_diets: { name: 'Vegan' } }],
              }));
              return Promise.resolve({
                data: formattedRecipes,
                error: null,
                count: mockRecipes.length,
              });
            }

            if (table === 'ingredients') {
              return Promise.resolve({ data: mockIngredientsData, error: null });
            }

            return Promise.resolve({ data: [], error: null });
          })();

          const queryChain = {
            eq: () => queryChain,
            or: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            range: () => queryChain,
            maybeSingle: () => {
              if (table === 'ingredients') {
                return Promise.resolve({ data: mockIngredientsData[0] || null, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
            then: (onfulfilled?: (value: unknown) => unknown) => resultPromise.then(onfulfilled),
          };

          return queryChain;
        },
      };
    });
  });

  it('should fetch recipes with default pagination', async () => {
    const res = await createRequestMock(recipesRouter)().get('/api/recipes');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.total).toBe(2);
    expect(res.body.items[0].title).toBe('Recipe 1');
    expect(res.body.items[0].location).toBe('/kitchen/recipes/dinner');
    expect(res.body.items[0].locationName).toBe('Dinner');
    expect(res.body.items[0].method).toBe('Baking');
    expect(res.body.items[0].holidays).toEqual(['Christmas']);
    expect(res.body.items[0].special_diets).toEqual(['Vegan']);
  });

  it('should filter by category and subcategory for recipes method', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'recipes', category: 'dinner', subcategory: 'pasta' });
    expect(res.status).toBe(200);
  });

  it('should filter by category only for recipes method', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'recipes', category: 'dinner' });
    expect(res.status).toBe(200);
  });

  it('should filter by category and subcategory for the-best-recipes method', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'the-best-recipes', category: 'dinner', subcategory: 'pasta' });
    expect(res.status).toBe(200);
  });

  it('should filter by category only for the-best-recipes method', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'the-best-recipes', category: 'dinner' });
    expect(res.status).toBe(200);
  });

  it('should filter by rating for recipes method with no category (valid data)', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'recipes', rating: 'true' });
    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith(
      'get_top_rated_recipes',
      { min_rating: 4.5 },
      { count: 'exact' },
    );
  });

  it('should filter by rating for recipes method with no category (RPC error)', async () => {
    shouldFail = true;
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'recipes', rating: 'true' });
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Query failed');
  });

  it('should filter for the-best-recipes method with no category', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'the-best-recipes' });
    expect(res.status).toBe(200);
  });

  it('should return 500 with stringified error when handleGetRecipes throws a non-Error plain object', async () => {
    (globalThis as typeof globalThis & { supabaseMockFrom?: unknown }).supabaseMockFrom = () => ({
      select: () => ({
        eq: () => ({
          range: () => Promise.reject({ customError: 'plain_object_failure' }),
        }),
        range: () => Promise.reject({ customError: 'plain_object_failure' }),
        then: () => Promise.reject({ customError: 'plain_object_failure' }),
      }),
    });

    const res = await createRequestMock(recipesRouter)().get('/api/recipes');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe(JSON.stringify({ customError: 'plain_object_failure' }));
  });

  it('should filter by category for cooking methods', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'methods', category: 'baking' });
    expect(res.status).toBe(200);
  });

  it('should filter by category for special-diets', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'special-diets', category: 'vegan' });
    expect(res.status).toBe(200);
  });

  it('should filter by category for holidays', async () => {
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'holiday', category: 'christmas' });
    expect(res.status).toBe(200);
  });

  it('should filter by category and subcategory for tag method', async () => {
    mockIngredientsData = [{ id: 'ing-1', name: 'Apple' }];
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'tag', category: 'fruit', subcategory: 'apple' });
    expect(res.status).toBe(200);
  });

  it('should serve list from memory cache when NODE_ENV is not test', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      await createRequestMock(recipesRouter)().get('/api/recipes');
      const res2 = await createRequestMock(recipesRouter)().get('/api/recipes');
      expect(res2.status).toBe(200);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('should filter by category only for tag method including child ingredients prefix match', async () => {
    mockIngredientsData = [
      { id: 'ing-1', name: 'Apple' },
      { id: 'ing-2', name: 'Apple Juice' },
      { id: 'ing-3', name: 'Banana' },
    ];
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'tag', category: 'apple' });
    expect(res.status).toBe(200);
  });

  it('should handle null data for index route', async () => {
    shouldReturnNullData = true;
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'recipes' });
    expect(res.status).toBe(200);
  });
  it('should handle null data for adjacent recipes', async () => {
    shouldReturnNullData = true;
    const res = await createRequestMock(recipesRouter)().get('/api/recipes/r-null-adjacent');
    expect(res.status).toBe(200);
  });

  it('should return 500 when database query fails', async () => {
    shouldFail = true;
    const res = await createRequestMock(recipesRouter)().get('/api/recipes');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Query failed');
  });

  it('should filter by special-diet (singular) and holidays (plural)', async () => {
    const res1 = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'special-diet', category: 'vegan' });
    expect(res1.status).toBe(200);

    const res2 = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'holidays', category: 'christmas' });
    expect(res2.status).toBe(200);
  });

  it('should handle tag method when category ingredient is not found', async () => {
    mockIngredientsData = []; // not found
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'tag', category: 'unknown-tag' });
    expect(res.status).toBe(200);
  });

  it('should handle tag method when subcategory ingredient is not found', async () => {
    mockIngredientsData = []; // not found
    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'tag', category: 'fruit', subcategory: 'unknown-sub' });
    expect(res.status).toBe(200);
  });

  it('should handle tag method when parent ingredient is found but all ingredients fetch returns null', async () => {
    // Return parent ingredient for the first query, but then mockFrom needs to return null for the second query.
    let callCount = 0;
    mockFrom.mockImplementation((table: string) => {
      return {
        select: () => {
          const queryChain = {
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            range: () => queryChain,
            maybeSingle: () => {
              callCount++;
              if (callCount === 1) {
                return Promise.resolve({ data: { id: 'ing-1', name: 'Apple' }, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
            then: (onfulfilled?: (value: unknown) => unknown) => {
              const promise = (() => {
                if (table === 'ingredients') {
                  return Promise.resolve({ data: null, error: null });
                }
                return Promise.resolve({ data: [], error: null });
              })();
              return promise.then(onfulfilled);
            },
          };
          return queryChain;
        },
      };
    });

    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ method: 'tag', category: 'apple' });
    expect(res.status).toBe(200);
  });

  it('should handle recipes that have empty or missing relation fields and nested arrays/primitives', async () => {
    mockFrom.mockImplementation(() => {
      return {
        select: () => {
          const queryChain = {
            eq: () => queryChain,
            or: () => queryChain,
            order: () => queryChain,
            range: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              const minimalRecipe = {
                id: '3',
                title: 'Minimal Recipe',
                slug: 'minimal',
                status: 'published',
                recipe_ingredients: [{ ingredient_id: '1' }],
                method: 'Old Method',
                // nested structure to test array and primitive branches of camelCaseKeys:
                nested_data: {
                  array_field: [1, 2, { deep_key: 'val' }],
                  primitive_field: 'hello',
                },
              };
              return Promise.resolve({ data: [minimalRecipe], error: null, count: 1 }).then(
                onfulfilled,
              );
            },
          };
          return queryChain;
        },
      };
    });

    const res = await createRequestMock(recipesRouter)().get('/api/recipes');
    expect(res.status).toBe(200);
    expect(res.body.items[0].holidays).toEqual([]);
    expect(res.body.items[0].special_diets).toEqual([]);
    expect(res.body.items[0].method).toBe('Old Method');
    expect(res.body.items[0].nested_data.array_field[2].deep_key).toBe('val');
    expect(res.body.items[0].nested_data.primitive_field).toBe('hello');
  });

  it('should return 500 and handle non-Error string exceptions', async () => {
    mockFrom.mockImplementation(() => {
      throw 'String exception';
    });
    const res = await createRequestMock(recipesRouter)().get('/api/recipes');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('String exception');
  });

  it('should return 500 when database client initialization fails', async () => {
    const originalUrl = process.env['SUPABASE_URL'];
    const originalKey = process.env['SUPABASE_KEY'];
    delete process.env['SUPABASE_URL'];
    delete process.env['SUPABASE_KEY'];

    resetSupabaseClient();

    try {
      const res = await createRequestMock(recipesRouter)().get('/api/recipes');
      expect(res.status).toBe(500);
      expect(res.body.error).toContain('Supabase URL and Key are required');
    } finally {
      resetSupabaseClient();
      if (originalUrl !== undefined) process.env['SUPABASE_URL'] = originalUrl;
      if (originalKey !== undefined) process.env['SUPABASE_KEY'] = originalKey;
    }
  });

  it('should cover the false branch of method === tag check', async () => {
    mockFrom.mockImplementation(() => {
      return {
        select: () => {
          const queryChain = {
            eq: () => queryChain,
            order: () => queryChain,
            range: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({ data: [], error: null, count: 0 }).then(onfulfilled);
            },
          };
          return queryChain;
        },
      };
    });

    const res = await createRequestMock(recipesRouter)()
      .get('/api/recipes')
      .query({ category: 'apple', method: 'nonexistent' });
    expect(res.status).toBe(200);
  });

  describe('GET /api/recipes/:slug', () => {
    it('should return a recipe by slug with breadcrumbs and navigation links', async () => {
      const mockSingleDbRecipe = {
        id: '1',
        title: 'Recipe 1',
        slug: 'r1',
        status: 'published',
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [
          { categories: { id: 'c1', name: 'Dinner', url: '/recipes/dinner' } },
          { categories: { id: 'c2', name: 'Pasta', url: '/recipes/dinner/pasta' } },
        ],
        recipe_methods: [{ methods: { name: 'Baking' } }],
        recipe_holidays: [{ holidays: { name: 'Christmas' } }],
        recipe_special_diets: [{ special_diets: { name: 'Vegan' } }],
      };

      const mockCategories = [
        { name: 'Dinner', url: '/recipes/dinner' },
        { name: 'Pasta', url: '/recipes/dinner/pasta' },
      ];

      const mockPrevRecipe = {
        id: '0',
        title: 'Prev Title',
        slug: 'prev-slug',
        created_at: '2026-06-22T07:00:00Z',
      };
      const mockNextRecipe = {
        id: '2',
        title: 'Next Title',
        slug: 'next-slug',
        created_at: '2026-06-22T09:00:00Z',
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'categories') {
          return {
            select: () => Promise.resolve({ data: mockCategories, error: null }),
          };
        }
        if (table === 'recipe_categories') {
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({
                data: mockSingleDbRecipe.recipe_categories,
                error: null,
              }).then(onfulfilled);
            },
          };
          return queryChain;
        }
        let isNext = false;
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          limit: () => queryChain,
          gt: () => {
            isNext = true;
            return queryChain;
          },
          lt: () => {
            isNext = false;
            return queryChain;
          },
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({
              data: isNext ? [mockNextRecipe] : [mockPrevRecipe],
              error: null,
            }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');

      expect(res.status).toBe(200);
      expect(res.body.id).toBe('1');
      expect(res.body.title).toBe('Recipe 1');
      expect(res.body.rating).toBe(0);
      expect(res.body.comments).toEqual([]);
      expect(res.body.breadcrumbs.main).toBe(0);
      expect(res.body.breadcrumbs.items).toHaveLength(2);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Dinner', url: '/kitchen/recipes/dinner' },
        { label: 'Recipe 1', url: '/kitchen/recipe/r1' },
      ]);
      expect(res.body.breadcrumbs.items[1]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Dinner', url: '/kitchen/recipes/dinner' },
        { label: 'Pasta', url: '/kitchen/recipes/dinner/pasta' },
        { label: 'Recipe 1', url: '/kitchen/recipe/r1' },
      ]);
      expect(res.body.navigation.prev.title).toBe('Prev Title');
      expect(res.body.navigation.prev.slug).toBe('/kitchen/recipe/prev-slug');
      expect(res.body.navigation.next.title).toBe('Next Title');
      expect(res.body.navigation.next.slug).toBe('/kitchen/recipe/next-slug');
    });

    it('should return null when recipe is not found', async () => {
      mockFrom.mockImplementation(() => {
        return {
          select: () => {
            const queryChain = {
              eq: () => queryChain,
              maybeSingle: () => Promise.resolve({ data: null, error: null }),
            };
            return queryChain;
          },
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/nonexistent');
      expect(res.status).toBe(200);
      expect(res.body).toBeNull();
    });

    it('should return 500 when recipe query fails', async () => {
      mockFrom.mockImplementation(() => {
        return {
          select: () => {
            const queryChain = {
              eq: () => queryChain,
              maybeSingle: () => Promise.resolve({ data: null, error: new Error('Query error') }),
            };
            return queryChain;
          },
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Query error');
    });

    it('should handle RPC error in getRecipeStats gracefully', async () => {
      mockRpc.mockReturnValueOnce(Promise.resolve({ data: null, error: new Error('RPC Error') }));
      mockFrom.mockImplementation(() => {
        return {
          select: () => {
            const queryChain = {
              eq: () => queryChain,
              in: () => queryChain,
              order: () => queryChain,
              limit: () => queryChain,
              gt: () => queryChain,
              lt: () => queryChain,
              maybeSingle: () =>
                Promise.resolve({
                  data: { id: '1', slug: 'r1', status: 'published' },
                  error: null,
                }),
              then: (onfulfilled?: (value: unknown) => unknown) => {
                return Promise.resolve({ data: [], error: null }).then(onfulfilled);
              },
            };
            return queryChain;
          },
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
      expect(res.status).toBe(200);
      expect(res.body.rating).toBe(0);
    });

    it('should handle invalid RPC data in getRecipeStats gracefully', async () => {
      mockRpc.mockReturnValueOnce(Promise.resolve({ data: null, error: null }));
      mockFrom.mockImplementation(() => {
        return {
          select: () => {
            const queryChain = {
              eq: () => queryChain,
              in: () => queryChain,
              order: () => queryChain,
              limit: () => queryChain,
              gt: () => queryChain,
              lt: () => queryChain,
              maybeSingle: () =>
                Promise.resolve({
                  data: { id: '1', slug: 'r1', status: 'published' },
                  error: null,
                }),
              then: (onfulfilled?: (value: unknown) => unknown) => {
                return Promise.resolve({ data: [], error: null }).then(onfulfilled);
              },
            };
            return queryChain;
          },
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
      expect(res.status).toBe(200);
      expect(res.body.rating).toBe(0);
    });

    it('should handle valid RPC data in getRecipeStats with values', async () => {
      mockRpc.mockReturnValueOnce(
        Promise.resolve({
          data: [{ review_count: 10, rating_count: 5, average_rating: 4.8 }],
          error: null,
        }),
      );
      mockFrom.mockImplementation(() => {
        return {
          select: () => {
            const queryChain = {
              eq: () => queryChain,
              in: () => queryChain,
              order: () => queryChain,
              limit: () => queryChain,
              gt: () => queryChain,
              lt: () => queryChain,
              maybeSingle: () =>
                Promise.resolve({
                  data: { id: '1', slug: 'r1', status: 'published' },
                  error: null,
                }),
              then: (onfulfilled?: (value: unknown) => unknown) => {
                return Promise.resolve({ data: [], error: null }).then(onfulfilled);
              },
            };
            return queryChain;
          },
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
      expect(res.status).toBe(200);
      expect(res.body.rating).toBe(4.8);
      expect(res.body.reviewCount).toBe(10);
      expect(res.body.ratingCount).toBe(5);
    });

    it('should handle category deslugification fallback and theBest prefix checks', async () => {
      const mockSingleDbRecipe = {
        id: '2',
        title: 'Recipe 2',
        slug: 'r2',
        status: 'published',
        the_best: true,
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [
          {
            categories: {
              id: 'c3',
              name: 'The Best Steak',
              url: '/the-best-recipes/the-best-dinner/steak',
            },
          },
        ],
        recipe_methods: [],
        recipe_holidays: [],
        recipe_special_diets: [],
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'categories') {
          return {
            select: () => Promise.resolve({ data: [], error: null }),
          };
        }
        if (table === 'recipe_categories') {
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({
                data: mockSingleDbRecipe.recipe_categories,
                error: null,
              }).then(onfulfilled);
            },
          };
          return queryChain;
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [mockSingleDbRecipe], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r2');
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'The Best Recipes', url: '/kitchen/the-best-recipes' },
        { label: 'The Best Dinner', url: '/kitchen/the-best-recipes/the-best-dinner' },
        { label: 'The Best Steak', url: '/kitchen/the-best-recipes/the-best-dinner/steak' },
        { label: 'Recipe 2', url: '/kitchen/recipe/r2' },
      ]);
    });

    it('should cover getBreadcrumbs fallback branches (null categories and invalid category objects)', async () => {
      const mockSingleDbRecipe = {
        id: '4',
        title: 'Recipe 4',
        slug: 'r4',
        status: 'published',
        the_best: true,
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [
          {
            categories: null,
          },
          {
            categories: {
              id: 'c_bad',
              name: null,
              url: null,
            },
          },
        ],
        recipe_methods: [],
        recipe_holidays: [],
        recipe_special_diets: [],
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipe_categories') {
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({
                data: null,
                error: null,
              }).then(onfulfilled);
            },
          };
          return queryChain;
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r4');
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'The Best Recipes', url: '/kitchen/the-best-recipes' },
        { label: 'Recipe 4', url: '/kitchen/recipe/r4' },
      ]);
    });

    it('should fallback to first category when recipe is theBest but has no theBest categories', async () => {
      const mockSingleDbRecipe = {
        id: '5',
        title: 'Recipe 5',
        slug: 'r5',
        status: 'published',
        the_best: true,
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [
          {
            categories: {
              id: 'c4',
              name: 'Dinner',
              url: '/recipes/dinner',
            },
          },
          {
            categories: {
              id: 'c_invalid',
              name: null,
              url: '/recipes/invalid',
            },
          },
        ],
        recipe_methods: [],
        recipe_holidays: [],
        recipe_special_diets: [],
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipe_categories') {
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({
                data: mockSingleDbRecipe.recipe_categories,
                error: null,
              }).then(onfulfilled);
            },
          };
          return queryChain;
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r5');
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Dinner', url: '/kitchen/recipes/dinner' },
        { label: 'Recipe 5', url: '/kitchen/recipe/r5' },
      ]);
    });

    it('should build hierarchical breadcrumbs with extended parent categories for subcategories', async () => {
      const mockSingleDbRecipe = {
        id: '9',
        title: 'Garlic Butter Steak Bites 9',
        slug: 'garlic-butter-steak-bites-9',
        status: 'published',
        the_best: false,
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [
          {
            categories: {
              id: 'c-pasta',
              name: 'Pasta',
              url: '/recipes/dinner/pasta',
            },
          },
        ],
        recipe_methods: [],
        recipe_holidays: [],
        recipe_special_diets: [],
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipe_categories') {
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            then: (onfulfilled?: (value: unknown) => unknown) => {
              return Promise.resolve({
                data: mockSingleDbRecipe.recipe_categories,
                error: null,
              }).then(onfulfilled);
            },
          };
          return queryChain;
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/garlic-butter-steak-bites-9',
      );
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Dinner', url: '/kitchen/recipes/dinner' },
        { label: 'Pasta', url: '/kitchen/recipes/dinner/pasta' },
        {
          label: 'Garlic Butter Steak Bites 9',
          url: '/kitchen/recipe/garlic-butter-steak-bites-9',
        },
      ]);
    });

    it('should throw error on database client initialization error', async () => {
      const originalUrl = process.env['SUPABASE_URL'];
      const originalKey = process.env['SUPABASE_KEY'];
      delete process.env['SUPABASE_URL'];
      delete process.env['SUPABASE_KEY'];

      resetSupabaseClient();

      try {
        const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
        expect(res.status).toBe(500);
        expect(res.body.error).toContain('Supabase URL and Key are required');
      } finally {
        resetSupabaseClient();
        if (originalUrl !== undefined) process.env['SUPABASE_URL'] = originalUrl;
        if (originalKey !== undefined) process.env['SUPABASE_KEY'] = originalKey;
      }
    });

    it('should handle recipe with no categories and null prev/next navigation', async () => {
      const mockSingleDbRecipe = {
        id: '3',
        title: 'Recipe 3',
        slug: 'r3',
        status: 'published',
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [],
      };

      mockFrom.mockImplementation(() => {
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r3');
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Recipe 3', url: '/kitchen/recipe/r3' },
      ]);
      expect(res.body.navigation.prev).toBeNull();
      expect(res.body.navigation.next).toBeNull();
    });

    it('should return 500 when categories fetch fails', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipe_categories') {
          return {
            select: () => {
              const chain = {
                eq: () => chain,
                then: (onfulfilled?: (value: unknown) => unknown) => {
                  return Promise.resolve({ data: null, error: new Error('Cats error') }).then(
                    onfulfilled,
                  );
                },
              };
              return chain;
            },
          };
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () =>
            Promise.resolve({
              data: { id: '1', slug: 'r1', status: 'published', title: 'T' },
              error: null,
            }),
          then: (onfulfilled?: (value: unknown) => unknown) =>
            Promise.resolve({ data: [], error: null }).then(onfulfilled),
        };
        return { select: () => queryChain };
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Cats error');
    });

    it('should query categories when recipe_categories is not preloaded', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipe_categories') {
          return {
            select: () => {
              const chain = {
                eq: () => chain,
                then: (onfulfilled?: (value: unknown) => unknown) => {
                  return Promise.resolve({
                    data: [{ categories: { id: 'c1', name: 'Dinner', url: '/recipes/dinner' } }],
                    error: null,
                  }).then(onfulfilled);
                },
              };
              return chain;
            },
          };
        }
        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          maybeSingle: () =>
            Promise.resolve({
              data: { id: '1', slug: 'r1', status: 'published', title: 'T' },
              error: null,
            }),
          then: (onfulfilled?: (value: unknown) => unknown) =>
            Promise.resolve({ data: [], error: null }).then(onfulfilled),
        };
        return { select: () => queryChain };
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
      expect(res.status).toBe(200);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Dinner', url: '/kitchen/recipes/dinner' },
        { label: 'T', url: '/kitchen/recipe/r1' },
      ]);
    });

    it('should cache recipe and hit cache on subsequent call when NODE_ENV is production', async () => {
      const origEnv = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'production';
      try {
        let callCount = 0;
        mockFrom.mockImplementation((table: string) => {
          if (table === 'recipes') {
            callCount++;
          }
          const queryChain = {
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => queryChain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: 'cache-1',
                  slug: 'cache-slug',
                  status: 'published',
                  title: 'Cached Title',
                },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return { select: () => queryChain };
        });

        const res1 = await createRequestMock(recipesRouter)().get('/api/recipes/cache-slug');
        expect(res1.status).toBe(200);
        expect(res1.body.title).toBe('Cached Title');
        expect(callCount).toBe(6);

        const res2 = await createRequestMock(recipesRouter)().get('/api/recipes/cache-slug');
        expect(res2.status).toBe(200);
        expect(res2.body.title).toBe('Cached Title');
        expect(callCount).toBe(6);

        // Bypass cache with refresh=true
        const res3 = await createRequestMock(recipesRouter)().get(
          '/api/recipes/cache-slug?refresh=true',
        );
        expect(res3.status).toBe(200);
        expect(callCount).toBe(12);
      } finally {
        process.env['NODE_ENV'] = origEnv;
      }
    });

    it('should fetch scheduled recipe when valid preview token is provided and not cache it', async () => {
      mockRpc.mockResolvedValue({
        data: [{ review_count: 0, rating_count: 0, average_rating: 0 }],
        error: null,
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          let isScheduledQuery = false;
          const queryChain = {
            select: () => queryChain,
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => {
              isScheduledQuery = false;
              return queryChain;
            },
            gt: () => {
              isScheduledQuery = true;
              return queryChain;
            },
            maybeSingle: () =>
              Promise.resolve({
                data: isScheduledQuery
                  ? {
                      id: 'sched-1',
                      slug: 'sched-slug',
                      status: 'published',
                      created_at: '2099-01-01T00:00:00.000Z',
                      title: 'Scheduled Preview Title',
                      recipe_categories: [],
                    }
                  : null,
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/sched-slug?preview=tok-123',
      );
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Scheduled Preview Title');
    });

    it('should ignore preview token and clear preview_token in DB when recipe is already live in production', async () => {
      const updateEqMock = vi.fn().mockResolvedValue({ data: null, error: null });
      const updateMock = vi.fn().mockReturnValue({ eq: updateEqMock });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const queryChain = {
            select: () => queryChain,
            update: updateMock,
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => queryChain,
            gt: () => queryChain,
            lt: () => queryChain,
            limit: () => queryChain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: 'live-1',
                  slug: 'live-slug',
                  status: 'published',
                  created_at: '2025-01-01T00:00:00.000Z',
                  title: 'Live Recipe Title',
                  recipe_categories: [],
                },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/live-slug?preview=stale-tok',
      );
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Live Recipe Title');
      expect(updateMock).toHaveBeenCalledWith({ preview_token: null });
      expect(updateEqMock).toHaveBeenCalledWith('id', 'live-1');
    });

    it('should return 500 when scheduled preview query fails in fetchRecipeBySlug, fetchBreadcrumbsBySlug, or fetchStatsBySlug', async () => {
      for (const failSelect of ['full', 'breadcrumbs', 'stats']) {
        mockFrom.mockImplementation((table: string) => {
          if (table === 'recipes') {
            let currentSelect = '';
            let isScheduledQuery = false;
            const queryChain = {
              select: (s: string) => {
                currentSelect = s;
                return queryChain;
              },
              eq: () => queryChain,
              in: () => queryChain,
              order: () => queryChain,
              lte: () => {
                isScheduledQuery = false;
                return queryChain;
              },
              gt: () => {
                isScheduledQuery = true;
                return queryChain;
              },
              maybeSingle: () => {
                if (!isScheduledQuery) {
                  return Promise.resolve({ data: null, error: null });
                }
                const isTarget =
                  (failSelect === 'full' && currentSelect.includes('ingredients')) ||
                  (failSelect === 'breadcrumbs' &&
                    currentSelect.includes('the_best') &&
                    !currentSelect.includes('ingredients')) ||
                  (failSelect === 'stats' && currentSelect === 'id');
                if (isTarget) {
                  return Promise.resolve({
                    data: null,
                    error: new Error(`Scheduled ${failSelect} failed`),
                  });
                }
                return Promise.resolve({
                  data: {
                    id: 'sched-err',
                    slug: 'sched-err-slug',
                    status: 'published',
                    created_at: '2099-01-01T00:00:00.000Z',
                    title: 'Err',
                    recipe_categories: [],
                  },
                  error: null,
                });
              },
              then: (onfulfilled?: (value: unknown) => unknown) =>
                Promise.resolve({ data: [], error: null }).then(onfulfilled),
            };
            return queryChain;
          }
          return {};
        });

        const res = await createRequestMock(recipesRouter)().get(
          '/api/recipes/sched-err-slug?preview=tok-err',
        );
        expect(res.status).toBe(500);
        expect(res.body.error).toBe(`Scheduled ${failSelect} failed`);
      }
    });
  });

  describe('GET /api/recipes/favorites/list', () => {
    it('should fetch favorite recipes', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          order: () => Promise.resolve({ data: [{ title: 'Fav1', slug: 'f1' }], error: null }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/favorites/list');
      expect(res.status).toBe(200);
      expect(res.body.items[0].title).toBe('Fav1');
    });

    it('should return 500 on db error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          order: () => Promise.resolve({ data: null, error: new Error('db error') }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/favorites/list');
      expect(res.status).toBe(500);
    });

    it('should return 500 on unexpected exception in favorites', async () => {
      mockFrom.mockImplementation(() => {
        throw new Error('Favorites crash');
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/favorites/list');
      expect(res.status).toBe(500);
    });
  });

  describe('GET /api/recipes/:slug/title', () => {
    it('should fetch title', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: { title: 'T' }, error: null }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/slug1/title');
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('T');
    });

    it('should return 500 on error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('fail') }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/slug1/title');
      expect(res.status).toBe(500);
    });

    it('should return title from recipeSlugCache when warm in production', async () => {
      const origEnv = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'production';
      try {
        mockFrom.mockImplementation(() => {
          const queryChain = {
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => queryChain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: 'title-1',
                  slug: 'title-slug',
                  status: 'published',
                  title: 'Warmed Title',
                },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return { select: () => queryChain };
        });
        await createRequestMock(recipesRouter)().get('/api/recipes/title-slug');

        const res = await createRequestMock(recipesRouter)().get('/api/recipes/title-slug/title');
        expect(res.status).toBe(200);
        expect(res.body.title).toBe('Warmed Title');
      } finally {
        process.env['NODE_ENV'] = origEnv;
      }
    });

    it('should fetch title for scheduled recipe when valid preview token is provided', async () => {
      mockFrom.mockImplementation(() => {
        let isScheduled = false;
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => {
            isScheduled = false;
            return chain;
          },
          gt: () => {
            isScheduled = true;
            return chain;
          },
          maybeSingle: () =>
            Promise.resolve({
              data: isScheduled ? { title: 'Scheduled Title' } : null,
              error: null,
            }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/sched-slug/title?preview=tok-123',
      );
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Scheduled Title');
    });

    it('should return 500 when scheduled title query fails', async () => {
      mockFrom.mockImplementation(() => {
        let isScheduled = false;
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => {
            isScheduled = false;
            return chain;
          },
          gt: () => {
            isScheduled = true;
            return chain;
          },
          maybeSingle: () =>
            Promise.resolve(
              isScheduled
                ? { data: null, error: new Error('Scheduled title fail') }
                : { data: null, error: null },
            ),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/sched-slug/title?preview=tok-123',
      );
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Scheduled title fail');
    });
  });

  describe('GET /api/recipes/:slug/seo', () => {
    it('should fetch SEO metadata for recipe by slug', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () =>
            Promise.resolve({
              data: {
                title: 'Chocolate Cake',
                description: 'Yummy cake',
                keywords: ['chocolate', 'cake'],
                image: '/images/cake.jpg',
                image_width: 1200,
                image_height: 800,
                image_type: 'image/jpeg',
              },
              error: null,
            }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/chocolate-cake/seo');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        title: 'Chocolate Cake',
        description: 'Yummy cake',
        keywords: ['chocolate', 'cake'],
        image: '/images/cake.jpg',
        imageWidth: 1200,
        imageHeight: 800,
        imageType: 'image/jpeg',
      });
    });

    it('should fetch SEO metadata for scheduled recipe when preview token is provided', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          gt: () => chain,
          maybeSingle: () => {
            if (callCount === 1) {
              return Promise.resolve({ data: null, error: null });
            }
            return Promise.resolve({
              data: {
                title: 'Scheduled Stew',
                description: 'Future stew',
                keywords: ['stew'],
                image: '/stew.jpg',
                image_width: 800,
                image_height: 600,
                image_type: 'image/jpeg',
              },
              error: null,
            });
          },
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/scheduled-stew/seo?preview=sched-token-123',
      );
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        title: 'Scheduled Stew',
        description: 'Future stew',
        keywords: ['stew'],
        image: '/stew.jpg',
        imageWidth: 800,
        imageHeight: 600,
        imageType: 'image/jpeg',
      });
    });

    it('should return 500 if scheduled SEO query fails with preview token', async () => {
      let callCount = 0;
      mockFrom.mockImplementation(() => {
        callCount++;
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          gt: () => chain,
          maybeSingle: () => {
            if (callCount === 1) {
              return Promise.resolve({ data: null, error: null });
            }
            return Promise.resolve({
              data: null,
              error: new Error('Scheduled SEO query failed'),
            });
          },
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/scheduled-stew/seo?preview=sched-token-123',
      );
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Scheduled SEO query failed');
    });

    it('should return null when recipe is not found', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/unknown/seo');
      expect(res.status).toBe(200);
      expect(res.body).toBeNull();
    });

    it('should return 500 on database error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('db error') }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error/seo');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('db error');
    });

    it('should return SEO data from recipeSlugCache when warm in production and support refresh', async () => {
      const origEnv = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'production';
      try {
        mockFrom.mockImplementation(() => {
          const queryChain = {
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => queryChain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: 'seo-c-1',
                  slug: 'seo-cache-slug',
                  status: 'published',
                  title: 'SEO Warm Title',
                  description: 'SEO Desc',
                  keywords: ['k1'],
                  image: '/img.jpg',
                  image_width: 800,
                  image_height: 600,
                  image_type: 'image/jpeg',
                },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return { select: () => queryChain };
        });
        await createRequestMock(recipesRouter)().get('/api/recipes/seo-cache-slug');

        const res = await createRequestMock(recipesRouter)().get('/api/recipes/seo-cache-slug/seo');
        expect(res.status).toBe(200);
        const seoBody = res.body as unknown as Record<string, unknown>;
        expect(seoBody['title']).toBe('SEO Warm Title');
        expect(seoBody['description']).toBe('SEO Desc');
        expect(seoBody['imageWidth']).toBe(800);

        // Test refresh=true bypasses cache
        const resRefresh = await createRequestMock(recipesRouter)().get(
          '/api/recipes/seo-cache-slug/seo?refresh=true',
        );
        expect(resRefresh.status).toBe(200);
        const refreshBody = resRefresh.body as unknown as Record<string, unknown>;
        expect(refreshBody['title']).toBe('SEO Warm Title');
      } finally {
        process.env['NODE_ENV'] = origEnv;
      }
    });
  });

  describe('GET /api/recipes/:slug/schema', () => {
    it('should fetch Schema metadata for recipe by slug', async () => {
      const mockSingleDbRecipe = {
        id: 'rec-1',
        title: 'Recipe Schema Test',
        slug: 'schema-slug',
        status: 'published',
        created_at: '2026-06-22T08:00:00Z',
        recipe_categories: [],
      };

      mockRpc.mockReturnValue(
        Promise.resolve({
          data: [{ review_count: 5, rating_count: 4, average_rating: 4.8 }],
          error: null,
        }),
      );

      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            is: () => chain,
            order: () => chain,
            limit: () =>
              Promise.resolve({
                data: [
                  {
                    author: 'Delisha Fan',
                    content: 'Great recipe!',
                    rating: 5,
                    created_at: '2026-06-23T08:00:00Z',
                  },
                ],
                error: null,
              }),
          };
          return chain;
        }

        const queryChain = {
          eq: () => queryChain,
          in: () => queryChain,
          order: () => queryChain,
          lte: () => queryChain,
          maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) => {
            return Promise.resolve({ data: [], error: null }).then(onfulfilled);
          },
        };
        return {
          select: () => queryChain,
        };
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/schema-slug/schema');
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('Recipe Schema Test');
      expect(res.body.slug).toBe('schema-slug');
      expect(res.body.reviewCount).toBe(5);
      expect(res.body.ratingCount).toBe(4);
      expect(res.body.rating).toBe(4.8);
      expect(res.body.comments).toEqual([
        {
          author: 'Delisha Fan',
          content: 'Great recipe!',
          rating: 5,
          createdAt: '2026-06-23T08:00:00Z',
        },
      ]);
      expect(res.body.breadcrumbs.items[0]).toEqual([
        { label: 'Home', url: '/' },
        { label: 'Kitchen', url: '/kitchen' },
        { label: 'Recipes', url: '/kitchen/recipes' },
        { label: 'Recipe Schema Test', url: '/kitchen/recipe/schema-slug' },
      ]);
    });

    it('should return null when recipe is not found', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          is: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          then: (onfulfilled?: (value: unknown) => unknown) =>
            Promise.resolve({ data: [], error: null }).then(onfulfilled),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/unknown/schema');
      expect(res.status).toBe(200);
      expect(res.body).toBeNull();
    });

    it('should return 500 on database error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('schema db error') }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error/schema');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('schema db error');
    });

    it('should reuse cached recipe while fetching schema comments in production', async () => {
      const origEnv = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'production';
      try {
        let commentsCalled = false;
        let recipeFetchCount = 0;
        mockFrom.mockImplementation((table: string) => {
          if (table === 'comments') {
            commentsCalled = true;
            const chain = {
              select: () => chain,
              eq: () => chain,
              is: () => chain,
              order: () => chain,
              limit: () =>
                Promise.resolve({
                  data: [
                    {
                      author: 'Delisha Fan',
                      content: 'Top comment',
                      rating: 5,
                      created_at: '2026-06-23T08:00:00Z',
                    },
                  ],
                  error: null,
                }),
            };
            return chain;
          }
          if (table === 'recipes') {
            recipeFetchCount++;
          }
          const queryChain = {
            eq: () => queryChain,
            in: () => queryChain,
            order: () => queryChain,
            lte: () => queryChain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: 'schema-c-1',
                  slug: 'schema-cache-slug',
                  status: 'published',
                  title: 'Schema Warm Title',
                },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [], error: null }).then(onfulfilled),
          };
          return { select: () => queryChain };
        });

        // Warm recipe
        await createRequestMock(recipesRouter)().get('/api/recipes/schema-cache-slug');
        const initialRecipeFetches = recipeFetchCount;

        // Call schema: should reuse warm recipe cache and fetch comments in parallel
        const res1 = await createRequestMock(recipesRouter)().get(
          '/api/recipes/schema-cache-slug/schema',
        );
        expect(res1.status).toBe(200);
        expect(res1.body.title).toBe('Schema Warm Title');
        expect(commentsCalled).toBe(true);
        expect(recipeFetchCount).toBe(initialRecipeFetches);
        expect(res1.body.comments).toHaveLength(1);

        // Refresh=true bypasses recipe cache
        const resRefresh = await createRequestMock(recipesRouter)().get(
          '/api/recipes/schema-cache-slug/schema?refresh=true',
        );
        expect(resRefresh.status).toBe(200);
        expect(recipeFetchCount).toBeGreaterThan(initialRecipeFetches);
      } finally {
        process.env['NODE_ENV'] = origEnv;
      }
    });
  });

  describe('GET /api/recipes/:id/equipment', () => {
    it('should fetch equipment', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          order: () => Promise.resolve({ data: [{ title: 'Eq1' }], error: null }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/1/equipment');
      expect(res.status).toBe(200);
      expect(res.body[0].title).toBe('Eq1');
    });

    it('should return 500 on error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          order: () => Promise.resolve({ data: null, error: new Error('fail') }),
        };
        return chain;
      });
      const res = await createRequestMock(recipesRouter)().get('/api/recipes/1/equipment');
      expect(res.status).toBe(500);
    });
  });

  describe('GET /api/recipes/:slug/breadcrumbs', () => {
    it('should return breadcrumbs for recipe by slug', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            lte: () => chain,
            maybeSingle: () =>
              Promise.resolve({
                data: {
                  id: '1',
                  title: 'Title',
                  slug: 'slug1',
                  the_best: false,
                  recipe_categories: [
                    { categories: { id: 'c1', name: 'Dinner', url: '/recipes/dinner' } },
                  ],
                },
                error: null,
              }),
          };
          return chain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/slug1/breadcrumbs');
      expect(res.status).toBe(200);
      const body = res.body as unknown as { items: { label: string }[][] };
      expect(body.items).toBeDefined();
      expect(body.items[0][1].label).toBe('Kitchen');
      expect(body.items[0][3].label).toBe('Dinner');
    });

    it('should return null when recipe not found', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/missing/breadcrumbs');
      expect(res.status).toBe(200);
      expect(res.body).toBeNull();
    });

    it('should return 500 on database error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('Breadcrumb error') }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/err-slug/breadcrumbs');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Breadcrumb error');
    });
  });

  describe('GET /api/recipes/:slug/navigation', () => {
    it('should return navigation for recipe by slug', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            lte: () => chain,
            gt: () => chain,
            lt: () => chain,
            order: () => chain,
            limit: () => chain,
            maybeSingle: () =>
              Promise.resolve({
                data: { id: 'uuid-1', slug: 'nav-slug' },
                error: null,
              }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: [{ title: 'Adjacent', slug: 'adj' }], error: null }).then(
                onfulfilled,
              ),
          };
          return chain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/nav-slug/navigation');
      expect(res.status).toBe(200);
      const body = res.body as unknown as { prev: unknown; next: unknown };
      expect(body.prev).toBeDefined();
    });

    it('should return null navigation when recipe not found', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/missing/navigation');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ prev: null, next: null });
    });

    it('should return 500 on database error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('Navigation error') }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/err-slug/navigation');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Navigation error');
    });
  });

  describe('GET /api/recipes/:slug/stats', () => {
    it('should return stats for recipe by slug or id', async () => {
      mockRpc.mockReturnValue(
        Promise.resolve({
          data: [{ review_count: 12, rating_count: 10, average_rating: 4.7 }],
          error: null,
        }),
      );

      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            lte: () => chain,
            maybeSingle: () =>
              Promise.resolve({
                data: { id: 'uuid-recipe-1', slug: 'stats-slug' },
                error: null,
              }),
          };
          return chain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/stats-slug/stats');
      expect(res.status).toBe(200);
      const body = res.body as unknown as {
        reviewCount: number;
        ratingCount: number;
        rating: number;
      };
      expect(body.reviewCount).toBe(12);
      expect(body.ratingCount).toBe(10);
      expect(body.rating).toBe(4.7);
    });

    it('should return stats when direct UUID is provided', async () => {
      mockRpc.mockReturnValue(
        Promise.resolve({
          data: [{ review_count: 5, rating_count: 5, average_rating: 5 }],
          error: null,
        }),
      );

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/12345678-1234-1234-1234-123456789abc/stats',
      );
      expect(res.status).toBe(200);
      expect(res.body.reviewCount).toBe(5);
    });

    it('should return zero stats when recipe is not found by slug', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/missing/stats');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ reviewCount: 0, ratingCount: 0, rating: 0 });
    });

    it('should return 500 on database error', async () => {
      mockFrom.mockImplementation(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          lte: () => chain,
          maybeSingle: () => Promise.resolve({ data: null, error: new Error('Stats DB error') }),
        };
        return chain;
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error/stats');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Stats DB error');
    });
  });

  it('should return 500 when adjacent recipes query fails', async () => {
    const mockSingleDbRecipe = {
      id: '1',
      slug: 'r1',
      status: 'published',
      created_at: '2026-06-22',
      recipe_categories: [{ categories: { id: 'c1', name: 'Dinner', url: '/recipes/dinner' } }],
    };

    mockFrom.mockImplementation((table: string) => {
      if (table === 'categories') {
        return {
          select: () =>
            Promise.resolve({ data: [{ name: 'Dinner', url: '/recipes/dinner' }], error: null }),
        };
      }
      const queryChain = {
        eq: () => queryChain,
        in: () => queryChain,
        order: () => queryChain,
        maybeSingle: () => Promise.resolve({ data: mockSingleDbRecipe, error: null }),
        then: (onfulfilled?: (value: unknown) => unknown) => {
          return Promise.resolve({ data: null, error: new Error('Adjacent query error') }).then(
            onfulfilled,
          );
        },
      };
      return {
        select: () => queryChain,
      };
    });

    const res = await createRequestMock(recipesRouter)().get('/api/recipes/r1');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Adjacent query error');
  });

  describe('GET /api/recipes/:slug/comments/top', () => {
    it('should return top 6 comments for a valid recipe', async () => {
      const mockTopComments = Array.from({ length: 6 }, (_, i) => ({
        id: `c${i + 1}`,
        recipe_id: 'recipe-uuid-1',
        parent_id: null,
        rating: 5,
        content: `Top Comment ${i + 1}`,
        recipes: { slug: 'test-recipe' },
      }));

      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: () => queryChain,
            eq: () => queryChain,
            is: () => queryChain,
            not: () => queryChain,
            order: () => queryChain,
            limit: () => Promise.resolve({ data: mockTopComments, error: null }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: mockTopComments, error: null }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/test-recipe/comments/top',
      );
      expect(res.status).toBe(200);
      expect(res.body as unknown as unknown[]).toHaveLength(6);
      expect((res.body as unknown as { id: string }[])[0].id).toBe('c1');
      expect((res.body as unknown as { recipes?: unknown }[])[0].recipes).toBeUndefined(); // Should be stripped
    });

    it('should return top comments when recipe id is resolved from recipes table', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            lte: () => chain,
            maybeSingle: () => Promise.resolve({ data: { id: 'uuid-10' }, error: null }),
          };
          return chain;
        }
        if (table === 'comments') {
          const chain = {
            select: () => chain,
            eq: () => chain,
            is: () => chain,
            order: () => chain,
            limit: () =>
              Promise.resolve({
                data: [{ id: 'c1', author: 'A', content: 'C', rating: 5 }],
                error: null,
              }),
          };
          return chain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get(
        '/api/recipes/slug-direct/comments/top',
      );
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
    });

    it('should handle comments database error', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: () => queryChain,
            eq: () => queryChain,
            is: () => queryChain,
            not: () => queryChain,
            order: () => queryChain,
            limit: () => Promise.resolve({ data: null, error: new Error('Comments fail') }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: null, error: new Error('Comments fail') }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error/comments/top');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Comments fail');
    });

    it('should handle comments database string error', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: () => queryChain,
            eq: () => queryChain,
            is: () => queryChain,
            not: () => queryChain,
            order: () => queryChain,
            limit: () => Promise.resolve({ data: null, error: 'String fail' }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: null, error: 'String fail' }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/error/comments/top');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('String fail');
    });

    it('should return empty array if no comments found or recipe missing', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: () => queryChain,
            eq: () => queryChain,
            is: () => queryChain,
            not: () => queryChain,
            order: () => queryChain,
            limit: () => Promise.resolve({ data: null, error: null }),
            then: (onfulfilled?: (value: unknown) => unknown) =>
              Promise.resolve({ data: null, error: null }).then(onfulfilled),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/valid/comments/top');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('GET /api/recipes/:recipeId/comments', () => {
    it('should return comments with pagination and default page size', async () => {
      const mockComments = Array.from({ length: 60 }, (_, i) => ({
        id: `c${i + 1}`,
        recipe_id: '123',
        parent_id: null,
        author: `Author ${i + 1}`,
        email: `author${i + 1}@example.com`,
        content: `Comment ${i + 1}`,
        created_at: new Date(2026, 0, i + 1).toISOString(),
      }));

      const mockReplies = [
        {
          id: 'r1',
          recipe_id: '123',
          parent_id: 'c59',
          author: 'Replier 1',
          email: 'replier1@example.com',
          content: 'Reply 1',
          created_at: new Date(2026, 0, 61).toISOString(),
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockImplementation((_selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 60, error: null }),
                  }),
                };
              }
              return queryChain;
            }),
            eq: vi.fn().mockImplementation(() => queryChain),
            is: vi.fn().mockImplementation(() => queryChain),
            in: vi.fn().mockImplementation(() => queryChain),
            order: vi.fn().mockImplementation(() => queryChain),
            range: vi.fn().mockImplementation((start, end) => {
              const slice = mockComments.slice(start, end + 1);
              return Promise.resolve({ data: slice, error: null });
            }),
            then: vi.fn().mockImplementation((onfulfilled) => {
              return Promise.resolve({ data: mockReplies, error: null }).then(onfulfilled);
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(60);
      expect(res.body.comments).toHaveLength(51);
      expect(res.body.comments[0].id).toBe('c11');
      expect(res.body.comments[50].id).toBe('r1');
    });

    it('should handle errors in comments fetching', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          return {
            select: vi.fn().mockImplementation((selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: null, error: new Error('Db error') }),
                  }),
                };
              }
              return {};
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Db error');
    });

    it('should return empty comments if total is 0', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockImplementation((_selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 0, error: null }),
                  }),
                };
              }
              return queryChain;
            }),
            eq: vi.fn().mockImplementation(() => queryChain),
            is: vi.fn().mockImplementation(() => queryChain),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(0);
      expect(res.body.comments).toEqual([]);
    });

    it('should handle specific page query parameter', async () => {
      const mockComments = Array.from({ length: 60 }, (_, i) => ({
        id: `c${i + 1}`,
        recipe_id: '123',
        parent_id: null,
        author: `Author ${i + 1}`,
        email: `author${i + 1}@example.com`,
        content: `Comment ${i + 1}`,
        created_at: new Date(2026, 0, i + 1).toISOString(),
      }));

      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockImplementation((_selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 60, error: null }),
                  }),
                };
              }
              return queryChain;
            }),
            eq: vi.fn().mockImplementation(() => queryChain),
            is: vi.fn().mockImplementation(() => queryChain),
            in: vi.fn().mockImplementation(() => queryChain),
            order: vi.fn().mockImplementation(() => queryChain),
            range: vi.fn().mockImplementation((start, end) => {
              const slice = mockComments.slice(start, end + 1);
              return Promise.resolve({ data: slice, error: null });
            }),
            then: vi.fn().mockImplementation((onfulfilled) => {
              return Promise.resolve({ data: [], error: null }).then(onfulfilled);
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments?page=1');
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(60);
      expect(res.body.comments).toHaveLength(10);
      expect(res.body.comments[0].id).toBe('c1');
    });

    it('should handle non-Error string exceptions in comments fetching', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          return {
            select: vi.fn().mockImplementation(() => {
              throw 'String database crash';
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('String database crash');
    });

    it('should handle fetchError in top-level comments query', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          return {
            select: vi.fn().mockImplementation((selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 10, error: null }),
                  }),
                };
              }
              return {
                eq: () => ({
                  is: () => ({
                    order: () => ({
                      range: () =>
                        Promise.resolve({ data: null, error: new Error('Fetch comments failed') }),
                    }),
                  }),
                }),
              };
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Fetch comments failed');
    });

    it('should handle null data in top-level comments query', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          return {
            select: vi.fn().mockImplementation((selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 10, error: null }),
                  }),
                };
              }
              return {
                eq: () => ({
                  is: () => ({
                    order: () => ({
                      range: () => Promise.resolve({ data: null, error: null }),
                    }),
                  }),
                }),
              };
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(200);
      expect(res.body.comments).toEqual([]);
    });

    it('should handle replyError in replies query', async () => {
      const mockComments = [{ id: 'c1', recipe_id: '123', parent_id: null }];
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockImplementation((_selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 1, error: null }),
                  }),
                };
              }
              return queryChain;
            }),
            eq: vi.fn().mockImplementation(() => queryChain),
            is: vi.fn().mockImplementation(() => queryChain),
            in: vi.fn().mockImplementation(() => queryChain),
            order: vi.fn().mockImplementation(() => queryChain),
            range: vi
              .fn()
              .mockImplementation(() => Promise.resolve({ data: mockComments, error: null })),
            then: vi.fn().mockImplementation((onfulfilled) => {
              return Promise.resolve({ data: null, error: new Error('Replies query failed') }).then(
                onfulfilled,
              );
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Replies query failed');
    });

    it('should handle null data in replies query', async () => {
      const mockComments = [{ id: 'c1', recipe_id: '123', parent_id: null }];
      mockFrom.mockImplementation((table: string) => {
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockImplementation((_selectString, options) => {
              if (options && options.count === 'exact') {
                return {
                  eq: () => ({
                    is: () => Promise.resolve({ count: 1, error: null }),
                  }),
                };
              }
              return queryChain;
            }),
            eq: vi.fn().mockImplementation(() => queryChain),
            is: vi.fn().mockImplementation(() => queryChain),
            in: vi.fn().mockImplementation(() => queryChain),
            order: vi.fn().mockImplementation(() => queryChain),
            range: vi
              .fn()
              .mockImplementation(() => Promise.resolve({ data: mockComments, error: null })),
            then: vi.fn().mockImplementation((onfulfilled) => {
              return Promise.resolve({ data: null, error: null }).then(onfulfilled);
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/comments');
      expect(res.status).toBe(200);
      expect(res.body.comments).toHaveLength(1);
    });
  });

  describe('GET /api/recipes/:recipeId/comments/stream', () => {
    it('should establish SSE stream, write connected event, subscribe to channel, emit heartbeat, and handle close', async () => {
      vi.useFakeTimers();
      try {
        let postgresCallback:
          ((payload: { new?: Record<string, unknown> }) => Promise<void>) | null = null;
        const mockChan = {
          on: vi.fn().mockImplementation((_event, _filter, cb) => {
            postgresCallback = cb;
            return mockChan;
          }),
          subscribe: vi.fn().mockReturnThis(),
        };
        mockChannel.mockReturnValue(mockChan);
        mockRemoveChannel.mockResolvedValue(undefined);

        mockRpc.mockReturnValue(
          Promise.resolve({
            data: [{ review_count: 5, rating_count: 2, average_rating: 4.8 }],
            error: null,
          }),
        );

        let closeHandler: (() => void) | null = null;
        const writtenChunks: string[] = [];
        const headers: Record<string, string> = {};
        let isHeadersSent = false;

        const req = {
          method: 'GET',
          query: { slug: ['123', 'comments', 'stream'] },
          on: vi.fn().mockImplementation((event: string, cb: () => void) => {
            if (event === 'close') closeHandler = cb;
          }),
        } as unknown as import('@vercel/node').VercelRequest;

        const res = {
          writeHead: vi.fn().mockImplementation((_status: number, h: Record<string, string>) => {
            Object.assign(headers, h);
            isHeadersSent = true;
          }),
          write: vi.fn().mockImplementation((chunk: string) => {
            writtenChunks.push(chunk);
          }),
          setHeader: vi.fn(),
          status: vi.fn().mockReturnThis(),
          json: vi.fn(),
          end: vi.fn(),
          get headersSent() {
            return isHeadersSent;
          },
        } as unknown as import('@vercel/node').VercelResponse;

        await recipesRouter(req, res);

        expect(res.writeHead).toHaveBeenCalledWith(
          200,
          expect.objectContaining({
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
          }),
        );
        expect(writtenChunks).toContain('data: {"type":"connected"}\n\n');
        expect(mockChannel).toHaveBeenCalledWith(expect.stringContaining('recipe-123-sse-'));
        expect(mockChan.subscribe).toHaveBeenCalled();

        // Advance timer for heartbeat
        vi.advanceTimersByTime(15000);
        expect(writtenChunks).toContain(': heartbeat\n\n');

        // Trigger postgres callback with approved comment
        expect(postgresCallback).toBeTruthy();
        await postgresCallback!({
          new: { id: 'c1', recipe_id: '123', status: 'approved', content: 'hello' },
        });

        const commentChunk = writtenChunks.find((c) => c.includes('hello'));
        expect(commentChunk).toBeTruthy();
        expect(commentChunk).toContain('"reviewCount":5');

        // Trigger postgres callback with non-approved or empty comment (false branches)
        await postgresCallback!({
          new: { id: 'c2', recipe_id: '123', status: 'pending' },
        });
        await postgresCallback!({});

        // Trigger close
        expect(closeHandler).toBeTruthy();
        closeHandler!();
        expect(mockRemoveChannel).toHaveBeenCalledWith(mockChan);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should end stream and write retry when 25s serverless timeout elapses', async () => {
      vi.useFakeTimers();
      try {
        const mockChan = {
          on: vi.fn().mockReturnThis(),
          subscribe: vi.fn().mockReturnThis(),
        };
        mockChannel.mockReturnValue(mockChan);
        mockRemoveChannel.mockResolvedValue(undefined);

        const writtenChunks: string[] = [];
        const req = {
          method: 'GET',
          query: { slug: ['123', 'comments', 'stream'] },
          on: vi.fn(),
        } as unknown as import('@vercel/node').VercelRequest;

        const res = {
          writeHead: vi.fn(),
          write: vi.fn().mockImplementation((chunk: string) => {
            writtenChunks.push(chunk);
          }),
          setHeader: vi.fn(),
          status: vi.fn().mockReturnThis(),
          json: vi.fn(),
          end: vi.fn(),
          headersSent: true,
        } as unknown as import('@vercel/node').VercelResponse;

        await recipesRouter(req, res);

        vi.advanceTimersByTime(25000);
        expect(writtenChunks).toContain('retry: 1000\n\n');
        expect(res.end).toHaveBeenCalled();
        expect(mockRemoveChannel).toHaveBeenCalledWith(mockChan);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should handle error when establishing stream before headersSent', async () => {
      const resJson = vi.fn();
      const resStatus = vi.fn().mockReturnValue({ json: resJson });

      const req = {
        method: 'GET',
        query: { slug: ['123', 'comments', 'stream'] },
        on: vi.fn(),
      } as unknown as import('@vercel/node').VercelRequest;

      const res = {
        writeHead: vi.fn().mockImplementation(() => {
          throw new Error('WriteHead error');
        }),
        write: vi.fn(),
        setHeader: vi.fn(),
        status: resStatus,
        json: resJson,
        end: vi.fn(),
        headersSent: false,
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(req, res);

      expect(resStatus).toHaveBeenCalledWith(500);
      expect(resJson).toHaveBeenCalledWith({ error: 'Failed to establish stream' });
    });

    it('should call res.end() when error occurs after headersSent', async () => {
      mockChannel.mockImplementationOnce(() => {
        throw new Error('Post-header failure');
      });

      const req = {
        method: 'GET',
        query: { slug: ['123', 'comments', 'stream'] },
        on: vi.fn(),
      } as unknown as import('@vercel/node').VercelRequest;

      let isHeadersSent = false;
      const res = {
        writeHead: vi.fn().mockImplementation(() => {
          isHeadersSent = true;
        }),
        write: vi.fn(),
        setHeader: vi.fn(),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
        end: vi.fn(),
        get headersSent() {
          return isHeadersSent;
        },
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(req, res);

      expect(res.end).toHaveBeenCalled();
    });
  });

  describe('POST /api/recipes/:recipeId/comments', () => {
    it('should successfully post a comment', async () => {
      const mockComment = {
        id: 'new',
        recipe_id: '123',
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
        created_at: new Date().toISOString(),
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: mockComment, error: null }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
      });

      expect(res.status).toBe(201);
      expect(res.body.id).toBe('new');
      expect(res.body.recipe_id).toBe('123');
      expect(res.body.author).toBe('Tester');
    });

    it('should return 400 if required fields are missing', async () => {
      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Name, email, and content are required');
    });

    it('should return 403 when commenting on a draft or future scheduled recipe', async () => {
      for (const mockRecipe of [
        { id: '123', status: 'draft', created_at: '2025-01-01T00:00:00.000Z' },
        { id: '123', status: 'published', created_at: '2099-01-01T00:00:00.000Z' },
      ]) {
        mockFrom.mockImplementation((table: string) => {
          if (table === 'site_settings') {
            return {
              select: vi.fn().mockReturnThis(),
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            };
          }
          if (table === 'recipes') {
            return {
              select: vi.fn().mockReturnThis(),
              eq: vi.fn().mockReturnThis(),
              single: vi.fn().mockResolvedValue({ data: mockRecipe, error: null }),
            };
          }
          return {};
        });

        const res = await createRequestMock(recipesRouter)()
          .post('/api/recipes/123/comments')
          .send({
            author: 'Tester',
            email: 'tester@example.com',
            content: 'Awesome!',
          });

        expect(res.status).toBe(403);
        expect(res.body.error).toBe('Comments are disabled for unpublished recipes.');
      }
    });

    it('should return 400 if website contains blocked domain', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [
                { key: 'require_comment_approval', value: 'false' },
                { key: 'blocked_domains', value: 'delisha-marie' },
              ],
              error: null,
            }),
          };
        }
        return { select: vi.fn() };
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Bob',
        email: 'bob@example.com',
        content: 'Cool!',
        website: 'https://www.delisha-marie.com/blog',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Sorry, you cannot link to this website.');
    });

    it('should allow website if blocked_domains is not set', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: { id: 'allowed' }, error: null }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Bob',
        email: 'bob@example.com',
        content: 'Cool!',
        website: 'https://www.some-other-site.com',
      });

      expect(res.status).toBe(201);
    });

    it('should allow website if it does not match any blocked_domains', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [
                { key: 'require_comment_approval', value: 'false' },
                { key: 'blocked_domains', value: 'delisha-marie, bad-site.com' },
              ],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: { id: 'allowed' }, error: null }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Bob',
        email: 'bob@example.com',
        content: 'Cool!',
        website: 'https://www.some-other-site.com',
      });

      expect(res.status).toBe(201);
    });

    it('should handle insert errors', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: null, error: new Error('Insert failed') }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
      });

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Insert failed');
    });

    it('should successfully post a comment with all optional fields', async () => {
      const mockComment = {
        id: 'new-reply',
        recipe_id: '123',
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome reply!',
        rating: 5,
        website: 'https://tester.com',
        parent_id: 'c1',
        created_at: new Date().toISOString(),
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: mockComment, error: null }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome reply!',
        rating: 5,
        website: 'https://tester.com',
        parentId: 'c1',
      });

      expect(res.status).toBe(201);
      expect(res.body.id).toBe('new-reply');
      expect(res.body.rating).toBe(5);
      expect(res.body.website).toBe('https://tester.com');
      expect(res.body.parent_id).toBe('c1');
    });

    it('should silently return 201 if honeypot (alt_email) is filled', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'spam_comments') {
          return {
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'SpamBot',
        email: 'spam@bot.com',
        content: 'Buy this!',
        alt_email: 'spambot@bot.com',
      });

      expect(res.body.error).toBeUndefined();
      expect(res.status).toBe(201);
      expect(res.body.id).toMatch(/^bot-/);
      expect(res.body.author).toBe('SpamBot');
      expect(mockFrom).toHaveBeenCalledWith('spam_comments');
      expect(mockFrom).not.toHaveBeenCalledWith('comments');
    });

    it('should set status to pending if moderation is enabled in site_settings', async () => {
      const mockComment = {
        id: 'new-pending',
        recipe_id: '123',
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'true' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          const queryChain: Record<string, unknown> = {
            insert: vi.fn().mockImplementation(() => queryChain),
            select: vi.fn().mockImplementation(() => queryChain),
            single: vi.fn().mockResolvedValue({ data: mockComment, error: null }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
      });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('pending');
    });

    it('should handle non-Error string exceptions on insert', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'site_settings') {
          return {
            select: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({
              data: [{ key: 'require_comment_approval', value: 'false' }],
              error: null,
            }),
          };
        }
        if (table === 'comments') {
          return {
            insert: vi.fn().mockImplementation(() => {
              throw 'String insert crash';
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().post('/api/recipes/123/comments').send({
        author: 'Tester',
        email: 'tester@example.com',
        content: 'Awesome!',
      });

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('String insert crash');
    });

    it('should catch error when checkBotId rejects on comment POST', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockReturnValue();
      mockCheckBotId.mockRejectedValueOnce(new Error('Bot check failed'));

      const req = {
        method: 'POST',
        url: 'http://localhost/api/recipes/123/comments',
        query: { slug: ['123', 'comments'] },
        body: {
          author: 'Tester',
          email: 'tester@example.com',
          content: 'Awesome!',
        },
        headers: { host: 'localhost' },
      } as unknown as import('@vercel/node').VercelRequest;

      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(req, res);

      expect(consoleErrorSpy).toHaveBeenCalledWith(expect.any(Error));
      consoleErrorSpy.mockRestore();

      // Also exercise test-utils chain helpers (.set and .on)
      const mockReq = createMockRequest('/api/recipes');
      expect(mockReq.on('data', vi.fn())).toBe(mockReq);

      const chain = createRequestMock(recipesRouter)().post('/api/recipes/123/comments');
      expect(chain.set('x-test-header', 'test-val')).toBe(chain);
    });
  });

  describe('GET /api/recipes/:recipeId/equipment', () => {
    it('should return equipment for a recipe', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'equipment') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 'eq1', recipe_id: '123', title: 'Pan', url: 'http://pan', image: 'pan.jpg' },
              ],
              error: null,
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/equipment');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].title).toBe('Pan');
    });

    it('should return 500 when database query fails for equipment', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'equipment') {
          const queryChain: Record<string, unknown> = {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({
              data: null,
              error: new Error('Equipment error'),
            }),
          };
          return queryChain;
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/equipment');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Equipment error');
    });

    it('should handle non-Error string exceptions in equipment fetching', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'equipment') {
          return {
            select: vi.fn().mockImplementation(() => {
              throw 'Equipment string crash';
            }),
          };
        }
        return {};
      });

      const res = await createRequestMock(recipesRouter)().get('/api/recipes/123/equipment');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Equipment string crash');
    });
  });

  describe('clearRecipesCache', () => {
    it('should clear listCache and recipeSlugCache without errors', () => {
      expect(() => clearRecipesCache()).not.toThrow();
    });
  });

  describe('recipesHandler top-level error handling', () => {
    it('should handle unexpected exceptions with Error and non-Error in recipesRouter', async () => {
      const resErr = {
        setHeader: vi.fn().mockImplementation(() => {
          throw new Error('Unexpected router error');
        }),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(
        { method: 'GET', query: {} } as import('@vercel/node').VercelRequest,
        resErr,
      );
      expect(resErr.status).toHaveBeenCalledWith(500);

      const resStr = {
        setHeader: vi.fn().mockImplementation(() => {
          throw 'Unexpected router string error';
        }),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(
        { method: 'GET', query: {} } as import('@vercel/node').VercelRequest,
        resStr,
      );
      expect(resStr.status).toHaveBeenCalledWith(500);
    });

    it('should return 404 when route does not match', async () => {
      const res404 = {
        setHeader: vi.fn(),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      } as unknown as import('@vercel/node').VercelResponse;

      await recipesRouter(
        {
          method: 'PUT',
          query: { slug: ['some', 'unknown', 'route'] },
        } as unknown as import('@vercel/node').VercelRequest,
        res404,
      );
      expect(res404.status).toHaveBeenCalledWith(404);
    });
  });
});
