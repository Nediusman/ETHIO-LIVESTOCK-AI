import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FARM_TYPES, type FarmType } from '@ethio/shared';
import { Droplets, MapPin, Package, Sprout, Tractor, Users, Wrench } from 'lucide-react';
import { apiFetch, queueIfOffline } from '../lib/api';

interface Farm {
  id: string;
  name: string;
  farm_type: string;
  locality_name: string | null;
}

type FarmSubTab = 'workers' | 'assets' | 'feed' | 'water' | 'pastures' | 'activities';

export const FarmManagementModule: React.FC<{ userId: string; farms: Farm[] }> = ({ userId, farms }) => {
  const { t } = useTranslation(['farms', 'common']);
  const qc = useQueryClient();

  const [selectedFarmId, setSelectedFarmId] = useState<string>(farms[0]?.id ?? '');
  const activeFarmId = selectedFarmId || farms[0]?.id || '';
  const [subTab, setSubTab] = useState<FarmSubTab>('workers');

  // New farm form
  const [farmName, setFarmName] = useState('');
  const [farmType, setFarmType] = useState<FarmType>('smallholder');
  const [locality, setLocality] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Sub-resource inputs
  const [workerName, setWorkerName] = useState('');
  const [workerRole, setWorkerRole] = useState('Herdsman');
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<'equipment' | 'pond' | 'tank' | 'hive_equipment' | 'housing'>('equipment');
  const [feedName, setFeedName] = useState('');
  const [feedQty, setFeedQty] = useState('');
  const [waterName, setWaterName] = useState('');
  const [waterSource, setWaterSource] = useState<'borehole' | 'river' | 'pond' | 'spring' | 'rainwater'>('borehole');
  const [paddockName, setPaddockName] = useState('');
  const [activityTitle, setActivityTitle] = useState('');

  const summaryQuery = useQuery({
    queryKey: ['farm-summary', activeFarmId],
    queryFn: () =>
      apiFetch<{
        summary: {
          activeAnimals: number;
          batches: number;
          workers: number;
          assets: number;
          totalFeedKg: number;
          waterResources: number;
          pastures: number;
        };
      }>(`/api/v1/farms/${activeFarmId}/summary`),
    enabled: Boolean(activeFarmId),
  });

  const workersQuery = useQuery({
    queryKey: ['farm-workers', activeFarmId],
    queryFn: () => apiFetch<{ workers: Array<{ id: string; full_name: string; role_title: string }> }>(`/api/v1/farms/${activeFarmId}/workers`),
    enabled: Boolean(activeFarmId) && subTab === 'workers',
  });

  const assetsQuery = useQuery({
    queryKey: ['farm-assets', activeFarmId],
    queryFn: () => apiFetch<{ assets: Array<{ id: string; name: string; asset_type: string; quantity: number }> }>(`/api/v1/farms/${activeFarmId}/assets`),
    enabled: Boolean(activeFarmId) && subTab === 'assets',
  });

  const feedQuery = useQuery({
    queryKey: ['farm-feed', activeFarmId],
    queryFn: () => apiFetch<{ feed: Array<{ id: string; feed_name: string; feed_type: string; quantity_kg: number }> }>(`/api/v1/farms/${activeFarmId}/feed`),
    enabled: Boolean(activeFarmId) && subTab === 'feed',
  });

  const waterQuery = useQuery({
    queryKey: ['farm-water', activeFarmId],
    queryFn: () => apiFetch<{ water: Array<{ id: string; name: string; source_type: string; availability_status: string }> }>(`/api/v1/farms/${activeFarmId}/water`),
    enabled: Boolean(activeFarmId) && subTab === 'water',
  });

  const pasturesQuery = useQuery({
    queryKey: ['farm-pastures', activeFarmId],
    queryFn: () => apiFetch<{ pastures: Array<{ id: string; paddock_name: string; condition: string; grazing_status: string }> }>(`/api/v1/farms/${activeFarmId}/pastures`),
    enabled: Boolean(activeFarmId) && subTab === 'pastures',
  });

  const activitiesQuery = useQuery({
    queryKey: ['farm-activities', activeFarmId],
    queryFn: () => apiFetch<{ activities: Array<{ id: string; title: string; activity_type: string; activity_date: string }> }>(`/api/v1/farms/${activeFarmId}/activities`),
    enabled: Boolean(activeFarmId) && subTab === 'activities',
  });

  const createFarm = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const payload = {
        name: farmName,
        farmType,
        localityName: locality || undefined,
        latitude: coords?.lat,
        longitude: coords?.lon,
      };
      if (!navigator.onLine) {
        await queueIfOffline(userId, 'farm', payload);
        return { offlineQueued: true };
      }
      return apiFetch('/api/v1/farms', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: (res) => {
      setFarmName('');
      setLocality('');
      setNotice((res as { offlineQueued?: boolean }).offlineQueued ? 'Farm saved offline — will sync when online.' : 'Farm registered.');
      void qc.invalidateQueries({ queryKey: ['farms'] });
    },
  });

  const addWorker = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/workers`, {
        method: 'POST',
        body: JSON.stringify({ fullName: workerName, roleTitle: workerRole }),
      }),
    onSuccess: () => {
      setWorkerName('');
      void qc.invalidateQueries({ queryKey: ['farm-workers', activeFarmId] });
      void qc.invalidateQueries({ queryKey: ['farm-summary', activeFarmId] });
    },
  });

  const addAsset = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/assets`, {
        method: 'POST',
        body: JSON.stringify({ assetType, name: assetName, quantity: 1 }),
      }),
    onSuccess: () => {
      setAssetName('');
      void qc.invalidateQueries({ queryKey: ['farm-assets', activeFarmId] });
      void qc.invalidateQueries({ queryKey: ['farm-summary', activeFarmId] });
    },
  });

  const addFeed = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/feed`, {
        method: 'POST',
        body: JSON.stringify({ feedName, feedType: 'roughage', quantityKg: Number(feedQty) }),
      }),
    onSuccess: () => {
      setFeedName('');
      setFeedQty('');
      void qc.invalidateQueries({ queryKey: ['farm-feed', activeFarmId] });
      void qc.invalidateQueries({ queryKey: ['farm-summary', activeFarmId] });
    },
  });

  const addWater = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/water`, {
        method: 'POST',
        body: JSON.stringify({ name: waterName, sourceType: waterSource }),
      }),
    onSuccess: () => {
      setWaterName('');
      void qc.invalidateQueries({ queryKey: ['farm-water', activeFarmId] });
      void qc.invalidateQueries({ queryKey: ['farm-summary', activeFarmId] });
    },
  });

  const addPasture = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/pastures`, {
        method: 'POST',
        body: JSON.stringify({ paddockName }),
      }),
    onSuccess: () => {
      setPaddockName('');
      void qc.invalidateQueries({ queryKey: ['farm-pastures', activeFarmId] });
      void qc.invalidateQueries({ queryKey: ['farm-summary', activeFarmId] });
    },
  });

  const addActivity = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/farms/${activeFarmId}/activities`, {
        method: 'POST',
        body: JSON.stringify({ activityType: 'operations', title: activityTitle }),
      }),
    onSuccess: () => {
      setActivityTitle('');
      void qc.invalidateQueries({ queryKey: ['farm-activities', activeFarmId] });
    },
  });

  function captureGps() {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
    });
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-xs text-green-800">{notice}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createFarm.mutate();
          }}
          className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
        >
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Tractor className="h-5 w-5 text-green-700" />
            {t('farms:registerFarm')}
          </h3>
          <input
            required
            placeholder={t('farms:farmName')}
            value={farmName}
            onChange={(e) => setFarmName(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={farmType}
              onChange={(e) => setFarmType(e.target.value as FarmType)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              {FARM_TYPES.map((ft) => (
                <option key={ft} value={ft}>{ft}</option>
              ))}
            </select>
            <input
              placeholder="Locality / Kebele"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={captureGps}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-medium"
            >
              <MapPin className="h-3.5 w-3.5" /> GPS (optional)
            </button>
            {coords && (
              <span className="text-xs text-green-800">{coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}</span>
            )}
          </div>
          <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">
            {t('common:save')}
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="font-semibold text-stone-900">{t('farms:title')} ({farms.length})</h3>
          <div className="space-y-2">
            {farms.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFarmId(f.id)}
                className={`w-full rounded-xl border p-3 text-left text-sm ${
                  activeFarmId === f.id ? 'border-green-700 bg-green-50' : 'border-stone-200 bg-stone-50'
                }`}
              >
                <p className="font-semibold text-stone-900">{f.name}</p>
                <p className="text-xs text-stone-500">{f.farm_type} {f.locality_name ? `• ${f.locality_name}` : ''}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {activeFarmId && (
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          {summaryQuery.data && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Animals</span><p className="font-bold">{summaryQuery.data.summary.activeAnimals}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Batches</span><p className="font-bold">{summaryQuery.data.summary.batches}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Workers</span><p className="font-bold">{summaryQuery.data.summary.workers}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Assets</span><p className="font-bold">{summaryQuery.data.summary.assets}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Feed (kg)</span><p className="font-bold">{summaryQuery.data.summary.totalFeedKg}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Water</span><p className="font-bold">{summaryQuery.data.summary.waterResources}</p></div>
              <div className="rounded-xl bg-stone-50 p-2.5 text-xs"><span className="text-stone-500">Pastures</span><p className="font-bold">{summaryQuery.data.summary.pastures}</p></div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
            {(
              [
                ['workers', 'Workers', Users],
                ['assets', 'Equipment & Assets', Wrench],
                ['feed', 'Feed Inventory', Package],
                ['water', 'Water Resources', Droplets],
                ['pastures', 'Pastures', Sprout],
                ['activities', 'Activities', Tractor],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  subTab === id ? 'bg-green-800 text-white' : 'bg-stone-100 text-stone-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          {subTab === 'workers' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addWorker.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="Worker Full Name" value={workerName} onChange={(e) => setWorkerName(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <input required placeholder="Role Title" value={workerRole} onChange={(e) => setWorkerRole(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Add Worker</button>
              </form>
              {(workersQuery.data?.workers ?? []).map((w) => (
                <div key={w.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">{w.full_name} — {w.role_title}</div>
              ))}
            </div>
          )}

          {subTab === 'assets' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addAsset.mutate(); }} className="flex flex-wrap gap-2">
                <select value={assetType} onChange={(e) => setAssetType(e.target.value as 'equipment' | 'pond' | 'tank' | 'hive_equipment' | 'housing')} className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm">
                  <option value="equipment">Equipment</option>
                  <option value="pond">Fish Pond</option>
                  <option value="tank">Aquaculture Tank</option>
                  <option value="hive_equipment">Beekeeping Equipment</option>
                  <option value="housing">Animal Housing</option>
                </select>
                <input required placeholder="Asset Name" value={assetName} onChange={(e) => setAssetName(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Add Asset</button>
              </form>
              {(assetsQuery.data?.assets ?? []).map((a) => (
                <div key={a.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">{a.name} ({a.asset_type}) × {a.quantity}</div>
              ))}
            </div>
          )}

          {subTab === 'feed' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addFeed.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="Feed Name (e.g. Teff Straw)" value={feedName} onChange={(e) => setFeedName(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <input required type="number" placeholder="Quantity (kg)" value={feedQty} onChange={(e) => setFeedQty(e.target.value)} className="w-32 rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Add Feed Stock</button>
              </form>
              {(feedQuery.data?.feed ?? []).map((f) => (
                <div key={f.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">{f.feed_name}: <strong>{f.quantity_kg} kg</strong></div>
              ))}
            </div>
          )}

          {subTab === 'water' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addWater.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="Water Source Name" value={waterName} onChange={(e) => setWaterName(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <select value={waterSource} onChange={(e) => setWaterSource(e.target.value as 'borehole' | 'river' | 'pond' | 'spring' | 'rainwater')} className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm">
                  <option value="borehole">Borehole</option>
                  <option value="river">River</option>
                  <option value="pond">Pond</option>
                  <option value="spring">Spring</option>
                  <option value="rainwater">Rainwater</option>
                </select>
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Add Water Source</button>
              </form>
              {(waterQuery.data?.water ?? []).map((w) => (
                <div key={w.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">{w.name} ({w.source_type}) — {w.availability_status}</div>
              ))}
            </div>
          )}

          {subTab === 'pastures' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addPasture.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="Paddock / Grazing Area Name" value={paddockName} onChange={(e) => setPaddockName(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Add Pasture</button>
              </form>
              {(pasturesQuery.data?.pastures ?? []).map((p) => (
                <div key={p.id} className="rounded-lg bg-stone-50 px-3 py-2 text-xs">{p.paddock_name} • {p.condition} ({p.grazing_status})</div>
              ))}
            </div>
          )}

          {subTab === 'activities' && (
            <div className="space-y-3">
              <form onSubmit={(e) => { e.preventDefault(); addActivity.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="Farm Activity Title" value={activityTitle} onChange={(e) => setActivityTitle(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-3 py-1.5 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Log Activity</button>
              </form>
              {(activitiesQuery.data?.activities ?? []).map((a) => (
                <div key={a.id} className="flex justify-between rounded-lg bg-stone-50 px-3 py-2 text-xs">
                  <span>{a.title}</span>
                  <span className="text-stone-500">{new Date(a.activity_date).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
