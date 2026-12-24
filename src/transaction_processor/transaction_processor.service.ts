import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { AccountMapper } from '../mappers/account.mapper.js';
import { Account } from '../models/account.model.js';

export type TransactionWithParent = Prisma.TransactionGetPayload<{
  include: { parent: true };
}>;

export const TransactionProcessorServiceConfigName = Symbol(
  'TransactionProcessorServiceConfig',
);

export type TransactionProcessorServiceConfig = {
  cursorName: string;
  cursorsTableLock: number;
  accountsTableLock: number;
};

@Injectable()
export class TransactionProcessorService {
  private readonly logger = new Logger(TransactionProcessorService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TransactionProcessorServiceConfigName)
    private readonly config: TransactionProcessorServiceConfig,
  ) {}

  @Cron(CronExpression['EVERY_SECOND'])
  async transactionsWorker() {
    const needToRun = await this.prisma.transaction
      .findFirst({
        where: { status: TransactionStatus.HELD },
      })
      .then((res) => res != null);
    if (!needToRun) return;

    const transaction = await this.getTransactionToProcess();

    if (!transaction) return;

    const ok = await this.processTransaction(transaction);

    if (ok) return;

    const failedTransactionId = transaction.id;
    await this.moveCursorBack(failedTransactionId);
  }

  getTransactionToProcess(): Promise<TransactionWithParent | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${this.config.cursorsTableLock})`;

      const procCursor = await tx.cursors
        .findUnique({
          where: { name: this.config.cursorName },
        })
        .then((cursor) => {
          if (!cursor) {
            return tx.cursors.create({
              data: { name: this.config.cursorName, lastProcessedId: 0 },
            });
          }
          return cursor;
        })
        .catch((err) => {
          // internal service error
          this.logger.error(err);
          throw err;
        });

      const transaction = await tx.transaction.findFirst({
        where: {
          id: { gt: procCursor.lastProcessedId },
          status: TransactionStatus.HELD,
          OR: [
            { parent: { is: null } },
            {
              parent: {
                status: { not: TransactionStatus.HELD },
              },
            },
          ],
        },
        include: { parent: true },
      });

      if (!transaction) return null;

      const lastProcessedId = transaction.id;

      await tx.cursors
        .update({
          data: { lastProcessedId },
          where: { name: this.config.cursorName },
        })
        .catch((err) => {
          // internal service error?
          this.logger.error(err);
          throw err;
        });

      return transaction;
    });
  }

  processTransaction(transaction: TransactionWithParent): Promise<boolean> {
    return this.prisma
      .$transaction(async (tx) => {
        const accountFromId = transaction.accountFromId;
        const accountToId = transaction.accountToId;

        const getAccount = async (
          accountId: number | null,
        ): Promise<Account | null> => {
          if (!accountId) return null;
          return await tx.account
            .findUnique({
              where: {
                id: accountId,
              },
              include: {
                outgoing: true,
                incoming: true,
              },
            })
            .then(AccountMapper.toDto);
        };

        const isTransactionValid = async (): Promise<boolean> => {
          if (transaction.parent?.status == TransactionStatus.FAILED) {
            return false;
          }

          if (accountFromId)
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(${this.config.accountsTableLock}, ${accountFromId})`;

          const accountFrom = await getAccount(accountFromId);
          const accountTo = await getAccount(accountToId);

          if (accountFromId) {
            if (!accountFrom) {
              return false;
            }
            if (accountFrom.balance < transaction.amount) {
              return false;
            }
          }

          if (accountToId && !accountTo) {
            return false;
          }

          if (
            accountFrom &&
            accountTo &&
            accountFrom.currency != accountTo.currency
          ) {
            return false;
          }

          return true;
        };

        const transactionStatus = (await isTransactionValid())
          ? TransactionStatus.COMPLETED
          : TransactionStatus.FAILED;

        await tx.transaction.update({
          where: {
            id: transaction.id,
          },
          data: { status: transactionStatus },
        });

        return true;
      })
      .catch((err) => {
        this.logger.error(err);
        return false;
      });
  }

  moveCursorBack(firstFailedId: number): Promise<Prisma.BatchPayload> {
    return this.prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${this.config.cursorsTableLock})`;

        return tx.cursors.updateMany({
          data: { lastProcessedId: firstFailedId - 1 },
          where: {
            name: this.config.cursorName,
            lastProcessedId: { gt: firstFailedId },
          },
        });
      })
      .catch((err) => {
        // internal service
        this.logger.error(err);
        throw err;
      });
  }
}
