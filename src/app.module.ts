import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { GraphQLModule, GraphQLISODateTime } from '@nestjs/graphql';
import { AppResolver } from './app.resolver.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TransactionProcessorService } from './transaction_processor.service.js';
import { CurrencyConversionService } from './currency_conversion.service.js';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      playground: false,
      plugins: [ApolloServerPluginLandingPageLocalDefault()],
	  path: '/src/graphql',
	  autoSchemaFile: './src/generated/graphql/schema.graphql',
	  sortSchema: true,
	  formatError: () => ({
		message: 'Internal server error',
		extensions: {
		  code: 'INTERNAL_SERVER_ERROR',
		}
	  })
    }),
    PrismaModule,
	ScheduleModule.forRoot(),
  ],
  providers: [AppResolver, AppService, TransactionProcessorService, CurrencyConversionService],
})
export class AppModule {}
