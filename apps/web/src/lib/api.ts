import { EthioOfflineDB, enqueueOfflineMutation, flushOfflineQueue } from '@ethio/offline-sync';

export const offlineDb = new EthioOfflineDB();

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export function resolveApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE_URL}${path}`;
}

const TOKEN_KEY = 'ethio_auth_token';
const USER_KEY = 'ethio_auth_user';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  preferred_language: string;
  calendar_preference: 'ethiopian' | 'gregorian';
  roles?: string[];
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthUser, roles: string[]): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify({ ...user, roles }));
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(resolveApiUrl(path), { ...init, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function syncPendingOfflineOperations(): Promise<{
  applied: number;
  duplicates: number;
  conflicts: number;
}> {
  const result = await flushOfflineQueue(offlineDb, async (deviceId, ops) => {
    return apiFetch('/api/v1/sync/batch', {
      method: 'POST',
      body: JSON.stringify({
        deviceId,
        operations: ops.map((o) => ({
          id: o.id,
          idempotencyKey: o.idempotencyKey,
          entityType: o.entityType,
          entityId: o.entityId,
          operationType: o.operationType,
          payload: o.payload,
          createdAt: o.createdAt,
          expectedVersion: o.expectedVersion,
        })),
      }),
    });
  });
  return {
    applied: result.applied.length,
    duplicates: result.duplicates.length,
    conflicts: result.conflicts.length,
  };
}

export async function queueIfOffline(
  userId: string,
  entityType: string,
  payload: Record<string, unknown>
): Promise<void> {
  await enqueueOfflineMutation(offlineDb, {
    userId,
    entityType,
    operationType: 'create',
    payload,
  });
}
