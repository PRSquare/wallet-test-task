import { Injectable } from '@nestjs/common';

export class NoConversionRateError extends Error {
  constructor(currency: string) {
    super(`no currency rate for ${currency}`);
  }
}

@Injectable()
export class CurrencyConversionService {
  private fromUsdRates = new Map([
    ['GBP', 1.29],
    ['USD', 1],
    ['EUR', 1.08],
  ]);
  private toUsdRates = new Map([
    ['GBP', 0.78],
    ['USD', 1],
    ['EUR', 0.93],
  ]);

  convert(fromCurrency: string, toCurrency: string, amount: number): number {
    const fromCurSym = this.formatCurrency(fromCurrency);
    const toCurSym = this.formatCurrency(toCurrency);

    if (toCurSym == fromCurSym) return amount;

    if (!this.fromUsdRates.has(fromCurSym)) {
      throw new NoConversionRateError(fromCurSym);
    }
    if (!this.toUsdRates.has(toCurSym)) {
      throw new NoConversionRateError(toCurSym);
    }

    // checked above
    return (
      amount *
      this.fromUsdRates.get(fromCurSym)! *
      this.toUsdRates.get(toCurSym)!
    );
  }

  private formatCurrency(currencySym: string): string {
    return currencySym.trim().toUpperCase();
  }
}
