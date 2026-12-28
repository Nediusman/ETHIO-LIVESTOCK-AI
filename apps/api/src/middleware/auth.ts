import type { Context, Next } from 'hono';
import type { Kysely } from 'kysely';
import type { Database } from '@ethio/database';
import type { UserRole } from '@ethio/shared';
import { verifyJwt, type JwtPayload } from '../lib/jwt.js';

export interface AppEnv {
  Variables: {
    db: Kysely<Database>;
    user?: JwtPayload;
    jwtSecret: string;
  };
}

export async function authMiddleware(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const authHeader = c.req.header('Authorization');
  const cookieHeader = c.req.header('Cookie');
  let token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  if (!token && cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)ethio_session=([^;]+)/);
    if (match) token = decodeURIComponent(match[1]);
  }

  if (!token) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const payload = await verifyJwt(token, c.get('jwtSecret'));
  if (!payload) {
    return c.json({ error: 'Invalid or expired session' }, 401);
  }

  c.set('user', payload);
  await next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (c: Context<AppEnv>, next: Next): Promise<Response | void> => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Authentication required' }, 401);
    }
    const hasRole = user.roles.some(
      (r) => r === 'super_admin' || allowedRoles.includes(r as UserRole)
    );
    if (!hasRole) {
      return c.json({ error: 'Forbidden: insufficient permissions' }, 403);
    }
    await next();
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return async (c: Context, next: Next): Promise<Response | void> => {
    const ip = c.req.header('CF-Connecting-IP') ?? c.req.header('x-forwarded-for') ?? 'local';
    const key = `${ip}:${c.req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    } else if (bucket.count >= maxRequests) {
      return c.json({ error: 'Too many requests, please try again later' }, 429);
    } else {
      bucket.count += 1;
    }
    await next();
  };
}
