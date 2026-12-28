import { describe, expect, it } from 'vitest';
import { checkTranslationCompleteness, getDirection } from '@ethio/translations';
import { forecastProductionSeries, RuleBasedEthiopianAgriProvider } from '@ethio/ai-engine';

describe('7-Language Translations & RTL', () => {
  it('has 100% translation completeness across all 7 languages and 13 namespaces', () => {
    const res = checkTranslationCompleteness();
    expect(res.missing).toEqual([]);
    expect(res.complete).toBe(true);
  });

  it('enforces RTL for Arabic and LTR for all other 6 languages', () => {
    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('am')).toBe('ltr');
    expect(getDirection('ti')).toBe('ltr');
    expect(getDirection('om')).toBe('ltr');
    expect(getDirection('so')).toBe('ltr');
    expect(getDirection('aa')).toBe('ltr');
    expect(getDirection('en')).toBe('ltr');
  });
});

describe('AI Engine & Forecasting Guardrails', () => {
  it('refuses to fabricate a forecast when historical data is insufficient (< 3 points)', () => {
    const res = forecastProductionSeries([
      { timestamp: '2026-01-01T00:00:00Z', value: 10 },
      { timestamp: '2026-01-02T00:00:00Z', value: 12 },
    ]);
    expect(res.sufficientData).toBe(false);
    expect(res.predictedValue).toBeNull();
  });

  it('produces bounded forecast with confidence and limitations when >= 3 points exist', () => {
    const res = forecastProductionSeries([
      { timestamp: '2026-01-01T00:00:00Z', value: 10 },
      { timestamp: '2026-02-01T00:00:00Z', value: 12 },
      { timestamp: '2026-03-01T00:00:00Z', value: 14 },
      { timestamp: '2026-04-01T00:00:00Z', value: 16 },
    ]);
    expect(res.sufficientData).toBe(true);
    expect(res.predictedValue).toBeGreaterThan(15);
    expect(res.limitations.length).toBeGreaterThan(0);
  });

  it('includes mandatory non-diagnostic veterinary safety disclaimer', async () => {
    const provider = new RuleBasedEthiopianAgriProvider();
    const reply = await provider.ask({ question: 'My cow has a fever', language: 'en' });
    expect(reply.disclaimer.toLowerCase()).toContain('not a confirmed veterinary diagnosis');
  });
});
