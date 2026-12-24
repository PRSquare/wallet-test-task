import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { AppResolver } from './app.resolver.js';
import { AppService, AppServiceConfigName } from './app.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CurrencyConversionModule } from '../currency_conversion/currency_conversion.module.js';
import { TransactionProcessorModule } from '../transaction_processor/transaction_processor.module.js';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      playground: false,
      plugins: [ApolloServerPluginLandingPageLocalDefault()],
      path: '/src/graphql',
      autoSchemaFile: './src/generated/graphql/schema.graphql',
      sortSchema: true,
    }),
    PrismaModule,
    CurrencyConversionModule,
    TransactionProcessorModule.forRoot({
      cursorName: 'last_processed_transaction',
      cursorsTableLock: 1,
      accountsTableLock: 2,
    }),
  ],
  providers: [
    {
      provide: AppServiceConfigName,
      useValue: {
        statsCurrency: 'USD',
      },
    },
    AppResolver,
    AppService,
  ],
})
export class AppModule {}
