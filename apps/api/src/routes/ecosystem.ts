import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { createListingSchema, resolveConflictSchema, syncBatchSchema } from '@ethio/validation';
import { fromMinorUnits, toMinorUnits } from '@ethio/shared';
import { authMiddleware, type AppEnv } from '../middleware/auth.js';

export const ecosystemRoutes = new Hono<AppEnv>();

// Marketplace
ecosystemRoutes.get('/marketplace/listings', async (c) => {
  const db = c.get('db');
  const q = c.req.query('q')?.trim().toLowerCase();
  const species = c.req.query('species');
  const category = c.req.query('category');
  const maxPrice = c.req.query('maxPrice') ? Number(c.req.query('maxPrice')) : undefined;

  const listings = await db
    .selectFrom('listings')
    .selectAll()
    .where('status', '=', 'active')
    .$if(Boolean(species), (qb) => qb.where('species_code', '=', species!))
    .$if(Boolean(category), (qb) => qb.where('category', '=', category!))
    .$if(maxPrice !== undefined && Number.isFinite(maxPrice), (qb) =>
      qb.where('asking_price_minor', '<=', toMinorUnits(maxPrice!))
    )
    .orderBy('created_at', 'desc')
    .limit(100)
    .execute();

  const filtered = q
    ? listings.filter((l) => `${l.title} ${l.description} ${l.location_name}`.toLowerCase().includes(q))
    : listings;

  return c.json({
    listings: filtered.map((l) => ({
      ...l,
      askingPriceEtb: fromMinorUnits(Number(l.asking_price_minor)),
    })),
  });
});

ecosystemRoutes.post(
  '/marketplace/listings',
  authMiddleware,
  zValidator('json', createListingSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');
    const farm = await db.selectFrom('farms').select(['id', 'owner_id']).where('id', '=', body.farmId).executeTakeFirst();
    if (!farm) return c.json({ error: 'Farm not found' }, 404);
    if (farm.owner_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

    const listing = await db
      .insertInto('listings')
      .values({
        farm_id: body.farmId,
        seller_id: user.sub,
        category: body.category,
        species_code: body.species ?? null,
        animal_id: body.animalId ?? null,
        title: body.title,
        description: body.description,
        asking_price_minor: toMinorUnits(body.askingPriceEtb),
        quantity: body.quantity,
        location_name: body.locationName,
        status: 'active',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return c.json({ listing }, 201);
  }
);

ecosystemRoutes.get('/marketplace/orders', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const orders = await db
    .selectFrom('orders')
    .selectAll()
    .where((eb) => eb.or([eb('buyer_id', '=', user.sub), eb('seller_id', '=', user.sub)]))
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({
    orders: orders.map((o) => ({
      ...o,
      offeredPriceEtb: fromMinorUnits(Number(o.offered_price_minor)),
    })),
  });
});

ecosystemRoutes.post('/marketplace/orders', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as {
    listingId: string;
    quantity?: number;
    offeredPriceEtb: number;
    notes?: string;
  };
  if (!body.listingId || !body.offeredPriceEtb || body.offeredPriceEtb <= 0) {
    return c.json({ error: 'listingId and positive offeredPriceEtb are required' }, 400);
  }
  const listing = await db.selectFrom('listings').selectAll().where('id', '=', body.listingId).executeTakeFirst();
  if (!listing) return c.json({ error: 'Listing not found' }, 404);
  if (listing.seller_id === user.sub) return c.json({ error: 'Cannot place an order on your own listing' }, 400);

  const order = await db
    .insertInto('orders')
    .values({
      listing_id: listing.id,
      buyer_id: user.sub,
      seller_id: listing.seller_id,
      quantity: body.quantity ?? 1,
      offered_price_minor: toMinorUnits(body.offeredPriceEtb),
      status: 'requested',
      notes: body.notes ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ order }, 201);
});

ecosystemRoutes.patch('/marketplace/orders/:id/status', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { status: 'accepted' | 'paid' | 'fulfilled' | 'completed' | 'cancelled' };
  const allowed = ['accepted', 'paid', 'fulfilled', 'completed', 'cancelled'];
  if (!allowed.includes(body.status)) {
    return c.json({ error: 'Invalid order status' }, 400);
  }
  const order = await db.selectFrom('orders').selectAll().where('id', '=', c.req.param('id') ?? '').executeTakeFirst();
  if (!order) return c.json({ error: 'Order not found' }, 404);
  if (order.buyer_id !== user.sub && order.seller_id !== user.sub) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  if ((body.status === 'accepted' || body.status === 'fulfilled') && order.seller_id !== user.sub) {
    return c.json({ error: 'Only seller can accept or fulfill an order' }, 403);
  }

  const updated = await db
    .updateTable('orders')
    .set({ status: body.status, updated_at: new Date() })
    .where('id', '=', order.id)
    .returningAll()
    .executeTakeFirstOrThrow();

  return c.json({ order: updated });
});

ecosystemRoutes.post('/marketplace/reviews', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { orderId: string; rating: number; comment?: string };
  if (!body.orderId || !body.rating || body.rating < 1 || body.rating > 5) {
    return c.json({ error: 'orderId and rating (1-5) are required' }, 400);
  }
  const order = await db.selectFrom('orders').selectAll().where('id', '=', body.orderId).executeTakeFirst();
  if (!order) return c.json({ error: 'Order not found' }, 404);
  if (order.buyer_id !== user.sub) return c.json({ error: 'Only the buyer can review this order' }, 403);

  const review = await db
    .insertInto('reviews')
    .values({
      order_id: order.id,
      listing_id: order.listing_id,
      reviewer_id: user.sub,
      seller_id: order.seller_id,
      rating: body.rating,
      comment: body.comment ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return c.json({ review }, 201);
});

ecosystemRoutes.post('/marketplace/disputes', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { orderId: string; reason: string };
  if (!body.orderId || !body.reason) return c.json({ error: 'orderId and reason are required' }, 400);
  const order = await db.selectFrom('orders').selectAll().where('id', '=', body.orderId).executeTakeFirst();
  if (!order) return c.json({ error: 'Order not found' }, 404);
  if (order.buyer_id !== user.sub && order.seller_id !== user.sub) return c.json({ error: 'Forbidden' }, 403);

  const dispute = await db
    .insertInto('disputes')
    .values({
      order_id: order.id,
      raised_by: user.sub,
      reason: body.reason,
      status: 'open',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return c.json({ dispute }, 201);
});

ecosystemRoutes.post('/marketplace/listings/:id/report', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = (await c.req.json()) as { reason: string };
  if (!body.reason) return c.json({ error: 'reason is required' }, 400);

  const report = await db
    .insertInto('listing_reports')
    .values({
      listing_id: c.req.param('id') ?? '',
      reported_by: user.sub,
      reason: body.reason,
      status: 'open',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return c.json({ report }, 201);
});

// Offline Sync Batch Endpoint (Idempotent + Conflict Detection + Sync Logs)
ecosystemRoutes.post('/sync/batch', authMiddleware, zValidator('json', syncBatchSchema), async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const body = c.req.valid('json');

  const applied: string[] = [];
  const duplicates: string[] = [];
  const conflicts: Array<{ operationId: string; reason: string; serverState?: Record<string, unknown> }> = [];
  const failed: Array<{ operationId: string; error: string }> = [];

  for (const op of body.operations) {
    const existing = await db
      .selectFrom('sync_operations')
      .select('id')
      .where('idempotency_key', '=', op.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      duplicates.push(op.id);
      continue;
    }

    // Conflict check: version mismatch on updates or concurrent financial/clinical edits
    if (op.operationType === 'update' && op.expectedVersion !== undefined) {
      if (op.entityType === 'animal') {
        const serverAnimal = await db
          .selectFrom('animals')
          .selectAll()
          .where('id', '=', op.entityId)
          .where('owner_id', '=', user.sub)
          .executeTakeFirst();
        if (serverAnimal && serverAnimal.version !== op.expectedVersion) {
          const reason = `Version conflict: expected v${op.expectedVersion}, server is v${serverAnimal.version}`;
          await db
            .insertInto('sync_conflicts')
            .values({
              operation_id: op.id,
              user_id: user.sub,
              device_id: body.deviceId,
              entity_type: op.entityType,
              entity_id: op.entityId,
              local_payload: JSON.stringify(op.payload) as unknown as Record<string, unknown>,
              server_payload: JSON.stringify(serverAnimal) as unknown as Record<string, unknown>,
              reason,
              status: 'open',
            })
            .execute();
          conflicts.push({ operationId: op.id, reason, serverState: serverAnimal as unknown as Record<string, unknown> });
          continue;
        }
      } else if (op.entityType === 'transaction' || op.entityType === 'disease_report') {
        const reason = `Concurrent modification on ${op.entityType} requires manual conflict resolution`;
        await db
          .insertInto('sync_conflicts')
          .values({
            operation_id: op.id,
            user_id: user.sub,
            device_id: body.deviceId,
            entity_type: op.entityType,
            entity_id: op.entityId,
            local_payload: JSON.stringify(op.payload) as unknown as Record<string, unknown>,
            server_payload: JSON.stringify({ entityId: op.entityId }) as unknown as Record<string, unknown>,
            reason,
            status: 'open',
          })
          .execute();
        conflicts.push({ operationId: op.id, reason });
        continue;
      }
    }

    try {
      await db.transaction().execute(async (trx) => {
        if (op.operationType === 'create' && op.entityType === 'animal') {
          const p = op.payload as {
            farmId?: string;
            species?: string;
            breedCode?: string;
            tagNumber?: string;
            name?: string;
            sex?: string;
            weightKg?: number;
          };
          if (p.farmId && p.species && p.tagNumber) {
            const farm = await trx
              .selectFrom('farms')
              .select(['id', 'owner_id'])
              .where('id', '=', p.farmId)
              .executeTakeFirst();
            if (!farm || farm.owner_id !== user.sub) {
              throw new Error('Forbidden: farm not owned by user');
            }
            const qrCode = `ETHIO-${p.species.toUpperCase().slice(0, 3)}-${op.entityId.slice(0, 8).toUpperCase()}`;
            await trx
              .insertInto('animals')
              .values({
                id: op.entityId,
                farm_id: p.farmId,
                owner_id: user.sub,
                species_code: p.species,
                breed_code: p.breedCode ?? null,
                tag_number: p.tagNumber,
                qr_code: qrCode,
                name: p.name ?? null,
                sex: p.sex ?? 'unknown',
                weight_kg: p.weightKg ?? null,
                status: 'active',
                acquisition_type: 'born_on_farm',
                metadata: JSON.stringify({}) as unknown as Record<string, unknown>,
              })
              .onConflict((oc) => oc.column('id').doNothing())
              .execute();
          }
        } else if (op.operationType === 'update' && op.entityType === 'animal') {
          const p = op.payload as { weightKg?: number; name?: string };
          await trx
            .updateTable('animals')
            .set({
              weight_kg: p.weightKg,
              name: p.name,
              version: (op.expectedVersion ?? 1) + 1,
              updated_at: new Date(),
            })
            .where('id', '=', op.entityId)
            .where('owner_id', '=', user.sub)
            .execute();
        } else if (op.operationType === 'create' && op.entityType === 'farm') {
          const p = op.payload as { name?: string; farmType?: string; localityName?: string };
          if (p.name && p.farmType) {
            await trx
              .insertInto('farms')
              .values({
                id: op.entityId,
                owner_id: user.sub,
                name: p.name,
                farm_type: p.farmType,
                locality_name: p.localityName ?? null,
              })
              .onConflict((oc) => oc.column('id').doNothing())
              .execute();
          }
        }

        await trx
          .insertInto('sync_operations')
          .values({
            id: op.id,
            idempotency_key: op.idempotencyKey,
            device_id: body.deviceId,
            user_id: user.sub,
            entity_type: op.entityType,
            entity_id: op.entityId,
            operation_type: op.operationType,
            payload: JSON.stringify(op.payload) as unknown as Record<string, unknown>,
            status: 'applied',
            created_at: new Date(op.createdAt),
          })
          .execute();
      });
      applied.push(op.id);
    } catch (err) {
      failed.push({
        operationId: op.id,
        error: err instanceof Error ? err.message : 'Sync error',
      });
    }
  }

  await db
    .insertInto('synchronization_logs')
    .values({
      user_id: user.sub,
      device_id: body.deviceId,
      applied_count: applied.length,
      duplicate_count: duplicates.length,
      conflict_count: conflicts.length,
      failed_count: failed.length,
    })
    .execute();

  return c.json({ applied, duplicates, conflicts, failed });
});

ecosystemRoutes.get('/sync/conflicts', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const conflicts = await db
    .selectFrom('sync_conflicts')
    .selectAll()
    .where('user_id', '=', user.sub)
    .orderBy('created_at', 'desc')
    .execute();
  return c.json({ conflicts });
});

ecosystemRoutes.post(
  '/sync/conflicts/:id/resolve',
  authMiddleware,
  zValidator('json', resolveConflictSchema),
  async (c) => {
    const db = c.get('db');
    const user = c.get('user')!;
    const body = c.req.valid('json');
    const updated = await db
      .updateTable('sync_conflicts')
      .set({
        status: body.resolution,
        resolved_by: user.sub,
        resolved_at: new Date(),
      })
      .where('id', '=', c.req.param('id') ?? '')
      .where('user_id', '=', user.sub)
      .returningAll()
      .executeTakeFirst();

    if (!updated) return c.json({ error: 'Conflict not found' }, 404);
    return c.json({ conflict: updated });
  }
);

ecosystemRoutes.get('/sync/history', authMiddleware, async (c) => {
  const db = c.get('db');
  const user = c.get('user')!;
  const logs = await db
    .selectFrom('synchronization_logs')
    .selectAll()
    .where('user_id', '=', user.sub)
    .orderBy('synced_at', 'desc')
    .limit(30)
    .execute();
  return c.json({ logs });
});
