import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from './prisma/prisma.service.js';
import { TransactionStatus } from './generated/prisma/enums.js';
import { AccountMapper } from './mappers/account.mapper.js';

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
  async processTransactions() {
	// step 1:
	// 1. take the last_processed cursor value (id)
	// 2. batch-request N transactions with status=HELD. store locally
	// 3. update the last_processed cursor value
	const { procCursor, lastProcessedId, transactions } = await this.prisma.$transaction(async (tx) => {
	  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${this.lockId})`;

	  const procCursor = await tx.cursors
		.findUnique({
		  where: { name: this.cursorName }
		})
		.then(cursor => {
		  if (!cursor) {
			return this.prisma.cursors.create({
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

	  const transactions = await tx.transaction.findMany({
		where: {
		  id: { gt: procCursor.lastProcessedId },
		  status: TransactionStatus.HELD,
		},
		take: this.batchSize,
	  });

	  if (transactions.length === 0) {
		return {procCursor, lastProcessedId: 0, transactions: []};
	  }

	  const lastProcessedId = procCursor.lastProcessedId + transactions.length;

	  await tx.cursors.update({
		data: { lastProcessedId },
		where: { name: this.cursorName }
	  })
		.catch(err => {
		  // internal service error?
		  this.logger.error(err);
		  throw err;
		});

	  return {
		procCursor,
		lastProcessedId,
		transactions,
	  }
	});

	if (transactions.length === 0) return;

	// step 2:
	// for each transaction in one db transaction:
	// if accountFrom is present calculate the balance for this account
	// if witdrawal amount is > account balance - cancle the transaction
	// else set status complete
	// if transaction fails store failed transaction id in failed array
	const failedUpdates = await this.prisma.$transaction(async (tx) => {
	  const failedUpdates: number[] = [];
	  for (const t of transactions) {
		try {
		  if (t.accountFromId) {
			const account = await tx.account.findUnique({
			  where: { id: t.accountFromId },
			  include: { outgoing: true, incoming: true }
			})
			  .then(record => record && AccountMapper.toDto(record));

			if (!account) {
			  await tx.transaction.update({
				where: {id: t.id},
				data: {status: TransactionStatus.FAILED},
			  });
			  continue;
			}

			if (account.balance < t.amount) {
			  await tx.transaction.update({
				where: {id: t.id},
				data: {status: TransactionStatus.FAILED},
			  });
			  continue;
			}
		  }

		  await tx.transaction.update({
			where: {id: t.id},
			data: {status: TransactionStatus.COMPLETED},
		  });

		} catch (err) {
		  // internal service error
		  this.logger.error(err);
		  failedUpdates.push(t.id);
		}
		return failedUpdates;
	  }
	})

	// step 3:
	// if failed array is not empty sort it and take the smallest id from it
	// get the value of last_processed cursor
	// if the value of last_processed is > than smallest id - update the value
	if (!failedUpdates || failedUpdates.length === 0) return;

	const firstFailedId = failedUpdates.sort()[0];

	// if procCursor does not exist the function will return in the very begining
	await this.prisma.cursors.update({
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
