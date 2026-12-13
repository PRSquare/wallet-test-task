import { Transaction } from '../models/transaction.model.js';
import type { TransactionModel } from '../generated/prisma/models.ts';
import {TransactionStatus} from '../generated/prisma/enums.js'

export class TransactionMapper {
  static readonly toDto = (data: TransactionModel| null): Transaction | null => {
	if (!data) return null;

	return {
	  id: data.id,
	  amount: data.amount,
	  createdAt: data.createdAt,
	}
  }
}
