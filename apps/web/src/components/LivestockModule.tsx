import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ETHIOPIAN_BREEDS, LIVESTOCK_SPECIES, type LivestockSpecies } from '@ethio/shared';
import { Plus, QrCode, Layers } from 'lucide-react';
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

export const LivestockModule: React.FC<{ userId: string; farms: Farm[] }> = ({ userId, farms }) => {
  const { t } = useTranslation(['livestock', 'common']);
  const qc = useQueryClient();
  const [activeSpecies, setActiveSpecies] = useState<LivestockSpecies>('cattle');
  const [farmId, setFarmId] = useState<string>(farms[0]?.id ?? '');
  const [tagNumber, setTagNumber] = useState('');
  const [name, setName] = useState('');
  const [breedCode, setBreedCode] = useState('');
  const [sex, setSex] = useState<'female' | 'male'>('female');
  const [weightKg, setWeightKg] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchCount, setBatchCount] = useState('25');
  const [prodQty, setProdQty] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const selectedFarmId = farmId || farms[0]?.id || '';

  const animalsQuery = useQuery({
    queryKey: ['animals', activeSpecies],
    queryFn: () => apiFetch<{ animals: Animal[] }>(`/api/v1/livestock/animals?species=${activeSpecies}`),
  });

  const batchesQuery = useQuery({
    queryKey: ['batches'],
    queryFn: () => apiFetch<{ batches: Batch[] }>('/api/v1/livestock/batches'),
  });

  const registerAnimal = useMutation({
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
      return apiFetch('/api/v1/livestock/animals', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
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

  const speciesBreeds = ETHIOPIAN_BREEDS.filter((b) => b.species === activeSpecies);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {LIVESTOCK_SPECIES.map((sp) => (
          <button
            key={sp}
            type="button"
            onClick={() => {
              setActiveSpecies(sp);
              setBreedCode('');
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
          Register a farm first in the Farms tab before adding animals or batches.
        </div>
      ) : (
        <>
          {notice && (
            <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">
              {notice}
            </div>
          )}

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
                  value={selectedFarmId}
                  onChange={(e) => setFarmId(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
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
                  className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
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
              {t('livestock:title')} — {t(`livestock:${activeSpecies}`)} ({animalsQuery.data?.animals.length ?? 0})
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {(animalsQuery.data?.animals ?? []).map((a) => (
                <div key={a.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-stone-900">{a.name || a.tag_number}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      <QrCode className="h-3 w-3" /> {a.qr_code}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-600">
                    Tag: {a.tag_number} • {a.sex} {a.weight_kg ? `• ${a.weight_kg} kg` : ''}
                  </p>
                </div>
              ))}
            </div>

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
        </>
      )}
    </div>
  );
};
