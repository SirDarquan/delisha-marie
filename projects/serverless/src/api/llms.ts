import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  KITCHEN_SECTION,
  ROOT_SECTION,
  type SiteSectionDefinition,
  stripSectionSuffix,
} from '../../../dm/library/src/lib/utils/site-sections';
import { trimTrailingSlashes } from '../../../dm/library/src/lib/utils/url-utils';
import {
  extractRequestPath,
  filterPagesForSection,
  resolveCanonicalOrigin,
  resolveSectionFromPath,
  resolveSectionPageUrl,
  setDiscoveryCacheHeaders,
  stripPagePrefix,
} from './discovery-utils';
import { getSupabaseClient } from './supabase';

export { stripPagePrefix } from './discovery-utils';

const HOME_STANDARD_SLUGS: ReadonlySet<string> = new Set([
  'about',
  'contact',
  'home',
  'thank-you',
  '404',
  'not-found',
]);

const KITCHEN_STANDARD_SLUGS: ReadonlySet<string> = new Set([
  'faq',
  'privacy-policy',
  'home',
  'recipe-index',
  'thank-you',
  '404',
  'not-found',
]);

export interface LlmsRecipe {
  title: string;
  slug: string;
  description?: unknown;
  prep_time?: string | null;
  cook_time?: string | null;
  total_time?: string | null;
  yield?: string | null;
  cuisine?: string | null;
  course?: string | null;
  method?: string | null;
  the_best?: boolean | null;
  recipe_holidays?: unknown;
  recipe_special_diets?: unknown;
  ingredients?: unknown;
  instructions?: unknown;
  notes?: unknown;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface LlmsPage {
  title: string;
  slug: string;
  description?: string | null;
  content?: string | null;
  updated_at?: string | null;
}

export interface LlmsCategoryCounts {
  hasHolidays?: boolean;
  hasSpecialDiets?: boolean;
  hasTheBest?: boolean;
}

export function normalizeRootUrl(baseUrl: string): string {
  return stripSectionSuffix(baseUrl);
}

export function resolvePageUrl(slug: string, rootUrl: string): string {
  const cleanRoot = normalizeRootUrl(rootUrl);
  if (slug.startsWith('home:')) {
    return `${cleanRoot}/${slug.slice(5)}`;
  }
  if (slug.startsWith('kitchen:')) {
    return `${cleanRoot}/kitchen/${slug.slice(8)}`;
  }
  return `${cleanRoot}/kitchen/${slug}`;
}

function toPrimitiveText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  return '';
}

function stripHtmlTags(input: string): string {
  let result = '';
  let inTag = false;
  for (const ch of input) {
    if (ch === '<') {
      inTag = true;
    } else if (ch === '>') {
      inTag = false;
    } else if (!inTag) {
      result += ch;
    }
  }
  return result;
}

function trimTrailingHorizontalWhitespace(input: string): string {
  return input
    .split('\n')
    .map((line) => {
      let end = line.length;
      while (end > 0 && (line[end - 1] === ' ' || line[end - 1] === '\t')) {
        end--;
      }
      return line.slice(0, end);
    })
    .join('\n');
}

export function normalizeIngredients(ingredients: unknown): string[] {
  if (Array.isArray(ingredients)) {
    return ingredients
      .map((item) => {
        if (typeof item === 'string') {
          return item.trim();
        }
        if (typeof item === 'object' && item !== null) {
          const rec = item as Record<string, unknown>;
          const name = toPrimitiveText(rec['name'] || rec['ingredient'] || rec['item']);
          const amount = toPrimitiveText(rec['amount'] || rec['quantity']);
          const unit = toPrimitiveText(rec['unit']);
          const text = `${amount} ${unit} ${name}`.replace(/\s+/g, ' ').trim();
          return text || (typeof rec['text'] === 'string' ? rec['text'] : '');
        }
        return '';
      })
      .filter((s) => s.length > 0);
  }
  if (typeof ingredients === 'string') {
    return ingredients
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

export function normalizeInstructions(instructions: unknown): string[] {
  if (Array.isArray(instructions)) {
    return instructions
      .map((item) => {
        if (typeof item === 'string') {
          return item.trim();
        }
        if (typeof item === 'object' && item !== null) {
          const rec = item as Record<string, unknown>;
          const text = rec['text'] || rec['instruction'] || rec['step'] || '';
          return typeof text === 'string' ? text.trim() : '';
        }
        return '';
      })
      .filter((s) => s.length > 0);
  }
  if (typeof instructions === 'string') {
    return instructions
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

function toStringContent(input: unknown): string {
  if (typeof input === 'string') {
    return input;
  }
  if (Array.isArray(input)) {
    return input
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (typeof item === 'object' && item !== null) {
          const rec = item as Record<string, unknown>;
          return (
            (typeof rec['text'] === 'string' ? rec['text'] : '') ||
            (typeof rec['note'] === 'string' ? rec['note'] : '') ||
            (typeof rec['notes'] === 'string' ? rec['notes'] : '') ||
            (typeof rec['content'] === 'string' ? rec['content'] : '') ||
            ''
          ).trim();
        }
        return '';
      })
      .filter((s) => s.length > 0)
      .join('\n\n');
  }
  if (typeof input === 'object' && input !== null) {
    const obj = input as Record<string, unknown>;
    const extracted =
      (typeof obj['text'] === 'string' ? obj['text'] : '') ||
      (typeof obj['notes'] === 'string' ? obj['notes'] : '') ||
      (typeof obj['note'] === 'string' ? obj['note'] : '') ||
      (typeof obj['content'] === 'string' ? obj['content'] : '');
    return extracted.trim();
  }
  return String(input);
}

const MATERIAL_ICON_CLASS_REGEX = /\bmaterial-(?:icons|symbols)(?:-[a-z-]+)?\b/i;

function stripMaterialIcons(input: string): string {
  return input
    .replace(/<mat-icon\b[^>]*>[^<]*<\/mat-icon>/gi, '')
    .replace(/<(span|i|em|div)\b([^>]*)>[^<]*<\/\1>/gi, (full, _tag: string, attrs: string) => {
      const classMatch = /\bclass=(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const classValue = classMatch?.[1] ?? classMatch?.[2] ?? '';
      return MATERIAL_ICON_CLASS_REGEX.test(classValue) ? '' : full;
    });
}

export function htmlToMarkdown(html?: unknown): string {
  if (html === null || html === undefined) return '';

  const text = toStringContent(html);
  if (!text.trim()) return '';

  const converted = stripMaterialIcons(text)
    // Headings: <h1>Header</h1> -> # Header
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, content) => {
      const hashes = '#'.repeat(Number(level));
      return `\n\n${hashes} ${content.trim()}\n\n`;
    })
    // Links: <a href="url">text</a> -> [text](url)
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (full, attrs: string, inner: string) => {
      const hrefMatch = /\bhref=(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const href = hrefMatch?.[1] ?? hrefMatch?.[2];
      return href !== undefined ? `[${inner.trim()}](${href})` : full;
    })
    // Bold / Strong
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    // Italics / Em
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    // List items: <li>item</li> -> - item
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, content: string) => `- ${content.trim()}\n`)
    // Paragraphs: <p>...</p> -> ...\n\n
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, content: string) => `${content.trim()}\n\n`)
    // Line breaks
    .replace(/<br\s*\/?>/gi, '\n');

  const stripped = stripHtmlTags(converted)
    // Decode common HTML entities
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&nbsp;', ' ');

  return trimTrailingHorizontalWhitespace(stripped)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatFullRecipe(recipe: LlmsRecipe, baseUrl: string): string {
  const rootUrl = normalizeRootUrl(baseUrl);
  const lines: string[] = [
    `### ${recipe.title}`,
    `- **URL**: ${rootUrl}/kitchen/recipe/${recipe.slug}`,
    ...(recipe.description ? [`- **Description**: ${htmlToMarkdown(recipe.description)}`] : []),
    ...(recipe.prep_time ? [`- **Prep Time**: ${recipe.prep_time}`] : []),
    ...(recipe.cook_time ? [`- **Cook Time**: ${recipe.cook_time}`] : []),
    ...(recipe.total_time ? [`- **Total Time**: ${recipe.total_time}`] : []),
    ...(recipe.yield ? [`- **Servings**: ${recipe.yield}`] : []),
    ...(recipe.cuisine ? [`- **Cuisine**: ${recipe.cuisine}`] : []),
    ...(recipe.course ? [`- **Course**: ${recipe.course}`] : []),
    ...(recipe.method ? [`- **Method**: ${recipe.method}`] : []),
  ];

  const ingredients = normalizeIngredients(recipe.ingredients);
  if (ingredients.length > 0) {
    lines.push('', '#### Ingredients', ...ingredients.map((ing) => `- ${ing}`));
  }

  const instructions = normalizeInstructions(recipe.instructions);
  if (instructions.length > 0) {
    lines.push('', '#### Instructions', ...instructions.map((inst, idx) => `${idx + 1}. ${inst}`));
  }

  const notesMarkdown = htmlToMarkdown(recipe.notes);
  if (notesMarkdown) {
    lines.push('', `#### Notes\n${notesMarkdown}`);
  }

  return lines.join('\n');
}

function inferSectionFromBaseUrl(baseUrl: string): SiteSectionDefinition {
  return trimTrailingSlashes(baseUrl).endsWith(KITCHEN_SECTION.pathPrefix)
    ? KITCHEN_SECTION
    : ROOT_SECTION;
}

function generateHomeLlmsTxt(rootUrl: string, pages: LlmsPage[]): string {
  const extraPages = pages
    .filter((page) => !HOME_STANDARD_SLUGS.has(stripPagePrefix(page.slug)))
    .map(
      (page) =>
        `- [${page.title}](${resolveSectionPageUrl(page.slug, 'home', rootUrl)}): ${htmlToMarkdown(page.description) || 'Page on Delisha Marie.'}`,
    );

  const sections: string[] = [
    '# Delisha Marie\n',
    '> Discover authentic flavors, culinary artistry, and refined living with Delisha Marie.\n',
    'Delisha Marie shares her culinary philosophy, brand story, and ways to connect.\n',
    '## Main Pages',
    `- [Home](${rootUrl}/): Welcome hub for Delisha Marie.`,
    `- [About Delisha Marie](${rootUrl}/about): Culinary background, philosophy, and story of Delisha Marie.`,
    `- [Contact](${rootUrl}/contact): Inquiries, feedback, and collaboration form.`,
    ...extraPages,
    '\n## Full Context',
    `- [Full LLM Context](${rootUrl}/llms-full.txt): Complete Home pages and brand context for LLM ingestion.`,
  ];

  return sections.join('\n');
}

function generateKitchenLlmsTxt(
  rootUrl: string,
  recipes: LlmsRecipe[],
  pages: LlmsPage[],
  categoryCounts?: LlmsCategoryCounts,
): string {
  const extraPages = pages
    .filter((page) => !KITCHEN_STANDARD_SLUGS.has(stripPagePrefix(page.slug)))
    .map(
      (page) =>
        `- [${page.title}](${resolveSectionPageUrl(page.slug, 'kitchen', rootUrl)}): ${htmlToMarkdown(page.description) || "Page on Delisha Marie's Kitchen."}`,
    );

  const sections: string[] = [
    "# Delisha Marie's Kitchen\n",
    '> A premier modern cooking and baking blog offering tested recipes, culinary inspiration, and step-by-step guides by Delisha Marie.\n',
    "Delisha Marie's Kitchen features foolproof everyday meals, celebration menus, and artisan baking. All recipes feature tested ingredient quantities, detailed preparation steps, and dietary classifications.\n",
    '## Main Pages',
    `- [Kitchen Home](${rootUrl}/kitchen): Culinary hub featuring latest recipes, top rated creations, and seasonal favorites.`,
    `- [Recipe Directory](${rootUrl}/kitchen/recipe-index): Comprehensive index of all recipes categorized by cuisine, cooking method, holiday, and special diet.`,
    `- [FAQ](${rootUrl}/kitchen/faq): Frequently asked questions on baking conversions, ingredient substitutions, and kitchen equipment.`,
    `- [Privacy Policy](${rootUrl}/kitchen/privacy-policy): Privacy and data handling policies.`,
    ...extraPages,
  ];

  if (recipes.length > 0) {
    const categoryLinks: string[] = [
      `- [All Recipes](${rootUrl}/kitchen/recipes): Browse all recipe collections.`,
      `- [Cooking Methods](${rootUrl}/kitchen/methods): Recipes organized by cooking method (Baking, Grilling, Air Fryer, Slow Cooker, Stovetop, etc.).`,
    ];

    if (categoryCounts?.hasHolidays) {
      categoryLinks.push(
        `- [Holiday Recipes](${rootUrl}/kitchen/holidays): Festive holiday celebration menus and seasonal desserts.`,
      );
    }

    if (categoryCounts?.hasSpecialDiets) {
      categoryLinks.push(
        `- [Special Diets](${rootUrl}/kitchen/special-diets): Vegetarian, vegan, gluten-free, and diet-specific dishes.`,
      );
    }

    if (categoryCounts?.hasTheBest) {
      categoryLinks.push(
        `- [The Best Recipes](${rootUrl}/kitchen/the-best-recipes): Curated top-rated recipes and crowd favorites.`,
      );
    }

    sections.push(
      '\n## Recipe Categories & Methods',
      ...categoryLinks,
      '\n## Published Recipes',
      ...recipes.map((recipe) => {
        const desc = htmlToMarkdown(recipe.description) || 'Delicious recipe by Delisha Marie.';
        return `- [${recipe.title}](${rootUrl}/kitchen/recipe/${recipe.slug}): ${desc}`;
      }),
    );
  }

  sections.push(
    '\n## Full Context',
    `- [Full LLM Context](${rootUrl}/kitchen/llms-full.txt): Complete recipes with ingredients, measurements, instructions, and full page texts for LLM ingestion.`,
  );

  return sections.join('\n');
}

export function generateLlmsTxt(
  baseUrl: string,
  recipes: LlmsRecipe[],
  pages: LlmsPage[],
  categoryCounts?: LlmsCategoryCounts,
  section?: SiteSectionDefinition,
): string {
  const effectiveSection = section ?? inferSectionFromBaseUrl(baseUrl);
  const rootUrl = normalizeRootUrl(baseUrl);
  const sectionPages = filterPagesForSection(pages, effectiveSection.id);

  if (effectiveSection.id === 'home') {
    return generateHomeLlmsTxt(rootUrl, sectionPages);
  }
  return generateKitchenLlmsTxt(rootUrl, recipes, sectionPages, categoryCounts);
}

function appendExtraPagesMarkdown(
  sections: string[],
  pages: LlmsPage[],
  handledSlugs: ReadonlySet<string>,
  sectionId: 'home' | 'kitchen',
  rootUrl: string,
): void {
  const otherPages = pages.filter((page) => !handledSlugs.has(stripPagePrefix(page.slug)));
  for (const page of otherPages) {
    const pageDesc = htmlToMarkdown(page.description);
    const pageBody = htmlToMarkdown(page.content);
    sections.push(
      `### ${page.title}`,
      `- **URL**: ${resolveSectionPageUrl(page.slug, sectionId, rootUrl)}`,
      ...(pageDesc ? [`- **Description**: ${pageDesc}`] : []),
      ...(pageBody ? [`\n${pageBody}`] : []),
      '',
    );
  }
}

function generateHomeLlmsFullTxt(rootUrl: string, pages: LlmsPage[]): string {
  const aboutPage =
    pages.find((p) => p.slug === 'home:about') ?? pages.find((p) => p.slug === 'about');
  const aboutContent =
    htmlToMarkdown(aboutPage?.content) ||
    'Delisha Marie is a modern culinary destination offering tested, approachable recipes for home cooks and bakers everywhere.';

  const contactPage =
    pages.find((p) => p.slug === 'home:contact') ?? pages.find((p) => p.slug === 'contact');
  const contactContent =
    htmlToMarkdown(contactPage?.content) ||
    'Get in touch with Delisha Marie for inquiries, partnerships, and recipe questions.';

  const sections: string[] = [
    '# Delisha Marie - Full Context\n',
    '> Comprehensive overview of Delisha Marie, including brand story, contact information, and site pages.\n',
    '---\n',
    '## Information Pages\n',
    '### About Delisha Marie',
    `- **URL**: ${rootUrl}/about`,
    aboutContent,
    '',
    '### Contact',
    `- **URL**: ${rootUrl}/contact`,
    contactContent,
    '',
  ];

  appendExtraPagesMarkdown(sections, pages, HOME_STANDARD_SLUGS, 'home', rootUrl);

  return sections.join('\n');
}

function generateKitchenLlmsFullTxt(
  rootUrl: string,
  recipes: LlmsRecipe[],
  pages: LlmsPage[],
): string {
  const sections: string[] = [
    "# Delisha Marie's Kitchen - Full Context\n",
    "> Comprehensive repository of all published recipes, ingredient measurements, step-by-step instructions, and Kitchen pages for Delisha Marie's Kitchen.\n",
  ];

  if (recipes.length > 0) {
    sections.push(
      '---\n',
      '## Recipes\n',
      recipes.map((r) => formatFullRecipe(r, rootUrl)).join('\n\n---\n\n'),
    );
  }

  const faqPage =
    pages.find((p) => p.slug === 'kitchen:faq') ?? pages.find((p) => p.slug === 'faq');
  const faqContent =
    htmlToMarkdown(faqPage?.content) ||
    'Kitchen FAQs covering baking conversions, ingredient substitutions, and cooking temperature guides.';

  const privacyPage =
    pages.find((p) => p.slug === 'kitchen:privacy-policy') ??
    pages.find((p) => p.slug === 'privacy-policy');

  sections.push(
    '---\n',
    '## Information Pages\n',
    '### FAQ & Kitchen Tips',
    `- **URL**: ${rootUrl}/kitchen/faq`,
    faqContent,
    '',
  );

  if (privacyPage) {
    const privacyContent =
      htmlToMarkdown(privacyPage.content) ||
      'Privacy and data handling policies for Delisha Marie visitors.';
    sections.push(
      '### Privacy Policy',
      `- **URL**: ${rootUrl}/kitchen/privacy-policy`,
      privacyContent,
      '',
    );
  }

  appendExtraPagesMarkdown(sections, pages, KITCHEN_STANDARD_SLUGS, 'kitchen', rootUrl);

  return sections.join('\n');
}

export function generateLlmsFullTxt(
  baseUrl: string,
  recipes: LlmsRecipe[],
  pages: LlmsPage[],
  section?: SiteSectionDefinition,
): string {
  const effectiveSection = section ?? inferSectionFromBaseUrl(baseUrl);
  const rootUrl = normalizeRootUrl(baseUrl);
  const sectionPages = filterPagesForSection(pages, effectiveSection.id);

  if (effectiveSection.id === 'home') {
    return generateHomeLlmsFullTxt(rootUrl, sectionPages);
  }
  return generateKitchenLlmsFullTxt(rootUrl, recipes, sectionPages);
}

const LLMS_FILE_PATTERN = /\/llms(?:-full)?\.txt$/;

async function fetchKitchenLlmsData(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>,
): Promise<{
  recipes: LlmsRecipe[];
  pages: LlmsPage[];
  categoryCounts: LlmsCategoryCounts;
}> {
  const now = new Date().toISOString();
  const [recipesResult, pagesResult, holidaysCountResult, dietsCountResult, theBestCountResult] =
    await Promise.all([
      supabase
        .from('recipes')
        .select(
          'id, title, slug, description, content, prep_time, cook_time, total_time, yield, cuisine, course, method, ingredients, instructions, notes, updated_at, created_at',
        )
        .eq('status', 'published')
        .lte('created_at', now)
        .order('created_at', { ascending: false }),
      supabase
        .from('pages')
        .select('title, slug, description, content, updated_at')
        .order('title', { ascending: true }),
      supabase
        .from('recipe_holidays')
        .select('recipes!inner(status, created_at)', { count: 'exact', head: true })
        .eq('recipes.status', 'published')
        .lte('recipes.created_at', now),
      supabase
        .from('recipe_special_diets')
        .select('recipes!inner(status, created_at)', { count: 'exact', head: true })
        .eq('recipes.status', 'published')
        .lte('recipes.created_at', now),
      supabase
        .from('recipes')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'published')
        .eq('the_best', true)
        .lte('created_at', now),
    ]);

  return {
    recipes: (recipesResult.data || []) as LlmsRecipe[],
    pages: (pagesResult.data || []) as LlmsPage[],
    categoryCounts: {
      hasHolidays: (holidaysCountResult.count ?? 0) > 0,
      hasSpecialDiets: (dietsCountResult.count ?? 0) > 0,
      hasTheBest: (theBestCountResult.count ?? 0) > 0,
    },
  };
}

export default async function llmsHandler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const rawPath = extractRequestPath(req);
  const resolved = resolveSectionFromPath(rawPath, LLMS_FILE_PATTERN, {
    defaultRootPath: '/api/llms',
  });

  if (!resolved) {
    res.status(404).send('Not Found');
    return;
  }

  const isFull =
    req.query?.['full'] === 'true' || req.query?.['full'] === '1' || rawPath.includes('llms-full');

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  setDiscoveryCacheHeaders(res);

  try {
    const rootUrl = resolveCanonicalOrigin();
    const supabase = await getSupabaseClient();
    const { section } = resolved;

    if (!section.hasRecipes) {
      const pagesResult = await supabase
        .from('pages')
        .select('title, slug, description, content, updated_at')
        .order('title', { ascending: true });

      const pages = (pagesResult.data || []) as LlmsPage[];
      const markdown = isFull
        ? generateLlmsFullTxt(rootUrl, [], pages, section)
        : generateLlmsTxt(rootUrl, [], pages, undefined, section);
      res.status(200).send(markdown);
      return;
    }

    const { recipes, pages, categoryCounts } = await fetchKitchenLlmsData(supabase);
    const markdown = isFull
      ? generateLlmsFullTxt(rootUrl, recipes, pages, section)
      : generateLlmsTxt(rootUrl, recipes, pages, categoryCounts, section);

    res.status(200).send(markdown);
  } catch (err: unknown) {
    console.error('Error generating LLM document:', err);
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    res.status(500).json({
      error: 'Failed to generate LLM context',
      details: message,
      stack: process.env['NODE_ENV'] !== 'production' ? stack : undefined,
    });
  }
}
