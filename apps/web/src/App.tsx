import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LANGUAGE_METADATA,
  SUPPORTED_LANGUAGES,
  formatLocalizedDate,
  type SupportedLanguage,
} from '@ethio/shared';
import { getDirection } from '@ethio/translations';
import {
  Calendar,
  LogOut,
  RefreshCw,
  Sprout,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  apiFetch,
  clearAuthSession,
  getStoredUser,
  offlineDb,
  syncPendingOfflineOperations,
  type AuthUser,
} from './lib/api';
import { clearOfflineSessionData } from '@ethio/offline-sync';
import { AuthPanel } from './components/AuthPanel';

const LivestockModule = lazy(() => import('./components/LivestockModule').then((m) => ({ default: m.LivestockModule })));
const FarmManagementModule = lazy(() => import('./components/FarmManagementModule').then((m) => ({ default: m.FarmManagementModule })));
const VetAndAiModule = lazy(() => import('./components/VetAndAiModule').then((m) => ({ default: m.VetAndAiModule })));
const FinanceAndPassportModule = lazy(() => import('./components/FinanceAndPassportModule').then((m) => ({ default: m.FinanceAndPassportModule })));
const EcosystemModule = lazy(() => import('./components/EcosystemModule').then((m) => ({ default: m.EcosystemModule })));
const SearchKnowledgeHub = lazy(() => import('./components/SearchKnowledgeHub').then((m) => ({ default: m.SearchKnowledgeHub })));
const AdminExtensionPortal = lazy(() => import('./components/AdminExtensionPortal').then((m) => ({ default: m.AdminExtensionPortal })));
const NotificationsPanel = lazy(() => import('./components/NotificationsPanel').then((m) => ({ default: m.NotificationsPanel })));

type Tab = 'dashboard' | 'farms' | 'livestock' | 'vet_ai' | 'finance' | 'ecosystem' | 'search' | 'notifications' | 'admin_ext';

export const App: React.FC = () => {
  const { t, i18n } = useTranslation(['common', 'dashboard', 'farms', 'auth']);
  const qc = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [tab, setTab] = useState<Tab>('dashboard');
  const [calendar, setCalendar] = useState<'ethiopian' | 'gregorian'>('ethiopian');
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const lang = (i18n.language as SupportedLanguage) || 'en';
  const dir = getDirection(lang);

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
  }, [dir, lang]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const timer = setInterval(async () => {
      const count = await offlineDb.mutations.where('status').anyOf(['pending', 'failed']).count();
      setPendingCount(count);
    }, 2000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(timer);
    };
  }, []);

  const farmsQuery = useQuery({
    queryKey: ['farms'],
    queryFn: () => apiFetch<{ farms: Array<{ id: string; name: string; farm_type: string; locality_name: string | null }> }>('/api/v1/farms'),
    enabled: Boolean(user),
  });

  function handleLanguageChange(newLang: SupportedLanguage) {
    localStorage.setItem('ethio_lang', newLang);
    void i18n.changeLanguage(newLang);
  }

  async function handleSyncNow() {
    try {
      const res = await syncPendingOfflineOperations();
      setSyncMessage(`Synced: ${res.applied} applied, ${res.duplicates} deduplicated, ${res.conflicts} conflicts.`);
      const count = await offlineDb.mutations.where('status').anyOf(['pending', 'failed']).count();
      setPendingCount(count);
      void qc.invalidateQueries();
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Sync failed');
    }
  }

  function handleLogout() {
    void clearOfflineSessionData(offlineDb, user?.id);
    clearAuthSession();
    setUser(null);
    qc.clear();
  }

  const farms = farmsQuery.data?.farms ?? [];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-800 text-amber-300">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-green-950">{t('common:appName')}</h1>
              <p className="text-xs text-stone-500">{formatLocalizedDate(new Date(), lang, calendar)}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                online ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900'
              }`}
            >
              {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {online ? t('common:online') : t('common:offline')}
              {pendingCount > 0 && ` (${pendingCount})`}
            </span>

            {user && pendingCount > 0 && online && (
              <button
                type="button"
                onClick={() => void handleSyncNow()}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" /> {t('common:syncNow')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setCalendar((c) => (c === 'ethiopian' ? 'gregorian' : 'ethiopian'))}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              <Calendar className="h-3.5 w-3.5 text-green-700" />
              {calendar === 'ethiopian' ? 'EC' : 'GC'}
            </button>

            <select
              aria-label={t('common:language')}
              value={lang}
              onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
              className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800"
            >
              {SUPPORTED_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_METADATA[code].nativeName}
                </option>
              ))}
            </select>

            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <LogOut className="h-3.5 w-3.5" /> {t('auth:logout')}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {syncMessage && (
          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-xs text-green-900">
            {syncMessage}
          </div>
        )}

        {!user ? (
          <div className="py-6">
            <div className="mb-8 text-center">
              <h2 className="text-2xl font-bold text-green-950 sm:text-3xl">{t('common:tagline')}</h2>
              <p className="mt-2 text-sm text-stone-600">
                7 Ethiopian Languages • Offline-First PWA • 6 Livestock Species • Ed25519 Credit Passport
              </p>
            </div>
            <AuthPanel onSuccess={(u) => setUser(u)} onLanguageChange={handleLanguageChange} />
          </div>
        ) : (
          <div className="space-y-6">
            <nav className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
              {(
                [
                  ['dashboard', t('dashboard:title')],
                  ['farms', t('farms:title')],
                  ['livestock', t('livestock:title')],
                  ['vet_ai', 'Vet & AI'],
                  ['finance', 'Finance & Credit Passport'],
                  ['ecosystem', 'Marketplace, IoT & Climate'],
                  ['search', 'Search & Knowledge'],
                  ['notifications', 'Notifications'],
                  ['admin_ext', 'Admin, Extension & Sync'],
                ] as Array<[Tab, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    tab === id
                      ? 'bg-green-800 text-white shadow-xs'
                      : 'bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {tab === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                    <p className="text-xs text-stone-500">{t('dashboard:totalFarms')}</p>
                    <p className="mt-1 text-2xl font-bold text-green-900">{farms.length}</p>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                    <p className="text-xs text-stone-500">{t('common:pendingChanges')}</p>
                    <p className="mt-1 text-2xl font-bold text-amber-700">{pendingCount}</p>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                    <p className="text-xs text-stone-500">Account</p>
                    <p className="mt-1 text-sm font-bold text-stone-900">{user.full_name}</p>
                    <p className="text-xs text-stone-500">{(user.roles ?? ['farmer']).join(', ')}</p>
                  </div>
                </div>
              </div>
            )}

            <Suspense fallback={<div className="rounded-xl bg-white p-6 text-sm text-stone-500">{t('common:loading')}</div>}>
              {tab === 'farms' && <FarmManagementModule userId={user.id} farms={farms} />}

              {tab === 'livestock' && <LivestockModule userId={user.id} farms={farms} />}
              {tab === 'vet_ai' && (
                <VetAndAiModule farmId={farms[0]?.id} userRoles={user.roles ?? ['farmer']} language={lang} />
              )}
              {tab === 'finance' && <FinanceAndPassportModule farmId={farms[0]?.id} language={lang} />}
              {tab === 'ecosystem' && <EcosystemModule farmId={farms[0]?.id} />}
              {tab === 'search' && <SearchKnowledgeHub />}
              {tab === 'notifications' && <NotificationsPanel />}
              {tab === 'admin_ext' && (
                <AdminExtensionPortal userId={user.id} farmId={farms[0]?.id} userRoles={user.roles ?? ['farmer']} />
              )}
            </Suspense>
          </div>
        )}
      </main>
    </div>
  );
};
