import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getUserOfflineMutations } from '@ethio/offline-sync';
import { AlertCircle, Building2, ClipboardList, Database, Download, MapPin } from 'lucide-react';
import { apiFetch, offlineDb, resolveApiUrl } from '../lib/api';

export const AdminExtensionPortal: React.FC<{
  userId: string;
  farmId?: string;
  userRoles: string[];
}> = ({ userId, farmId, userRoles }) => {
  const { t } = useTranslation(['admin', 'extension']);
  const qc = useQueryClient();
  const [purpose, setPurpose] = useState('Routine herd health & feed check');
  const [observations, setObservations] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lon: number; acc: number } | null>(null);

  const isAdmin = userRoles.some((r) =>
    ['super_admin', 'federal_admin', 'regional_admin', 'zone_admin', 'woreda_admin', 'kebele_officer'].includes(r)
  );
  const isExtension = userRoles.some((r) =>
    ['extension_worker', 'kebele_officer', 'woreda_admin', 'super_admin'].includes(r)
  );

  const regionsQuery = useQuery({
    queryKey: ['ethiopian-regions'],
    queryFn: () =>
      apiFetch<{ regions: Array<{ code: string; name: string; name_am?: string; capital?: string }> }>(
        '/api/v1/geography/regions'
      ),
  });

  const surveillanceQuery = useQuery({
    queryKey: ['surveillance-summary'],
    queryFn: () =>
      apiFetch<{ surveillance: Record<string, number>; totalReports: number }>('/api/v1/veterinary/surveillance'),
  });

  const adminOverviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiFetch<{
        stats: { totalFarms: number; totalAnimals: number; totalDiseaseReports: number; totalCreditPassports: number };
      }>('/api/v1/admin/overview'),
    enabled: isAdmin,
  });

  const govAnalyticsQuery = useQuery({
    queryKey: ['gov-analytics'],
    queryFn: () =>
      apiFetch<{
        privacyThreshold: number;
        speciesDistribution: Record<string, { count: number | null; suppressed: boolean }>;
      }>('/api/v1/admin/analytics'),
    enabled: isAdmin,
  });

  const offlineQueueQuery = useQuery({
    queryKey: ['offline-queue-list', userId],
    queryFn: () => getUserOfflineMutations(offlineDb, userId),
  });

  const conflictsQuery = useQuery({
    queryKey: ['sync-conflicts'],
    queryFn: () =>
      apiFetch<{
        conflicts: Array<{ id: string; entity_type: string; reason: string; status: string; created_at: string }>;
      }>('/api/v1/sync/conflicts'),
  });

  const syncHistoryQuery = useQuery({
    queryKey: ['sync-history'],
    queryFn: () =>
      apiFetch<{
        logs: Array<{ id: string; applied_count: number; duplicate_count: number; conflict_count: number; synced_at: string }>;
      }>('/api/v1/sync/history'),
  });

  const resolveConflict = useMutation({
    mutationFn: (input: { id: string; resolution: 'resolved_local' | 'resolved_server' }) =>
      apiFetch(`/api/v1/sync/conflicts/${input.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolution: input.resolution }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sync-conflicts'] });
    },
  });

  const logVisit = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/extension/visits', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          purpose,
          observations,
          latitude: coords?.lat,
          longitude: coords?.lon,
          gpsAccuracyMeters: coords?.acc,
        }),
      }),
    onSuccess: () => {
      setObservations('');
      void qc.invalidateQueries({ queryKey: ['extension-visits'] });
    },
  });

  function captureGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy });
        setGpsStatus(`Captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      () => setGpsStatus('GPS permission denied or unavailable.')
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Building2 className="h-5 w-5 text-green-700" />
            {t('admin:title')} & {t('admin:surveillance')}
          </h3>

          {isAdmin && adminOverviewQuery.data ? (
            <div className="space-y-3">
              <div className="flex justify-end">
                <a href={resolveApiUrl('/api/v1/admin/reports/export.csv')} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium hover:bg-stone-100">
                  <Download className="h-3.5 w-3.5" /> Export Gov CSV
                </a>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-stone-50 p-3"><p className="text-stone-500">Total Farms</p><p className="text-lg font-bold text-green-900">{adminOverviewQuery.data.stats.totalFarms}</p></div>
                <div className="rounded-xl bg-stone-50 p-3"><p className="text-stone-500">Total Animals</p><p className="text-lg font-bold text-green-900">{adminOverviewQuery.data.stats.totalAnimals}</p></div>
                <div className="rounded-xl bg-stone-50 p-3"><p className="text-stone-500">Disease Reports</p><p className="text-lg font-bold text-amber-800">{adminOverviewQuery.data.stats.totalDiseaseReports}</p></div>
                <div className="rounded-xl bg-stone-50 p-3"><p className="text-stone-500">Credit Passports</p><p className="text-lg font-bold text-stone-900">{adminOverviewQuery.data.stats.totalCreditPassports}</p></div>
              </div>
              {govAnalyticsQuery.data && (
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                  <p className="mb-1.5 font-semibold text-stone-800">Species Distribution (Privacy Threshold ≥ {govAnalyticsQuery.data.privacyThreshold})</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(govAnalyticsQuery.data.speciesDistribution).map(([sp, info]) => (
                      <span key={sp} className="rounded bg-white px-2 py-1 ring-1 ring-stone-200">
                        {sp}: <strong>{info.suppressed ? '< 5 (suppressed)' : info.count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              Tiered government statistics are restricted to Federal, Regional, Zone, Woreda, and Kebele administrators.
            </p>
          )}

          {surveillanceQuery.data && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <p className="mb-2 font-semibold text-stone-800">Disease Surveillance Breakdown</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(surveillanceQuery.data.surveillance).map(([k, v]) => (
                  <span key={k} className="rounded-lg bg-white px-2.5 py-1 ring-1 ring-stone-200">
                    {k.replace(/_/g, ' ')}: <strong>{v}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-stone-700">{t('admin:geography')} (14 Regions)</p>
            <div className="flex flex-wrap gap-1.5">
              {(regionsQuery.data?.regions ?? []).map((r) => (
                <span key={r.code} className="rounded-lg bg-stone-100 px-2 py-1 text-[11px] text-stone-700">
                  {r.name} {r.name_am ? `(${r.name_am})` : ''}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900">
              <ClipboardList className="h-5 w-5 text-green-700" />
              {t('extension:title')}
            </h3>
            {isExtension && farmId ? (
              <form onSubmit={(e) => { e.preventDefault(); logVisit.mutate(); }} className="space-y-2.5">
                <input required value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Visit purpose" className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
                <textarea required rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Field observations..." className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={captureGps} className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700">
                    <MapPin className="h-3.5 w-3.5" /> {t('extension:gpsMetadata')}
                  </button>
                  {gpsStatus && <span className="text-xs text-stone-500">{gpsStatus}</span>}
                </div>
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">{t('extension:logVisit')}</button>
              </form>
            ) : (
              <p className="text-xs text-stone-500">
                Sign in with an Extension Worker / Kebele Officer role to submit field visits.
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900">
              <Database className="h-5 w-5 text-amber-700" />
              Offline Sync Queue & Conflicts ({offlineQueueQuery.data?.length ?? 0})
            </h3>
            {(offlineQueueQuery.data ?? []).map((op) => (
              <div key={op.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5 text-xs">
                <span>{op.entityType} ({op.operationType})</span>
                <span className="font-semibold uppercase text-stone-700">{op.status}</span>
              </div>
            ))}

            {(conflictsQuery.data?.conflicts ?? []).map((c) => (
              <div key={c.id} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs">
                <div className="flex items-center gap-1 font-bold text-amber-950">
                  <AlertCircle className="h-3.5 w-3.5" /> {c.entity_type} — {c.status}
                </div>
                <p className="mt-0.5 text-amber-900">{c.reason}</p>
                {c.status === 'open' && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => resolveConflict.mutate({ id: c.id, resolution: 'resolved_local' })} className="rounded-lg bg-green-800 px-2.5 py-1 text-white">Keep Local</button>
                    <button type="button" onClick={() => resolveConflict.mutate({ id: c.id, resolution: 'resolved_server' })} className="rounded-lg bg-stone-700 px-2.5 py-1 text-white">Accept Server</button>
                  </div>
                )}
              </div>
            ))}

            {(syncHistoryQuery.data?.logs.length ?? 0) > 0 && (
              <div className="border-t border-stone-200 pt-2">
                <p className="mb-1 text-[11px] font-semibold text-stone-500">Recent Sync History</p>
                {syncHistoryQuery.data?.logs.slice(0, 3).map((l) => (
                  <p key={l.id} className="text-[11px] text-stone-600">
                    {new Date(l.synced_at).toLocaleString()}: {l.applied_count} applied, {l.duplicate_count} dedup, {l.conflict_count} conflicts
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
