import type { SupportedLanguage } from './types.js';

export interface EthiopianDate {
  year: number;
  month: number; // 1..13 (13 is Pagume)
  day: number;   // 1..30 (or 1..5/6 in Pagume)
}

const ETHIOPIAN_EPOCH_JDN = 1723856; // Julian Day Number of Meskerem 1, 1 EC (Aug 29, 8 CE Julian)

export function isEthiopianLeapYear(ethYear: number): boolean {
  return ethYear % 4 === 3;
}

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function gregorianToEthiopian(date: Date): EthiopianDate {
  const jdn = gregorianToJdn(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  const r = (jdn - ETHIOPIAN_EPOCH_JDN) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIAN_EPOCH_JDN) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function ethiopianToGregorian(eth: EthiopianDate): Date {
  if (eth.month < 1 || eth.month > 13) {
    throw new RangeError(`Invalid Ethiopian month: ${eth.month}`);
  }
  const maxDay = eth.month === 13 ? (isEthiopianLeapYear(eth.year) ? 6 : 5) : 30;
  if (eth.day < 1 || eth.day > maxDay) {
    throw new RangeError(`Invalid Ethiopian day ${eth.day} for month ${eth.month}`);
  }
  const jdn =
    ETHIOPIAN_EPOCH_JDN +
    365 * eth.year +
    Math.floor(eth.year / 4) +
    30 * (eth.month - 1) +
    (eth.day - 1);
  const g = jdnToGregorian(jdn);
  return new Date(Date.UTC(g.year, g.month - 1, g.day));
}

const ETH_MONTHS: Record<SupportedLanguage, string[]> = {
  en: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
  am: ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'],
  ti: ['መስከረም', 'ጥቅምቲ', 'ሕዳር', 'ታሕሳስ', 'ጥሪ', 'ለካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰነ', 'ሓምለ', 'ነሓሰ', 'ጳጉሜን'],
  om: ['Fulbaana', 'Onkoloolessa', 'Sadaasa', 'Muddee', 'Amajjii', 'Guraandhala', 'Bitootessa', 'Ebla', 'Caamsaa', 'Waxabajjii', 'Adoolessa', 'Hagayya', 'Qaammee'],
  so: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
  aa: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
  ar: ['مسكريم', 'تيكيمت', 'هدار', 'تهساس', 'تير', 'يكاتيت', 'ميغابيت', 'ميازيا', 'غينبوت', 'سيني', 'هاملي', 'نيهاسي', 'باغومي'],
};

export function formatEthiopianDate(date: Date, lang: SupportedLanguage = 'en'): string {
  const eth = gregorianToEthiopian(date);
  const monthName = ETH_MONTHS[lang]?.[eth.month - 1] ?? ETH_MONTHS.en[eth.month - 1];
  return `${monthName} ${eth.day}, ${eth.year} EC`;
}

export function formatLocalizedDate(
  date: Date | string,
  lang: SupportedLanguage = 'en',
  calendar: 'gregorian' | 'ethiopian' = 'ethiopian'
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  if (calendar === 'ethiopian') {
    return formatEthiopianDate(d, lang);
  }
  const localeMap: Record<SupportedLanguage, string> = {
    en: 'en-ET',
    am: 'am-ET',
    om: 'om-ET',
    so: 'so-ET',
    aa: 'aa-ET',
    ti: 'ti-ET',
    ar: 'ar-SA',
  };
  return new Intl.DateTimeFormat(localeMap[lang] ?? 'en-ET', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}
