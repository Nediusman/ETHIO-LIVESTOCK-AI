import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, type SupportedLanguage } from '@ethio/shared';
import { BadgeCheck, Download, FileCheck2, ShieldAlert, Wallet } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const FinanceAndPassportModule: React.FC<{
  farmId?: string;
  language: SupportedLanguage;
}> = ({ farmId, language }) => {
  const { t } = useTranslation(['finance', 'creditPassport']);
  const qc = useQueryClient();
  const [txType, setTxType] = useState<'income' | 'expense'>('income');
  const [category, setCategory] = useState('milk_sales');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [consent, setConsent] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    authentic: boolean;
    reason?: string | null;
    canonicalHash?: string;
    publicSummary?: Record<string, unknown>;
  } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['finance-summary'],
    queryFn: () =>
      apiFetch<{ totalIncome: number; totalExpenses: number; netProfit: number; transactionCount: number }>(
        '/api/v1/finance/summary'
      ),
  });

  const passportsQuery = useQuery({
    queryKey: ['credit-passports'],
    queryFn: () =>
      apiFetch<{
        passports: Array<{
          id: string;
          passport_code: string;
          status: string;
          canonical_hash: string;
          issued_at: string;
          expires_at: string;
        }>;
      }>('/api/v1/credit-passports'),
  });

  const addTx = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/finance/transactions', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          type: txType,
          category,
          amount: Number(amount),
          description,
          idempotencyKey: crypto.randomUUID(),
        }),
      }),
    onSuccess: () => {
      setAmount('');
      setDescription('');
      void qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const issuePassport = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/credit-passports/issue', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          consentGranted: consent,
          includeVetHistory: true,
          validityDays: 90,
        }),
      }),
    onSuccess: () => {
      setConsent(false);
      void qc.invalidateQueries({ queryKey: ['credit-passports'] });
    },
  });

  async function handleVerify(codeToCheck: string) {
    try {
      const res = await apiFetch<{
        authentic: boolean;
        reason?: string | null;
        canonicalHash?: string;
        publicSummary?: Record<string, unknown>;
      }>(`/api/v1/verification/passport/${encodeURIComponent(codeToCheck)}`);
      setVerifyResult(res);
    } catch (err) {
      setVerifyResult({
        authentic: false,
        reason: err instanceof Error ? err.message : 'Verification failed',
      });
    }
  }

  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-stone-500">{t('finance:income')}</p>
          <p className="mt-1 text-xl font-bold text-green-800">
            {formatCurrency(summary?.totalIncome ?? 0, 'ETB', language)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-stone-500">{t('finance:expense')}</p>
          <p className="mt-1 text-xl font-bold text-amber-800">
            {formatCurrency(summary?.totalExpenses ?? 0, 'ETB', language)}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-stone-500">{t('finance:profitAndLoss')}</p>
          <p className="mt-1 text-xl font-bold text-stone-900">
            {formatCurrency(summary?.netProfit ?? 0, 'ETB', language)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900">
              <Wallet className="h-5 w-5 text-green-700" />
              {t('finance:addTransaction')}
            </h3>
            <a
              href="/api/v1/finance/export.csv"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              <Download className="h-3.5 w-3.5" /> {t('finance:exportCsv')}
            </a>
          </div>
          {farmId ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTx.mutate();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'income' | 'expense')}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="income">{t('finance:income')}</option>
                  <option value="expense">{t('finance:expense')}</option>
                </select>
                <input
                  required
                  placeholder={t('finance:category')}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                required
                type="number"
                step="0.01"
                placeholder={t('finance:amountEtb')}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
              >
                {t('finance:addTransaction')}
              </button>
            </form>
          ) : (
            <p className="text-xs text-stone-500">Register a farm first to record financial transactions.</p>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <FileCheck2 className="h-5 w-5 text-green-700" />
            {t('creditPassport:title')}
          </h3>
          <p className="rounded-lg bg-stone-100 p-2.5 text-xs text-stone-600">
            {t('creditPassport:disclaimer')}
          </p>

          {farmId && (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-stone-300"
                />
                <span>{t('creditPassport:consentLabel')}</span>
              </label>
              <button
                type="button"
                disabled={!consent || issuePassport.isPending}
                onClick={() => issuePassport.mutate()}
                className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-50"
              >
                {t('creditPassport:issuePassport')}
              </button>
            </div>
          )}

          <div className="space-y-2">
            {(passportsQuery.data?.passports ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <div>
                  <p className="font-bold text-stone-900">{p.passport_code}</p>
                  <p className="text-stone-500">SHA-256: {p.canonical_hash.slice(0, 16)}...</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyCode(p.passport_code);
                    void handleVerify(p.passport_code);
                  }}
                  className="rounded-lg bg-green-100 px-2.5 py-1 font-semibold text-green-900"
                >
                  {t('creditPassport:verifyQr')}
                </button>
              </div>
            ))}
          </div>

          <div className="border-t border-stone-200 pt-3">
            <div className="flex gap-2">
              <input
                placeholder="ELP-2026-XXXXXXXX"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void handleVerify(verifyCode)}
                className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white"
              >
                {t('creditPassport:verifyQr')}
              </button>
            </div>
            {verifyResult && (
              <div
                className={`mt-3 rounded-xl border p-3 text-xs ${
                  verifyResult.authentic
                    ? 'border-green-300 bg-green-50 text-green-900'
                    : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {verifyResult.authentic ? <BadgeCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                  {verifyResult.authentic ? t('creditPassport:authentic') : t('creditPassport:tampered')}
                </div>
                {verifyResult.reason && <p className="mt-1">{verifyResult.reason}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
