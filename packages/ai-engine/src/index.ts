import type { LivestockSpecies, SupportedLanguage } from '@ethio/shared';

export interface AiAssistantRequest {
  question: string;
  language: SupportedLanguage;
  species?: LivestockSpecies;
  farmContext?: string;
}

export interface AiAssistantResponse {
  answer: string;
  language: SupportedLanguage;
  provider: string;
  modelVersion: string;
  disclaimer: string;
  sources: string[];
}

export interface AiProviderAdapter {
  readonly name: string;
  ask(req: AiAssistantRequest): Promise<AiAssistantResponse>;
}

const SAFETY_DISCLAIMER: Record<SupportedLanguage, string> = {
  en: 'Educational guidance only. This is not a confirmed veterinary diagnosis. Consult a licensed veterinarian for clinical decisions.',
  am: 'ለትምህርት ብቻ የሚውል መረጃ ነው። የተረጋገጠ የእንስሳት ሐኪም ምርመራ አይደለም።',
  om: 'Gorsi kun barnootaaf qofa. Qorannoo ogeessa fayyaa beeyladaa mirkanaa’e miti.',
  ti: 'ንትምህርቲ ጥራይ ዝውዕል መምርሒ እዩ። ዝተረጋገጸ ሕክምናዊ ምርመራ ኣይኮነን።',
  so: 'Tilmaan waxbarasho oo keliya. Ma aha baadhis caafimaad oo rasmi ah.',
  aa: 'Barnootah duboh gorsa kinni. Diggoysime lacoh hakiim qorannoo hinna.',
  ar: 'إرشادات تعليمية فقط وليست تشخيصاً بيطرياً مؤكداً. استشر طبيباً بيطرياً مرخصاً.',
};

export class RuleBasedEthiopianAgriProvider implements AiProviderAdapter {
  readonly name = 'ethio-agri-knowledge-v1';

  async ask(req: AiAssistantRequest): Promise<AiAssistantResponse> {
    const q = req.question.toLowerCase();
    const speciesLabel = req.species ?? 'livestock';
    let guidance = '';

    if (q.includes('milk') || q.includes('dairy') || q.includes('ወተት') || q.includes('aannan')) {
      guidance =
        'For Ethiopian dairy cattle (e.g., Boran/Arsi/Holstein crosses), ensure clean ad-libitum water, balanced roughage (teff straw + green forage or silage), and mineral supplementation. Sudden drops in milk yield warrant checking for mastitis or subclinical ketosis with a veterinarian.';
    } else if (q.includes('feed') || q.includes('forage') || q.includes('መኖ') || q.includes('nyaata')) {
      guidance =
        'Optimize feed rations using locally available Ethiopian resources: crop residues (teff/wheat straw) treated with urea-molasses where appropriate, supplemented with noug seed cake, wheat bran, and leguminous forage (sesbania, leucaena, or desho grass).';
    } else if (q.includes('sick') || q.includes('fever') || q.includes('symptom') || q.includes('disease') || q.includes('በሽታ')) {
      guidance =
        'Isolate affected animals from the main herd immediately, provide clean water and shade, record body temperature and visible symptoms, and submit a health concern in the Veterinary module for review by a verified Ethiopian veterinarian.';
    } else {
      guidance = `For ${speciesLabel} management in Ethiopia, maintain consistent daily feeding schedules, clean housing/water, up-to-date vaccination logs (e.g., FMD, Anthrax, Blackleg, PPR, Newcastle as applicable), and regular weight/production tracking.`;
    }

    return {
      answer: guidance,
      language: req.language,
      provider: this.name,
      modelVersion: '1.0.0',
      disclaimer: SAFETY_DISCLAIMER[req.language] ?? SAFETY_DISCLAIMER.en,
      sources: [
        'Ethiopian Ministry of Agriculture (MoA) Livestock Extension Guidelines',
        'Ethiopian Institute of Agricultural Research (EIAR) Breed & Nutrition Manuals',
      ],
    };
  }
}

export class OpenAiCompatibleProvider implements AiProviderAdapter {
  readonly name: string;
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gpt-4o-mini',
    private readonly baseUrl = 'https://api.openai.com/v1'
  ) {
    this.name = `openai:${model}`;
  }

  async ask(req: AiAssistantRequest): Promise<AiAssistantResponse> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: `You are ETHIO LIVESTOCK AI, an Ethiopian agricultural and livestock assistant. Respond in language code "${req.language}". Never claim to provide a confirmed veterinary diagnosis. Always advise consulting a licensed veterinarian for clinical issues.`,
          },
          {
            role: 'user',
            content: req.farmContext
              ? `Farm context: ${req.farmContext}\n\nQuestion: ${req.question}`
              : req.question,
          },
        ],
        temperature: 0.3,
      }),
    });
    if (!res.ok) {
      throw new Error(`AI provider error: ${res.status}`);
    }
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const answer = json.choices?.[0]?.message?.content?.trim() || 'No response generated.';
    return {
      answer,
      language: req.language,
      provider: this.name,
      modelVersion: this.model,
      disclaimer: SAFETY_DISCLAIMER[req.language] ?? SAFETY_DISCLAIMER.en,
      sources: ['Configured LLM Provider'],
    };
  }
}

export interface TimeSeriesPoint {
  timestamp: string;
  value: number;
}

export interface ForecastResult {
  sufficientData: boolean;
  forecastPeriodDays: number;
  predictedValue: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  confidence: number;
  modelVersion: string;
  assumptions: string[];
  limitations: string[];
  generatedAt: string;
}

/**
 * Linear trend + dispersion forecast with strict insufficient-data guardrails.
 * Never manufactures a numeric forecast when fewer than 3 historical observations exist.
 */
export function forecastProductionSeries(
  points: TimeSeriesPoint[],
  forecastPeriodDays: number = 30
): ForecastResult {
  const generatedAt = new Date().toISOString();
  if (points.length < 3) {
    return {
      sufficientData: false,
      forecastPeriodDays,
      predictedValue: null,
      lowerBound: null,
      upperBound: null,
      confidence: 0,
      modelVersion: 'linear-trend-v1.0',
      assumptions: ['Requires at least 3 historical observations'],
      limitations: ['Insufficient historical data to compute a reliable forecast'],
      generatedAt,
    };
  }

  const sorted = [...points].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const n = sorted.length;
  const xs = sorted.map((_, idx) => idx);
  const ys = sorted.map((p) => p.value);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  const predicted = Math.max(0, Number((intercept + slope * (n + forecastPeriodDays / 30)).toFixed(2)));

  const residuals = ys.map((y, i) => y - (intercept + slope * xs[i]));
  const stdErr = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / Math.max(1, n - 2));
  const margin = Number((1.96 * stdErr).toFixed(2));

  return {
    sufficientData: true,
    forecastPeriodDays,
    predictedValue: predicted,
    lowerBound: Math.max(0, Number((predicted - margin).toFixed(2))),
    upperBound: Number((predicted + margin).toFixed(2)),
    confidence: Math.min(0.9, Number((0.4 + n * 0.04).toFixed(2))),
    modelVersion: 'linear-trend-v1.0',
    assumptions: [
      'Assumes continuation of recent production/growth trend without major disease or drought shock',
      `Fitted on ${n} historical observations`,
    ],
    limitations: [
      'Does not account for sudden seasonal feed shortages or unrecorded herd size changes',
    ],
    generatedAt,
  };
}

export interface FarmRecommendationContext {
  farmName: string;
  animalCount: number;
  totalFeedKg: number;
  waterResourceCount: number;
  openDiseaseReports: number;
  recentVaccinationCount: number;
}

export interface ExplainableRecommendation {
  category: 'feeding' | 'vaccination' | 'water_pasture' | 'veterinary' | 'financial';
  recommendation: string;
  rationale: string;
  supportingRecords: string[];
  limitations: string;
  requiresVetReview: boolean;
}

export function generateFarmRecommendations(ctx: FarmRecommendationContext): ExplainableRecommendation[] {
  const recs: ExplainableRecommendation[] = [];

  if (ctx.openDiseaseReports > 0) {
    recs.push({
      category: 'veterinary',
      recommendation: 'Schedule a verified veterinarian review for active health concern reports.',
      rationale: `${ctx.openDiseaseReports} unresolved health report(s) exist for ${ctx.farmName}.`,
      supportingRecords: [`disease_reports: ${ctx.openDiseaseReports} open`],
      limitations: 'Preliminary triage only; clinical diagnosis and prescriptions require a licensed veterinarian.',
      requiresVetReview: true,
    });
  }

  if (ctx.animalCount > 0 && ctx.totalFeedKg < ctx.animalCount * 20) {
    recs.push({
      category: 'feeding',
      recommendation: 'Replenish roughage/concentrate feed stock (e.g., teff straw, noug cake, or forage).',
      rationale: `Current recorded feed (${ctx.totalFeedKg} kg) is below 20 kg per registered animal (${ctx.animalCount}).`,
      supportingRecords: [`animals: ${ctx.animalCount}`, `feed_inventory: ${ctx.totalFeedKg} kg`],
      limitations: 'Assumes all feed stock is logged in Feed Inventory; does not measure free-range pasture intake.',
      requiresVetReview: false,
    });
  }

  if (ctx.animalCount > 0 && ctx.recentVaccinationCount === 0) {
    recs.push({
      category: 'vaccination',
      recommendation: 'Review seasonal NVI Ethiopia vaccination schedules (FMD, LSD, PPR, or Newcastle I-2).',
      rationale: 'No vaccination records are currently logged for this farm.',
      supportingRecords: [`vaccinations: 0`, `animals: ${ctx.animalCount}`],
      limitations: 'Consult local Woreda veterinary office for active regional campaign dates.',
      requiresVetReview: true,
    });
  }

  if (ctx.waterResourceCount === 0) {
    recs.push({
      category: 'water_pasture',
      recommendation: 'Register farm water sources to monitor seasonal drought and hydration capacity.',
      rationale: 'No water resources are recorded for this farm.',
      supportingRecords: ['water_resources: 0'],
      limitations: 'Based solely on registered farm resource records.',
      requiresVetReview: false,
    });
  }

  return recs;
}

export interface DiseaseRiskAssessment {
  riskLevel: 'low' | 'moderate' | 'elevated';
  score: number;
  indicators: string[];
  disclaimer: string;
  requiresVetEscalation: boolean;
}

export function assessDiseaseRisk(input: {
  openReportsCount: number;
  emergencyReportsCount: number;
  recentMortalityCount: number;
}): DiseaseRiskAssessment {
  let score = 0;
  const indicators: string[] = [];

  if (input.emergencyReportsCount > 0) {
    score += 45;
    indicators.push(`${input.emergencyReportsCount} high/emergency symptom report(s)`);
  }
  if (input.openReportsCount > 0) {
    score += Math.min(30, input.openReportsCount * 10);
    indicators.push(`${input.openReportsCount} unverified/open health report(s)`);
  }
  if (input.recentMortalityCount > 0) {
    score += Math.min(25, input.recentMortalityCount * 5);
    indicators.push(`${input.recentMortalityCount} recent mortality event(s)`);
  }

  const riskLevel = score >= 55 ? 'elevated' : score >= 25 ? 'moderate' : 'low';
  return {
    riskLevel,
    score: Math.min(100, score),
    indicators: indicators.length > 0 ? indicators : ['No active symptom or mortality alerts'],
    disclaimer:
      'Preliminary risk indicator only. Not a veterinary diagnosis or an officially confirmed disease outbreak.',
    requiresVetEscalation: riskLevel !== 'low',
  };
}

export const SPEECH_CAPABILITY_MATRIX: Record<
  SupportedLanguage,
  { sttSupported: boolean; ttsSupported: boolean; bcp47: string; note: string }
> = {
  en: { sttSupported: true, ttsSupported: true, bcp47: 'en-US', note: 'Supported via browser Web Speech API' },
  ar: { sttSupported: true, ttsSupported: true, bcp47: 'ar-SA', note: 'Supported via browser Web Speech API' },
  am: { sttSupported: true, ttsSupported: false, bcp47: 'am-ET', note: 'STT supported on select browsers; TTS unavailable natively' },
  om: { sttSupported: false, ttsSupported: false, bcp47: 'om-ET', note: 'Speech recognition/synthesis unavailable; use text input' },
  so: { sttSupported: false, ttsSupported: false, bcp47: 'so-SO', note: 'Speech recognition/synthesis unavailable; use text input' },
  aa: { sttSupported: false, ttsSupported: false, bcp47: 'aa-ET', note: 'Speech recognition/synthesis unavailable; use text input' },
  ti: { sttSupported: false, ttsSupported: false, bcp47: 'ti-ET', note: 'Speech recognition/synthesis unavailable; use text input' },
};

export function observeLivestockImage(input: {
  species: LivestockSpecies;
  fileName: string;
  byteSize: number;
}): {
  preliminaryObservations: string[];
  confidenceNote: string;
  disclaimer: string;
} {
  return {
    preliminaryObservations: [
      `Image received (${input.fileName}, ${Math.round(input.byteSize / 1024)} KB) for ${input.species} visual review.`,
      'Automated breed/disease vision model is not yet calibrated; attach this image to a Veterinary Consultation for professional inspection.',
    ],
    confidenceNote: 'Low (no validated clinical vision model attached)',
    disclaimer:
      'Preliminary visual logging only. Image analysis cannot reliably diagnose livestock diseases or confirm breed.',
  };
}
