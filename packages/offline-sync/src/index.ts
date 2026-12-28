import Dexie, { type Table } from 'dexie';

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';
export type OperationType = 'create' | 'update' | 'delete';

export interface OfflineMutation {
  id: string;
  idempotencyKey: string;
  deviceId: string;
  userId: string;
  entityType: string;
  entityId: string;
  operationType: OperationType;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  status: SyncStatus;
  retryCount: number;
  expectedVersion?: number;
  lastError?: string;
}

export interface CachedEntity {
  key: string; // `${entityType}:${entityId}`
  entityType: string;
  entityId: string;
  data: Record<string, unknown>;
  updatedAt: string;
}

export class EthioOfflineDB extends Dexie {
  mutations!: Table<OfflineMutation, string>;
  cache!: Table<CachedEntity, string>;

  constructor(dbName = 'ethio_livestock_offline_v1') {
    super(dbName);
    this.version(1).stores({
      mutations: 'id, idempotencyKey, entityType, entityId, status, createdAt',
      cache: 'key, entityType, entityId, updatedAt',
    });
    this.version(2).stores({
      mutations: 'id, idempotencyKey, userId, entityType, entityId, status, createdAt',
      cache: 'key, entityType, entityId, updatedAt',
    });
  }
}

const ENTITY_SYNC_PRIORITY: Record<string, number> = {
  farm: 1,
  animal: 2,
  batch: 2,
  production: 3,
  animal_event: 3,
  breeding: 3,
  mortality: 3,
  vaccination: 3,
  disease_report: 3,
  field_visit: 3,
  transaction: 4,
};

export function getOrCreateDeviceId(): string {
  if (typeof localStorage === 'undefined') return 'server-device';
  const existing = localStorage.getItem('ethio_device_id');
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem('ethio_device_id', created);
  return created;
}

export async function enqueueOfflineMutation(
  db: EthioOfflineDB,
  input: {
    userId: string;
    entityType: string;
    entityId?: string;
    operationType: OperationType;
    payload: Record<string, unknown>;
    expectedVersion?: number;
  }
): Promise<OfflineMutation> {
  const now = new Date().toISOString();
  const mutation: OfflineMutation = {
    id: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
    deviceId: getOrCreateDeviceId(),
    userId: input.userId,
    entityType: input.entityType,
    entityId: input.entityId ?? crypto.randomUUID(),
    operationType: input.operationType,
    payload: input.payload,
    createdAt: now,
    updatedAt: now,
    status: 'pending',
    retryCount: 0,
    expectedVersion: input.expectedVersion,
  };
  await db.mutations.put(mutation);
  return mutation;
}

export interface SyncTransportResult {
  applied: string[];
  duplicates: string[];
  conflicts: Array<{ operationId: string; reason: string; serverState?: Record<string, unknown> }>;
  failed: Array<{ operationId: string; error: string }>;
}

export async function flushOfflineQueue(
  db: EthioOfflineDB,
  sendBatch: (deviceId: string, ops: OfflineMutation[]) => Promise<SyncTransportResult>,
  userId?: string
): Promise<SyncTransportResult> {
  const pending = await db.mutations.where('status').anyOf(['pending', 'failed']).sortBy('createdAt');
  const eligible = pending
    .filter((op) => (!userId || op.userId === userId) && op.retryCount < 5)
    .sort((a, b) => {
      const pa = ENTITY_SYNC_PRIORITY[a.entityType] ?? 9;
      const pb = ENTITY_SYNC_PRIORITY[b.entityType] ?? 9;
      return pa !== pb ? pa - pb : a.createdAt.localeCompare(b.createdAt);
    });
  if (eligible.length === 0) {
    return { applied: [], duplicates: [], conflicts: [], failed: [] };
  }

  const deviceId = eligible[0].deviceId;
  await db.mutations.bulkUpdate(
    eligible.map((op) => ({ key: op.id, changes: { status: 'syncing' as SyncStatus } }))
  );

  try {
    const result = await sendBatch(deviceId, eligible);
    const now = new Date().toISOString();

    for (const id of [...result.applied, ...result.duplicates]) {
      await db.mutations.update(id, { status: 'synced', updatedAt: now });
    }
    for (const c of result.conflicts) {
      await db.mutations.update(c.operationId, {
        status: 'conflict',
        lastError: c.reason,
        updatedAt: now,
      });
    }
    for (const f of result.failed) {
      const existing = await db.mutations.get(f.operationId);
      await db.mutations.update(f.operationId, {
        status: 'failed',
        retryCount: (existing?.retryCount ?? 0) + 1,
        lastError: f.error,
        updatedAt: now,
      });
    }
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    for (const op of eligible) {
      await db.mutations.update(op.id, {
        status: 'failed',
        retryCount: op.retryCount + 1,
        lastError: msg,
        updatedAt: new Date().toISOString(),
      });
    }
    throw err;
  }
}

export async function clearOfflineSessionData(db: EthioOfflineDB, userId?: string): Promise<void> {
  if (userId) {
    await db.mutations.where('userId').equals(userId).and((m) => m.status === 'synced').delete();
  } else {
    await db.mutations.where('status').equals('synced').delete();
  }
  await db.cache.clear();
}

export async function getUserOfflineMutations(db: EthioOfflineDB, userId: string): Promise<OfflineMutation[]> {
  return db.mutations.where('userId').equals(userId).reverse().sortBy('createdAt');
}
