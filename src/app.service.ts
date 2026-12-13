import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';
import { User } from './models/user.model.js';
import { Account } from './models/account.model.js';
import { UserMapper } from './mappers/user.mapper.js';
import { AccountMapper } from './mappers/account.mapper.js';

@Injectable()
export class AppService {
  constructor(
	@Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  findUserByName(name: string): Promise<User | null> {
	return this.prisma.user.findFirst({where: {name: name}})
	  .then(UserMapper.toDto);
  }

  findAccountsByUserId(userId: number): Promise<Account[]> {
	return this.prisma.account.findMany({where: {userId}, include: {outgoing: true, incoming: true}})
	  .then(records => records.map(AccountMapper.toDto).filter(ac => ac !== null));
  }
}
