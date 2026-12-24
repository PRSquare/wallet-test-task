/* eslint
   @typescript-eslint/require-await: "off",
   @typescript-eslint/no-explicit-any: "off",
   @typescript-eslint/no-unsafe-assignment: "off",
   @typescript-eslint/no-unsafe-member-access: "off",
*/
import { Test } from '@nestjs/testing';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { CurrencyConversionService } from '../currency_conversion/currency_conversion.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { AppService, AppServiceConfigName } from './app.service.js';
import { Prisma } from '../generated/prisma/client.js';

function prepareGetId(start = 1) {
  let lastId = start;

  return () => lastId++;
}

describe('AppService', () => {
  let appService: AppService;

  const prismaMock = {
    user: {
      findFirst: vi.fn(),
    },
    account: {
      findMany: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: PrismaService, useValue: prismaMock },
        CurrencyConversionService,
        { provide: AppServiceConfigName, useValue: { statsCurrency: 'USD' } },
      ],
    }).compile();

    appService = moduleRef.get(AppService);
  });

  describe('findUserByName', () => {
    const users = [{ id: 1, name: 'Alice', accounts: [] }];

    beforeEach(async () => {
      prismaMock.user.findFirst.mockImplementation(
        async (args: Prisma.UserFindFirstArgs) => {
          const name = args.where?.name;
          if (!name) return null;
          return users.find((u) => u.name == name);
        },
      );
    });

    it('finds user by name', async () => {
      const userResponse = {
        id: 1,
        name: 'Alice',
        accounts: [],
        monthlyStats: [],
      };
      expect(await appService.findUserByName('Alice')).toStrictEqual(
        userResponse,
      );
    });

    it('returns null when no account found', async () => {
      expect(await appService.findUserByName('Bob')).toBe(null);
    });
  });

  describe('findAccountsByUserId', () => {
    const accounts = [
      { id: 1, userId: 1, currency: 'USD', incoming: [], outgoing: [] },
      { id: 2, userId: 1, currency: 'EUR', incoming: [], outgoing: [] },
      {
        id: 3, // 1000 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 3,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
        ],
        outgoing: [],
      },
      {
        id: 4, // 1500 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 3,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
          {
            id: 2,
            accountFromId: null,
            accountToId: 3,
            amount: 500.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-02'),
          },
        ],
        outgoing: [],
      },
      {
        id: 5, // 500 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 3,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
        ],
        outgoing: [
          {
            id: 2,
            accountFromId: 3,
            accountToId: null,
            amount: 500.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
        ],
      },
      {
        id: 6, // balance 1000 USD, available 1000 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 6,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
          {
            id: 2,
            accountFromId: null,
            accountToId: 6,
            amount: 500.0,
            status: TransactionStatus.HELD,
            createdAt: new Date('2026-11-02'),
          },
        ],
        outgoing: [],
      },
      {
        id: 7, // balance 1000 USD, available 500 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 7,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
        ],
        outgoing: [
          {
            id: 2,
            accountFromId: 7,
            accountToId: null,
            amount: 500.0,
            status: TransactionStatus.HELD,
            createdAt: new Date('2026-11-02'),
          },
        ],
      },
      {
        id: 8, // balance 1000 USD, available 1000 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 8,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
          {
            id: 2,
            accountFromId: null,
            accountToId: 8,
            amount: 500.0,
            status: TransactionStatus.FAILED,
            createdAt: new Date('2026-11-02'),
          },
        ],
        outgoing: [],
      },
      {
        id: 9, // balance 1000 USD, available 1000 USD
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: 1,
            accountFromId: null,
            accountToId: 9,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-11-01'),
          },
        ],
        outgoing: [
          {
            id: 2,
            accountFromId: null,
            accountToId: 8,
            amount: 500.0,
            status: TransactionStatus.FAILED,
            createdAt: new Date('2026-11-02'),
          },
        ],
      },
    ];

    beforeEach(async () => {
      prismaMock.account.findMany.mockImplementation(
        async (args: Prisma.AccountFindManyArgs) => {
          const userId = args.where?.userId;
          if (!userId) return [];
          return accounts.filter((acc) => acc.userId == userId);
        },
      );
    });

    it('returns empty array when no accounts found', async () => {
      const nonExistingUserId = 999;
      expect(await appService.findAccountsByUserId(nonExistingUserId)).toEqual(
        [],
      );
    });

    it('returns all the accounts which belong to user', async () => {
      const result = await appService.findAccountsByUserId(1);

      expect(result.length).toBe(2);
      expect(result[0].id).toBe(1);
      expect(result[1].id).toBe(2);
    });

    it('computes the balance out of transactions', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 3);

      expect(targetAccount!.balance).toBe(1000.0);
      expect(targetAccount!.available).toBe(1000.0);
    });

    it('summs the incoming transactions', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 4);

      expect(targetAccount!.balance).toBe(1500.0);
      expect(targetAccount!.available).toBe(1500.0);
    });

    it('subtracts the outgoing transactions', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 5);

      expect(targetAccount!.balance).toBe(500.0);
      expect(targetAccount!.available).toBe(500.0);
    });

    it('does not add incoming transactions in status HELD to available and balance', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 6);

      expect(targetAccount!.balance).toBe(1000.0);
      expect(targetAccount!.available).toBe(1000.0);
    });

    it('subtracts outgoing transactions in status HELD from available', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 7);

      expect(targetAccount!.available).toBe(500.0);
    });

    it('does not subtract outgoing transactions in status HELD from balance', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 7);

      expect(targetAccount!.balance).toBe(1000.0);
    });

    it('does not add incoming transactions in status FAILED to available and balance', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 8);

      expect(targetAccount!.balance).toBe(1000.0);
      expect(targetAccount!.available).toBe(1000.0);
    });

    it('does not subtract outgoing transactions in status FAILED to available and balance', async () => {
      const result = await appService.findAccountsByUserId(3);
      const targetAccount = result.find((acc) => acc.id == 9);

      expect(targetAccount!.balance).toBe(1000.0);
      expect(targetAccount!.available).toBe(1000.0);
    });
  });

  describe('getStats', () => {
    const getId = prepareGetId();

    type TransactionMonthlyData = {
      incoming: any[];
      outgoing: any[];
    };

    const transactionsByMonths = new Map<string, TransactionMonthlyData>([
      [
        '2026-01-01',
        {
          // income 1500; expense  800; count 2;
          incoming: [
            { amount: 1000.0 },
            {
              amount: 500.0,
              date: new Date('2026-01-04'),
            },
          ],
          outgoing: [
            { amount: 200.0 },
            {
              amount: 600.0,
              date: new Date('2026-01-04'),
            },
          ],
        },
      ],
      [
        '2026-02-01',
        {
          // income 1000; expense 200; count 2
          incoming: [
            { amount: 1000.0 },
            {
              amount: 500.0,
              status: TransactionStatus.HELD,
            },
          ],
          outgoing: [
            { amount: 200.0 },
            {
              amount: 600.0,
              status: TransactionStatus.HELD,
            },
          ],
        },
      ],
      [
        '2026-03-01',
        {
          // income 0; expense 0; count 0
          incoming: [],
          outgoing: [],
        },
      ],
      [
        '2026-04-01',
        {
          // income 1000; expense 200; count 2
          incoming: [
            { amount: 1000.0 },
            {
              amount: 500.0,
              status: TransactionStatus.FAILED,
            },
          ],
          outgoing: [
            { amount: 200.0 },
            {
              amount: 600.0,
              status: TransactionStatus.FAILED,
            },
          ],
        },
      ],
    ]);

    const buildTransactions = (
      accId: number,
      transactionsByMonths: Map<string, TransactionMonthlyData>,
    ): TransactionMonthlyData => {
      const getId = prepareGetId();

      const incoming: any[] = [];
      const outgoing: any[] = [];
      for (const [k, v] of transactionsByMonths) {
        const date = new Date(k);
        incoming.push(
          ...v.incoming.map((t) => {
            return {
              id: getId(),
              accountFromId: null,
              accountToId: accId,
              amount: t.amount,
              status: t.status ?? TransactionStatus.COMPLETED,
              createdAt: t.date ?? date,
            };
          }),
        );
        outgoing.push(
          ...v.outgoing.map((t) => {
            return {
              id: getId(),
              accountFromId: accId,
              accountToId: null,
              amount: t.amount,
              status: t.status ?? TransactionStatus.COMPLETED,
              createdAt: t.date ?? date,
            };
          }),
        );
      }
      return {
        incoming,
        outgoing,
      };
    };

    const accounts = [
      {
        id: 1,
        userId: 1,
        currency: 'USD',
        ...buildTransactions(1, transactionsByMonths),
      },
      {
        id: 2,
        userId: 2,
        currency: 'USD',
        incoming: [
          {
            id: getId(),
            accountFromId: null,
            accountToId: 2,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-01-01'),
          },
        ],
        outgoing: [],
      },
      {
        id: 3,
        userId: 2,
        currency: 'EUR',
        incoming: [
          {
            id: getId(),
            accountFromId: null,
            accountToId: 2,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-01-01'),
          },
        ],
        outgoing: [],
      },
      {
        id: 4,
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: getId(),
            accountFromId: null,
            accountToId: 2,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-01-01'),
          },
        ],
        outgoing: [],
      },
      {
        id: 5,
        userId: 3,
        currency: 'USD',
        incoming: [
          {
            id: getId(),
            accountFromId: null,
            accountToId: 2,
            amount: 1000.0,
            status: TransactionStatus.COMPLETED,
            createdAt: new Date('2026-01-01'),
          },
        ],
        outgoing: [],
      },
    ];

    beforeEach(async () => {
      prismaMock.account.findMany.mockImplementation(
        async (args: Prisma.AccountFindManyArgs) => {
          const userId = args.where?.userId;
          if (!userId) return [];
          return accounts.filter((acc) => acc.userId == userId);
        },
      );
    });

    it('returns statistics for all months when dateFrom and dateTo are not specified', async () => {
      const result = await appService.getStats(1);

      expect((result.length = 3));
    });

    it('summs the transactions accross multiple accounts', async () => {
      const result = await appService.getStats(3);

      expect(result.length).toBe(1);
      expect(result[0].income).toBe(2000.0);
      expect(result[0].count).toBe(2);
    });

    it('converts the currency to statistics currency', async () => {
      const result = await appService.getStats(2);

      expect(result.length).toBe(1);
      // TODO: add conversion rate
      expect(result[0].income).toBe(2080);
      expect(result[0].count).toBe(2);
    });

    it('does not include months without transactions', async () => {
      const result = await appService.getStats(1);

      expect(result.length).not.toBe(0);
      expect(result.some((stat) => stat.month.getMonth() == 2)).toBe(false);
    });

    it('calculates the count - amount of transactions per month', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 1);

      expect(targetMonth!.count).toBe(2);
    });

    it('calculates the income', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 0);

      expect(targetMonth!.income).toBe(1500);
    });

    it('calculates the expenses', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 0);

      expect(targetMonth!.expense).toBe(800);
    });

    it('does not include held transactions in the income', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 1);

      expect(targetMonth!.income).toBe(1000);
    });

    it('does not include held transactions in the expenses', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 1);

      expect(targetMonth!.expense).toBe(200);
    });

    it('does not include failed transactions in the income', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 3);

      expect(targetMonth!.income).toBe(1000);
    });

    it('does not include failed transactions in the expenses', async () => {
      const result = await appService.getStats(1);
      const targetMonth = result.find((stat) => stat.month.getMonth() == 3);

      expect(targetMonth!.expense).toBe(200);
    });
  });
});
