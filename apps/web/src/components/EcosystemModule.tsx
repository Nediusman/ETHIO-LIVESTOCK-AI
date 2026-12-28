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
  const [locationName, setLocationName] = useState('Addis Ababa');
  const [deviceName, setDeviceName] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [issuedApiKey, setIssuedApiKey] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);

  const listingsQuery = useQuery({
    queryKey: ['marketplace-listings'],
    queryFn: () =>
      apiFetch<{
        listings: Array<{
          id: string;
          title: string;
          category: string;
          askingPriceEtb: number;
          location_name: string;
        }>;
      }>('/api/v1/marketplace/listings'),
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
                <div key={d.id} className="flex justify-between rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs">
                  <span className="font-semibold">{d.name} ({d.device_code})</span>
                  <span className="text-green-700">{d.status}</span>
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
