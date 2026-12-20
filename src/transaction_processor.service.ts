import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from './prisma/prisma.service.js';
import { Prisma } from './generated/prisma/client.js';
import { TransactionStatus } from './generated/prisma/enums.js';
import { AccountMapper } from './mappers/account.mapper.js';
import { Account } from './models/account.model.js';
import { uniqueArray } from './utils/unique_array.js';
import type { AccountWithTransactions } from './mappers/account.mapper.js';
import type { Transaction as TransactionModel } from './generated/prisma/client.ts';

@Injectable()
export class TransactionProcessorService {
  private readonly cursorName = 'last_processed_transaction';
  private readonly lockId = 1;
  private readonly batchSize = 10;
  private readonly logger = new Logger(TransactionProcessorService.name);

  constructor(
	@Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression["EVERY_5_SECONDS"])
  async transactionsWorker() {
	const transactions: TransactionModel[] = await this.getTransactionsToProcess();
	if (transactions.length === 0) return;

	const ok = await this.processTransactions(transactions);

	// do not update cursor if batch processing succeeded
	if (ok) return;

	const firstFailedId = transactions.map(t => t.id).sort()[0];
	// if procCursor does not exist the function will return in the very begining

	await this.moveCursorBack(firstFailedId);
  }

  // step 1:
  // 1. take the last_processed cursor value (id)
  // 2. batch-request N transactions with status=HELD. store locally
  // 3. update the last_processed cursor value
  getTransactionsToProcess(): Promise<TransactionModel[]> {
	return this.prisma.$transaction(async (tx) => {
	  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${this.lockId})`;

	  const procCursor = await tx.cursors
		.findUnique({
		  where: { name: this.cursorName }
		})
		.then(cursor => {
		  if (!cursor) {
			return tx.cursors.create({
			  data: { name: this.cursorName, lastProcessedId: 0 }
			});
		  }
		  return cursor;
		})
		.catch(err => {
		  // internal service error
		  this.logger.error(err);
		  throw err;
		});

	  const transactions: TransactionModel[] = await tx.transaction.findMany({
		where: {
		  id: { gt: procCursor.lastProcessedId },
		  status: TransactionStatus.HELD,
		},
		take: this.batchSize,
	  }).then(ts => ts.filter(t => t !== null));

	  if (transactions.length === 0) {
		return [];
	  }

	  const lastProcessedId = transactions.map(t => t.id).sort((a, b) => b - a)[0];

	  await tx.cursors.update({
		data: { lastProcessedId },
		where: { name: this.cursorName }
	  })
		.catch(err => {
		  // internal service error?
		  this.logger.error(err);
		  throw err;
		});

	  return transactions
	});
  }

  // step 2:
  // for each transaction in one db transaction:
  // if accountFrom is present calculate the balance for this account
  // if witdrawal amount is > account balance - cancle the transaction
  // else set status complete
  // if transaction fails store failed transaction id in failed array
  processTransactions(transactions: TransactionModel[]): Promise<boolean> {	
	return this.prisma.$transaction(async (tx) => {
	  const failedTransactions: number[] = [];
	  const completedTransactions: number[] = [];

	  const accountFromIds = uniqueArray(transactions.map(t => t.accountFromId).filter(ac => ac !== null));
	  const accountToIds = uniqueArray(transactions.map(t => t.accountToId).filter(ac => ac !== null));

	  const accountsFromData =  accountFromIds.length !== 0 ?
		await tx.account.findMany({
		  where: {
			id: { in: accountFromIds }
		  },
		  include: {
			outgoing: true,
			incoming: true,
		  },
		})
		  .then(records => records.map(AccountMapper.toDto))
		  .then(accs => accs.filter(acc => acc != null)) :
	  [];

	  const accountsToData = accountToIds.length !== 0 ?
		await tx.account.findMany({
		  where: {
			id: { in: accountToIds }
		  },
		  include: {
			outgoing: true,
			incoming: true,
		  },
		})
		  .then(records => records.map(AccountMapper.toDto))
	  	  .then(accs => accs.filter(acc => acc != null)) :
	  [];

	  const accountsFromById = new Map<number, Account>(accountsFromData.map(acc => [acc.id, acc]));
	  const accountsToById = new Map<number, Account>(accountsToData.map(acc => [acc.id, acc]));

	  for (const t of transactions) {
		const accountFrom = t.accountFromId ? accountsFromById.get(t.accountFromId) : null;
		const accountTo = t.accountToId ? accountsToById.get(t.accountToId) : null;

		if (t.accountFromId) {
		  if (!accountFrom) {
			failedTransactions.push(t.id);
			continue;
		  }

		  if (accountFrom.balance < t.amount) {
			failedTransactions.push(t.id);
			continue;
		  }
		}

		if (t.accountToId) {
		  if (!accountTo) {
			failedTransactions.push(t.id);
			continue;
		  }
		}

		if (accountTo && accountFrom) {
		  // TODO: swap failure to currency conversion here
		  if (accountTo.currency !== accountFrom!.currency) {
			failedTransactions.push(t.id);
			continue;
		  }
		}

		completedTransactions.push(t.id);
	  }

	  if (completedTransactions.length !== 0) {
		await tx.transaction.updateMany({
		  where: {
			id: { in: completedTransactions },
		  },
		  data: { status: TransactionStatus.COMPLETED },
		});
	  }

	  if (failedTransactions.length !== 0) {
		await tx.transaction.updateMany({
		  where: {
			id: { in: failedTransactions },
		  },
		  data: { status: TransactionStatus.FAILED },
		});
	  }

	  return true;
	}).catch(err => {
	  this.logger.error(err);
	  return false;
	});
  }

  // step 3:
  // if failed array is not empty sort it and take the smallest id from it
  // get the value of last_processed cursor
  // if the value of last_processed is > than smallest id - update the value
  moveCursorBack(firstFailedId: number): Promise<Prisma.BatchPayload> {
	return this.prisma.cursors.updateMany({
	  data: { lastProcessedId: firstFailedId - 1 },
	  where: {
		name: this.cursorName,
		lastProcessedId: { gt: firstFailedId },
	  }
	}).catch(err => {
	  // internal service
	  this.logger.error(err);
	  throw err;
	});
  }

}
