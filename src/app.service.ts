import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';
import { User } from './models/user.model.js';
import { Account } from './models/account.model.js';
import { MonthlyStat } from './models/monthly_stats.model.js';
import { UserMapper } from './mappers/user.mapper.js';
import { AccountMapper } from './mappers/account.mapper.js';
import { TransactionStatus } from './generated/prisma/enums.js'
import type { Transaction as TransactionModel } from './generated/prisma/client.ts';
import {ComputableMonth} from './utils/computable_month.js';

type DataByMonth = {
  month: ComputableMonth,
  income: number,
  expense: number,
  count: number,
  currency: string,
};

@Injectable()
export class AppService {
  private currencyRates = new Map([
	['gbp', 1.29],
	['usd', 1],
	['eur', 1.08],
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

	// TODO: consider creating a domain-layer types with methods for this stuff
	const summBalance = (acc: number, t: TransactionModel): number => acc + t.amount;
	const isCompleted = (t: TransactionModel): boolean => t.status === TransactionStatus.COMPLETED;

	const getAccountStatsByMonths = (account) => {
	  const mapTransactionByMonth = (transactionsByMonth: Map<string, TransactionModel[]>, t: TransactionModel) => {
		const key = new ComputableMonth(t.createdAt).toISOString();

		const existing = transactionsByMonth.get(key);
		transactionsByMonth.set(
		  key,
		  [...(existing ?? []), t]
		);

		return transactionsByMonth;
	  }

	  try {
		const incomingByMonth = account.incoming.filter(isCompleted).reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());

		const outgoingByMonth = account.outgoing.filter(isCompleted).reduce(mapTransactionByMonth, new Map<string, TransactionModel[]>());

		const toMonth = new ComputableMonth(dateTo)

		const monthFrom = new ComputableMonth(dateFrom);
		const monthTo = new ComputableMonth(dateTo);

		const months = Array.from({length: monthTo.diff(monthFrom) + 1}, (_, i) => monthTo.before(i));

		return new Map<string, DataByMonth>(months.map(month => {
		  const incoming = incomingByMonth.get(month.toISOString()) ?? [];
		  const outgoing = outgoingByMonth.get(month.toISOString()) ?? [];

		  const income = incoming.reduce(summBalance, 0) ?? 0;
		  const expense = outgoing.reduce(summBalance, 0) ?? 0;

		  return [
			month.toISOString(),
			{
			  month: month,
			  income,
			  expense,
			  count: incoming.length + outgoing.length,
			  currency: account.currency,
			} as DataByMonth,
			];
		}));
	  } catch (err) {
		console.error(err);
		throw err;
	  }
	}

	// array of maps
	const accountsStatsByMonths = accounts.map(getAccountStatsByMonths);

	const monthFrom = new ComputableMonth(dateFrom);
	const monthTo = new ComputableMonth(dateTo);

	const months = Array.from({length: monthTo.diff(monthFrom) + 1}, (_, i) => monthTo.before(i));

	try {
	return months.map(month => {
	  return accountsStatsByMonths.reduce((totalStats, accountStats) => {
		const monthlyStats = accountStats.get(month.toISOString());
		if (!monthlyStats) return totalStats;
		const data = {
		  month: totalStats.month,
		  income: totalStats.income + this.toStatCurrency(monthlyStats.currency, monthlyStats.income),
		  expense: totalStats.expense + this.toStatCurrency(monthlyStats.currency, monthlyStats.expense),
		  count : totalStats.count + monthlyStats.count,
		}
		return data;
	  }, {
		month: month.toDate(),
		income: 0,
		expense: 0,
		count: 0,
	  });
	});
	} catch (err) {
	  console.error(err);
	  return [];
	}
  }

  private toStatCurrency(fromCurrency: string, amount: number) {
	const currencySym = this.formatCurrency(fromCurrency)
	if (!this.currencyRates.has(currencySym)) {
	  throw new Error(`no currency rate for ${fromCurrency}`);
	}

	return amount * this.currencyRates.get(currencySym)!;
  }

  private formatCurrency(currencySym: string): string {
	return currencySym.trim().toLowerCase()
  }
}
