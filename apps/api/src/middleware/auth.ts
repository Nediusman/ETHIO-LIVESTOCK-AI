import type { Context, Next } from 'hono';
import type { Kysely } from 'kysely';
import type { Database } from '@ethio/database';
import type { UserRole } from '@ethio/shared';
import { hashSessionToken, verifyJwt, type JwtPayload } from '../lib/jwt.js';
import type { RateLimitKvNamespace } from './rate-limit.js';
import type { R2BucketLike } from '../routes/media.js';

export interface AppEnv {
  Variables: {
    db: Kysely<Database>;
    user?: JwtPayload;
    sessionToken?: string;
    jwtSecret: string;
    rateLimitKv?: RateLimitKvNamespace;
    mediaBucket?: R2BucketLike;
  };
}

export function extractAuthToken(c: Context): string | undefined {
  const authHeader = c.req.header('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = c.req.header('Cookie');
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)ethio_session=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  return undefined;
}

export async function authMiddleware(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const token = extractAuthToken(c);
  if (!token) {
    return c.json({ error: 'Authentication required' }, 401);
  }

  const payload = await verifyJwt(token, c.get('jwtSecret'));
  if (!payload) {
    return c.json({ error: 'Invalid or expired session' }, 401);
  }

  const db = c.get('db');
  const tokenHash = await hashSessionToken(token);
  const session = await db
    .selectFrom('sessions')
    .select(['id', 'revoked_at', 'expires_at'])
    .where('token_hash', '=', tokenHash)
    .where('user_id', '=', payload.sub)
    .executeTakeFirst();

  if (!session || session.revoked_at !== null || new Date(session.expires_at).getTime() <= Date.now()) {
    return c.json({ error: 'Session expired or revoked' }, 401);
  }

  c.set('user', payload);
  c.set('sessionToken', token);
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
