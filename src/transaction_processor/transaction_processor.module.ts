import { DynamicModule, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import {
  TransactionProcessorService,
  TransactionProcessorServiceConfigName,
} from './transaction_processor.service.js';
import type { TransactionProcessorServiceConfig } from './transaction_processor.service.js';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [PrismaModule, ScheduleModule.forRoot()],
  providers: [TransactionProcessorService],
  exports: [TransactionProcessorService],
})
export class TransactionProcessorModule {
  static forRoot(config: TransactionProcessorServiceConfig): DynamicModule {
    return {
      module: TransactionProcessorModule,
      providers: [
        {
          provide: TransactionProcessorServiceConfigName,
          useValue: config,
        },
      ],
    };
  }
}
