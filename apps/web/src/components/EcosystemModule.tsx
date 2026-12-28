import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudSun, Cpu, MapPin, ShoppingBag } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const EcosystemModule: React.FC<{ farmId?: string }> = ({ farmId }) => {
  const { t } = useTranslation(['marketplace', 'iot', 'extension']);
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [locationName] = useState('Addis Ababa');
  const [deviceName, setDeviceName] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [issuedApiKey, setIssuedApiKey] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [filterSpecies, setFilterSpecies] = useState('');
  const [thresholdDeviceId, setThresholdDeviceId] = useState('');
  const [thresholdSensor, setThresholdSensor] = useState('water_temperature');
  const [thresholdMax, setThresholdMax] = useState('30');

  const listingsQuery = useQuery({
    queryKey: ['marketplace-listings', searchQ, filterSpecies],
    queryFn: () =>
      apiFetch<{
        listings: Array<{
          id: string;
          title: string;
          category: string;
          askingPriceEtb: number;
          location_name: string;
        }>;
      }>(`/api/v1/marketplace/listings?q=${encodeURIComponent(searchQ)}&species=${encodeURIComponent(filterSpecies)}`),
  });

  const weatherQuery = useQuery({
    queryKey: ['weather'],
    queryFn: () =>
      apiFetch<{
        source: string;
        available: boolean;
        observedAt: string;
        limitation?: string;
        data?: { current?: { temperature_2m?: number; relative_humidity_2m?: number; precipitation?: number } };
      }>('/api/v1/weather'),
  });

  const devicesQuery = useQuery({
    queryKey: ['iot-devices'],
    queryFn: () =>
      apiFetch<{ devices: Array<{ id: string; name: string; device_code: string; status: string }> }>(
        '/api/v1/iot/devices'
      ),
  });

  const readingsQuery = useQuery({
    queryKey: ['iot-readings'],
    queryFn: () =>
      apiFetch<{
        readings: Array<{ id: string; device_name: string; sensor_type: string; value: number; unit: string }>;
      }>('/api/v1/iot/readings'),
  });

  const alertsQuery = useQuery({
    queryKey: ['iot-alerts'],
    queryFn: () =>
      apiFetch<{
        alerts: Array<{ id: string; sensor_type: string; observed_value: number; threshold_note: string; severity: string; status: string }>;
      }>('/api/v1/iot/alerts'),
  });

  const insightsQuery = useQuery({
    queryKey: ['climate-insights'],
    queryFn: () =>
      apiFetch<{ insights: Array<{ category: string; guidance: string; basis: string }> }>('/api/v1/climate/insights'),
  });

  const addThreshold = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/iot/thresholds', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: thresholdDeviceId || devicesQuery.data?.devices[0]?.id,
          sensorType: thresholdSensor,
          maxValue: Number(thresholdMax),
          severity: 'critical',
        }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['iot-alerts'] }),
  });

  const ackAlert = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/iot/alerts/${id}/acknowledge`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['iot-alerts'] }),
  });

  const rotateKey = useMutation({
    mutationFn: (id: string) => apiFetch<{ apiKeyOnce: string }>(`/api/v1/iot/devices/${id}/rotate-key`, { method: 'POST' }),
    onSuccess: (res) => setIssuedApiKey(res.apiKeyOnce),
  });

  const registerDevice = useMutation({
    mutationFn: () =>
      apiFetch<{ apiKeyOnce: string }>('/api/v1/iot/devices', {
        method: 'POST',
        body: JSON.stringify({ farmId, name: deviceName, deviceCode }),
      }),
    onSuccess: (res) => {
      setDeviceName('');
      setDeviceCode('');
      setIssuedApiKey(res.apiKeyOnce);
      void qc.invalidateQueries({ queryKey: ['iot-devices'] });
    },
  });

  const placeOrder = useMutation({
    mutationFn: (item: { id: string; askingPriceEtb: number }) =>
      apiFetch('/api/v1/marketplace/orders', {
        method: 'POST',
        body: JSON.stringify({ listingId: item.id, offeredPriceEtb: item.askingPriceEtb, quantity: 1 }),
      }),
    onSuccess: () => {
      setOrderNotice('Purchase request submitted to seller.');
    },
    onError: (err) => {
      setOrderNotice(err instanceof Error ? err.message : 'Order failed');
    },
  });

  const createListing = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          category: 'livestock',
          title,
          description: `${title} available from verified farm in ${locationName}`,
          askingPriceEtb: Number(price),
          locationName,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setPrice('');
      void qc.invalidateQueries({ queryKey: ['marketplace-listings'] });
    },
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold text-stone-900">
          <ShoppingBag className="h-5 w-5 text-green-700" />
          {t('marketplace:title')}
        </h3>
        <p className="rounded-lg bg-stone-100 p-2 text-xs text-stone-600">{t('marketplace:disclaimer')}</p>

        <div className="grid grid-cols-2 gap-2">
          <input placeholder="Search marketplace..." value={searchQ} onChange={(e) => setSearchQ(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs" />
          <select value={filterSpecies} onChange={(e) => setFilterSpecies(e.target.value)} className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs">
            <option value="">All Species</option>
            <option value="cattle">Cattle</option>
            <option value="goats">Goats</option>
            <option value="sheep">Sheep</option>
            <option value="poultry">Poultry</option>
            <option value="aquaculture">Aquaculture</option>
            <option value="beekeeping">Beekeeping</option>
          </select>
        </div>

        {farmId && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createListing.mutate();
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            <input
              required
              placeholder="Listing title (e.g. Boran Bull)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="number"
              placeholder={t('marketplace:askingPrice')}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-green-800 px-3 py-2 text-sm font-semibold text-white"
            >
              {t('marketplace:createListing')}
            </button>
          </form>
        )}

        {orderNotice && (
          <p className="rounded-lg bg-green-50 p-2 text-xs text-green-800">{orderNotice}</p>
        )}

        <div className="space-y-2">
          {(listingsQuery.data?.listings ?? []).map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
              <div>
                <p className="font-semibold text-stone-900">{l.title}</p>
                <p className="flex items-center gap-1 text-xs text-stone-500">
                  <MapPin className="h-3 w-3" /> {l.location_name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-green-800">{l.askingPriceEtb.toLocaleString()} ETB</span>
                <button
                  type="button"
                  onClick={() => placeOrder.mutate({ id: l.id, askingPriceEtb: l.askingPriceEtb })}
                  className="rounded-lg bg-stone-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-900"
                >
                  {t('marketplace:placeOrder')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900">
            <CloudSun className="h-5 w-5 text-amber-600" />
            Climate & Weather Intelligence
          </h3>
          {weatherQuery.data?.available && weatherQuery.data.data?.current ? (
            <div className="text-sm text-stone-700">
              <p>
                Temp: <strong>{weatherQuery.data.data.current.temperature_2m}°C</strong> • Humidity:{' '}
                <strong>{weatherQuery.data.data.current.relative_humidity_2m}%</strong>
              </p>
              <p className="mt-1 text-xs text-stone-500">Source: {weatherQuery.data.source}</p>
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              {weatherQuery.data?.limitation ?? 'Loading weather intelligence...'}
            </p>
          )}
          {(insightsQuery.data?.insights ?? []).map((ins, i) => (
            <div key={i} className="mt-2 rounded-lg bg-stone-50 p-2 text-xs">
              <p className="font-medium text-stone-800">{ins.guidance}</p>
              <p className="text-[11px] text-stone-500">{ins.basis}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Cpu className="h-5 w-5 text-green-700" />
            {t('iot:title')}
          </h3>
          {farmId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                registerDevice.mutate();
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              <input
                required
                placeholder="Device Name"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
              />
              <input
                required
                placeholder="Device Code (e.g. POND-01)"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t('iot:registerDevice')}
              </button>
            </form>
          )}
          {issuedApiKey && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
              Save device API key (shown once): <code className="font-mono font-bold">{issuedApiKey}</code>
            </div>
          )}
          {(devicesQuery.data?.devices.length ?? 0) === 0 ? (
            <p className="text-xs text-stone-500">{t('iot:noTelemetry')}</p>
          ) : (
            <div className="space-y-2">
              {devicesQuery.data?.devices.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs">
                  <span className="font-semibold">{d.name} ({d.device_code}) • {d.status}</span>
                  <button type="button" onClick={() => rotateKey.mutate(d.id)} className="rounded bg-stone-200 px-2 py-0.5 text-[11px] font-medium">Rotate Key</button>
                </div>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); addThreshold.mutate(); }} className="flex flex-wrap gap-1.5 pt-1">
                <select value={thresholdDeviceId || devicesQuery.data?.devices[0]?.id || ''} onChange={(e) => setThresholdDeviceId(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs">
                  {devicesQuery.data?.devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <input value={thresholdSensor} onChange={(e) => setThresholdSensor(e.target.value)} className="w-28 rounded-lg border border-stone-300 px-2 py-1 text-xs" />
                <input type="number" value={thresholdMax} onChange={(e) => setThresholdMax(e.target.value)} className="w-16 rounded-lg border border-stone-300 px-2 py-1 text-xs" />
                <button type="submit" className="rounded-lg bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white">Add Max Rule</button>
              </form>
              {(alertsQuery.data?.alerts ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-900">
                  <span>{a.sensor_type}: {a.threshold_note} ({a.status})</span>
                  {a.status === 'open' && <button type="button" onClick={() => ackAlert.mutate(a.id)} className="rounded bg-white px-2 py-0.5 font-semibold ring-1 ring-red-300">Ack</button>}
                </div>
              ))}
              {(readingsQuery.data?.readings ?? []).slice(0, 5).map((r) => (
                <div key={r.id} className="flex justify-between rounded-lg bg-stone-100 px-2.5 py-1 text-[11px]">
                  <span>{r.device_name} • {r.sensor_type}</span>
                  <strong>{r.value} {r.unit}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
