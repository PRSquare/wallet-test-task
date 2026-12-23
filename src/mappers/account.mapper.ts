import { Account } from '../models/account.model.js';
import { Transaction } from '../models/transaction.model.js';
import type { Transaction as TransactionModel } from '../generated/prisma/client.ts';
import { Prisma } from '../generated/prisma/client.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { TransactionMapper } from './transaction.mapper.js';

// TODO: move from mapper
export type AccountWithTransactions = Prisma.AccountGetPayload<{
  include: { incoming: true; outgoing: true };
}>;

export class AccountMapper {
  static readonly toDto = (
    data: AccountWithTransactions | null,
  ): Account | null => {
    if (!data) return null;
    const summBalance = (acc: number, t: TransactionModel): number =>
      acc + t.amount;
    const isCompleted = (t: TransactionModel): boolean =>
      t.status === TransactionStatus.COMPLETED;
    const isHeld = (t: TransactionModel): boolean =>
      t.status === TransactionStatus.HELD;

    const completedDeposits = data.incoming
      ? data.incoming.filter(isCompleted).reduce(summBalance, 0)
      : 0;

    const completedWithdrawals = data.outgoing
      ? data.outgoing.filter(isCompleted).reduce(summBalance, 0)
      : 0;

    const heldWithdrawals = data.outgoing
      ? data.outgoing.filter(isHeld).reduce(summBalance, 0)
      : 0;

    return {
      id: data.id,
      currency: data.currency,
      balance: completedDeposits - completedWithdrawals,
      available: completedDeposits - completedWithdrawals - heldWithdrawals,
      transactions: ([] as Transaction[]).concat(
        data.incoming?.map(TransactionMapper.toDto).filter((t) => t !== null),
        data.outgoing?.map(TransactionMapper.toDto).filter((t) => t !== null),
      ),
    };
  };
}
