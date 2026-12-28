import type { SupportedLanguage } from './types.js';

/**
 * Decimal-safe monetary arithmetic using integer minor units (santim: 1 ETB = 100 santim).
 * Avoids IEEE-754 floating-point drift in financial ledgers, invoices, and P&L calculations.
 */
export function toMinorUnits(amount: number | string): number {
  const str = typeof amount === 'number' ? amount.toFixed(4) : amount.trim();
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [whole, frac = ''] = unsigned.split('.');
  const paddedFrac = (frac + '00').slice(0, 2);
  const roundDigit = Number(frac[2] ?? '0');
  let cents = Number(whole) * 100 + Number(paddedFrac);
  if (roundDigit >= 5) cents += 1;
  return negative ? -cents : cents;
}

export function fromMinorUnits(minorUnits: number): number {
  return Number((minorUnits / 100).toFixed(2));
}

export function addMoney(a: number, b: number): number {
  return fromMinorUnits(toMinorUnits(a) + toMinorUnits(b));
}

export function subtractMoney(a: number, b: number): number {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

export function calculateTax(amount: number, taxRatePercent: number): { subtotal: number; tax: number; total: number } {
  const subtotalMinor = toMinorUnits(amount);
  const taxMinor = Math.round((subtotalMinor * taxRatePercent) / 100);
  return {
    subtotal: fromMinorUnits(subtotalMinor),
    tax: fromMinorUnits(taxMinor),
    total: fromMinorUnits(subtotalMinor + taxMinor),
  };
}

export function formatCurrency(
  amount: number,
  currency: string = 'ETB',
  lang: SupportedLanguage = 'en'
): string {
  const localeMap: Record<SupportedLanguage, string> = {
    en: 'en-ET',
    am: 'am-ET',
    om: 'en-ET',
    so: 'so-ET',
    aa: 'en-ET',
    ti: 'ti-ET',
    ar: 'ar-SA',
  };
  try {
    return new Intl.NumberFormat(localeMap[lang] ?? 'en-ET', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}
