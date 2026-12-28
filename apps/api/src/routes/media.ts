import { Hono } from 'hono';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream | null; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string): Promise<void>;
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const mediaRoutes = new Hono<AppEnv>();

mediaRoutes.use('*', authMiddleware);

mediaRoutes.get('/status', (c) => {
  const bucket = c.get('mediaBucket');
  return c.json({
    configured: Boolean(bucket),
    provider: 'Cloudflare R2',
    maxBytes: MAX_FILE_BYTES,
    allowedMimeTypes: Object.keys(ALLOWED_MIME_EXT),
  });
});

mediaRoutes.post('/upload', async (c) => {
  const bucket = c.get('mediaBucket');
  if (!bucket) {
    return c.json(
      { error: 'Cloudflare R2 MEDIA_BUCKET binding is not configured in this environment' },
      503
    );
  }

  const user = c.get('user')!;
  const contentType = c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  const ext = ALLOWED_MIME_EXT[contentType];
  if (!ext) {
    return c.json(
      { error: `Unsupported media type. Allowed: ${Object.keys(ALLOWED_MIME_EXT).join(', ')}` },
      400
    );
  }

  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > MAX_FILE_BYTES) {
    return c.json({ error: `File size must be between 1 byte and ${MAX_FILE_BYTES} bytes` }, 400);
  }

  const objectKey = `media/${user.sub}/${crypto.randomUUID()}.${ext}`;
  await bucket.put(objectKey, buf, { httpMetadata: { contentType } });

  return c.json({ objectKey, contentType, sizeBytes: buf.byteLength }, 201);
});

mediaRoutes.get('/:ownerId/:fileName', async (c) => {
  const bucket = c.get('mediaBucket');
  if (!bucket) {
    return c.json({ error: 'Cloudflare R2 MEDIA_BUCKET binding is not configured' }, 503);
  }

  const user = c.get('user')!;
  const ownerId = c.req.param('ownerId') ?? '';
  const fileName = c.req.param('fileName') ?? '';

  if (ownerId.includes('..') || fileName.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(fileName)) {
    return c.json({ error: 'Invalid object key' }, 400);
  }
  if (ownerId !== user.sub && !user.roles.includes('super_admin')) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const obj = await bucket.get(`media/${ownerId}/${fileName}`);
  if (!obj || !obj.body) {
    return c.json({ error: 'Media object not found' }, 404);
  }

  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

mediaRoutes.delete('/:ownerId/:fileName', async (c) => {
  const bucket = c.get('mediaBucket');
  if (!bucket) {
    return c.json({ error: 'Cloudflare R2 MEDIA_BUCKET binding is not configured' }, 503);
  }

  const user = c.get('user')!;
  const ownerId = c.req.param('ownerId') ?? '';
  const fileName = c.req.param('fileName') ?? '';

  if (ownerId !== user.sub && !user.roles.includes('super_admin')) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  if (ownerId.includes('..') || fileName.includes('..')) {
    return c.json({ error: 'Invalid object key' }, 400);
  }

  await bucket.delete(`media/${ownerId}/${fileName}`);
  return c.json({ deleted: true });
});
