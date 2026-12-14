import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';
import { User } from './models/user.model.js';
import { Account } from './models/account.model.js';
import { Transaction } from './models/transaction.model.js';
import { MonthlyStat } from './models/monthly_stats.model.js';
import { UserMapper } from './mappers/user.mapper.js';
import { AccountMapper } from './mappers/account.mapper.js';
import { TransactionMapper } from './mappers/transaction.mapper.js';
import { TransactionStatus } from './generated/prisma/enums.js'
import {firstDayOfMonth, monthsBefore, monthsBetweenDates} from './utils/date_functions.js';
import type { AccountWithTransactions } from './mappers/account.mapper.js';
import type { Transaction as TransactionModel } from './generated/prisma/client.ts';

type DataByMonth = {
  month: Date,
  income: number,
  expense: number,
  count: number,
  currency: string,
};

@Injectable()
export class AppService {
  private currencyRates = new Map([
	['GBP', 1.29],
	['USD', 1],
	['EUR', 1.08],
  ]);

  constructor(
	@Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  findUserByName(name: string): Promise<User | null> {
	return this.prisma.user.findFirst({where: {name: name}})
	  .then(UserMapper.toDto);
  }

  findAccountsByUserId(userId: number): Promise<Account[]> {
	return this.prisma.account.findMany({where: {userId}, include: {outgoing: true, incoming: true}})
	  .then(records => records.map(AccountMapper.toDto).filter(ac => ac !== null));
  }

  /** returns a per-month stats for all accounts. All currencies are converted to a default currency */
  async getStats(userId: number, dateFrom: Date, dateTo: Date): Promise<MonthlyStat[]> {
	if (dateTo < dateFrom) {
	  throw new Error('dateTo < dateFrom');
	}

	const inScopeCodition = {
	  AND: [
		{ createdAt: { gte: dateFrom } },
		{ createdAt: { lte: dateTo } },
	  ],
	};

	const accounts = await this.prisma.account.findMany({
	  where: {
		userId,
		incoming: {
		  some: inScopeCodition,
		},
		outgoing: {
		  some: inScopeCodition,
		}
	  },
	  include: {
		outgoing: true,
		incoming: true,
	  }
	}).catch(err => {
	  console.error(err);
	  return [];
	});

	// helper functinos
	const summBalance = (acc: number, t: TransactionModel): number => acc + t.amount;
	const isCompleted = (t: TransactionModel): boolean => t.status === TransactionStatus.COMPLETED;
	const dateToMapKey = (d: Date): string => firstDayOfMonth(d).toISOString()
	const mapTransactionByMonth = (transactionsByMonth: Map<string, TransactionModel[]>, t: TransactionModel): Map<string, TransactionModel[]> => {
	  const key = dateToMapKey(t.createdAt);
	  const existing = transactionsByMonth.get(key) ?? [];
	  transactionsByMonth.set(
		key,
		[...existing, t]
	  );
	  return transactionsByMonth;
	}
	/** prepares stats for map */
	const getAccountStatsByMonths = (account: AccountWithTransactions): Map<string, DataByMonth> => {
	  const incomingByMonth = account.incoming.filter(isCompleted).reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());
	  const outgoingByMonth = account.outgoing.filter(isCompleted).reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());

	  const months = Array.from({length: monthsBetweenDates(dateFrom, dateTo)}, (_, i) => firstDayOfMonth(monthsBefore(dateTo, i)));

	  return new Map<string, DataByMonth>(months.map(month => {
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
		  } as DataByMonth,
		];
	  }));
	}


	type AccumulateStatsCallback = (MonthlyStat, DataByMonth) => MonthlyStat;
	/** closure to prepare a function for reduce */
	const prepareSummMonthlyStats = (month: Date): AccumulateStatsCallback => {
	  const monthKey = dateToMapKey(month);
	  /** accumulates monthly stats across multiple accounts */
	  return (totalStats: MonthlyStat, accountStats: Map<string, DataByMonth>): MonthlyStat => {
		const monthlyStats = accountStats.get(monthKey);
		if (!monthlyStats) return totalStats;
		const data = {
		  month: totalStats.month,
		  income: totalStats.income + this.toStatCurrency(monthlyStats.currency, monthlyStats.income),
		  expense: totalStats.expense + this.toStatCurrency(monthlyStats.currency, monthlyStats.expense),
		  count : totalStats.count + monthlyStats.count,
		}
		return data;
	  }
	}

	// for each account get the map string(date): DataByMonth - stats for month
	const accountsStatsByMonths = accounts.map(getAccountStatsByMonths);

	const months = Array.from({length: monthsBetweenDates(dateFrom, dateTo)}, (_, i) => firstDayOfMonth(monthsBefore(dateTo, i)));
	return months
	  .map(month => {
		const summMonthlyStats = prepareSummMonthlyStats(month);
		// accumulate stats across accounts for each month
		return accountsStatsByMonths.reduce(summMonthlyStats, new MonthlyStat(month));
	  }).filter(stats => stats.count !== 0); // remove months without transactions
  }

  private toStatCurrency(fromCurrency: string, amount: number): number {
	const currencySym = this.formatCurrency(fromCurrency)
	if (!this.currencyRates.has(currencySym)) {
	  throw new Error(`no currency rate for ${fromCurrency}`);
	}

	return amount * this.currencyRates.get(currencySym)!;
  }

  private formatCurrency(currencySym: string): string {
	return currencySym.trim().toUpperCase()
  }

  async deposit(accountId: number, amount: number): Promise<Transaction | null> {
	if (amount <= 0) {
	  throw new Error("amonut <= 0");
	}

	const existing = await this.prisma.account.findFirst({where: {id: accountId}, select: {id: true}});
	if (!existing) {
	  return null; // TODO: return some code to handle missing account in resolver
	}

	const now = new Date();

	const transaction = await this.prisma.transaction.create({
	  data: {
		accountToId: accountId,
		amount: amount,
		status: TransactionStatus.HELD,
		createdAt: now,
	  },
	}).catch(err => {
	  console.error(err);
	  return null;
	});

	return TransactionMapper.toDto(transaction);
  }

  async withdraw(accountId: number, amount: number): Promise<Transaction | null> {
	if (amount <= 0) {
	  throw new Error("amonut <= 0");
	}

	const existing = await this.prisma.account.findFirst({where: {id: accountId}, select: {id: true}});
	if (!existing) {
	  return null; // TODO: return some code to handle missing account in resolver
	}

	const now = new Date();

	const transaction = await this.prisma.transaction.create({
	  data: {
		accountFromId: accountId,
		amount: amount,
		status: TransactionStatus.HELD,
		createdAt: now,
	  },
	}).catch(err => {
	  console.error(err);
	  return null;
	});

	return TransactionMapper.toDto(transaction);
  }

  async transfer(accountFromId: number, accountToId: number, amount: number): Promise<Transaction | null> {
	if (amount <= 0) {
	  throw new Error("amonut <= 0");
	}

	const accountTo = await this.prisma.account.findFirst({where: {id: accountToId}, select: {id: true}});
	if (!accountTo) {
	  return null; // TODO: return some code to handle missing account in resolver
	}

	const accountFrom = await this.prisma.account.findFirst({where: {id: accountFromId}, select: {id: true}});
	if (!accountFrom) {
	  return null; // TODO: return some code to handle missing account in resolver
	}

	const now = new Date();

	const transaction = await this.prisma.transaction.create({
	  data: {
		accountToId: accountToId,
		accountFromId: accountFromId,
		amount: amount,
		status: TransactionStatus.HELD,
		createdAt: now,
	  },
	}).catch(err => {
	  console.error(err);
	  return null;
	});

	return TransactionMapper.toDto(transaction);
  }
}
