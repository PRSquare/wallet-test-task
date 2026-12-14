import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from './prisma/prisma.service.js';
import { TransactionStatus } from './generated/prisma/enums.js';
import { AccountMapper } from './mappers/account.mapper.js';

@Injectable()
export class TransactionProcessorService {
  private readonly cursorName = 'last_processed_transaction';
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
	const procCursor = await this.prisma.cursors.findUnique({where: { name: this.cursorName }}).then(cursor => {
	  if (!cursor) {
		return this.prisma.cursors.create({
		  data: { name: this.cursorName, lastProcessedId: 0 }
		})
	  }
	  return cursor;
	}).catch(err => {
	  this.logger.error(err);
	  return null;
	});

	if (!procCursor) {
	  this.logger.error("failed to get cursor");
	  throw new Error("failed to get cursor");
	}

	const transactions = await this.prisma.transaction.findMany({
	  where: {
		id: { gt: procCursor.lastProcessedId },
		status: TransactionStatus.HELD,
	  },
	  take: this.batchSize,
	});

	if (transactions.length === 0) {
	  return;
	}

	const lastProcessedId = procCursor.lastProcessedId + transactions.length;

	await this.prisma.cursors.update({data: {lastProcessedId}, where: {name: this.cursorName}}).catch(err => {
	  this.logger.error(err);
	  throw err;
	});

	// step 2:
	// for each transaction in one db transaction:
	// if accountFrom is present calculate the balance for this account
	// if witdrawal amount is > account balance - cancle the transaction
	// else set status complete
	// if transaction fails store failed transaction id in failed array
	const failedUpdates: number[] = [];
	for (const t of transactions) {
	  try {
		if (t.accountFromId) {
		  const account = await this.prisma.account.findUnique({where: {id: t.accountFromId}, include: {outgoing: true, incoming: true}})
			.then(record => record && AccountMapper.toDto(record));

		  if (!account) {
			await this.prisma.transaction.update({
			  where: {id: t.id},
			  data: {status: TransactionStatus.FAILED},
			});
			continue;
		  }

		  if (account.balance < t.amount) {
			await this.prisma.transaction.update({
			  where: {id: t.id},
			  data: {status: TransactionStatus.FAILED},
			});
			continue;
		  }
		}
		await this.prisma.transaction.update({
		  where: {id: t.id},
		  data: {status: TransactionStatus.COMPLETED},
		});
	  } catch (err) {
		this.logger.error(err);
		failedUpdates.push(t.id);
	  }
	}

	// step 3:
	// if failed array is not empty sort it and take the smallest id from it
	// get the value of last_processed cursor
	// if the value of last_processed is > than smallest id - update the value
	if (failedUpdates.length === 0) return;

	const firstFailedId = failedUpdates.sort()[0];

	// if procCursor does not exist the function will return in the very begining
	await this.prisma.cursors.update({
	  data: { lastProcessedId: firstFailedId - 1 },
	  where: {name: this.cursorName}
	}).catch(err => {
	  this.logger.error(err);
	  throw err;
	});
  }
}
