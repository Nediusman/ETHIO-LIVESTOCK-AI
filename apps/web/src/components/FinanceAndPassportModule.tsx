import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, type SupportedLanguage } from '@ethio/shared';
import { BadgeCheck, Download, FileCheck2, PieChart, Printer, Share2, ShieldAlert, Wallet } from 'lucide-react';
import { apiFetch, resolveApiUrl } from '../lib/api';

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

  // Budget & Invoice state
  const [budgetCat, setBudgetCat] = useState('feed');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [invCustomer, setInvCustomer] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [payAmount, setPayAmount] = useState('');

  // Credit Passport & Sharing state
  const [consent, setConsent] = useState(false);
  const [shareRecipient, setShareRecipient] = useState('');
  const [shareType, setShareType] = useState<'bank' | 'mfi' | 'cooperative' | 'government'>('bank');
  const [sharePurpose, setSharePurpose] = useState('Agricultural credit assessment');
  const [selectedPassportId, setSelectedPassportId] = useState<string | null>(null);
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
      apiFetch<{
        totalIncome: number;
        totalExpenses: number;
        netProfit: number;
        outstandingInvoicesEtb: number;
        transactionCount: number;
      }>('/api/v1/finance/summary'),
  });

  const budgetsQuery = useQuery({
    queryKey: ['finance-budgets'],
    queryFn: () =>
      apiFetch<{ budgets: Array<{ id: string; category: string; planned: number; actual: number; remaining: number }> }>(
        '/api/v1/finance/budgets'
      ),
  });

  const invoicesQuery = useQuery({
    queryKey: ['finance-invoices'],
    queryFn: () =>
      apiFetch<{ invoices: Array<{ id: string; invoice_number: string; customer_name: string; total: number; status: string }> }>(
        '/api/v1/finance/invoices'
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

  const sharesQuery = useQuery({
    queryKey: ['passport-shares', selectedPassportId],
    queryFn: () =>
      apiFetch<{
        shares: Array<{ id: string; recipient_name: string; recipient_type: string; withdrawn_at: string | null }>;
      }>(`/api/v1/credit-passports/${selectedPassportId}/shares`),
    enabled: Boolean(selectedPassportId),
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
      void qc.invalidateQueries({ queryKey: ['finance-budgets'] });
    },
  });

  const addBudget = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/finance/budgets', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          category: budgetCat,
          periodLabel: new Date().toISOString().slice(0, 7),
          plannedAmount: Number(budgetAmount),
        }),
      }),
    onSuccess: () => {
      setBudgetAmount('');
      void qc.invalidateQueries({ queryKey: ['finance-budgets'] });
    },
  });

  const createInvoice = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/finance/invoices', {
        method: 'POST',
        body: JSON.stringify({ farmId, customerName: invCustomer, amount: Number(invAmount), taxRatePercent: 0 }),
      }),
    onSuccess: () => {
      setInvCustomer('');
      setInvAmount('');
      void qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      void qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const recordPayment = useMutation({
    mutationFn: (invoiceId: string) =>
      apiFetch(`/api/v1/finance/invoices/${invoiceId}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payAmount) }),
      }),
    onSuccess: () => {
      setPayAmount('');
      void qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      void qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const issuePassport = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/credit-passports/issue', {
        method: 'POST',
        body: JSON.stringify({ farmId, consentGranted: consent, includeVetHistory: true, validityDays: 90 }),
      }),
    onSuccess: () => {
      setConsent(false);
      void qc.invalidateQueries({ queryKey: ['credit-passports'] });
    },
  });

  const sharePassport = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/credit-passports/${selectedPassportId}/share`, {
        method: 'POST',
        body: JSON.stringify({ recipientName: shareRecipient, recipientType: shareType, purpose: sharePurpose }),
      }),
    onSuccess: () => {
      setShareRecipient('');
      void qc.invalidateQueries({ queryKey: ['passport-shares', selectedPassportId] });
    },
  });

  const withdrawShare = useMutation({
    mutationFn: (shareId: string) =>
      apiFetch(`/api/v1/credit-passports/shares/${shareId}/withdraw`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['passport-shares', selectedPassportId] });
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
      setVerifyResult({ authentic: false, reason: err instanceof Error ? err.message : 'Verification failed' });
    }
  }

  const summary = summaryQuery.data;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"><p className="text-xs text-stone-500">{t('finance:income')}</p><p className="mt-1 text-xl font-bold text-green-800">{formatCurrency(summary?.totalIncome ?? 0, 'ETB', language)}</p></div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"><p className="text-xs text-stone-500">{t('finance:expense')}</p><p className="mt-1 text-xl font-bold text-amber-800">{formatCurrency(summary?.totalExpenses ?? 0, 'ETB', language)}</p></div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"><p className="text-xs text-stone-500">{t('finance:profitAndLoss')}</p><p className="mt-1 text-xl font-bold text-stone-900">{formatCurrency(summary?.netProfit ?? 0, 'ETB', language)}</p></div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"><p className="text-xs text-stone-500">Outstanding Invoices</p><p className="mt-1 text-xl font-bold text-stone-800">{formatCurrency(summary?.outstandingInvoicesEtb ?? 0, 'ETB', language)}</p></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><Wallet className="h-5 w-5 text-green-700" /> {t('finance:addTransaction')}</h3>
            <div className="flex gap-1.5">
              <a href={resolveApiUrl('/api/v1/finance/export.csv')} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1 text-xs font-medium hover:bg-stone-100"><Download className="h-3 w-3" /> CSV</a>
              <a href={resolveApiUrl('/api/v1/finance/export.xls')} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1 text-xs font-medium hover:bg-stone-100"><Download className="h-3 w-3" /> Excel</a>
              <a href={resolveApiUrl('/api/v1/finance/export.pdf')} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1 text-xs font-medium hover:bg-stone-100"><Download className="h-3 w-3" /> PDF</a>
            </div>
          </div>
          {farmId && (
            <form onSubmit={(e) => { e.preventDefault(); addTx.mutate(); }} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select value={txType} onChange={(e) => setTxType(e.target.value as 'income' | 'expense')} className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm">
                  <option value="income">{t('finance:income')}</option>
                  <option value="expense">{t('finance:expense')}</option>
                </select>
                <input required placeholder={t('finance:category')} value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
              </div>
              <input required type="number" step="0.01" placeholder={t('finance:amountEtb')} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
              <input required placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">{t('finance:addTransaction')}</button>
            </form>
          )}

          <div className="border-t border-stone-200 pt-3">
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><PieChart className="h-4 w-4 text-amber-700" /> Budgets (Actual vs Planned)</h4>
            {farmId && (
              <form onSubmit={(e) => { e.preventDefault(); addBudget.mutate(); }} className="mb-2 flex gap-2">
                <input required placeholder="Category" value={budgetCat} onChange={(e) => setBudgetCat(e.target.value)} className="w-32 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs" />
                <input required type="number" placeholder="Planned ETB" value={budgetAmount} onChange={(e) => setBudgetAmount(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs" />
                <button type="submit" className="rounded-xl bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white">Set Budget</button>
              </form>
            )}
            {(budgetsQuery.data?.budgets ?? []).map((b) => (
              <div key={b.id} className="flex justify-between rounded-lg bg-stone-50 px-3 py-1.5 text-xs">
                <span>{b.category}</span>
                <span>{b.actual} / {b.planned} ETB</span>
              </div>
            ))}
          </div>

          <div className="border-t border-stone-200 pt-3">
            <h4 className="mb-2 text-sm font-semibold">{t('finance:invoices')} & Partial Payments</h4>
            {farmId && (
              <form onSubmit={(e) => { e.preventDefault(); createInvoice.mutate(); }} className="mb-2 flex gap-2">
                <input required placeholder="Customer Name" value={invCustomer} onChange={(e) => setInvCustomer(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs" />
                <input required type="number" placeholder="Total ETB" value={invAmount} onChange={(e) => setInvAmount(e.target.value)} className="w-28 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Create</button>
              </form>
            )}
            {(invoicesQuery.data?.invoices ?? []).map((inv) => (
              <div key={inv.id} className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs">
                <span><strong>{inv.invoice_number}</strong> • {inv.customer_name} • {inv.total} ETB ({inv.status})</span>
                {inv.status !== 'paid' && (
                  <div className="flex gap-1">
                    <input type="number" placeholder="Pay ETB" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-20 rounded border border-stone-300 px-2 py-0.5 text-xs" />
                    <button type="button" onClick={() => recordPayment.mutate(inv.id)} className="rounded bg-green-700 px-2 py-0.5 text-white">Pay</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><FileCheck2 className="h-5 w-5 text-green-700" /> {t('creditPassport:title')}</h3>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium"><Printer className="h-3.5 w-3.5" /> Print</button>
          </div>
          <p className="rounded-lg bg-stone-100 p-2.5 text-xs text-stone-600">{t('creditPassport:disclaimer')}</p>

          {farmId && (
            <div className="space-y-2.5">
              <label className="flex items-start gap-2 text-xs text-stone-700">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 rounded border-stone-300" />
                <span>{t('creditPassport:consentLabel')}</span>
              </label>
              <button type="button" disabled={!consent || issuePassport.isPending} onClick={() => issuePassport.mutate()} className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {t('creditPassport:issuePassport')}
              </button>
            </div>
          )}

          <div className="space-y-2">
            {(passportsQuery.data?.passports ?? []).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <div>
                  <p className="font-bold text-stone-900">{p.passport_code}</p>
                  <p className="text-stone-500">SHA-256: {p.canonical_hash.slice(0, 16)}...</p>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setSelectedPassportId(p.id)} className="inline-flex items-center gap-1 rounded-lg bg-stone-200 px-2.5 py-1 font-semibold"><Share2 className="h-3 w-3" /> Share</button>
                  <button type="button" onClick={() => { setVerifyCode(p.passport_code); void handleVerify(p.passport_code); }} className="rounded-lg bg-green-100 px-2.5 py-1 font-semibold text-green-900">{t('creditPassport:verifyQr')}</button>
                </div>
              </div>
            ))}
          </div>

          {selectedPassportId && (
            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <p className="font-bold">Controlled Sharing Permissions</p>
              <form onSubmit={(e) => { e.preventDefault(); sharePassport.mutate(); }} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <input required placeholder="Bank / MFI / Coop Name" value={shareRecipient} onChange={(e) => setShareRecipient(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5" />
                <input required placeholder="Purpose" value={sharePurpose} onChange={(e) => setSharePurpose(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5" />
                <select value={shareType} onChange={(e) => setShareType(e.target.value as 'bank' | 'mfi' | 'cooperative' | 'government')} className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
                  <option value="bank">Bank</option>
                  <option value="mfi">Microfinance (MFI)</option>
                  <option value="cooperative">Cooperative</option>
                  <option value="government">Government</option>
                </select>
                <button type="submit" className="rounded-lg bg-green-800 px-3 py-1.5 font-semibold text-white">Grant Access</button>
              </form>
              {(sharesQuery.data?.shares ?? []).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1">
                  <span>{s.recipient_name} ({s.recipient_type}) {s.withdrawn_at ? '— Withdrawn' : ''}</span>
                  {!s.withdrawn_at && <button type="button" onClick={() => withdrawShare.mutate(s.id)} className="text-red-700 hover:underline">Withdraw</button>}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-stone-200 pt-3">
            <div className="flex gap-2">
              <input placeholder="ELP-2026-XXXXXXXX" value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm" />
              <button type="button" onClick={() => void handleVerify(verifyCode)} className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white">{t('creditPassport:verifyQr')}</button>
            </div>
            {verifyResult && (
              <div className={`mt-3 rounded-xl border p-3 text-xs ${verifyResult.authentic ? 'border-green-300 bg-green-50 text-green-900' : 'border-red-300 bg-red-50 text-red-900'}`}>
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
