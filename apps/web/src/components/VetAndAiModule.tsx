import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LivestockSpecies, SupportedLanguage } from '@ethio/shared';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Camera,
  CheckCircle2,
  Lightbulb,
  Mic,
  ShieldAlert,
  Stethoscope,
  Syringe,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

type VetAiSubTab = 'consultations' | 'appointments' | 'vaccines_vets' | 'ai_assistant' | 'forecast_risk';

export const VetAndAiModule: React.FC<{
  farmId?: string;
  userRoles: string[];
  language: SupportedLanguage;
}> = ({ farmId, userRoles, language }) => {
  const { t } = useTranslation(['veterinary', 'ai']);
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<VetAiSubTab>('consultations');

  // Concern & Diagnosis state
  const [symptomsText, setSymptomsText] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'emergency'>('medium');
  const [diagReportId, setDiagReportId] = useState<string | null>(null);
  const [diagnosisText, setDiagnosisText] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');

  // Appointments state
  const [selectedVetId, setSelectedVetId] = useState('');
  const [apptDate, setApptDate] = useState('');
  const [apptReason, setApptReason] = useState('');

  // Vet profile & Vaccination state
  const [licenseNumber, setLicenseNumber] = useState('');
  const [specialization, setSpecialization] = useState('Large & Small Ruminants');
  const [vaccineName, setVaccineName] = useState('FMD Polyvalent Inactivated Vaccine (NVI)');

  // AI state
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiReply, setAiReply] = useState<{ answer: string; disclaimer: string; provider: string } | null>(null);
  const [forecastMetric, setForecastMetric] = useState('milk_liters');
  const [imageObs, setImageObs] = useState<{ preliminaryObservations: string[]; disclaimer: string } | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const isVet = userRoles.includes('veterinarian') || userRoles.includes('super_admin');
  const isAdmin = userRoles.some((r) => ['super_admin', 'federal_admin', 'regional_admin'].includes(r));

  const dashboardQuery = useQuery({
    queryKey: ['vet-dashboard'],
    queryFn: () =>
      apiFetch<{
        dashboard: {
          totalFarms: number;
          pendingDiagnosisReviews: number;
          activeTreatments: number;
          upcomingAppointments: number;
          vaccinationsLogged: number;
        };
      }>('/api/v1/veterinary/dashboard'),
  });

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
          treatment_plan: string | null;
        }>;
      }>('/api/v1/veterinary/concerns'),
  });

  const profilesQuery = useQuery({
    queryKey: ['vet-profiles'],
    queryFn: () =>
      apiFetch<{
        profiles: Array<{
          id: string;
          user_id: string;
          full_name: string;
          license_number: string;
          specialization: string | null;
          verification_status: string;
        }>;
      }>('/api/v1/veterinary/profiles'),
  });

  const appointmentsQuery = useQuery({
    queryKey: ['vet-appointments'],
    queryFn: () =>
      apiFetch<{
        appointments: Array<{ id: string; scheduled_at: string; reason: string; status: string }>;
      }>('/api/v1/veterinary/appointments'),
  });

  const vaccinationsQuery = useQuery({
    queryKey: ['vet-vaccinations'],
    queryFn: () =>
      apiFetch<{
        vaccinations: Array<{ id: string; vaccine_name: string; administered_at: string }>;
      }>('/api/v1/veterinary/vaccinations'),
  });

  const recommendationsQuery = useQuery({
    queryKey: ['ai-recommendations'],
    queryFn: () =>
      apiFetch<{
        recommendations: Array<{
          category: string;
          recommendation: string;
          rationale: string;
          limitations: string;
          requiresVetReview: boolean;
        }>;
      }>('/api/v1/ai/recommendations'),
  });

  const forecastQuery = useQuery({
    queryKey: ['ai-forecast', forecastMetric],
    queryFn: () =>
      apiFetch<{
        productType: string;
        observationCount: number;
        forecast: {
          sufficientData: boolean;
          predictedValue: number | null;
          lowerBound: number | null;
          upperBound: number | null;
          confidence: number;
          limitations: string[];
        };
      }>(`/api/v1/ai/forecast?productType=${forecastMetric}&days=30`),
  });

  const riskQuery = useQuery({
    queryKey: ['ai-disease-risk'],
    queryFn: () =>
      apiFetch<{
        assessment: { riskLevel: string; score: number; indicators: string[]; disclaimer: string };
      }>('/api/v1/ai/disease-risk'),
  });

  const speechCapsQuery = useQuery({
    queryKey: ['ai-speech-caps'],
    queryFn: () =>
      apiFetch<{ capabilities: Record<string, { sttSupported: boolean; ttsSupported: boolean; bcp47: string; note: string }> }>(
        '/api/v1/ai/speech-capabilities'
      ),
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
      void qc.invalidateQueries({ queryKey: ['vet-dashboard'] });
    },
  });

  const submitDiagnosis = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/veterinary/diagnose', {
        method: 'POST',
        body: JSON.stringify({
          diseaseReportId: diagReportId,
          diagnosis: diagnosisText,
          statusLevel: 'vet_assessed',
          treatmentPlan,
          medications: medName ? [{ name: medName, dosage: medDosage || 'As directed', durationDays: 5 }] : [],
        }),
      }),
    onSuccess: () => {
      setDiagReportId(null);
      setDiagnosisText('');
      setTreatmentPlan('');
      setMedName('');
      setMedDosage('');
      void qc.invalidateQueries({ queryKey: ['vet-concerns'] });
      void qc.invalidateQueries({ queryKey: ['vet-dashboard'] });
    },
  });

  const bookAppointment = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/veterinary/appointments', {
        method: 'POST',
        body: JSON.stringify({
          farmId,
          veterinarianId: selectedVetId,
          scheduledAt: new Date(apptDate).toISOString(),
          reason: apptReason,
        }),
      }),
    onSuccess: () => {
      setApptReason('');
      void qc.invalidateQueries({ queryKey: ['vet-appointments'] });
      void qc.invalidateQueries({ queryKey: ['vet-dashboard'] });
    },
  });

  const updateApptStatus = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      apiFetch(`/api/v1/veterinary/appointments/${input.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: input.status }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['vet-appointments'] });
    },
  });

  const registerVetProfile = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/veterinary/profiles', {
        method: 'POST',
        body: JSON.stringify({ licenseNumber, specialization }),
      }),
    onSuccess: () => {
      setLicenseNumber('');
      void qc.invalidateQueries({ queryKey: ['vet-profiles'] });
    },
  });

  const verifyVet = useMutation({
    mutationFn: (input: { id: string; status: 'verified' | 'rejected' }) =>
      apiFetch(`/api/v1/veterinary/profiles/${input.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ status: input.status }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['vet-profiles'] });
    },
  });

  const logVaccination = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/veterinary/vaccinations', {
        method: 'POST',
        body: JSON.stringify({ farmId, vaccineName }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['vet-vaccinations'] });
      void qc.invalidateQueries({ queryKey: ['vet-dashboard'] });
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

  function startVoiceInput() {
    const cap = speechCapsQuery.data?.capabilities?.[language];
    if (cap && !cap.sttSupported) {
      setVoiceNotice(cap.note);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; start: () => void };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceNotice('Browser Web Speech API not available on this device.');
      return;
    }
    const rec = new Rec();
    rec.lang = cap?.bcp47 ?? 'en-US';
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) setAiQuestion(text);
    };
    rec.start();
  }

  async function handleImageUpload(file: File | undefined) {
    if (!file) return;
    const res = await apiFetch<{ preliminaryObservations: string[]; disclaimer: string }>('/api/v1/ai/image-observe', {
      method: 'POST',
      body: JSON.stringify({ species: 'cattle' as LivestockSpecies, fileName: file.name, byteSize: file.size }),
    });
    setImageObs(res);
  }

  const dash = dashboardQuery.data?.dashboard;

  return (
    <div className="space-y-5">
      {dash && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs"><span className="text-stone-500">Farms</span><p className="text-lg font-bold text-green-900">{dash.totalFarms}</p></div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs"><span className="text-stone-500">Pending Reviews</span><p className="text-lg font-bold text-amber-800">{dash.pendingDiagnosisReviews}</p></div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs"><span className="text-stone-500">Active Treatments</span><p className="text-lg font-bold text-stone-900">{dash.activeTreatments}</p></div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs"><span className="text-stone-500">Appointments</span><p className="text-lg font-bold text-stone-900">{dash.upcomingAppointments}</p></div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 text-xs"><span className="text-stone-500">Vaccinations</span><p className="text-lg font-bold text-green-800">{dash.vaccinationsLogged}</p></div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {(
          [
            ['consultations', 'Consultations & Diagnosis'],
            ['appointments', 'Appointments'],
            ['vaccines_vets', 'Vaccinations & Vets'],
            ['ai_assistant', 'AI Assistant & Voice'],
            ['forecast_risk', 'Forecasting & Risk'],
          ] as Array<[VetAiSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
              subTab === id ? 'bg-green-800 text-white' : 'bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'consultations' && (
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 font-semibold text-stone-900">
            <Stethoscope className="h-5 w-5 text-green-700" />
            {t('veterinary:title')}
          </h3>
          <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">{t('veterinary:vetOnlyNotice')}</p>

          {farmId && (
            <form onSubmit={(e) => { e.preventDefault(); reportConcern.mutate(); }} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Symptoms (comma-separated, e.g. fever, coughing)"
                value={symptomsText}
                onChange={(e) => setSymptomsText(e.target.value)}
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <select value={severity} onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'emergency')} className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="emergency">Emergency</option>
              </select>
              <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">
                {t('veterinary:reportConcern')}
              </button>
            </form>
          )}

          <div className="space-y-2">
            {(concernsQuery.data?.reports ?? []).map((r) => (
              <div key={r.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> {r.symptoms.join(', ')}</span>
                  <span className="rounded-full bg-stone-200 px-2 py-0.5">{r.status_level}</span>
                </div>
                {r.diagnosis && <p className="mt-1 text-green-900"><strong>Diagnosis:</strong> {r.diagnosis} • {r.treatment_plan}</p>}
                {isVet && !r.diagnosis && (
                  <button
                    type="button"
                    onClick={() => setDiagReportId(r.id)}
                    className="mt-2 rounded-lg bg-green-800 px-3 py-1 font-semibold text-white"
                  >
                    Record Clinical Diagnosis
                  </button>
                )}
              </div>
            ))}
          </div>

          {isVet && diagReportId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitDiagnosis.mutate();
              }}
              className="space-y-2.5 rounded-xl border border-green-300 bg-green-50 p-4"
            >
              <h4 className="text-sm font-bold text-green-950">Veterinary Clinical Diagnosis & Prescription</h4>
              <input required placeholder="Clinical Diagnosis" value={diagnosisText} onChange={(e) => setDiagnosisText(e.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
              <textarea required placeholder="Treatment Plan" value={treatmentPlan} onChange={(e) => setTreatmentPlan(e.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Medication Name (optional)" value={medName} onChange={(e) => setMedName(e.target.value)} className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
                <input placeholder="Dosage (e.g. 10ml IM)" value={medDosage} onChange={(e) => setMedDosage(e.target.value)} className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-xs font-semibold text-white">Submit Diagnosis</button>
                <button type="button" onClick={() => setDiagReportId(null)} className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {subTab === 'appointments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form onSubmit={(e) => { e.preventDefault(); bookAppointment.mutate(); }} className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900">
              <CalendarClock className="h-5 w-5 text-green-700" /> Request Veterinary Appointment
            </h3>
            <select required value={selectedVetId} onChange={(e) => setSelectedVetId(e.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm">
              <option value="">Select Veterinarian...</option>
              {(profilesQuery.data?.profiles ?? []).map((p) => (
                <option key={p.id} value={p.user_id}>{p.full_name} ({p.verification_status})</option>
              ))}
            </select>
            <input required type="datetime-local" value={apptDate} onChange={(e) => setApptDate(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
            <input required placeholder="Reason for visit" value={apptReason} onChange={(e) => setApptReason(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
            <button type="submit" disabled={!farmId} className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              Schedule Appointment
            </button>
          </form>
          <div className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="font-semibold text-stone-900">{t('veterinary:appointments')}</h3>
            {(appointmentsQuery.data?.appointments ?? []).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl bg-stone-50 p-3 text-xs">
                <div>
                  <p className="font-semibold">{a.reason}</p>
                  <p className="text-stone-500">{new Date(a.scheduled_at).toLocaleString()} • {a.status}</p>
                </div>
                <div className="flex gap-1">
                  {isVet && a.status === 'requested' && (
                    <button type="button" onClick={() => updateApptStatus.mutate({ id: a.id, status: 'confirmed' })} className="rounded-lg bg-green-700 px-2 py-1 text-white">Confirm</button>
                  )}
                  {a.status !== 'cancelled' && (
                    <button type="button" onClick={() => updateApptStatus.mutate({ id: a.id, status: 'cancelled' })} className="rounded-lg bg-stone-200 px-2 py-1">Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'vaccines_vets' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><Syringe className="h-5 w-5 text-green-700" /> {t('veterinary:vaccinations')}</h3>
            {farmId && (
              <form onSubmit={(e) => { e.preventDefault(); logVaccination.mutate(); }} className="flex gap-2">
                <input required value={vaccineName} onChange={(e) => setVaccineName(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm" />
                <button type="submit" className="rounded-xl bg-green-800 px-4 py-2 text-xs font-semibold text-white">Log Vaccination</button>
              </form>
            )}
            {(vaccinationsQuery.data?.vaccinations ?? []).map((v) => (
              <div key={v.id} className="flex justify-between rounded-lg bg-stone-50 px-3 py-2 text-xs">
                <span>{v.vaccine_name}</span>
                <span className="text-stone-500">{new Date(v.administered_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><CheckCircle2 className="h-5 w-5 text-green-700" /> Veterinarian Credentials</h3>
            {isVet && (
              <form onSubmit={(e) => { e.preventDefault(); registerVetProfile.mutate(); }} className="flex flex-wrap gap-2">
                <input required placeholder="License Number" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs" />
                <input placeholder="Specialization" value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs" />
                <button type="submit" className="rounded-xl bg-green-800 px-3 py-1.5 text-xs font-semibold text-white">Submit Credentials</button>
              </form>
            )}
            {(profilesQuery.data?.profiles ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-xs">
                <span>{p.full_name} ({p.license_number}) — <strong>{p.verification_status}</strong></span>
                {isAdmin && p.verification_status === 'pending' && (
                  <button type="button" onClick={() => verifyVet.mutate({ id: p.id, status: 'verified' })} className="rounded-lg bg-green-700 px-2 py-1 text-white">Approve</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'ai_assistant' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><Bot className="h-5 w-5 text-green-700" /> {t('ai:title')}</h3>
            <form onSubmit={(e) => { e.preventDefault(); askAi.mutate(); }} className="flex gap-2">
              <input required placeholder={t('ai:askPlaceholder')} value={aiQuestion} onChange={(e) => setAiQuestion(e.target.value)} className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm" />
              <button type="button" onClick={startVoiceInput} title="Voice Input" className="rounded-xl border border-stone-300 px-3 py-2 text-stone-700 hover:bg-stone-100"><Mic className="h-4 w-4" /></button>
              <button type="submit" disabled={askAi.isPending} className="rounded-xl bg-green-800 px-4 py-2 text-sm font-semibold text-white">{t('ai:send')}</button>
            </form>
            {voiceNotice && <p className="text-xs text-amber-800">{voiceNotice}</p>}
            {aiReply && (
              <div className="space-y-2 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-stone-800">
                <p>{aiReply.answer}</p>
                <p className="text-xs font-medium text-amber-900">{aiReply.disclaimer}</p>
              </div>
            )}
            <div className="border-t border-stone-200 pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700">
                <Camera className="h-4 w-4 text-green-700" /> Preliminary Image Observation (Non-Diagnostic)
                <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleImageUpload(e.target.files?.[0])} />
              </label>
              {imageObs && (
                <div className="mt-2 rounded-xl bg-stone-50 p-3 text-xs">
                  {imageObs.preliminaryObservations.map((o, i) => <p key={i}>{o}</p>)}
                  <p className="mt-1 font-medium text-amber-900">{imageObs.disclaimer}</p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><Lightbulb className="h-5 w-5 text-amber-600" /> Explainable Farm Recommendations</h3>
            {(recommendationsQuery.data?.recommendations ?? []).map((rec, i) => (
              <div key={i} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <p className="font-bold text-stone-900">[{rec.category}] {rec.recommendation}</p>
                <p className="mt-1 text-stone-700">Why: {rec.rationale}</p>
                <p className="mt-0.5 text-stone-500">Limitations: {rec.limitations}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'forecast_risk' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold text-stone-900"><TrendingUp className="h-5 w-5 text-amber-700" /> {t('ai:forecasting')}</h3>
              <select value={forecastMetric} onChange={(e) => setForecastMetric(e.target.value)} className="rounded-xl border border-stone-300 bg-white px-2.5 py-1 text-xs">
                <option value="milk_liters">Milk (L)</option>
                <option value="eggs_count">Eggs</option>
                <option value="honey_kg">Honey (kg)</option>
                <option value="fish_kg">Fish (kg)</option>
                <option value="revenue">Revenue (ETB)</option>
                <option value="expenses">Expenses (ETB)</option>
              </select>
            </div>
            {forecastQuery.data?.forecast.sufficientData ? (
              <div className="rounded-xl bg-green-50 p-4 text-sm">
                <p className="font-bold text-green-950">30-Day Forecast: {forecastQuery.data.forecast.predictedValue}</p>
                <p className="text-xs text-stone-600">
                  95% Interval: [{forecastQuery.data.forecast.lowerBound}, {forecastQuery.data.forecast.upperBound}] • Confidence: {Math.round(forecastQuery.data.forecast.confidence * 100)}%
                </p>
              </div>
            ) : (
              <p className="text-xs text-stone-600">{t('ai:insufficientData')}</p>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-semibold text-stone-900"><ShieldAlert className="h-5 w-5 text-red-700" /> Preliminary Disease Risk Indicator</h3>
            {riskQuery.data && (
              <div className="space-y-2 rounded-xl bg-stone-50 p-4 text-xs">
                <p className="text-sm font-bold uppercase">Risk Level: {riskQuery.data.assessment.riskLevel} ({riskQuery.data.assessment.score}/100)</p>
                <ul className="list-disc pl-4 text-stone-700">
                  {riskQuery.data.assessment.indicators.map((ind, i) => <li key={i}>{ind}</li>)}
                </ul>
                <p className="font-medium text-amber-900">{riskQuery.data.assessment.disclaimer}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
