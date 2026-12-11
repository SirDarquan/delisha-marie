import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

import llmsHandler, {
  formatFullRecipe,
  generateLlmsFullTxt,
  generateLlmsTxt,
  htmlToMarkdown,
  normalizeIngredients,
  normalizeInstructions,
  normalizeRootUrl,
  resolvePageUrl,
  stripPagePrefix,
} from './llms';
import { resetSupabaseClient } from './supabase';
import { createRequestMock } from './test-utils';

describe('llms endpoint', () => {
  let request: ReturnType<typeof createRequestMock>;
  const originalEnv = process.env;

  const mockRecipesData = [
    {
      id: '1',
      title: 'Classic Chocolate Cake',
      slug: 'classic-chocolate-cake',
      description: 'Rich and moist chocolate layer cake with fudge frosting.',
      content: 'Bake at 350 degrees.',
      prep_time: '20 mins',
      cook_time: '35 mins',
      total_time: '55 mins',
      yield: '8 servings',
      cuisine: 'American',
      course: 'Dessert',
      method: 'Baking',
      ingredients: [
        { amount: '2', unit: 'cups', name: 'all-purpose flour' },
        { amount: '3/4', unit: 'cup', name: 'cocoa powder' },
        '2 cups granulated sugar',
      ],
      instructions: [
        { text: 'Whisk together dry ingredients.' },
        'Add eggs and buttermilk.',
        { step: 'Bake for 35 minutes.' },
      ],
      notes: 'Cool completely before frosting.',
      updated_at: '2026-09-01T12:00:00.000Z',
      created_at: '2026-08-01T12:00:00.000Z',
    },
    {
      id: '2',
      title: 'Simple Pancake Stack',
      slug: 'simple-pancakes',
      description: null,
      ingredients: '1 cup flour\n1 cup milk\n1 egg',
      instructions: 'Whisk batter\nCook on griddle',
      created_at: '2026-08-02T12:00:00.000Z',
    },
  ];

  const mockPagesData = [
    {
      title: 'About Delisha Marie',
      slug: 'home:about',
      description: '<p>Learn about our <strong>passion</strong> for cooking and baking.</p>',
      content:
        '<p>Delisha Marie was created out of a lifelong love for comforting food.</p><p>Visit our <a href="https://example.com/story">story</a>.</p>',
    },
    {
      title: 'FAQ',
      slug: 'kitchen:faq',
      description: 'Common questions and measurement conversion guides.',
      content:
        '<div class="prose"><p>Here are the most frequently asked baking questions.</p><ul><li>Always use room temperature eggs</li></ul></div>',
    },
    {
      title: 'Baking Guide',
      slug: 'baking-guide',
      description: 'Essential techniques for everyday bakers.',
      content: 'Always weigh your flour for consistent results.',
    },
    {
      title: 'Culinary Story',
      slug: 'home:story',
      description: 'Personal story.',
      content: 'Home story content.',
    },
    {
      title: 'Kitchen Tips',
      slug: 'kitchen:tips',
      description: null,
      content: 'Kitchen tips content.',
    },
    {
      title: 'About the Kitchen',
      slug: 'kitchen:about',
      description: 'Inside the test kitchen.',
      content: 'How recipes are tested.',
    },
    {
      title: 'Privacy Policy',
      slug: 'kitchen:privacy-policy',
      description: 'Privacy guidelines',
      content: 'We respect your privacy.',
    },
    {
      title: 'Blank Page',
      slug: 'blank-page',
      description: null,
      content: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env['SUPABASE_URL'] = 'https://example.supabase.co';
    process.env['SUPABASE_KEY'] = 'test-key';
    delete process.env['VERCEL_ENV'];
    delete process.env['VERCEL_URL'];
    delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];
    resetSupabaseClient();

    request = createRequestMock(llmsHandler);

    mockFrom.mockImplementation((table: string) => {
      if (table === 'recipes') {
        const chain: Record<string, unknown> = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          lte: vi.fn(() => chain),
          order: vi.fn(() => Promise.resolve({ data: mockRecipesData, error: null })),
          then: (resolve: (val: unknown) => void) =>
            resolve({ data: mockRecipesData, count: 1, error: null }),
        };
        return chain;
      }
      if (table === 'recipe_holidays' || table === 'recipe_special_diets') {
        const chain: Record<string, unknown> = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          lte: vi.fn(() => chain),
          then: (resolve: (val: unknown) => void) => resolve({ count: 1, error: null }),
        };
        return chain;
      }
      if (table === 'pages') {
        const chain: Record<string, unknown> = {
          select: vi.fn(() => chain),
          order: vi.fn(() => Promise.resolve({ data: mockPagesData, error: null })),
        };
        return chain;
      }
      return {
        select: vi.fn(() => ({
          order: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      };
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    resetSupabaseClient();
  });

  describe('Home section (/llms.txt and /llms-full.txt)', () => {
    it('should return Home-only llms.txt markdown and never query recipes', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';
      const res = await request().get('/llms.txt');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/markdown');
      expect(res.headers['cache-control']).toContain('public, max-age=3600');
      expect(res.text).toContain('# Delisha Marie\n');
      expect(res.text).toContain('## Main Pages');
      expect(res.text).toContain('- [Home](https://delishamarie.com/): Welcome hub');
      expect(res.text).toContain('- [About Delisha Marie](https://delishamarie.com/about)');
      expect(res.text).toContain('- [Contact](https://delishamarie.com/contact)');
      expect(res.text).toContain('- [Culinary Story](https://delishamarie.com/story)');
      expect(res.text).toContain('- [Full LLM Context](https://delishamarie.com/llms-full.txt)');

      expect(res.text).not.toContain('/kitchen');
      expect(res.text).not.toContain('Classic Chocolate Cake');
      expect(res.text).not.toContain('Baking Guide');
      expect(res.text).not.toContain('thank-you');
      expect(mockFrom).toHaveBeenCalledWith('pages');
      expect(mockFrom).not.toHaveBeenCalledWith('recipes');
    });

    it('should return Home-only llms-full.txt with About, Contact, and extra home pages', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';
      const res = await request().get('/llms-full.txt');

      expect(res.status).toBe(200);
      expect(res.text).toContain('# Delisha Marie - Full Context');
      expect(res.text).toContain('### About Delisha Marie');
      expect(res.text).toContain(
        'Delisha Marie was created out of a lifelong love for comforting food.\n\nVisit our [story](https://example.com/story).',
      );
      expect(res.text).toContain('### Contact');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/contact');
      expect(res.text).toContain('### Culinary Story');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/story');
      expect(res.text).not.toContain('/kitchen');
      expect(res.text).not.toContain('Classic Chocolate Cake');
      expect(res.text).not.toContain('FAQ & Kitchen Tips');
    });

    it('should handle empty Home pages gracefully', async () => {
      mockFrom.mockImplementation(() => ({
        select: vi.fn(() => ({
          order: vi.fn(() => Promise.resolve({ data: null, error: null })),
        })),
      }));

      const res = await request().get('/llms.txt');
      expect(res.status).toBe(200);
      expect(res.text).toContain('# Delisha Marie');
      expect(res.text).toContain('- [Home](http://localhost:4200/)');
    });
  });

  describe('Kitchen section (/kitchen/llms.txt and /kitchen/llms-full.txt)', () => {
    it('should return Kitchen-only llms.txt via /api/llms?path=/kitchen/llms.txt', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';
      const res = await request().get('/api/llms?path=/kitchen/llms.txt');

      expect(res.status).toBe(200);
      expect(res.text).toContain("# Delisha Marie's Kitchen");
      expect(res.text).toContain('- [Kitchen Home](https://delishamarie.com/kitchen)');
      expect(res.text).toContain(
        '- [Recipe Directory](https://delishamarie.com/kitchen/recipe-index)',
      );
      expect(res.text).toContain('- [FAQ](https://delishamarie.com/kitchen/faq)');
      expect(res.text).toContain(
        '- [Privacy Policy](https://delishamarie.com/kitchen/privacy-policy)',
      );
      expect(res.text).toContain('- [About the Kitchen](https://delishamarie.com/kitchen/about)');
      expect(res.text).toContain('- [Baking Guide](https://delishamarie.com/kitchen/baking-guide)');
      expect(res.text).toContain('- [Kitchen Tips](https://delishamarie.com/kitchen/tips)');
      expect(res.text).toContain('## Published Recipes');
      expect(res.text).toContain(
        '- [Classic Chocolate Cake](https://delishamarie.com/kitchen/recipe/classic-chocolate-cake): Rich and moist chocolate layer cake with fudge frosting.',
      );
      expect(res.text).toContain(
        '- [Simple Pancake Stack](https://delishamarie.com/kitchen/recipe/simple-pancakes): Delicious recipe by Delisha Marie.',
      );
      expect(res.text).toContain(
        '- [Full LLM Context](https://delishamarie.com/kitchen/llms-full.txt)',
      );
      expect(res.text).not.toContain('/kitchen/kitchen/');
      expect(res.text).not.toContain('Culinary Story');
      expect(res.text).not.toContain('(https://delishamarie.com/about)');
      expect(res.text).not.toContain('(https://delishamarie.com/contact)');
      expect(res.text).not.toContain('/search');
      expect(res.text).not.toContain('thank-you');
    });

    it('should return complete /kitchen/llms-full.txt with recipes and Kitchen pages in correct order', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';
      const res = await request().get('/kitchen/llms-full.txt');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/markdown');
      expect(res.text).toContain("# Delisha Marie's Kitchen - Full Context");

      const recipesIndex = res.text.indexOf('## Recipes');
      const infoIndex = res.text.indexOf('## Information Pages');
      expect(recipesIndex).toBeGreaterThan(-1);
      expect(infoIndex).toBeGreaterThan(-1);
      expect(recipesIndex).toBeLessThan(infoIndex);

      expect(res.text).toContain('### Classic Chocolate Cake');
      expect(res.text).toContain(
        '- **URL**: https://delishamarie.com/kitchen/recipe/classic-chocolate-cake',
      );
      expect(res.text).toContain('- **Prep Time**: 20 mins');
      expect(res.text).toContain('- **Cook Time**: 35 mins');
      expect(res.text).toContain('- **Servings**: 8 servings');
      expect(res.text).toContain('- **Cuisine**: American');
      expect(res.text).toContain('- **Course**: Dessert');
      expect(res.text).toContain('- **Method**: Baking');
      expect(res.text).toContain('#### Ingredients');
      expect(res.text).toContain('- 2 cups all-purpose flour');
      expect(res.text).toContain('#### Instructions');
      expect(res.text).toContain('1. Whisk together dry ingredients.');
      expect(res.text).toContain('#### Notes\nCool completely before frosting.');

      expect(res.text).toContain('### FAQ & Kitchen Tips');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/kitchen/faq');
      expect(res.text).toContain(
        'Here are the most frequently asked baking questions.\n\n- Always use room temperature eggs',
      );
      expect(res.text).toContain('### Privacy Policy');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/kitchen/privacy-policy');
      expect(res.text).toContain('### About the Kitchen');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/kitchen/about');
      expect(res.text).toContain('### Baking Guide');
      expect(res.text).toContain('- **URL**: https://delishamarie.com/kitchen/baking-guide');
      expect(res.text).toContain('Always weigh your flour for consistent results.');
      expect(res.text).not.toContain('Culinary Story');
      expect(res.text).not.toContain('<p>');
      expect(res.text).not.toContain('<a href');
    });

    it('should handle empty recipes and null counts in Kitchen section', async () => {
      mockFrom.mockImplementation(() => {
        const chain: Record<string, unknown> = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          lte: vi.fn(() => chain),
          order: vi.fn(() => Promise.resolve({ data: null, error: null })),
          then: (resolve: (val: unknown) => void) =>
            resolve({ data: null, count: null, error: null }),
        };
        return chain;
      });

      const res = await request().get('/kitchen/llms.txt');
      expect(res.status).toBe(200);
      expect(res.text).toContain("# Delisha Marie's Kitchen");
      expect(res.text).not.toContain('## Recipe Categories & Methods');
      expect(res.text).not.toContain('## Published Recipes');
    });
  });

  describe('Query overrides and unknown prefixes', () => {
    it('should return 404 for unregistered section prefixes', async () => {
      const res = await request().get('/unknown/llms.txt');
      expect(res.status).toBe(404);
    });

    it('should trigger full mode when ?full=true or ?full=1 is in query', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'delishamarie.com';
      const resTrue = await request().get('/api/llms?full=true');
      expect(resTrue.status).toBe(200);
      expect(resTrue.text).toContain('# Delisha Marie - Full Context');

      const resOne = await request().get('/api/llms?full=1');
      expect(resOne.status).toBe(200);
      expect(resOne.text).toContain('# Delisha Marie - Full Context');
    });

    it('should handle Kitchen recipes query with null category counts', async () => {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'recipes') {
          const chain: Record<string, unknown> = {
            select: vi.fn(() => chain),
            eq: vi.fn(() => chain),
            lte: vi.fn(() => chain),
            order: vi.fn(() => Promise.resolve({ data: mockRecipesData, error: null })),
            then: (resolve: (val: unknown) => void) =>
              resolve({ data: mockRecipesData, count: null, error: null }),
          };
          return chain;
        }
        if (table === 'recipe_holidays' || table === 'recipe_special_diets') {
          const chain: Record<string, unknown> = {
            select: vi.fn(() => chain),
            eq: vi.fn(() => chain),
            lte: vi.fn(() => chain),
            then: (resolve: (val: unknown) => void) => resolve({ count: null, error: null }),
          };
          return chain;
        }
        return {
          select: vi.fn(() => ({
            order: vi.fn(() => Promise.resolve({ data: [], error: null })),
          })),
        };
      });

      const res = await request().get('/kitchen/llms.txt');
      expect(res.status).toBe(200);
      expect(res.text).toContain('## Published Recipes');
      expect(res.text).not.toContain('Holiday Recipes');
    });
  });

  describe('Error handling', () => {
    it('should return 500 when Supabase query throws an error', async () => {
      mockFrom.mockImplementation(() => {
        throw new Error('Database connection failed');
      });

      const res = await request().get('/llms.txt');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Failed to generate LLM context');
      expect(res.body.details).toBe('Database connection failed');
    });

    it('should return 500 when Supabase query throws a non-Error exception', async () => {
      mockFrom.mockImplementation(() => {
        throw 'String database failure';
      });

      const res = await request().get('/llms.txt');
      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Failed to generate LLM context');
      expect(res.body.details).toBe('String database failure');
    });
  });

  describe('Helper Functions & Edge Cases', () => {
    it('normalizeIngredients should handle various input types', () => {
      expect(normalizeIngredients(null)).toEqual([]);
      expect(normalizeIngredients(undefined)).toEqual([]);
      expect(normalizeIngredients('   ')).toEqual([]);
      expect(normalizeIngredients('salt\npepper\n')).toEqual(['salt', 'pepper']);

      const mixedArray = [
        '1 tsp salt',
        { amount: '1', unit: 'tbsp', name: 'butter' },
        { text: 'fresh rosemary' },
        { unknown: 123 },
        null,
        123,
      ];
      expect(normalizeIngredients(mixedArray)).toEqual([
        '1 tsp salt',
        '1 tbsp butter',
        'fresh rosemary',
      ]);
    });

    it('normalizeInstructions should handle various input types', () => {
      expect(normalizeInstructions(null)).toEqual([]);
      expect(normalizeInstructions(undefined)).toEqual([]);
      expect(normalizeInstructions('   ')).toEqual([]);
      expect(normalizeInstructions('step 1\nstep 2\n')).toEqual(['step 1', 'step 2']);

      const mixedArray = [
        'Preheat oven',
        { text: 'Mix ingredients' },
        { instruction: 'Pour into pan' },
        { step: 'Bake for 20 mins' },
        { unknown: 123 },
        null,
      ];
      expect(normalizeInstructions(mixedArray)).toEqual([
        'Preheat oven',
        'Mix ingredients',
        'Pour into pan',
        'Bake for 20 mins',
      ]);
    });

    it('generateLlmsFullTxt should provide defaults per section when pages are missing', () => {
      const homeFull = generateLlmsFullTxt(
        'https://example.com',
        [],
        [{ title: 'Custom Home', slug: 'home:custom', description: 'Desc', content: 'Body' }],
      );
      expect(homeFull).toContain(
        'Delisha Marie is a modern culinary destination offering tested, approachable recipes for home cooks and bakers everywhere.',
      );
      expect(homeFull).toContain('### Custom Home');
      expect(homeFull).toContain('- **URL**: https://example.com/custom');
      expect(homeFull).toContain('- **Description**: Desc');
      expect(homeFull).toContain('Body');
      expect(homeFull).not.toContain('FAQ & Kitchen Tips');

      const kitchenFull = generateLlmsFullTxt(
        'https://example.com/kitchen',
        [],
        [{ title: 'Custom Kitchen', slug: 'custom', description: 'KDesc', content: 'KBody' }],
      );
      expect(kitchenFull).toContain(
        'Kitchen FAQs covering baking conversions, ingredient substitutions, and cooking temperature guides.',
      );
      expect(kitchenFull).toContain('### Custom Kitchen');
      expect(kitchenFull).toContain('- **URL**: https://example.com/kitchen/custom');
    });

    it('generateLlmsTxt and formatFullRecipe should format Kitchen content properly', () => {
      const txt = generateLlmsTxt(
        'https://example.com/kitchen',
        mockRecipesData as never,
        mockPagesData as never,
        { hasHolidays: true, hasSpecialDiets: true, hasTheBest: true },
      );
      expect(txt).toContain("# Delisha Marie's Kitchen");
      expect(txt).toContain('Classic Chocolate Cake');
      expect(txt).toContain('- [Holiday Recipes](https://example.com/kitchen/holidays)');
      expect(txt).toContain('- [Special Diets](https://example.com/kitchen/special-diets)');
      expect(txt).toContain('- [The Best Recipes](https://example.com/kitchen/the-best-recipes)');

      const txtWithoutOptional = generateLlmsTxt(
        'https://example.com/kitchen',
        mockRecipesData as never,
        mockPagesData as never,
        { hasHolidays: false, hasSpecialDiets: false, hasTheBest: false },
      );
      expect(txtWithoutOptional).toContain('- [All Recipes](https://example.com/kitchen/recipes)');
      expect(txtWithoutOptional).toContain(
        '- [Cooking Methods](https://example.com/kitchen/methods)',
      );
      expect(txtWithoutOptional).not.toContain('/holidays');
      expect(txtWithoutOptional).not.toContain('/special-diets');
      expect(txtWithoutOptional).not.toContain('/the-best-recipes');

      const recipeDoc = formatFullRecipe(mockRecipesData[0] as never, 'https://example.com');
      expect(recipeDoc).toContain('### Classic Chocolate Cake');
      expect(recipeDoc).toContain('- **Cuisine**: American');
    });

    it('htmlToMarkdown should convert HTML tags to markdown format', () => {
      expect(htmlToMarkdown(null)).toBe('');
      expect(htmlToMarkdown(undefined)).toBe('');

      const html = `
        <h1>Title</h1>
        <h2>Subtitle</h2>
        <p>Paragraph with <strong>bold</strong> and <em>italic</em> text.</p>
        <p>Check <a href="https://delishamarie.com">this link</a>.</p>
        <ul>
          <li>Item 1</li>
          <li>Item 2</li>
        </ul>
        <div class="test">Some extra text &amp; symbols &lt;hello&gt; &quot;quote&quot; &#39;apostrophe&#39; &nbsp; here.</div>
      `;

      const md = htmlToMarkdown(html);
      expect(md).toContain('# Title');
      expect(md).toContain('## Subtitle');
      expect(md).toContain('**bold** and *italic* text.');
      expect(md).toContain('[this link](https://delishamarie.com)');
      expect(md).toContain('- Item 1');
      expect(md).toContain('& symbols <hello> "quote" \'apostrophe\'   here.');
      expect(md).not.toContain('<h1');
      expect(md).not.toContain('<p');
      expect(md).not.toContain('<div');

      expect(htmlToMarkdown(['note line 1', 'note line 2'])).toBe('note line 1\n\nnote line 2');
      expect(htmlToMarkdown([{ text: 'note from object' }])).toBe('note from object');
      expect(htmlToMarkdown({ text: 'sample object note' })).toBe('sample object note');
      expect(htmlToMarkdown({ notes: 'sample notes field' })).toBe('sample notes field');
      expect(htmlToMarkdown(12345)).toBe('12345');
      expect(htmlToMarkdown(['valid note', 12345, null, false])).toBe('valid note');
    });

    it('htmlToMarkdown should strip material-icons, material-symbols, and mat-icon elements without leaking icon names', () => {
      const html = `
        <h2><span class="material-icons !text-3xl">restaurant</span> The Culinary Journey</h2>
        <p><span class="material-icons-outlined">spa</span> Crafted with <em>care</em> and <i class="material-icons">favorite</i> <i>love</i>.</p>
        <p><mat-icon class="!text-3xl">local_dining</mat-icon> <span class='material-symbols-rounded'>auto_awesome</span> Fresh ingredients daily.</p>
        <p><a href="/kitchen"><span class="material-icons">arrow_forward</span> Visit the Kitchen</a></p>
        <ul><li><span class="material-icons text-sm">check_circle</span> Tested recipes</li></ul>
      `;

      const md = htmlToMarkdown(html);
      expect(md).toContain('## The Culinary Journey');
      expect(md).toContain('*care*');
      expect(md).toContain('*love*');
      expect(md).toContain('Fresh ingredients daily.');
      expect(md).toContain('[Visit the Kitchen](/kitchen)');
      expect(md).toContain('- Tested recipes');
      expect(md).not.toContain('restaurant');
      expect(md).not.toContain('spa');
      expect(md).not.toContain('favorite');
      expect(md).not.toContain('local_dining');
      expect(md).not.toContain('auto_awesome');
      expect(md).not.toContain('arrow_forward');
      expect(md).not.toContain('check_circle');

      const homeTxt = generateLlmsTxt(
        'https://example.com',
        [],
        [
          {
            title: 'Story',
            slug: 'home:story',
            description: '<span class="material-icons">star</span> Brand story.',
            content: '<p><span class="material-icons">eco</span> Rooted in tradition.</p>',
          },
        ],
      );
      expect(homeTxt).toContain('- [Story](https://example.com/story): Brand story.');
      expect(homeTxt).not.toContain('star');

      const homeFull = generateLlmsFullTxt(
        'https://example.com',
        [],
        [
          {
            title: 'Story',
            slug: 'home:story',
            description: '<span class="material-icons">star</span> Brand story.',
            content: '<p><span class="material-icons">eco</span> Rooted in tradition.</p>',
          },
        ],
      );
      expect(homeFull).toContain('Rooted in tradition.');
      expect(homeFull).not.toContain('eco');
      expect(homeFull).not.toContain('star');
    });

    it('normalizeRootUrl, stripPagePrefix, and resolvePageUrl should normalize unified URLs', () => {
      expect(normalizeRootUrl('https://delishamarie.com/kitchen')).toBe('https://delishamarie.com');
      expect(normalizeRootUrl('https://delishamarie.com/kitchen/')).toBe(
        'https://delishamarie.com',
      );
      expect(normalizeRootUrl('https://delishamarie.com/')).toBe('https://delishamarie.com');

      expect(stripPagePrefix('home:about')).toBe('about');
      expect(stripPagePrefix('kitchen:faq')).toBe('faq');
      expect(stripPagePrefix('baking-guide')).toBe('baking-guide');

      expect(resolvePageUrl('home:story', 'https://delishamarie.com')).toBe(
        'https://delishamarie.com/story',
      );
      expect(resolvePageUrl('kitchen:tips', 'https://delishamarie.com/kitchen')).toBe(
        'https://delishamarie.com/kitchen/tips',
      );
      expect(resolvePageUrl('baking-guide', 'https://delishamarie.com')).toBe(
        'https://delishamarie.com/kitchen/baking-guide',
      );
    });

    it('llmsHandler should use http://localhost:4200 when running locally', async () => {
      delete process.env['VERCEL_ENV'];
      delete process.env['VERCEL_PROJECT_PRODUCTION_URL'];

      const localReqHandler = createRequestMock(llmsHandler);
      const homeRes = await localReqHandler({
        headers: { host: 'localhost:4200' },
      }).get('/llms.txt');

      expect(homeRes.status).toBe(200);
      expect(homeRes.text).toContain('- [About Delisha Marie](http://localhost:4200/about)');
      expect(homeRes.text).toContain('- [Contact](http://localhost:4200/contact)');
      expect(homeRes.text).not.toContain('Kitchen Home');

      const kitchenRes = await localReqHandler({
        headers: { host: 'localhost:4200' },
      }).get('/kitchen/llms.txt');

      expect(kitchenRes.status).toBe(200);
      expect(kitchenRes.text).toContain('- [Kitchen Home](http://localhost:4200/kitchen)');
    });

    it('generateLlmsTxt handles empty category counts and extra pages gracefully', () => {
      const text = generateLlmsTxt('https://example.com/kitchen', mockRecipesData, []);
      expect(text).toContain("# Delisha Marie's Kitchen");
      expect(text).not.toContain('Holiday Recipes');
      expect(text).not.toContain('Special Diets');
      expect(text).not.toContain('The Best Recipes');

      const textWithEmptyPages = generateLlmsTxt(
        'https://example.com/kitchen',
        [],
        [{ title: 'Home', slug: 'home' }],
      );
      expect(textWithEmptyPages).not.toContain('## Published Recipes');

      const homeWithEmptyDesc = generateLlmsTxt(
        'https://example.com',
        [],
        [{ title: 'Press', slug: 'home:press', description: '' }],
      );
      expect(homeWithEmptyDesc).toContain(
        '- [Press](https://example.com/press): Page on Delisha Marie.',
      );
    });

    it('generateLlmsFullTxt handles legacy unprefixed about/contact/faq/privacy-policy slugs in their sections', () => {
      const homeFull = generateLlmsFullTxt(
        'https://example.com',
        [],
        [
          { title: 'About', slug: 'about', content: 'Legacy about' },
          { title: 'Contact', slug: 'contact', content: 'Legacy contact' },
        ],
      );
      expect(homeFull).toContain('- **URL**: https://example.com/about\nLegacy about');
      expect(homeFull).toContain('- **URL**: https://example.com/contact\nLegacy contact');

      const kitchenFull = generateLlmsFullTxt(
        'https://example.com/kitchen',
        [],
        [
          { title: 'FAQ', slug: 'faq', content: 'Legacy faq' },
          { title: 'Privacy', slug: 'privacy-policy', content: null },
        ],
      );
      expect(kitchenFull).toContain('- **URL**: https://example.com/kitchen/faq\nLegacy faq');
      expect(kitchenFull).toContain(
        '- **URL**: https://example.com/kitchen/privacy-policy\nPrivacy and data handling policies for Delisha Marie visitors.',
      );
    });

    it('formatFullRecipe handles recipes with empty ingredients and instructions', () => {
      const formatted = formatFullRecipe(
        {
          id: '99',
          title: 'Minimal Recipe',
          slug: 'minimal-recipe',
          description: 'Just minimal',
          ingredients: [],
          instructions: [],
        } as never,
        'https://example.com',
      );
      expect(formatted).toContain('### Minimal Recipe');
      expect(formatted).not.toContain('#### Ingredients');
      expect(formatted).not.toContain('#### Instructions');
    });

    it('htmlToMarkdown and normalize functions handle edge cases and whitespace', () => {
      expect(htmlToMarkdown('   ')).toBe('');
      expect(
        htmlToMarkdown([
          { notes: 'Test notes' },
          { note: 'Test note' },
          { content: 'Test content' },
        ]),
      ).toContain('Test notes');
      expect(htmlToMarkdown({ notes: 'Single notes' })).toBe('Single notes');
      expect(htmlToMarkdown({ note: 'Single note' })).toBe('Single note');
      expect(htmlToMarkdown({ content: 'Single content' })).toBe('Single content');

      const normalizedInst = normalizeInstructions([
        { step: 'Step 1' },
        { instruction: 'Do this' },
        { text: 123 },
        456,
        '   ',
      ]);
      expect(normalizedInst).toContain('Step 1');
      expect(normalizedInst).toContain('Do this');
    });

    it('handles rawBaseUrl ending with /kitchen without double-prefixing', async () => {
      process.env['VERCEL_ENV'] = 'production';
      process.env['VERCEL_PROJECT_PRODUCTION_URL'] = 'example.com/kitchen';
      const res = await request().get('/kitchen/llms.txt');
      expect(res.status).toBe(200);
      expect(res.text).toContain("# Delisha Marie's Kitchen");
      expect(res.text).not.toContain('/kitchen/kitchen/');
    });
  });
});
