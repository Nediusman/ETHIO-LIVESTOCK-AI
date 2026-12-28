import { Hono } from 'hono';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export interface NotificationDeliveryAdapter {
  readonly providerName: string;
  deliver(input: {
    userId: string;
    channel: 'in_app' | 'push' | 'sms' | 'email';
    title: string;
    body: string;
    language: string;
  }): Promise<{ ok: boolean; error?: string }>;
}

class InAppNotificationAdapter implements NotificationDeliveryAdapter {
  readonly providerName = 'ethio-in-app-store';
  async deliver(): Promise<{ ok: boolean }> {
    return { ok: true };
  }
}

class ConfigurableExternalAdapter implements NotificationDeliveryAdapter {
  constructor(
    public readonly providerName: string,
    private readonly isConfigured: boolean
  ) {}
  async deliver(): Promise<{ ok: boolean; error?: string }> {
    if (!this.isConfigured) {
      return {
        ok: false,
        error: `${this.providerName} credentials not configured in environment`,
      };
    }
    return { ok: true };
  }
}

function getAdapterForChannel(channel: 'in_app' | 'push' | 'sms' | 'email'): NotificationDeliveryAdapter {
  if (channel === 'in_app') return new InAppNotificationAdapter();
  if (channel === 'sms') {
    return new ConfigurableExternalAdapter(
      process.env.SMS_PROVIDER ?? 'sms-gateway',
      Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    );
  }
  if (channel === 'email') {
    return new ConfigurableExternalAdapter(
      process.env.EMAIL_PROVIDER ?? 'email-service',
      Boolean(process.env.RESEND_API_KEY)
    );
  }
  return new ConfigurableExternalAdapter('web-push', false);
}

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.use('*', authMiddleware);

notificationRoutes.get('/', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const notifications = await db
    .selectFrom('notifications')
    .selectAll()
    .where('user_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .limit(50)
    .execute();

  const unreadCount = notifications.filter((n) => n.read_at === null).length;
  return c.json({ notifications, unreadCount });
});

notificationRoutes.post('/send', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    category: string;
    title: string;
    body: string;
    channel?: 'in_app' | 'push' | 'sms' | 'email';
    idempotencyKey?: string;
  };
  if (!body.category || !body.title || !body.body) {
    return c.json({ error: 'category, title, and body are required' }, 400);
  }

  if (body.idempotencyKey) {
    const existing = await db
      .selectFrom('notifications')
      .selectAll()
      .where('idempotency_key', '=', body.idempotencyKey)
      .executeTakeFirst();
    if (existing) {
      return c.json({ notification: existing, deduplicated: true }, 200);
    }
  }

  const prefs = await db
    .selectFrom('notification_preferences')
    .selectAll()
    .where('user_id', '=', user.sub)
    .executeTakeFirst();

  const channel = body.channel ?? 'in_app';
  const channelAllowed =
    channel === 'in_app'
      ? (prefs?.in_app_enabled ?? true)
      : channel === 'sms'
        ? (prefs?.sms_enabled ?? false)
        : channel === 'email'
          ? (prefs?.email_enabled ?? true)
          : (prefs?.push_enabled ?? false);

  if (!channelAllowed) {
    return c.json({ skipped: true, reason: `User has disabled ${channel} notifications` }, 200);
  }

  const adapter = getAdapterForChannel(channel);
  const deliveryRes = await adapter.deliver({
    userId: user.sub,
    channel,
    title: body.title,
    body: body.body,
    language: prefs?.language ?? user.lang ?? 'en',
  });

  const notification = await db.transaction().execute(async (trx) => {
    const created = await trx
      .insertInto('notifications')
      .values({
        user_id: user.sub,
        category: body.category,
        title: body.title,
        body: body.body,
        channel,
        status: deliveryRes.ok ? 'sent' : 'failed',
        idempotency_key: body.idempotencyKey ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('notification_deliveries')
      .values({
        notification_id: created.id,
        channel,
        provider: adapter.providerName,
        status: deliveryRes.ok ? 'delivered' : 'failed',
        attempt_count: 1,
        error_message: deliveryRes.error ?? null,
      })
      .execute();

    return created;
  });

  return c.json({ notification, delivery: deliveryRes }, 201);
});

notificationRoutes.post('/:id/read', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const updated = await db
    .updateTable('notifications')
    .set({ read_at: new Date(), status: 'read' })
    .where('id', '=', c.req.param('id') ?? '')
    .where('user_id', '=', user.sub)
    .returningAll()
    .executeTakeFirst();

  if (!updated) return c.json({ error: 'Notification not found' }, 404);
  return c.json({ notification: updated });
});

notificationRoutes.get('/preferences', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const prefs = await db
    .selectFrom('notification_preferences')
    .selectAll()
    .where('user_id', '=', user.sub)
    .executeTakeFirst();

  return c.json({
    preferences: prefs ?? {
      user_id: user.sub,
      in_app_enabled: true,
      push_enabled: false,
      sms_enabled: false,
      email_enabled: true,
      language: user.lang ?? 'en',
    },
  });
});

notificationRoutes.put('/preferences', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    inAppEnabled?: boolean;
    pushEnabled?: boolean;
    smsEnabled?: boolean;
    emailEnabled?: boolean;
    language?: string;
  };

  const existing = await db
    .selectFrom('notification_preferences')
    .select('id')
    .where('user_id', '=', user.sub)
    .executeTakeFirst();

  const values = {
    in_app_enabled: body.inAppEnabled ?? true,
    push_enabled: body.pushEnabled ?? false,
    sms_enabled: body.smsEnabled ?? false,
    email_enabled: body.emailEnabled ?? true,
    language: body.language ?? user.lang ?? 'en',
    updated_at: new Date(),
  };

  const preferences = existing
    ? await db
        .updateTable('notification_preferences')
        .set(values)
        .where('user_id', '=', user.sub)
        .returningAll()
        .executeTakeFirstOrThrow()
    : await db
        .insertInto('notification_preferences')
        .values({ user_id: user.sub, ...values })
        .returningAll()
        .executeTakeFirstOrThrow();

  return c.json({ preferences });
});

notificationRoutes.get('/:id/deliveries', async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const notif = await db
    .selectFrom('notifications')
    .select('id')
    .where('id', '=', c.req.param('id') ?? '')
    .where('user_id', '=', user.sub)
    .executeTakeFirst();
  if (!notif) return c.json({ error: 'Notification not found' }, 404);

  const deliveries = await db
    .selectFrom('notification_deliveries')
    .selectAll()
    .where('notification_id', '=', notif.id)
    .execute();
  return c.json({ deliveries });
});
