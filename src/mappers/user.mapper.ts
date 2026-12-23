import { User } from '../models/user.model.js';
import type { UserModel } from '../generated/prisma/models.ts';

export class UserMapper {
  static readonly toDto = (data: UserModel | null): User | null => {
    if (!data) return null;

    return {
      id: data.id,
      name: data.name,
      accounts: [],
      monthlyStats: [],
    };
  };
}
