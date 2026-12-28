import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ETHIOPIAN_BREEDS, LIVESTOCK_SPECIES, type LivestockSpecies } from '@ethio/shared';
import {
  Activity,
  ArrowRightLeft,
  Baby,
  Clock,
  Layers,
  Plus,
  QrCode,
  Skull,
} from 'lucide-react';
import { apiFetch, queueIfOffline } from '../lib/api';

interface Farm {
  id: string;
  name: string;
  farm_type: string;
}

interface Animal {
  id: string;
  species_code: string;
  breed_code: string | null;
  tag_number: string;
  qr_code: string;
  name: string | null;
  sex: string;
  weight_kg: number | null;
  status: string;
}

interface Batch {
  id: string;
  species_code: string;
  batch_code: string;
  name: string;
  current_count: number;
}

type LifecycleSubTab = 'inventory' | 'breeding' | 'mortality' | 'transfers' | 'events';

export const LivestockModule: React.FC<{ userId: string; farms: Farm[] }> = ({ userId, farms }) => {
  const { t } = useTranslation(['livestock', 'common']);
  const qc = useQueryClient();
  const [activeSpecies, setActiveSpecies] = useState<LivestockSpecies>('cattle');
  const [subTab, setSubTab] = useState<LifecycleSubTab>('inventory');
  const [farmId, setFarmId] = useState<string>(farms[0]?.id ?? '');
  const [selectedAnimalId, setSelectedAnimalId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Registration state
  const [tagNumber, setTagNumber] = useState('');
  const [name, setName] = useState('');
  const [breedCode, setBreedCode] = useState('');
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [weightKg, setWeightKg] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchCount, setBatchCount] = useState('25');
  const [prodQty, setProdQty] = useState('');

  // Breeding state
  const [breedingMethod, setBreedingMethod] = useState<'natural' | 'artificial_insemination' | 'queen_mating' | 'hatchery'>('natural');
  const [motherAnimalId, setMotherAnimalId] = useState('');
  const [breedingNotes, setBreedingNotes] = useState('');

  // Mortality state
  const [mortAnimalId, setMortAnimalId] = useState('');
  const [mortCause, setMortCause] = useState('');
  const [mortCount, setMortCount] = useState('1');

  // Transfer state
  const [transAnimalId, setTransAnimalId] = useState('');
  const [transferType, setTransferType] = useState<'internal_move' | 'sale' | 'gift' | 'disposal'>('sale');
  const [counterparty, setCounterparty] = useState('');
  const [priceEtb, setPriceEtb] = useState('');

  // Species event / feeding / water / hive inspection state
  const [eventType, setEventType] = useState<string>('feeding');
  const [eventNotes, setEventNotes] = useState('');
  const [waterTemp, setWaterTemp] = useState('');
  const [waterPh, setWaterPh] = useState('');
  const [dissolvedOxygen, setDissolvedOxygen] = useState('');

  const selectedFarmId = farmId || farms[0]?.id || '';

  const animalsQuery = useQuery({
    queryKey: ['animals', activeSpecies],
    queryFn: () => apiFetch<{ animals: Animal[] }>(`/api/v1/livestock/animals?species=${activeSpecies}`),
  });

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch<{ batches: Batch[] }>('/api/v1/livestock/batches'),
  });

  const timelineQuery = useQuery({
    queryKey: ['animal-timeline', selectedAnimalId],
    queryFn: () =>
      apiFetch<{
        animal: Animal;
        timeline: Array<{ id: string; kind: string; date: string; title: string }>;
      }>(`/api/v1/livestock/animals/${selectedAnimalId}/timeline`),
    enabled: Boolean(selectedAnimalId),
  });

  const breedingQuery = useQuery({
    queryKey: ['breeding'],
    queryFn: () =>
      apiFetch<{
        breedingRecords: Array<{ id: string; species_code: string; method: string; status: string; breeding_date: string }>;
      }>('/api/v1/livestock/breeding'),
  });

  const mortalityQuery = useQuery({
    queryKey: ['mortality'],
    queryFn: () =>
      apiFetch<{
        mortalityRecords: Array<{ id: string; species_code: string; count: number; cause: string; occurred_at: string }>;
      }>('/api/v1/livestock/mortality'),
  });

  const transfersQuery = useQuery({
    queryKey: ['transfers'],
    queryFn: () =>
      apiFetch<{
        transfers: Array<{ id: string; species_code: string; transfer_type: string; counterparty_name: string | null; occurred_at: string }>;
      }>('/api/v1/livestock/transfers'),
  });

  const eventsQuery = useQuery({
    queryKey: ['animal-events', activeSpecies],
    queryFn: () =>
      apiFetch<{
        events: Array<{ id: string; event_type: string; event_date: string; notes: string | null }>;
      }>(`/api/v1/livestock/events?species=${activeSpecies}`),
  });

  const registerAnimal = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const payload = {
        farmId: selectedFarmId,
        species: activeSpecies,
        breedCode: breedCode || undefined,
        tagNumber,
        name: name || undefined,
        sex,
        weightKg: weightKg ? Number(weightKg) : undefined,
      };
      if (!navigator.onLine) {
        await queueIfOffline(userId, 'animal', payload);
        return { offlineQueued: true };
      }
      try {
        return await apiFetch('/api/v1/livestock/animals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (err instanceof TypeError) {
          await queueIfOffline(userId, 'animal', payload);
          return { offlineQueued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setTagNumber('');
      setName('');
      setWeightKg('');
      setNotice((res as { offlineQueued?: boolean }).offlineQueued ? 'Saved offline — will sync when online.' : 'Animal registered.');
      void qc.invalidateQueries({ queryKey: ['animals'] });
    },
  });

  const registerBatch = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/livestock/batches', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          species: activeSpecies,
          batchCode,
          name: batchName,
          initialCount: Number(batchCount),
        }),
      }),
    onSuccess: () => {
      setBatchCode('');
      setBatchName('');
      setNotice('Batch registered.');
      void qc.invalidateQueries({ queryKey: ['batches'] });
    },
  });

  const logProduction = useMutation({
    mutationFn: () => {
      const unitMap: Record<LivestockSpecies, { productType: string; unit: string }> = {
        cattle: { productType: 'milk_liters', unit: 'liters' },
        goats: { productType: 'milk_liters', unit: 'liters' },
        sheep: { productType: 'wool_kg', unit: 'kg' },
        poultry: { productType: 'eggs_count', unit: 'eggs' },
        aquaculture: { productType: 'fish_kg', unit: 'kg' },
        beekeeping: { productType: 'honey_kg', unit: 'kg' },
      };
      const cfg = unitMap[activeSpecies];
      return apiFetch('/api/v1/livestock/production', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          species: activeSpecies,
          productType: cfg.productType,
          quantity: Number(prodQty),
          unit: cfg.unit,
        }),
      });
    },
    onSuccess: () => {
      setProdQty('');
      setNotice('Production recorded.');
    },
  });

  const recordBreeding = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/livestock/breeding', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          species: activeSpecies,
          motherAnimalId: motherAnimalId || undefined,
          method: breedingMethod,
          notes: breedingNotes || undefined,
        }),
      }),
    onSuccess: () => {
      setBreedingNotes('');
      setNotice('Breeding record saved.');
      void qc.invalidateQueries({ queryKey: ['breeding'] });
    },
  });

  const recordMortality = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/livestock/mortality', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          animalId: mortAnimalId || undefined,
          species: activeSpecies,
          count: Number(mortCount),
          cause: mortCause,
        }),
      }),
    onSuccess: () => {
      setMortCause('');
      setNotice('Mortality recorded and inventory updated.');
      void qc.invalidateQueries({ queryKey: ['mortality'] });
      void qc.invalidateQueries({ queryKey: ['animals'] });
    },
  });

  const recordTransfer = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/livestock/transfers', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          animalId: transAnimalId || undefined,
          species: activeSpecies,
          transferType,
          counterpartyName: counterparty || undefined,
          priceEtb: priceEtb ? Number(priceEtb) : undefined,
        }),
      }),
    onSuccess: () => {
      setCounterparty('');
      setPriceEtb('');
      setNotice('Transfer / sale recorded.');
      void qc.invalidateQueries({ queryKey: ['transfers'] });
      void qc.invalidateQueries({ queryKey: ['animals'] });
    },
  });

  const recordEvent = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/livestock/events', {
        method: 'POST',
        body: JSON.stringify({
          farmId: selectedFarmId,
          species: activeSpecies,
          eventType,
          details:
            activeSpecies === 'aquaculture'
              ? {
                  waterTempC: waterTemp ? Number(waterTemp) : undefined,
                  waterPh: waterPh ? Number(waterPh) : undefined,
                  dissolvedOxygenMgL: dissolvedOxygen ? Number(dissolvedOxygen) : undefined,
                }
              : {},
          notes: eventNotes || undefined,
        }),
      }),
    onSuccess: () => {
      setEventNotes('');
      setWaterTemp('');
      setWaterPh('');
      setDissolvedOxygen('');
      setNotice('Lifecycle event recorded.');
      void qc.invalidateQueries({ queryKey: ['animal-events'] });
    },
  });

  const speciesBreeds = ETHIOPIAN_BREEDS.filter((b) => b.species === activeSpecies);
  const animals = animalsQuery.data?.animals ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {LIVESTOCK_SPECIES.map((sp) => (
          <button
            key={sp}
            type="button"
            onClick={() => {
              setActiveSpecies(sp);
              setBreedCode('');
              setSelectedAnimalId(null);
            }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeSpecies === sp
                ? 'bg-green-800 text-white shadow-xs'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t(`livestock:${sp}`)}
          </button>
        ))}
      </div>

      {farms.length === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Register a farm first in the Farms tab before adding animals or lifecycle records.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['inventory', 'Inventory & Profile'],
                  ['breeding', 'Breeding & Offspring'],
                  ['mortality', 'Mortality'],
                  ['transfers', 'Transfers & Sales'],
                  ['events', 'Feeding & Species Events'],
                ] as Array<[LifecycleSubTab, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubTab(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    subTab === id ? 'bg-stone-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              value={selectedFarmId}
              onChange={(e) => setFarmId(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>

          {notice && (
            <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-xs text-green-800">
              {notice}
            </div>
          )}

          {subTab === 'inventory' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    registerAnimal.mutate();
                  }}
                  className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                    <Plus className="h-4 w-4 text-green-700" />
                    {t('livestock:registerAnimal')} ({t(`livestock:${activeSpecies}`)})
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={breedCode}
                      onChange={(e) => setBreedCode(e.target.value)}
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">{t('livestock:breed')}...</option>
                      {speciesBreeds.map((b) => (
                        <option key={b.code} value={b.code}>{b.name}</option>
                      ))}
                    </select>
                    <input
                      required
                      placeholder={t('livestock:tagNumber')}
                      value={tagNumber}
                      onChange={(e) => setTagNumber(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Name (optional)"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                    <select
                      value={sex}
                      onChange={(e) => setSex(e.target.value as 'female' | 'male')}
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      placeholder={t('livestock:weightKg')}
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-sm sm:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={registerAnimal.isPending}
                    className="rounded-xl bg-green-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-900"
                  >
                    {t('common:save')}
                  </button>
                </form>

                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      registerBatch.mutate();
                    }}
                    className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
                  >
                    <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                      <Layers className="h-4 w-4 text-amber-700" />
                      {t('livestock:registerBatch')}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        required
                        placeholder="Batch Code"
                        value={batchCode}
                        onChange={(e) => setBatchCode(e.target.value)}
                        className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                      <input
                        required
                        placeholder="Batch Name"
                        value={batchName}
                        onChange={(e) => setBatchName(e.target.value)}
                        className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                      <input
                        required
                        type="number"
                        min="1"
                        placeholder="Count"
                        value={batchCount}
                        onChange={(e) => setBatchCount(e.target.value)}
                        className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
                    >
                      {t('livestock:registerBatch')}
                    </button>
                  </form>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      logProduction.mutate();
                    }}
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
                  >
                    <span className="text-sm font-semibold text-stone-800">{t('livestock:production')}:</span>
                    <input
                      required
                      type="number"
                      step="0.1"
                      placeholder="Quantity"
                      value={prodQty}
                      onChange={(e) => setProdQty(e.target.value)}
                      className="w-36 rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-900"
                    >
                      {t('common:submit')}
                    </button>
                  </form>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 font-semibold text-stone-900">
                  {t('livestock:title')} — {t(`livestock:${activeSpecies}`)} ({animals.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {animals.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAnimalId(a.id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        selectedAnimalId === a.id
                          ? 'border-green-700 bg-green-50'
                          : 'border-stone-200 bg-stone-50 hover:bg-stone-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-stone-900">{a.name || a.tag_number}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                          <QrCode className="h-3 w-3" /> {a.qr_code}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-600">
                        Tag: {a.tag_number} • {a.sex} • {a.status} {a.weight_kg ? `• ${a.weight_kg} kg` : ''}
                      </p>
                    </button>
                  ))}
                </div>

                {selectedAnimalId && timelineQuery.data && (
                  <div className="mt-5 rounded-xl border border-green-200 bg-green-50/50 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-green-950">
                      <Clock className="h-4 w-4" />
                      Lifecycle Timeline: {timelineQuery.data.animal.name || timelineQuery.data.animal.tag_number}
                    </h4>
                    <div className="space-y-1.5">
                      {timelineQuery.data.timeline.map((item) => (
                        <div key={`${item.kind}-${item.id}`} className="flex justify-between rounded-lg bg-white px-3 py-1.5 text-xs">
                          <span className="font-medium text-stone-800">[{item.kind}] {item.title}</span>
                          <span className="text-stone-500">{new Date(item.date).toLocaleDateString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(batchesQuery.data?.batches.length ?? 0) > 0 && (
                  <div className="mt-5 border-t border-stone-200 pt-4">
                    <h4 className="mb-2 text-sm font-semibold text-stone-700">Batches / Flocks / Hives / Ponds</h4>
                    <div className="flex flex-wrap gap-2">
                      {batchesQuery.data?.batches.map((b) => (
                        <span key={b.id} className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium">
                          {b.name} ({b.species_code}): {b.current_count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {subTab === 'breeding' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  recordBreeding.mutate();
                }}
                className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                  <Baby className="h-4 w-4 text-green-700" />
                  Record Breeding / Mating / Hatchery
                </h3>
                <select
                  value={motherAnimalId}
                  onChange={(e) => setMotherAnimalId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select Female / Dam (optional)</option>
                  {animals.filter((a) => a.sex === 'female').map((a) => (
                    <option key={a.id} value={a.id}>{a.name || a.tag_number}</option>
                  ))}
                </select>
                <select
                  value={breedingMethod}
                  onChange={(e) => setBreedingMethod(e.target.value as 'natural' | 'artificial_insemination' | 'queen_mating' | 'hatchery')}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="natural">Natural Service</option>
                  <option value="artificial_insemination">Artificial Insemination (AI)</option>
                  <option value="queen_mating">Queen Mating (Beekeeping)</option>
                  <option value="hatchery">Hatchery / Spawning</option>
                </select>
                <input
                  placeholder="Notes"
                  value={breedingNotes}
                  onChange={(e) => setBreedingNotes(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">
                  Save Breeding Record
                </button>
              </form>
              <div className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <h3 className="font-semibold text-stone-900">Breeding History</h3>
                {(breedingQuery.data?.breedingRecords ?? []).map((b) => (
                  <div key={b.id} className="flex justify-between rounded-xl bg-stone-50 p-3 text-xs">
                    <span>{b.species_code} • {b.method}</span>
                    <span className="font-semibold uppercase text-green-800">{b.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === 'mortality' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  recordMortality.mutate();
                }}
                className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                  <Skull className="h-4 w-4 text-red-700" />
                  Record Mortality
                </h3>
                <select
                  value={mortAnimalId}
                  onChange={(e) => setMortAnimalId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select Animal (or leave blank for batch/flock)</option>
                  {animals.map((a) => (
                    <option key={a.id} value={a.id}>{a.name || a.tag_number}</option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Suspected / Observed Cause"
                  value={mortCause}
                  onChange={(e) => setMortCause(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="number"
                  min="1"
                  value={mortCount}
                  onChange={(e) => setMortCount(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white">
                  Record Mortality
                </button>
              </form>
              <div className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <h3 className="font-semibold text-stone-900">Mortality Log</h3>
                {(mortalityQuery.data?.mortalityRecords ?? []).map((m) => (
                  <div key={m.id} className="flex justify-between rounded-xl bg-stone-50 p-3 text-xs">
                    <span>{m.species_code} ({m.count}) — {m.cause}</span>
                    <span className="text-stone-500">{new Date(m.occurred_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === 'transfers' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  recordTransfer.mutate();
                }}
                className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                  <ArrowRightLeft className="h-4 w-4 text-green-700" />
                  Record Transfer / Sale
                </h3>
                <select
                  value={transAnimalId}
                  onChange={(e) => setTransAnimalId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select Animal (optional)</option>
                  {animals.map((a) => (
                    <option key={a.id} value={a.id}>{a.name || a.tag_number}</option>
                  ))}
                </select>
                <select
                  value={transferType}
                  onChange={(e) => setTransferType(e.target.value as 'internal_move' | 'sale' | 'gift' | 'disposal')}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="sale">Sale</option>
                  <option value="internal_move">Internal Farm Move</option>
                  <option value="gift">Gift</option>
                  <option value="disposal">Disposal</option>
                </select>
                <input
                  placeholder="Buyer / Counterparty Name"
                  value={counterparty}
                  onChange={(e) => setCounterparty(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Price (ETB)"
                  value={priceEtb}
                  onChange={(e) => setPriceEtb(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">
                  Record Transfer
                </button>
              </form>
              <div className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <h3 className="font-semibold text-stone-900">Transfer History</h3>
                {(transfersQuery.data?.transfers ?? []).map((tr) => (
                  <div key={tr.id} className="flex justify-between rounded-xl bg-stone-50 p-3 text-xs">
                    <span>{tr.species_code} • {tr.transfer_type} {tr.counterparty_name ? `(${tr.counterparty_name})` : ''}</span>
                    <span className="text-stone-500">{new Date(tr.occurred_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === 'events' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  recordEvent.mutate();
                }}
                className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <h3 className="flex items-center gap-2 font-semibold text-stone-900">
                  <Activity className="h-4 w-4 text-green-700" />
                  Feeding & Species Management Event
                </h3>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="feeding">Feeding / Ration</option>
                  <option value="weight_check">Weight / Growth Check</option>
                  <option value="parasite_control">Parasite Control</option>
                  <option value="aquaculture_water_quality">Aquaculture Water Quality</option>
                  <option value="hive_inspection">Beekeeping Hive Inspection</option>
                  <option value="pest_control">Pest Control</option>
                </select>
                {activeSpecies === 'aquaculture' && (
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Temp (°C)"
                      value={waterTemp}
                      onChange={(e) => setWaterTemp(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Water pH"
                      value={waterPh}
                      onChange={(e) => setWaterPh(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      step="0.1"
                      placeholder="DO (mg/L)"
                      value={dissolvedOxygen}
                      onChange={(e) => setDissolvedOxygen(e.target.value)}
                      className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
                <input
                  placeholder="Details / Observations"
                  value={eventNotes}
                  onChange={(e) => setEventNotes(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">
                  Save Event
                </button>
              </form>
              <div className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <h3 className="font-semibold text-stone-900">Recent Events ({activeSpecies})</h3>
                {(eventsQuery.data?.events ?? []).map((ev) => (
                  <div key={ev.id} className="rounded-xl bg-stone-50 p-3 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{ev.event_type.replace(/_/g, ' ')}</span>
                      <span className="text-stone-500">{new Date(ev.event_date).toLocaleDateString()}</span>
                    </div>
                    {ev.notes && <p className="mt-1 text-stone-600">{ev.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
