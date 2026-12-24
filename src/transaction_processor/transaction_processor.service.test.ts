/* eslint
   @typescript-eslint/require-await: "off",
   @typescript-eslint/no-explicit-any: "off",
   @typescript-eslint/no-unsafe-assignment: "off",
   @typescript-eslint/no-unsafe-member-access: "off",
   @typescript-eslint/no-unsafe-return: "off",
   @typescript-eslint/no-unsafe-call: "off",
   @typescript-eslint/no-unsafe-argument: "off",
*/
import { Test } from '@nestjs/testing';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import {
  TransactionProcessorService,
  TransactionProcessorServiceConfigName,
} from './transaction_processor.service.js';
import type { Transaction as TransactionModel } from '../generated/prisma/client.js';
import type { AccountWithTransactions } from '../mappers/account.mapper.js';
import type { TransactionWithParent } from './transaction_processor.service.ts';

describe('TransactionProcessorService', () => {
  let transactionProcessorService: TransactionProcessorService;
  const cursorName = 'last_processed_transaction';

  let txMock;
  let prismaMock;

  beforeEach(async () => {
    vi.resetAllMocks();

    txMock = {
      $executeRaw: vi.fn().mockResolvedValue(undefined),
      cursors: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue(undefined),
        create: vi.fn().mockResolvedValue({
          id: 1,
          name: 'last_processed_transaction',
          lastProcessedId: 0,
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: {
        findFirst: vi.fn(),
        update: vi.fn().mockResolvedValue({ count: 1 }),
      },
      account: {
        findUnique: vi.fn(),
      },
    };

    prismaMock = {
      transaction: { findFirst: vi.fn() },
      $transaction: vi.fn(async (callback) => callback(txMock)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TransactionProcessorService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: TransactionProcessorServiceConfigName,
          useValue: {
            cursorName: 'last_processed_transaction',
            cursorsTableLock: 1,
            accountsTableLock: 2,
          },
        },
      ],
    }).compile();

    transactionProcessorService = moduleRef.get(TransactionProcessorService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getTransactionToProcess', () => {
    const lastProcessedId = 1;
    const expectedLastProcessedId = 2;

    const transactions: TransactionWithParent[] = [
      {
        id: 1,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: null,
      },
      {
        id: 2,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: null,
      },
    ];

    beforeEach(() => {
      txMock.cursors.findUnique.mockResolvedValue({
        id: 1,
        name: 'last_processed_transaction',
        lastProcessedId,
      });
      txMock.transaction.findFirst.mockImplementation(
        async (args): Promise<TransactionModel | null> => {
          const fromId = args.where?.id?.gt ?? 0;
          const status = args.where?.status;
          return (
            transactions.find(
              (t) => t.id > fromId && (status ? t.status == status : true),
            ) ?? null
          );
        },
      );
    });

    it('should obtain lock when updating the cursor', async () => {
      const expectedLockId = 1;
      await transactionProcessorService.getTransactionToProcess();

      // After calling the service method:
      expect(txMock.$executeRaw).toHaveBeenCalledOnce();

      const [sqlParts, lockId] = txMock.$executeRaw.mock.calls[0];

      expect(Array.from(sqlParts)).toEqual([
        'SELECT pg_advisory_xact_lock(',
        ')',
      ]);
      expect(lockId).toBe(expectedLockId);
    });

    it('should get the proper cursor when exists', async () => {
      await transactionProcessorService.getTransactionToProcess();

      expect(txMock.cursors.findUnique).toHaveBeenCalledOnce();
      const [args] = txMock.cursors.findUnique.mock.calls[0];
      expect(args.where!.name).toEqual(cursorName);
    });

    it('should create the cursor on position 0 if it does not exist', async () => {
      txMock.cursors.findUnique.mockResolvedValue(null);
      await transactionProcessorService.getTransactionToProcess();

      expect(txMock.cursors.findUnique).toHaveBeenCalledOnce();
      expect(txMock.cursors.create).toHaveBeenCalledOnce();
      const [args] = txMock.cursors.create.mock.calls[0];

      expect(args.data.name).toEqual(cursorName);
      expect(args.data.lastProcessedId).toEqual(0);
    });

    it('should take the transactions after the lastProcessedId', async () => {
      await transactionProcessorService.getTransactionToProcess();

      expect(txMock.transaction.findFirst).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.findFirst.mock.calls[0];

      expect(args.where.id.gt).toEqual(lastProcessedId);
      expect(args.where.status).toEqual(TransactionStatus.HELD);
    });

    it('should set the cursor to last processed id', async () => {
      await transactionProcessorService.getTransactionToProcess();

      expect(txMock.cursors.update).toHaveBeenCalledOnce();
      const [args] = txMock.cursors.update.mock.calls[0];
      expect(args.data.lastProcessedId).toEqual(expectedLastProcessedId);
    });

    it('should not update the cursor if transaction was not found', async () => {
      txMock.transaction.findFirst.mockResolvedValue(null);

      await transactionProcessorService.getTransactionToProcess();
      expect(txMock.cursors.update).not.toHaveBeenCalled();
    });

    it('should return the transaction after the lastProcessedId', async () => {
      const result =
        await transactionProcessorService.getTransactionToProcess();

      expect(result?.id).toBeGreaterThan(lastProcessedId);
    });

    it('should not return the transactions in status other than HELD', async () => {
      const result =
        await transactionProcessorService.getTransactionToProcess();
      expect(result?.status).toEqual(TransactionStatus.HELD);
    });

    it('should return null if transaction was not found', async () => {
      txMock.transaction.findFirst.mockResolvedValue(null);
      const result =
        await transactionProcessorService.getTransactionToProcess();
      expect(result).toBe(null);
    });

    it('should query parent transaction before processing child if present', async () => {
      const expectedWhere = [
        { parent: { is: null } },
        {
          parent: {
            status: { not: TransactionStatus.HELD },
          },
        },
      ];

      await transactionProcessorService.getTransactionToProcess();

      expect(txMock.transaction.findFirst).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.findFirst.mock.calls[0];
      expect(args.where.OR).toEqual(expectedWhere);
    });
  });

  describe('processTransactions', () => {
    const transactionId = 1;
    const expectedAccId = 1;
    const transaction: TransactionWithParent = {
      id: 1,
      accountFromId: expectedAccId,
      accountToId: 2,
      amount: 1000.0,
      status: TransactionStatus.HELD,
      createdAt: new Date('2026-11-01'),
      parentId: null,
      parent: null,
    };

    const accounts: AccountWithTransactions[] = [
      {
        id: expectedAccId,
        userId: 1,
        currency: 'USD',
        incoming: [
          {
            id: 2,
            accountFromId: null,
            accountToId: 2,
            amount: 2000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
            parentId: null,
          },
        ],
        outgoing: [],
      },
      {
        id: expectedAccId,
        userId: 2,
        currency: 'USD',
        incoming: [],
        outgoing: [],
      },
    ];

    beforeEach(() => {
      txMock.account.findUnique.mockImplementation(async (args) => {
        return accounts.find((acc) => acc.id == args.where.id);
      });
    });

    it('should obtain lock for accounts table for FromAccountId', async () => {
      const expectedLockId = 2;
      await transactionProcessorService.processTransaction(transaction);

      // After calling the service method:
      expect(txMock.$executeRaw).toHaveBeenCalledOnce();

      const [sqlParts, lockId, accId] = txMock.$executeRaw.mock.calls[0];

      expect(Array.from(sqlParts)).toEqual([
        'SELECT pg_advisory_xact_lock(',
        ', ',
        ')',
      ]);
      expect(lockId).toBe(expectedLockId);
      expect(accId).toBe(expectedAccId);
    });

    it('shoud mark transaction as COMPLETED if it is valid', async () => {
      txMock.account.findUnique
        .mockImplementationOnce(async () => {
          return {
            id: 1,
            userId: 1,
            currency: 'USD',
            incoming: [
              {
                id: 2,
                accountFromId: null,
                accountToId: 2,
                amount: 2000.0,
                status: TransactionStatus.COMPLETED,
                createdAt: new Date('2026-11-01'),
                parentId: null,
              },
            ],
            outgoing: [],
          };
        })
        .mockImplementationOnce(async () => {
          return {
            id: 2,
            userId: 2,
            currency: 'USD',
            incoming: [],
            outgoing: [],
          };
        });

      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.where.id).toBe(transactionId);
      expect(args.data.status).toEqual(TransactionStatus.COMPLETED);
    });

    it('should mark transaction as FAILED if account is missing for accountFromId', async () => {
      txMock.account.findUnique
        .mockImplementationOnce(async () => null)
        .mockImplementationOnce(async () => {
          return {
            id: 2,
            userId: 1,
            currency: 'USD',
            incoming: [
              {
                id: 2,
                accountFromId: null,
                accountToId: 2,
                amount: 2000.0,
                status: TransactionStatus.COMPLETED,
                createdAt: new Date('2026-11-01'),
                parentId: null,
              },
            ],
            outgoing: [],
          };
        });

      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.where.id).toBe(transactionId);
      expect(args.data.status).toEqual(TransactionStatus.FAILED);
    });

    it('should mark transaction as FAILED if account is missing for accountToId', async () => {
      txMock.account.findUnique
        .mockImplementationOnce(async () => {
          return {
            id: 1,
            userId: 1,
            currency: 'USD',
            incoming: [
              {
                id: 2,
                accountFromId: null,
                accountToId: 2,
                amount: 2000.0,
                status: TransactionStatus.COMPLETED,
                createdAt: new Date('2026-11-01'),
                parentId: null,
              },
            ],
            outgoing: [],
          };
        })
        .mockImplementationOnce(async () => null);

      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.where.id).toBe(transactionId);
      expect(args.data.status).toEqual(TransactionStatus.FAILED);
    });

    it('should mark transaction as FAILED if accouns currency doesnt match', async () => {
      txMock.account.findUnique
        .mockImplementationOnce(async () => {
          return {
            id: 1,
            userId: 1,
            currency: 'USD',
            incoming: [
              {
                id: 2,
                accountFromId: null,
                accountToId: 2,
                amount: 2000.0,
                status: TransactionStatus.COMPLETED,
                createdAt: new Date('2026-11-01'),
                parentId: null,
              },
            ],
            outgoing: [],
          };
        })
        .mockImplementationOnce(async () => {
          return {
            id: 2,
            userId: 2,
            currency: 'EUR',
            incoming: [],
            outgoing: [],
          };
        });

      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.where.id).toBe(transactionId);
      expect(args.data.status).toEqual(TransactionStatus.FAILED);
    });

    it('should return true when no exceptions occured', async () => {
      const result =
        await transactionProcessorService.processTransaction(transaction);
      expect(result).toBe(true);
    });

    it('should return false when exception occured', async () => {
      txMock.transaction.update.mockImplementation(async () => {
        throw new Error('test error');
      });
      const result =
        await transactionProcessorService.processTransaction(transaction);
      expect(result).toBe(false);
    });

    it('should set status to FAILED for the child transaction if parent transaction has atatus FAILED', async () => {
      const transaction = {
        id: 2,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: {
          id: 1,
          accountFromId: null,
          accountToId: 1,
          amount: 1000.0,
          status: TransactionStatus.FAILED,
          createdAt: new Date('2026-11-01'),
          parentId: null,
          parent: null,
        },
      };
      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.data.status).toEqual(TransactionStatus.FAILED);
    });
    it('should normally process the tranasction for the child transaction if parent transaction has atatus COMPLETED', async () => {
      const transaction = {
        id: 2,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: {
          id: 1,
          accountFromId: null,
          accountToId: 1,
          amount: 1000.0,
          status: TransactionStatus.COMPLETED,
          createdAt: new Date('2026-11-01'),
          parentId: null,
          parent: null,
        },
      };
      await transactionProcessorService.processTransaction(transaction);

      expect(txMock.transaction.update).toHaveBeenCalledOnce();
      const [args] = txMock.transaction.update.mock.calls[0];
      expect(args.data.status).toEqual(TransactionStatus.COMPLETED);
    });
  });

  describe('moveCursorBack', () => {
    const firstFailedId = 2;
    beforeEach(() => {
      txMock.cursors.findUnique.mockResolvedValue({
        id: 1,
        name: 'last_processed_transaction',
        lastProcessedId: 2,
      });

      txMock.transaction.findFirst.mockResolvedValue({
        id: 2,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
      });
    });

    it('should obtain lock when updating the cursor', async () => {
      const expectedLockId = 1;
      await transactionProcessorService.moveCursorBack(2);

      // After calling the service method:
      expect(txMock.$executeRaw).toHaveBeenCalledOnce();

      const [sqlParts, lockId] = txMock.$executeRaw.mock.calls[0];

      expect(Array.from(sqlParts)).toEqual([
        'SELECT pg_advisory_xact_lock(',
        ')',
      ]);
      expect(lockId).toBe(expectedLockId);
    });

    it('should set the cursor to position before the firstFailedId', async () => {
      await transactionProcessorService.moveCursorBack(firstFailedId);
      expect(txMock.cursors.updateMany).toHaveBeenCalledOnce();
      const [args] = txMock.cursors.updateMany.mock.calls[0];
      expect(args.data.lastProcessedId).toBe(firstFailedId - 1);
    });

    it('should check the cursor name', async () => {
      await transactionProcessorService.moveCursorBack(firstFailedId);

      const [args] = txMock.cursors.updateMany.mock.calls[0];
      expect(args.where.name).toEqual(cursorName);
    });

    it('should not update the cursor if its value less then firstFailedId', async () => {
      const expectedGtArg = 3;
      await transactionProcessorService.moveCursorBack(3);

      const [args] = txMock.cursors.updateMany.mock.calls[0];
      expect(args.where.lastProcessedId.gt).toEqual(expectedGtArg);
    });
  });

  describe('transactionsWorker', () => {
    beforeEach(() => {
      prismaMock.transaction.findFirst.mockResolvedValue({
        id: 3,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
      });
    });

    it('should not process if no transactions in status HELD', async () => {
      prismaMock.transaction.findFirst.mockResolvedValue(null);

      const processTransactionSpy = vi.spyOn(
        transactionProcessorService,
        'processTransaction',
      );
      const moveCursorBackSpy = vi.spyOn(
        transactionProcessorService,
        'moveCursorBack',
      );

      await transactionProcessorService.transactionsWorker();

      expect(processTransactionSpy).not.toHaveBeenCalled();
      expect(moveCursorBackSpy).not.toHaveBeenCalled();
    });

    it('should not process if no transactions in status HELD where found by getTransactionToProcess', async () => {
      vi.spyOn(
        transactionProcessorService,
        'getTransactionToProcess',
      ).mockResolvedValue(null);

      const processTransactionSpy = vi.spyOn(
        transactionProcessorService,
        'processTransaction',
      );
      const moveCursorBackSpy = vi.spyOn(
        transactionProcessorService,
        'moveCursorBack',
      );

      await transactionProcessorService.transactionsWorker();

      expect(processTransactionSpy).not.toHaveBeenCalled();
      expect(moveCursorBackSpy).not.toHaveBeenCalled();
    });

    it('should not move cursor back if transactions were processed', async () => {
      vi.spyOn(
        transactionProcessorService,
        'getTransactionToProcess',
      ).mockResolvedValue({
        id: 1,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: null,
      });

      vi.spyOn(
        transactionProcessorService,
        'processTransaction',
      ).mockResolvedValue(true);
      const moveCursorBackSpy = vi.spyOn(
        transactionProcessorService,
        'moveCursorBack',
      );

      await transactionProcessorService.transactionsWorker();

      expect(moveCursorBackSpy).not.toHaveBeenCalled();
    });

    it('should move cursor back if transactions processing faied', async () => {
      const expectedFirstFailedId = 2;
      vi.spyOn(
        transactionProcessorService,
        'getTransactionToProcess',
      ).mockResolvedValue({
        id: expectedFirstFailedId,
        accountFromId: null,
        accountToId: 1,
        amount: 1000.0,
        status: TransactionStatus.HELD,
        createdAt: new Date('2026-11-01'),
        parentId: null,
        parent: null,
      });

      vi.spyOn(
        transactionProcessorService,
        'processTransaction',
      ).mockResolvedValue(false);

      const moveCursorBackSpy = vi.spyOn(
        transactionProcessorService,
        'moveCursorBack',
      );

      await transactionProcessorService.transactionsWorker();

      expect(moveCursorBackSpy).toHaveBeenCalledWith(expectedFirstFailedId);
    });
  });
});
