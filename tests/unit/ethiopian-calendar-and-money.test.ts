import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addMoney,
  calculateTax,
  ethiopianToGregorian,
  formatCurrency,
  fromMinorUnits,
  gregorianToEthiopian,
  subtractMoney,
  toMinorUnits,
} from '@ethio/shared';

describe('Ethiopian Calendar Conversion', () => {
  it('converts known Gregorian date (2024-09-11) to Meskerem 1, 2017 EC', () => {
    const eth = gregorianToEthiopian(new Date('2024-09-11T00:00:00Z'));
    expect(eth).toEqual({ year: 2017, month: 1, day: 1 });
  });

  it('round-trips arbitrary dates between Gregorian and Ethiopian calendars', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('1950-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z') }),
        (d) => {
          const utcDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
          const eth = gregorianToEthiopian(utcDate);
          const back = ethiopianToGregorian(eth);
          expect(back.toISOString().slice(0, 10)).toBe(utcDate.toISOString().slice(0, 10));
        }
      )
    );
  });
});

describe('Decimal-Safe ETB Financial Arithmetic', () => {
  it('avoids IEEE-754 floating-point drift (0.1 + 0.2 === 0.30)', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
    expect(subtractMoney(100.1, 0.2)).toBe(99.9);
  });

  it('preserves minor-unit invariants for arbitrary positive amounts', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000_000 }), (minor) => {
        const major = fromMinorUnits(minor);
        expect(toMinorUnits(major)).toBe(minor);
      })
    );
  });

  it('calculates configurable tax accurately', () => {
    const res = calculateTax(1000, 15);
    expect(res).toEqual({ subtotal: 1000, tax: 150, total: 1150 });
  });

  it('formats ETB currency', () => {
    const formatted = formatCurrency(1250.5, 'ETB', 'en');
    expect(formatted).toContain('1,250.50');
  });
});
