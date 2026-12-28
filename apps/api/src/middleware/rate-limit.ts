import type { Context, Next } from 'hono';

export interface RateLimitKvNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const localBuckets = new Map<string, RateBucket>();

function checkLocalBucket(key: string, maxRequests: number, windowMs: number): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const bucket = localBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    localBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1, retryAfterSec: Math.ceil(windowMs / 1000) };
  }
  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.count),
    retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

/**
 * Distributed rate limiter using Cloudflare KV when bound (`RATE_LIMIT_KV`),
 * with a safe local in-memory fallback for Node.js development/tests or KV unavailability.
 */
export function createRateLimiter(options: {
  maxRequests?: number;
  windowMs?: number;
  getKv?: (c: Context) => RateLimitKvNamespace | undefined;
} = {}) {
  const maxRequests = options.maxRequests ?? 60;
  const windowMs = options.windowMs ?? 60_000;
  const windowSec = Math.max(60, Math.ceil(windowMs / 1000));

  return async (c: Context, next: Next): Promise<Response | void> => {
    const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('x-forwarded-for') ?? 'local';
    const windowId = Math.floor(Date.now() / windowMs);
    const key = `rl:${windowId}:${ip}:${c.req.path}`;

    let result: { allowed: boolean; remaining: number; retryAfterSec: number } | null = null;
    const kv = options.getKv?.(c);

    if (kv) {
      try {
        const raw = await kv.get(key);
        const currentCount = raw ? Number(raw) : 0;
        if (Number.isFinite(currentCount) && currentCount >= maxRequests) {
          result = { allowed: false, remaining: 0, retryAfterSec: windowSec };
        } else {
          const nextCount = (Number.isFinite(currentCount) ? currentCount : 0) + 1;
          await kv.put(key, String(nextCount), { expirationTtl: windowSec + 10 });
          result = {
            allowed: true,
            remaining: Math.max(0, maxRequests - nextCount),
            retryAfterSec: windowSec,
          };
        }
      } catch {
        // Safe fallback to local bucket if KV is unavailable
        result = null;
      }
    }

    if (!result) {
      result = checkLocalBucket(key, maxRequests, windowMs);
    }

    c.header('X-RateLimit-Limit', String(maxRequests));
    c.header('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      c.header('Retry-After', String(result.retryAfterSec));
      return c.json({ error: 'Too many requests, please try again later' }, 429);
    }

    await next();
  };
}
