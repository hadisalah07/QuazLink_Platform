import { Catalog } from '@prisma/client';
import { Product } from './types';
import { pickAdapter } from './adapters';
import { validateUrl } from './ssrfGuard';
import { decrypt } from '../crypto';

// Last-known-good fallback cache per catalogId (only used if live upstream fails completely)
const lastGoodCatalogCache = new Map<string, { products: Product[]; fetchedAt: number }>();

/**
 * Reads JSON resiliently from an HTTP response stream.
 * Some upstream servers (including Cloudflare-fronted Next.js chunked routes) transmit the
 * entire JSON body immediately but leave the chunked stream open without sending EOF.
 * If the stream goes idle for 1200ms and the buffered body already parses as valid JSON,
 * we immediately accept the parsed JSON and cancel the stalled upstream reader.
 */
async function readJsonResilient(res: Response, totalTimeoutMs = 15000): Promise<any> {
  if (!res.body || typeof res.body.getReader !== 'function') {
    return await res.json();
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  const startedAt = Date.now();
  const IDLE_PARSE_MS = 1200;

  const tryParseCompleteJson = (): { ok: true; data: any } | { ok: false } => {
    const trimmed = buffer.trim();
    if (!trimmed) return { ok: false };
    const lastChar = trimmed[trimmed.length - 1];
    if (lastChar !== ']' && lastChar !== '}') return { ok: false };
    try {
      return { ok: true, data: JSON.parse(trimmed) };
    } catch {
      return { ok: false };
    }
  };

  let pendingRead: Promise<{ done: boolean; value?: Uint8Array }> | null = null;

  try {
    while (true) {
      const remainingTotal = totalTimeoutMs - (Date.now() - startedAt);
      if (remainingTotal <= 0) {
        const parsed = tryParseCompleteJson();
        if (parsed.ok) return parsed.data;
        throw new Error(`Product API body stream timed out after ${Math.round(totalTimeoutMs / 1000)}s`);
      }

      if (!pendingRead) {
        pendingRead = reader.read();
      }

      const waitLimit = buffer.length > 0 ? Math.min(IDLE_PARSE_MS, remainingTotal) : remainingTotal;
      let timerId: NodeJS.Timeout | undefined;
      const readRace = await Promise.race([
        pendingRead.then((r) => ({ type: 'chunk' as const, r })),
        new Promise<{ type: 'idle' }>((resolve) => {
          timerId = setTimeout(() => resolve({ type: 'idle' }), waitLimit);
        }),
      ]).finally(() => {
        if (timerId) clearTimeout(timerId);
      });

      if (readRace.type === 'idle') {
        const parsed = tryParseCompleteJson();
        if (parsed.ok) {
          console.warn(
            `⚠️ [fetchProducts] Upstream stalled without EOF after ${buffer.length} bytes — parsed complete JSON cleanly in ${Date.now() - startedAt}ms.`
          );
          await reader.cancel().catch(() => {});
          return parsed.data;
        }
        continue;
      }

      pendingRead = null;
      const { done, value } = readRace.r;
      if (value) {
        buffer += decoder.decode(value, { stream: !done });
      }
      if (done) {
        buffer += decoder.decode();
        const trimmed = buffer.trim();
        try {
          return JSON.parse(trimmed);
        } catch {
          throw new Error('API did not return valid JSON');
        }
      }
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  }
}

export async function fetchProducts(
  catalog: Catalog,
  options?: { maxCacheAgeMs?: number }
): Promise<Product[]> {
  // 0. Optional short TTL memory cache (used by live dashboard polls to stay instant & gentle on upstream)
  const maxCacheAgeMs = options?.maxCacheAgeMs ?? 0;
  if (maxCacheAgeMs > 0 && catalog.id) {
    const cached = lastGoodCatalogCache.get(catalog.id);
    if (cached && cached.products.length > 0 && Date.now() - cached.fetchedAt <= maxCacheAgeMs) {
      return cached.products;
    }
  }

  // 1. SSRF Guard
  await validateUrl(catalog.apiUrl);

  const apiKey = catalog.apiKey ? decrypt(catalog.apiKey) : null;

  // 2. Build Headers
  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  if (catalog.authScheme === 'bearer' && apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  } else if (catalog.authScheme === 'header' && catalog.authHeader && apiKey) {
    headers[catalog.authHeader] = apiKey;
  }

  let finalUrl = catalog.apiUrl;
  if (catalog.authScheme === 'query' && apiKey) {
    const url = new URL(finalUrl);
    url.searchParams.append('api_key', apiKey); // naive assumption of param name
    finalUrl = url.toString();
  }

  // 3. Fetch Data with Header Timeout + Resilient Body Reader
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    let res: Response;
    try {
      res = await fetch(finalUrl, {
        headers,
        signal: controller.signal,
      });
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new Error('Product API timed out after 12 seconds');
      }
      throw new Error(`Failed to fetch products: ${err.message}`);
    } finally {
      clearTimeout(timeoutId);
    }

    if (!res.ok) {
      throw new Error(`API responded with status ${res.status}: ${res.statusText}`);
    }

    const data = await readJsonResilient(res, 15000);

    // 4. Adapt to Normalized Format
    const adapter = pickAdapter(catalog.sourceType);
    const products = adapter(data);

    if (Array.isArray(products) && products.length > 0 && catalog.id) {
      lastGoodCatalogCache.set(catalog.id, { products, fetchedAt: Date.now() });
    }
    return products;
  } catch (err) {
    const cached = catalog.id ? lastGoodCatalogCache.get(catalog.id) : undefined;
    if (cached && cached.products.length > 0) {
      console.warn(
        `⚠️ [fetchProducts] Live fetch failed for catalog "${catalog.name}" (${(err as any)?.message}); serving ${cached.products.length} cached products from last good sync.`
      );
      return cached.products;
    }
    throw err;
  }
}
