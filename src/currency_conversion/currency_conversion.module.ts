import { Module } from '@nestjs/common';
import { CurrencyConversionService } from './currency_conversion.service.js';

@Module({
  providers: [ CurrencyConversionService ],
  exports: [ CurrencyConversionService ],
})
export class CurrencyConversionModule {}
