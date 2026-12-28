import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_METADATA, SUPPORTED_LANGUAGES, USER_ROLES, type SupportedLanguage } from '@ethio/shared';
import { ShieldCheck, Sprout } from 'lucide-react';
import { apiFetch, saveAuthSession, type AuthUser } from '../lib/api';

interface AuthPanelProps {
  onSuccess: (user: AuthUser) => void;
  onLanguageChange: (lang: SupportedLanguage) => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ onSuccess, onLanguageChange }) => {
  const { t, i18n } = useTranslation(['auth', 'common']);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<string>('farmer');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    (i18n.language as SupportedLanguage) || 'en'
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ user: AuthUser; roles: string[]; token: string }>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        saveAuthSession(res.token, res.user, res.roles);
        onSuccess({ ...res.user, roles: res.roles });
      } else {
        const res = await apiFetch<{ user: AuthUser; roles: string[]; token: string }>('/api/v1/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: email || undefined,
            phone: phone || undefined,
            password,
            fullName,
            role,
            preferredLanguage,
          }),
        });
        saveAuthSession(res.token, res.user, res.roles);
        onLanguageChange(preferredLanguage);
        onSuccess({ ...res.user, roles: res.roles });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-800 text-amber-300">
          <Sprout className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            {mode === 'login' ? t('auth:login') : t('auth:register')}
          </h2>
          <p className="text-xs text-stone-500">
            {mode === 'login' ? t('auth:welcomeBack') : t('auth:createAccountSubtitle')}
          </p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`rounded-lg py-2 text-sm font-medium transition ${
            mode === 'login' ? 'bg-white text-green-900 shadow-xs' : 'text-stone-600'
          }`}
        >
          {t('auth:login')}
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`rounded-lg py-2 text-sm font-medium transition ${
            mode === 'register' ? 'bg-white text-green-900 shadow-xs' : 'text-stone-600'
          }`}
        >
          {t('auth:register')}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'login' ? (
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">{t('auth:emailOrPhone')}</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="abebe@example.et or +2519..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">{t('auth:fullName')}</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">Phone (+251)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">{t('auth:role')}</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">{t('auth:preferredLanguage')}</label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_METADATA[code].nativeName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-stone-700">{t('auth:password')}</label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-green-700 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
        >
          <ShieldCheck className="h-4 w-4" />
          {loading ? t('common:loading') : mode === 'login' ? t('auth:login') : t('auth:register')}
        </button>
      </form>
    </div>
  );
};
