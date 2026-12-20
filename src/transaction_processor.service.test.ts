import { Test } from '@nestjs/testing';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PrismaService } from './prisma/prisma.service.js';
import { CurrencyConversionService } from './currency_conversion.service.js';
import { TransactionStatus } from './generated/prisma/enums.js'
import { TransactionProcessorService } from './transaction_processor.service.js';
import { Prisma } from './generated/prisma/client.js';
import { uniqueArray } from './utils/unique_array.js';
import type { Transaction as TransactionModel } from './generated/prisma/client.js';
import type { AccountWithTransactions } from './mappers/account.mapper.js';

function prepareGetId(start = 1) {
  let lastId = start;

  return () => lastId++;
}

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
	  },
	  transaction: {
		findMany: vi.fn(),
		updateMany: vi.fn().mockResolvedValue({count: 1}),
	  },
	  account: {
		findMany: vi.fn(),
	  }
	};
	
	prismaMock = {
	  cursors: {
		updateMany: vi.fn().mockResolvedValue({count: 1}),
	  },
	  $transaction: vi.fn(async callback => callback(txMock)),
	};
	
	
	const moduleRef = await Test.createTestingModule({
	  providers: [
		TransactionProcessorService,
		{ provide: PrismaService, useValue: prismaMock },
	  ]
	}).compile();

	transactionProcessorService = moduleRef.get(TransactionProcessorService);
  });

  describe('getTransactionsToProcess', () => {
	const lastProcessedId = 2;
	const batchSize = 10;
	const expectedLastProcessedId = 7;
	const expectedNumberOfTransactions = 3;

	const transactions: TransactionModel[] = [
	  {
		id: 1,
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 2, // top-up balance so the later withdraw succeeds
		accountFromId: null,
		accountToId: 2,
		amount: 2000.0,
		status: TransactionStatus.COMPLETED,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 3,
		accountFromId: null,
		accountToId: 3,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 4,
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.COMPLETED,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 5,
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.FAILED,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 6,
		accountFromId: 2,
		accountToId: null,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: 7,
		accountFromId: 1,
		accountToId: null,
		amount: 5000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	];

	const accounts: AccountWithTransactions[] = [
	  {
		id: 1,
		userId: 1,
		currency: "USD",
		incoming: [],
		outgoing: [],
	  },
	  {
		id: 2,
		userId: 2,
		currency: "EUR",
		incoming: [],
		outgoing: [],
	  },
	  {
		id: 3,
		userId: 2,
		currency: "EUR",
		incoming: [],
		outgoing: [],
	  }
	];
	
	beforeEach(() => {
	  txMock.cursors.findUnique.mockResolvedValue({
		id: 1,
		name: 'last_processed_transaction',
		lastProcessedId,
	  });
	  txMock.transaction.findMany.mockImplementation(
		async (args): Promise<TransactionModel[]> => {
		  const fromId = args.where?.id?.gt ?? 0;
		  const status = args.where?.status;
		  return transactions
			.filter(
			  t => t.id > fromId && (status ? t.status == status : true)
			);
		}
	  );
	});

	it('should obtain lock when updating the cursor', async () => {
	  const expectedLockId = 1;
	  await transactionProcessorService.getTransactionsToProcess();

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
	  await transactionProcessorService.getTransactionsToProcess();

	  expect(txMock.cursors.findUnique).toHaveBeenCalledOnce();
	  const [args] = txMock.cursors.findUnique.mock.calls[0];
	  expect(args.where!.name).toEqual(cursorName);
	});

	
	it('should create the cursor on position 0 if it does not exist', async () => {
	  txMock.cursors.findUnique.mockResolvedValue(null);
	  await transactionProcessorService.getTransactionsToProcess();

	  expect(txMock.cursors.findUnique).toHaveBeenCalledOnce();
	  expect(txMock.cursors.create).toHaveBeenCalledOnce();
	  const [args] = txMock.cursors.create.mock.calls[0];
	  
	  expect(args.data.name).toEqual(cursorName);
	  expect(args.data.lastProcessedId).toEqual(0);
	});
	

	it('should take a batch size of transactions', async () => {
	  await transactionProcessorService.getTransactionsToProcess();

	  expect(txMock.transaction.findMany).toHaveBeenCalledOnce();
	  const [args] = txMock.transaction.findMany.mock.calls[0];
	  expect(args.take).toEqual(batchSize);
	});

	it('should take the transactions after the lastProcessedId', async () => {
	  await transactionProcessorService.getTransactionsToProcess();

	  expect(txMock.transaction.findMany).toHaveBeenCalledOnce();
	  const [args] = txMock.transaction.findMany.mock.calls[0];
	  
	  expect(args.where.id.gt).toEqual(lastProcessedId);
	  expect(args.where.status).toEqual(TransactionStatus.HELD);
	});

	it('should set the cursor to last processed id', async () => {
	  await transactionProcessorService.getTransactionsToProcess();

	  expect(txMock.cursors.update).toHaveBeenCalledOnce();
	  const [args] = txMock.cursors.update.mock.calls[0];
	  expect(args.data.lastProcessedId).toEqual(expectedLastProcessedId);
	});

	it('should request all pending transactions up to BatchSize', async () => {
	  const result = await transactionProcessorService.getTransactionsToProcess();
	  
	  expect(result.length).toEqual(expectedNumberOfTransactions);
	});
	
	it('should return the transactions after the lastProcessedId', async () => {
	  const result = await transactionProcessorService.getTransactionsToProcess();
	  
	  expect(result.every(transaction => transaction.id > lastProcessedId)).toBe(true);
	});

	it('should not return the transactions in status other than HELD', async () => {
	  const result = await transactionProcessorService.getTransactionsToProcess();
	  
	  expect(result.every(transaction => transaction.status == TransactionStatus.HELD)).toBe(true);
	});
  });

  describe('processTransactions', () => {
	const getId = prepareGetId();
	
	const expectedFromAccountIds = [1, 2, 4];
	const expectedToAccountIds = [1, 3, 4];

	const expectedSuccessfullTransactionIds = [1, 2, 4];
	const expectedFailedTransactionIds = [3, 5, 6, 7];
	
	const transactions: TransactionModel[] = [
	  {
		id: getId(),
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: 2,
		accountToId: null,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: 2,
		accountToId: null,
		amount: 5000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: null,
		accountToId: 3,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: 4,
		accountToId: null,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: null,
		accountToId: 4,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
	  {
		id: getId(),
		accountFromId: 1,
		accountToId: 3,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  },
 	];

	const accounts: AccountWithTransactions[] = [
	  {
		id: 1,
		userId: 1,
		currency: "USD",
		incoming: [
		  {
			id: getId(),
			accountFromId: null,
			accountToId: 2,
			amount: 2000.0,
			status: TransactionStatus.COMPLETED,
			createdAt: new Date("2026-11-01"),
			parentId: null,
		  },
		],
		outgoing: [],
	  },
	  {
		id: 2,
		userId: 2,
		currency: "USD",
		incoming: [
		  {
			id: getId(),
			accountFromId: null,
			accountToId: 2,
			amount: 2000.0,
			status: TransactionStatus.COMPLETED,
			createdAt: new Date("2026-11-01"),
			parentId: null,
		  },
		],
		outgoing: [],
	  },
	  {
		id: 3,
		userId: 2,
		currency: "EUR",
		incoming: [
		  {
			id: getId(),
			accountFromId: null,
			accountToId: 2,
			amount: 2000.0,
			status: TransactionStatus.COMPLETED,
			createdAt: new Date("2026-11-01"),
			parentId: null,
		  },
		],
		outgoing: [],
	  },
	];

	beforeEach(() => {
	  txMock.account.findMany.mockImplementation(
		async args => {
		  if (args.where.id.in)
			return accounts.filter(acc => args.where.id.in.includes(acc.id));
		  if (args.where.id)
			return accounts.find(acc => args.where.id == acc.id);
		  return accounts;
		}
	  );
	});

	
 	it('should query the accounts for all transactions', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [requestedFromAccountArgs] = txMock.account.findMany.mock.calls[0];
	  const [requestedToAccountArgs] = txMock.account.findMany.mock.calls[1];

	  const requestedFromAccountedIds = requestedFromAccountArgs.where.id.in;
	  const requestedToAccountedIds = requestedToAccountArgs.where.id.in;

	  expect(
		requestedFromAccountedIds.sort()
	  ).toEqual(
		expectedFromAccountIds.sort()
	  );
	  expect(
		requestedToAccountedIds.sort()
	  ).toEqual(
		expectedToAccountIds.sort()
	  );
	});

	it('should complete transaction if it is fine', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [completedUpdateArgs] = txMock.transaction.updateMany.mock.calls[0];

	  expect(uniqueArray(completedUpdateArgs.where.id.in).sort()).toEqual(expectedSuccessfullTransactionIds.sort());
	});

	it('should fail outgoing transaction if not enough funds', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [failedUpdateArgs] = txMock.transaction.updateMany.mock.calls[1];

	  expect(uniqueArray(failedUpdateArgs.where.id.in).includes(3)).toBe(true);
	});

	it('should fail transaction if account from is not found', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [failedUpdateArgs] = txMock.transaction.updateMany.mock.calls[1];

	  expect(uniqueArray(failedUpdateArgs.where.id.in).includes(5)).toBe(true);
	});

	it('should fail transaction if account to is not found', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [failedUpdateArgs] = txMock.transaction.updateMany.mock.calls[1];

	  expect(uniqueArray(failedUpdateArgs.where.id.in).includes(6)).toBe(true);
	});

	it('should fail transaction if accounts have different currencies', async () => {
	  await transactionProcessorService.processTransactions(transactions);

	  const [failedUpdateArgs] = txMock.transaction.updateMany.mock.calls[1];

	  expect(uniqueArray(failedUpdateArgs.where.id.in).includes(7)).toBe(true);
	});

	it('should not call update for failed if all transactions succeeded', async () => {
	  await transactionProcessorService.processTransactions([{
		id: 1,
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  }]);
	  
	  expect(txMock.transaction.updateMany).toHaveBeenCalledOnce();
	  const [args] = txMock.transaction.updateMany.mock.calls[0];

	  expect(args.data.status).toEqual(TransactionStatus.COMPLETED);
	});

	it('should not call update for compleeted if all transactions failed', async () => {
	  await transactionProcessorService.processTransactions([{
		id: 1,
		accountFromId: 4,
		accountToId: null,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  }]);
	  
	  expect(txMock.transaction.updateMany).toHaveBeenCalledOnce();
	  const [args] = txMock.transaction.updateMany.mock.calls[0];

	  expect(args.data.status).toEqual(TransactionStatus.FAILED);
	});

	it('should return true when no errors occured', async () => {
	  const result = await transactionProcessorService.processTransactions(transactions);

	  expect(result).toBe(true);
	});

	it('should return false when errors occured', async () => {
	  txMock.account.findMany.mockImplementation(async () => { throw new Error("test error") }); 
	  const result = await transactionProcessorService.processTransactions(transactions);

	  expect(result).toBe(false);
	});
  });

  describe('moveCursorBack', () => {
	const firstFailedId = 2;
	
	it('should set the cursor to position before the firstFailedId', async () => {
	  await transactionProcessorService.moveCursorBack(firstFailedId);
	  expect(prismaMock.cursors.updateMany).toHaveBeenCalledOnce();
	  const [args] = prismaMock.cursors.updateMany.mock.calls[0];
	  expect(args.data.lastProcessedId).toBe(firstFailedId - 1);
	});

	it('should check the cursor name', async () => {
	  await transactionProcessorService.moveCursorBack(firstFailedId);
	  
	  const [args] = prismaMock.cursors.updateMany.mock.calls[0];
	  expect(args.where.name).toEqual(cursorName);
	});

	it('should not update the cursor if its value less then firstFailedId', async () => {
	  await transactionProcessorService.moveCursorBack(firstFailedId);
	  
	  const [args] = prismaMock.cursors.updateMany.mock.calls[0];
	  expect(args.where.lastProcessedId.gt).toEqual(firstFailedId);
	});
  });

  describe('transactionsWorker', () => {
	afterEach(() => {
	  vi.restoreAllMocks();
	});

	it('should not process if no transactions', async () => {
	  vi.spyOn(transactionProcessorService, 'getTransactionsToProcess').mockResolvedValue([]);
	  
	  const processTransactionsSpy = vi.spyOn(transactionProcessorService, 'processTransactions');
	  const moveCursorBackSpy = vi.spyOn(transactionProcessorService, 'moveCursorBack');
	  
	  await transactionProcessorService.transactionsWorker();

	  expect(processTransactionsSpy).not.toHaveBeenCalled();
	  expect(moveCursorBackSpy).not.toHaveBeenCalled();
	});

	it('should not move cursor back if transactions were processed', async () => {
	  vi.spyOn(transactionProcessorService, 'getTransactionsToProcess').mockResolvedValue([{
		id: 1,
		accountFromId: null,
		accountToId: 1,
		amount: 1000.0,
		status: TransactionStatus.HELD,
		createdAt: new Date("2026-11-01"),
		parentId: null,
	  }]);
	  
	  vi.spyOn(transactionProcessorService, 'processTransactions').mockResolvedValue(true);
	  const moveCursorBackSpy = vi.spyOn(transactionProcessorService, 'moveCursorBack');
	  
	  await transactionProcessorService.transactionsWorker();
	  
	  expect(moveCursorBackSpy).not.toHaveBeenCalled();
	});

	it('should move cursor back if transactions processing faied', async () => {
	  const expectedFirstFailedId = 1;
	  vi.spyOn(transactionProcessorService, 'getTransactionsToProcess').mockResolvedValue([
		{
		  id: 2,
		  accountFromId: null,
		  accountToId: 1,
		  amount: 1000.0,
		  status: TransactionStatus.HELD,
		  createdAt: new Date("2026-11-01"),
		  parentId: null,
		},
		{
		  id: 1,
		  accountFromId: null,
		  accountToId: 1,
		  amount: 1000.0,
		  status: TransactionStatus.HELD,
		  createdAt: new Date("2026-11-01"),
		  parentId: null,
		}
	  ]);
	  
		  vi.spyOn(transactionProcessorService, 'processTransactions').mockResolvedValue(false);
		  
	  const moveCursorBackSpy = vi.spyOn(transactionProcessorService, 'moveCursorBack');
	  
	  await transactionProcessorService.transactionsWorker();
	  
	  expect(moveCursorBackSpy).toHaveBeenCalledWith(expectedFirstFailedId);
	});
  })
});
