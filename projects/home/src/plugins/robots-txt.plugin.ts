import type { Plugin, PluginBuild } from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getAppBaseUrl } from '../../../dm/library/src/lib/utils/environment';
import {
  ALL_SITE_SECTIONS,
  CHILD_SECTIONS,
  stripSectionSuffix,
} from '../../../dm/library/src/lib/utils/site-sections';

export interface Rule {
  userAgent: string | string[];
  allow?: string[];
  disallow?: string[];
  crawlDelay?: number;
  contentSignal?: {
    search?: string;
    aiInput?: string;
    aiTrain?: string;
    use?: 'immedate' | 'reference' | 'full';
  };
  prefix?: boolean;
}

export interface RobotsTxtConfig {
  rules: Rule[];
  allowLlm?: boolean;
  sitemap?: string | string[];
}

export interface RobotsTxtPluginOptions {
  outputPath?: string;
  envKey?: string;
  prefix?: string;
}

const ENV_LINE_REGEX = /^([^=]+)=(.*)$/;

function parseEnvValue(rawVal: string): string {
  const trimmed = rawVal.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseEnvLine(line: string): void {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return;

  const match = ENV_LINE_REGEX.exec(trimmed);
  if (!match) return;

  const key = match[1].trim();
  if (!process.env[key]) {
    process.env[key] = parseEnvValue(match[2]);
  }
}

function loadEnvFile(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf-8');
    content.split('\n').forEach(parseEnvLine);
  } catch {
    // Ignore unreadable env files
  }
}

export function loadEnvFiles(): void {
  const envPaths = [
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(process.cwd(), 'projects/home/.env.local'),
    path.resolve(process.cwd(), '.env'),
  ];
  envPaths.forEach(loadEnvFile);
}

export function parseRobotsConfig(rawConfig?: string): RobotsTxtConfig {
  try {
    return JSON.parse(rawConfig || '') as RobotsTxtConfig;
  } catch {
    return {
      rules: [{ userAgent: '*', disallow: ['/'] }],
    };
  }
}

export function isDisallowAllConfig(config: RobotsTxtConfig): boolean {
  return (
    !config.allowLlm &&
    !config.sitemap &&
    Array.isArray(config.rules) &&
    config.rules.length > 0 &&
    config.rules.every(
      (rule) =>
        (!rule.allow || rule.allow.length === 0) &&
        Array.isArray(rule.disallow) &&
        rule.disallow.includes('/'),
    )
  );
}

function resolvePrefixes(prefixOrPrefixes?: string | readonly string[]): readonly string[] {
  if (prefixOrPrefixes === undefined) {
    return ALL_SITE_SECTIONS.map((section) => section.pathPrefix);
  }
  if (typeof prefixOrPrefixes === 'string') {
    return [prefixOrPrefixes];
  }
  return prefixOrPrefixes;
}

function expandRulePaths(
  entries: readonly string[],
  prefixes: readonly string[],
  usePrefix?: boolean,
): string[] {
  if (!usePrefix) {
    return [...entries];
  }
  const expanded = new Set<string>();
  for (const prefix of prefixes) {
    for (const entry of entries) {
      const normalized = entry.startsWith('/') ? entry : `/${entry}`;
      expanded.add(`${prefix}${normalized}`);
    }
  }
  return [...expanded];
}

function collectDiscoveryAllows(config: RobotsTxtConfig, prefixes: readonly string[]): Set<string> {
  const allows = new Set<string>();
  if (config.allowLlm === false) {
    return allows;
  }

  for (const prefix of prefixes) {
    allows.add(`${prefix}/llms.txt`);
    allows.add(`${prefix}/llms-full.txt`);
  }
  return allows;
}

function normalizeSitemaps(sitemap?: string | string[]): string[] {
  if (!sitemap) {
    return ['/sitemap.xml'];
  }
  return Array.isArray(sitemap) ? sitemap : [sitemap];
}

function collectSitemapUrls(
  config: RobotsTxtConfig,
  baseUrl: string,
  prefixes: readonly string[],
): Set<string> {
  const urls = new Set<string>();

  for (const raw of normalizeSitemaps(config.sitemap)) {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      urls.add(raw);
      continue;
    }
    const normalized = raw.startsWith('/') ? raw : `/${raw}`;
    const alreadyPrefixed = CHILD_SECTIONS.some(
      (section) =>
        normalized === section.pathPrefix || normalized.startsWith(`${section.pathPrefix}/`),
    );
    if (alreadyPrefixed) {
      urls.add(`${baseUrl}${normalized}`);
    } else {
      for (const prefix of prefixes) {
        urls.add(`${baseUrl}${prefix}${normalized}`);
      }
    }
  }

  return urls;
}

function formatContentSignal(contentSignal: NonNullable<Rule['contentSignal']>): string {
  const parts: string[] = [];
  const fields: readonly [string, string | undefined][] = [
    ['search', contentSignal.search],
    ['ai-input', contentSignal.aiInput],
    ['ai-train', contentSignal.aiTrain],
    ['use', contentSignal.use],
  ];
  for (const [label, value] of fields) {
    if (value) {
      parts.push(`${label}=${value}`);
    }
  }
  return `Content-Signal: ${parts.join(', ')}\n`;
}

function formatRobotsRule(rule: Rule, prefixes: readonly string[]): string {
  let block = '\n';
  const agents = Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent];
  for (const userAgent of agents) {
    block += `User-agent: ${userAgent}\n`;
  }

  if (rule.contentSignal) {
    block += formatContentSignal(rule.contentSignal);
  }
  if (rule.disallow) {
    for (const disallow of expandRulePaths(rule.disallow, prefixes, rule.prefix)) {
      block += `Disallow: ${disallow}\n`;
    }
  }
  if (rule.allow) {
    for (const allow of expandRulePaths(rule.allow, prefixes, rule.prefix)) {
      block += `Allow: ${allow}\n`;
    }
  }
  if (rule.crawlDelay) {
    block += `Crawl-delay: ${rule.crawlDelay}\n`;
  }
  return block;
}

function targetsAllUserAgents(rule?: Rule): boolean {
  if (!rule) {
    return false;
  }
  if (Array.isArray(rule.userAgent)) {
    return rule.userAgent.includes('*');
  }
  return rule.userAgent === '*';
}

function formatDiscoverySection(
  config: RobotsTxtConfig,
  baseUrl: string,
  prefixes: readonly string[],
): string {
  if (isDisallowAllConfig(config)) {
    return '';
  }

  let section = '';
  const discoveryAllows = collectDiscoveryAllows(config, prefixes);
  if (discoveryAllows.size > 0) {
    if (!targetsAllUserAgents(config.rules?.at(-1))) {
      section += '\nUser-agent: *\n';
    }
    for (const allowPath of discoveryAllows) {
      section += `Allow: ${allowPath}\n`;
    }
  }

  const sitemapUrls = collectSitemapUrls(config, baseUrl, prefixes);
  if (sitemapUrls.size > 0) {
    section += '\n';
    for (const sitemapUrl of sitemapUrls) {
      section += `Sitemap: ${sitemapUrl}\n`;
    }
  }
  return section;
}

export function buildRobotsTxtString(
  config: RobotsTxtConfig,
  prefixOrPrefixes?: string | readonly string[],
): string {
  const prefixes = resolvePrefixes(prefixOrPrefixes);
  const baseUrl = stripSectionSuffix(getAppBaseUrl());
  let robots = '# https://www.robotstxt.org/robotstxt.html\n';

  for (const rule of config.rules ?? []) {
    robots += formatRobotsRule(rule, prefixes);
  }

  robots += formatDiscoverySection(config, baseUrl, prefixes);
  return robots;
}

export function resolveOutputPath(
  outputPath?: string | { base?: string; browser?: string },
): string | undefined {
  if (typeof outputPath === 'string') {
    return outputPath;
  }
  if (outputPath && typeof outputPath === 'object') {
    return outputPath.browser
      ? path.join(outputPath.base || '', outputPath.browser)
      : outputPath.base;
  }
  return undefined;
}

export function createRobotsTxtPlugin(
  pluginOptions?: RobotsTxtPluginOptions,
  builderOptions?: { outputPath?: string | { base?: string; browser?: string } },
): Plugin {
  return {
    name: 'generate-robots-txt',
    setup(build: PluginBuild) {
      build.onEnd(async (result) => {
        if (result.errors && result.errors.length > 0) {
          return;
        }

        // Determine output directory:
        // 1. Explicitly configured pluginOptions.outputPath
        // 2. Angular builderOptions.outputPath (string or { base, browser })
        // 3. esbuild initialOptions.outdir
        let outdir = resolveOutputPath(pluginOptions?.outputPath);
        if (!outdir) {
          outdir = resolveOutputPath(builderOptions?.outputPath);
        }
        if (!outdir) {
          outdir = resolveOutputPath(build.initialOptions.outdir);
        }
        if (!outdir) {
          outdir = 'dist';
        }

        loadEnvFiles();
        const envKey = pluginOptions?.envKey || 'ROBOTS_TXT';
        const rawConfig = process.env[envKey];
        const config = parseRobotsConfig(rawConfig);
        const robotsContent = buildRobotsTxtString(config, pluginOptions?.prefix);

        // In Angular CLI esbuild bundler:
        // result.outputFiles entries must use the filename/relative path (e.g. 'robots.txt')
        // which Angular CLI then places into outputOptions.base/outputOptions.browser ('dist/robots.txt').
        if (result.outputFiles) {
          const contents = Buffer.from(robotsContent, 'utf8');
          result.outputFiles.push({
            path: 'robots.txt',
            contents,
            hash: '',
            text: robotsContent,
          });
        }

        // Also ensure direct disk write (for standalone execution or custom outdir):
        const diskFilePath = path.join(outdir, 'robots.txt');
        await fs.promises.mkdir(outdir, { recursive: true });
        await fs.promises.writeFile(diskFilePath, robotsContent, 'utf8');
      });
    },
  };
}

export default function robotsTxtPluginFactory(
  firstArg?: RobotsTxtPluginOptions | { outputPath?: string | { base?: string; browser?: string } },
  secondArg?: { outputPath?: string | { base?: string; browser?: string } },
): Plugin {
  // When configured as a string in angular.json: loadPlugins calls factory(builderOptions, target)
  // When configured with options: loadPlugins calls factory(options, builderOptions, target)
  if (firstArg && 'outputPath' in firstArg && typeof firstArg.outputPath === 'object') {
    return createRobotsTxtPlugin(undefined, firstArg);
  }
  return createRobotsTxtPlugin(firstArg as RobotsTxtPluginOptions | undefined, secondArg);
}
