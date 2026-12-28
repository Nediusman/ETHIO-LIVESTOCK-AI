import i18next, { type i18n } from 'i18next';
import { LANGUAGE_METADATA, SUPPORTED_LANGUAGES, type SupportedLanguage } from '@ethio/shared';
import { en, TRANSLATION_NAMESPACES } from './locales/en.js';
import { am } from './locales/am.js';
import { om } from './locales/om.js';
import { ti } from './locales/ti.js';
import { so } from './locales/so.js';
import { aa } from './locales/aa.js';
import { ar } from './locales/ar.js';

export { TRANSLATION_NAMESPACES } from './locales/en.js';
export type { TranslationNamespace, TranslationShape } from './locales/en.js';

export const resources = {
  en,
  am,
  om,
  ti,
  so,
  aa,
  ar,
} as const;

export function getDirection(lang: SupportedLanguage): 'ltr' | 'rtl' {
  return LANGUAGE_METADATA[lang]?.dir ?? 'ltr';
}

export function createI18nInstance(initialLanguage: SupportedLanguage = 'en'): i18n {
  const instance = i18next.createInstance();
  void instance.init({
    lng: initialLanguage,
    fallbackLng: 'en',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    ns: [...TRANSLATION_NAMESPACES],
    defaultNS: 'common',
    resources,
    interpolation: {
      escapeValue: false,
    },
  });
  return instance;
}

export function checkTranslationCompleteness(): {
  complete: boolean;
  missing: Array<{ lang: string; namespace: string; key: string }>;
} {
  const missing: Array<{ lang: string; namespace: string; key: string }> = [];
  for (const lang of SUPPORTED_LANGUAGES) {
    const pack = resources[lang] as Record<string, Record<string, string>>;
    for (const ns of TRANSLATION_NAMESPACES) {
      const enNs = en[ns] as Record<string, string>;
      const targetNs = pack?.[ns] ?? {};
      for (const key of Object.keys(enNs)) {
        if (!targetNs[key] || targetNs[key].trim().length === 0) {
          missing.push({ lang, namespace: ns, key });
        }
      }
    }
  }
  return { complete: missing.length === 0, missing };
}
