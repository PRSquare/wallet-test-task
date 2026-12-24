import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TransactionProcessorService } from './transaction_processor.service.js';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    PrismaModule,
    ScheduleModule.forRoot(),
  ],
  providers: [ TransactionProcessorService ],
  exports: [ TransactionProcessorService ],
})
export class TransactionProcessorModule {}
