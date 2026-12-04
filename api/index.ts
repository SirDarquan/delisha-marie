import type { VercelRequest, VercelResponse } from '@vercel/node';

type SsrModule = {
  reqHandler: (req: VercelRequest, res: VercelResponse) => unknown;
};

let homeHandlerPromise: Promise<SsrModule> | null = null;

async function getHomeHandler() {
  // Dynamic import evaluated at runtime so TypeScript doesn't require dist/ during build
  homeHandlerPromise ??= new Function(
    'specifier',
    'return import(specifier)',
  )('../dist/home/server/server.mjs') as Promise<SsrModule>;
  return (await homeHandlerPromise).reqHandler;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const originalUri = req.headers['x-forwarded-uri'] as string | undefined;
  const pathParam = req.query['path'];
  const rawPath = typeof pathParam === 'string' ? pathParam : '';

  if (originalUri) {
    req.url = originalUri;
  } else {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (key === 'path' || value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          searchParams.append(key, item);
        }
      } else {
        searchParams.append(key, value);
      }
    }
    const queryString = searchParams.toString();
    const basePath = rawPath || '/';
    req.url = queryString
      ? `${basePath}${basePath.includes('?') ? '&' : '?'}${queryString}`
      : basePath;
  }
  (req as unknown as { originalUrl: string }).originalUrl = req.url;

  try {
    const ssrHandler = await getHomeHandler();
    return await ssrHandler(req, res);
  } catch (err) {
    console.error('SSR Handler Error:', err);
    if (!res.headersSent) {
      return res.status(500).send('Internal Server Error');
    }
  }
}
