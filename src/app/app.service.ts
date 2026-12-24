import { Injectable, Inject, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { User } from '../models/user.model.js';
import { Account } from '../models/account.model.js';
import { Transaction } from '../models/transaction.model.js';
import { MonthlyStat } from '../models/monthly_stats.model.js';
import { UserMapper } from '../mappers/user.mapper.js';
import { AccountMapper } from '../mappers/account.mapper.js';
import { TransactionMapper } from '../mappers/transaction.mapper.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { firstDayOfMonth } from '../utils/date_functions.js';
import { CurrencyConversionService } from '../currency_conversion/currency_conversion.service.js';
import { uniqueArray } from '../utils/unique_array.js';
import type { AccountWithTransactions } from '../mappers/account.mapper.js';
import type { Transaction as TransactionModel } from '../generated/prisma/client.ts';

export class InvalidDateRangeError extends Error {
  constructor(dateFrom: Date, dateTo: Date) {
    super(
      `invalid date range (from ${dateFrom.toString()} to ${dateTo.toString()})`,
    );
  }
}

export class InvalidAmountError extends Error {
  constructor() {
    super(`amount is negative or 0`);
  }
}

type DataByMonth = {
  month: Date;
  income: number;
  expense: number;
  count: number;
  currency: string;
};

export const AppServiceConfigName = Symbol('AppServiceConfig');

type AppServiceConfig = {
  statsCurrency: string;
};

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CurrencyConversionService)
    private readonly currencyConversionService: CurrencyConversionService,
    @Inject(AppServiceConfigName)
    private readonly config: AppServiceConfig,
  ) {}

  findUserByName(name: string): Promise<User | null> {
    return this.prisma.user
      .findFirst({ where: { name: name } })
      .then(UserMapper.toDto);
  }

  findAccountsByUserId(userId: number): Promise<Account[]> {
    return this.prisma.account
      .findMany({
        where: { userId },
        include: { outgoing: true, incoming: true },
      })
      .then((records) =>
        records.map(AccountMapper.toDto).filter((ac) => ac !== null),
      );
  }

  /** returns a per-month stats for all accounts. All currencies are converted to a default currency */
  async getStats(
    userId: number,
    dateFrom: Date | null = null,
    dateTo: Date | null = null,
  ): Promise<MonthlyStat[]> {
    if (dateTo != null && dateFrom && dateTo < dateFrom) {
      throw new InvalidDateRangeError(dateFrom, dateTo);
    }

    const inScopeCodition = (() => {
      if (dateFrom != null && dateTo != null)
        return {
          AND: [
            { createdAt: { gte: dateFrom } },
            { createdAt: { lte: dateTo } },
          ],
        };
      if (dateFrom != null) return { createdAt: { gte: dateFrom } };
      if (dateTo != null) return { createdAt: { gte: dateTo } };
      return {};
    })();

    const accounts = await this.prisma.account
      .findMany({
        where: {
          userId,
          incoming: {
            some: inScopeCodition,
          },
          outgoing: {
            some: inScopeCodition,
          },
        },
        include: {
          outgoing: true,
          incoming: true,
        },
      })
      .catch((err) => {
        console.error(err);
        return [];
      });

    // helper functinos
    const summBalance = (acc: number, t: TransactionModel): number =>
      acc + t.amount;
    const isCompleted = (t: TransactionModel): boolean =>
      t.status === TransactionStatus.COMPLETED;
    const dateToMapKey = (d: Date): string => firstDayOfMonth(d).toISOString();
    const mapTransactionByMonth = (
      transactionsByMonth: Map<string, TransactionModel[]>,
      t: TransactionModel,
    ): Map<string, TransactionModel[]> => {
      const key = dateToMapKey(t.createdAt);
      const existing = transactionsByMonth.get(key) ?? [];
      transactionsByMonth.set(key, [...existing, t]);
      return transactionsByMonth;
    };

    /** prepares stats for map */
    const getAccountStatsByMonths = (
      account: AccountWithTransactions,
    ): Map<string, DataByMonth> => {
      const incomingByMonth = account.incoming
        .filter(isCompleted)
        .reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());
      const outgoingByMonth = account.outgoing
        .filter(isCompleted)
        .reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());

      const incomingDates = uniqueArray(
        account.incoming
          .map((transaction) => transaction.createdAt)
          .filter((d) => d != null)
          .map(firstDayOfMonth),
      );
      const outgoingDates = uniqueArray(
        account.outgoing
          .map((transaction) => transaction.createdAt)
          .filter((d) => d != null)
          .map(firstDayOfMonth),
      );
      const months = uniqueArray([...incomingDates, ...outgoingDates]);

      return new Map<string, DataByMonth>(
        months.map((month) => {
          const incoming = incomingByMonth.get(month.toISOString()) ?? [];
          const outgoing = outgoingByMonth.get(month.toISOString()) ?? [];

          const income = incoming.reduce(summBalance, 0) ?? 0;
          const expense = outgoing.reduce(summBalance, 0) ?? 0;

          return [
            dateToMapKey(month),
            {
              month: month,
              income,
              expense,
              count: incoming.length + outgoing.length,
              currency: account.currency,
            },
          ];
        }),
      );
    };

    type AccumulateStatsCallback = (MonthlyStat, DataByMonth) => MonthlyStat;
    /** closure to prepare a function for reduce */
    const prepareSummMonthlyStats = (key: string): AccumulateStatsCallback => {
      /** accumulates monthly stats across multiple accounts */
      return (
        totalStats: MonthlyStat,
        accountStats: Map<string, DataByMonth>,
      ): MonthlyStat => {
        const monthlyStats = accountStats.get(key);
        if (!monthlyStats) return totalStats;
        const monthIncome = this.currencyConversionService.convert(
          monthlyStats.currency,
          this.config.statsCurrency,
          monthlyStats.income,
        );
        const monthExpense = this.currencyConversionService.convert(
          monthlyStats.currency,
          this.config.statsCurrency,
          monthlyStats.expense,
        );

        return {
          month: totalStats.month,
          income: totalStats.income + monthIncome,
          expense: totalStats.expense + +monthExpense,
          count: totalStats.count + monthlyStats.count,
        };
      };
    };
    // for each account get the map string(date): DataByMonth - stats for month
    const accountsStatsByMonths: Map<string, DataByMonth>[] = accounts.map(
      getAccountStatsByMonths,
    );

    const allMonthsKeys: string[] = uniqueArray(
      accountsStatsByMonths.flatMap((accStat: Map<string, DataByMonth>) =>
        Array.from(accStat.keys()),
      ),
    );

    const result = allMonthsKeys
      .map((month) => {
        const summMonthlyStats = prepareSummMonthlyStats(month);
        // accumulate stats across accounts for each month
        return accountsStatsByMonths.reduce(
          summMonthlyStats,
          new MonthlyStat(month),
        );
      })
      .filter((stats) => stats.count !== 0); // remove months without transactions
    return result;

    return result;
  }

  async deposit(
    accountId: number,
    amount: number,
  ): Promise<Transaction | null> {
    if (amount <= 0) {
      throw new InvalidAmountError();
    }

    const existing = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: { id: true },
    });
    if (!existing) {
      return null; // TODO: return some code to handle missing account in resolver
    }

    const now = new Date();

    const transaction = await this.prisma.transaction
      .create({
        data: {
          accountToId: accountId,
          amount: amount,
          status: TransactionStatus.HELD,
          createdAt: now,
        },
      })
      .catch((err) => {
        console.error(err);
        return null;
      });

    return TransactionMapper.toDto(transaction);
  }

  async withdraw(
    accountId: number,
    amount: number,
  ): Promise<Transaction | null> {
    if (amount <= 0) {
      throw new InvalidAmountError();
    }

    const existing = await this.prisma.account.findFirst({
      where: { id: accountId },
      select: { id: true },
    });
    if (!existing) {
      return null; // TODO: return some code to handle missing account in resolver
    }

    const now = new Date();

    const transaction = await this.prisma.transaction
      .create({
        data: {
          accountFromId: accountId,
          amount: amount,
          status: TransactionStatus.HELD,
          createdAt: now,
        },
      })
      .catch((err) => {
        console.error(err);
        return null;
      });

    return TransactionMapper.toDto(transaction);
  }

  async transfer(
    accountFromId: number,
    accountToId: number,
    amount: number,
  ): Promise<Transaction | null> {
    if (amount <= 0) {
      throw new InvalidAmountError();
    }

    const accountTo = await this.prisma.account.findFirst({
      where: { id: accountToId },
      select: { id: true },
    });
    if (!accountTo) {
      return null; // TODO: return some code to handle missing account in resolver
    }

    const accountFrom = await this.prisma.account.findFirst({
      where: { id: accountFromId },
      select: { id: true },
    });
    if (!accountFrom) {
      return null; // TODO: return some code to handle missing account in resolver
    }

    const now = new Date();

    const transaction = await this.prisma.transaction
      .create({
        data: {
          accountToId: accountToId,
          accountFromId: accountFromId,
          amount: amount,
          status: TransactionStatus.HELD,
          createdAt: now,
        },
      })
      .catch((err) => {
        console.error(err);
        return null;
      });

    return TransactionMapper.toDto(transaction);
  }
}
