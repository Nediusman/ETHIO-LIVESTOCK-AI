export const SUPPORTED_LANGUAGES = ['en', 'om', 'am', 'so', 'aa', 'ti', 'ar'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_METADATA: Record<
  SupportedLanguage,
  { name: string; nativeName: string; dir: 'ltr' | 'rtl'; script: 'latin' | 'ethiopic' | 'arabic' }
> = {
  en: { name: 'English', nativeName: 'English', dir: 'ltr', script: 'latin' },
  om: { name: 'Afaan Oromoo', nativeName: 'Afaan Oromoo', dir: 'ltr', script: 'latin' },
  am: { name: 'Amharic', nativeName: 'አማርኛ', dir: 'ltr', script: 'ethiopic' },
  so: { name: 'Somali', nativeName: 'Soomaali', dir: 'ltr', script: 'latin' },
  aa: { name: 'Afar', nativeName: 'Qafar af', dir: 'ltr', script: 'latin' },
  ti: { name: 'Tigrinya', nativeName: 'ትግርኛ', dir: 'ltr', script: 'ethiopic' },
  ar: { name: 'Arabic', nativeName: 'العربية', dir: 'rtl', script: 'arabic' },
};

export const USER_ROLES = [
  'super_admin',
  'federal_admin',
  'regional_admin',
  'zone_admin',
  'woreda_admin',
  'kebele_officer',
  'extension_worker',
  'farmer',
  'cooperative_manager',
  'veterinarian',
  'livestock_trader',
  'financial_officer',
  'researcher',
  'iot_admin',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LIVESTOCK_SPECIES = [
  'cattle',
  'goats',
  'sheep',
  'poultry',
  'aquaculture',
  'beekeeping',
] as const;
export type LivestockSpecies = (typeof LIVESTOCK_SPECIES)[number];

export const FARM_TYPES = [
  'smallholder',
  'pastoralist',
  'commercial',
  'cooperative',
  'dairy',
  'poultry',
  'aquaculture',
  'apiary',
] as const;
export type FarmType = (typeof FARM_TYPES)[number];

export const DISEASE_STATUS_LEVELS = [
  'farmer_reported',
  'suspected',
  'vet_assessed',
  'officially_confirmed',
  'resolved',
] as const;
export type DiseaseStatusLevel = (typeof DISEASE_STATUS_LEVELS)[number];

export const ADMIN_TIERS = ['federal', 'regional', 'zone', 'woreda', 'kebele'] as const;
export type AdminTier = (typeof ADMIN_TIERS)[number];
