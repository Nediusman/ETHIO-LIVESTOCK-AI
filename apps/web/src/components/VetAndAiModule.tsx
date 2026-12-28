import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupportedLanguage } from '@ethio/shared';
import { AlertTriangle, Bot, Stethoscope, TrendingUp } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const VetAndAiModule: React.FC<{
  farmId?: string;
  userRoles: string[];
  language: SupportedLanguage;
}> = ({ farmId, userRoles, language }) => {
  const { t } = useTranslation(['veterinary', 'ai']);
  const qc = useQueryClient();
  const [symptomsText, setSymptomsText] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'emergency'>('medium');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiReply, setAiReply] = useState<{ answer: string; disclaimer: string; provider: string } | null>(null);

  const isVet = userRoles.includes('veterinarian') || userRoles.includes('super_admin');

  const concernsQuery = useQuery({
    queryKey: ['vet-concerns'],
    queryFn: () =>
      apiFetch<{
        reports: Array<{
          id: string;
          symptoms: string[];
          severity: string;
          status_level: string;
          diagnosis: string | null;
        }>;
      }>('/api/v1/veterinary/concerns'),
  });

  const forecastQuery = useQuery({
    queryKey: ['ai-forecast'],
    queryFn: () =>
      apiFetch<{
        productType: string;
        forecast: {
          sufficientData: boolean;
          predictedValue: number | null;
          lowerBound: number | null;
          upperBound: number | null;
          confidence: number;
          limitations: string[];
        };
      }>('/api/v1/ai/forecast?productType=milk_liters&days=30'),
  });

  const reportConcern = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/veterinary/concerns', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          symptoms: symptomsText.split(',').map((s) => s.trim()).filter(Boolean),
          severity,
        }),
      }),
    onSuccess: () => {
      setSymptomsText('');
      void qc.invalidateQueries({ queryKey: ['vet-concerns'] });
    },
  });

  const askAi = useMutation({
    mutationFn: () =>
      apiFetch<{ answer: string; disclaimer: string; provider: string }>('/api/v1/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ question: aiQuestion, language }),
      }),
    onSuccess: (res) => {
      setAiReply(res);
    },
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 font-semibold text-stone-900">
          <Stethoscope className="h-5 w-5 text-green-700" />
          {t('veterinary:title')}
        </h3>
        <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          {t('veterinary:vetOnlyNotice')}
        </p>

        {farmId && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reportConcern.mutate();
            }}
            className="space-y-2.5"
          >
            <input
              required
              placeholder="Symptoms (comma-separated, e.g. fever, lethargy)"
              value={symptomsText}
              onChange={(e) => setSymptomsText(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'emergency')}
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="emergency">Emergency</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
              >
                {t('veterinary:reportConcern')}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {(concernsQuery.data?.reports ?? []).map((r) => (
            <div key={r.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  {r.symptoms.join(', ')}
                </span>
                <span className="rounded-full bg-stone-200 px-2 py-0.5">{r.status_level}</span>
              </div>
              {r.diagnosis && <p className="mt-1 text-green-900">Diagnosis: {r.diagnosis}</p>}
              {isVet && !r.diagnosis && (
                <p className="mt-1 text-stone-500">Vet review pending (use API /diagnose to record clinical assessment).</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Bot className="h-5 w-5 text-green-700" />
            {t('ai:title')}
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAi.mutate();
            }}
            className="flex gap-2"
          >
            <input
              required
              placeholder={t('ai:askPlaceholder')}
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={askAi.isPending}
              className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-900"
            >
              {t('ai:send')}
            </button>
          </form>

          {aiReply && (
            <div className="space-y-2 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-stone-800">
              <p>{aiReply.answer}</p>
              <p className="text-xs font-medium text-amber-900">{aiReply.disclaimer}</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-stone-900">
            <TrendingUp className="h-5 w-5 text-amber-700" />
            {t('ai:forecasting')}
          </h3>
          {forecastQuery.data?.forecast.sufficientData ? (
            <div className="text-sm text-stone-700">
              <p className="font-semibold text-green-900">
                30-Day Milk Forecast: {forecastQuery.data.forecast.predictedValue} L
              </p>
              <p className="text-xs text-stone-500">
                95% Interval: [{forecastQuery.data.forecast.lowerBound}, {forecastQuery.data.forecast.upperBound}] • Confidence: {Math.round(forecastQuery.data.forecast.confidence * 100)}%
              </p>
            </div>
          ) : (
            <p className="text-xs text-stone-600">{t('ai:insufficientData')}</p>
          )}
        </div>
      </div>
    </div>
  );
};
