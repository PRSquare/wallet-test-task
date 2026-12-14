import { Inject } from '@nestjs/common';
import { Query, Resolver, Args, ResolveField, Parent, Mutation, Int, Float} from '@nestjs/graphql';
import { AppService } from './app.service.js';
import { User } from './models/user.model.js';
import { Transaction } from './models/transaction.model.js';

@Resolver(() => User)
export class AppResolver {
  constructor(
	@Inject(AppService) private readonly service: AppService,
  ) {}

  @Query(() => User)
  async user(@Args('name') name: string): Promise<User | null> {
	const user = await this.service.findUserByName(name);
	return user;
  }

  @ResolveField()
  async accounts(@Parent() user: User) {
	const { id } = user;
	return await this.service.findAccountsByUserId(id);
  }

  @ResolveField()
  async monthlyStats(@Parent() user: User) {
	const { id } = user;
	const dateTo = new Date()
	const statsWindowMonths = 12;
	const dateFromYear = dateTo.getFullYear() - (Math.floor(statsWindowMonths / 12));
	const dateFromMonth = dateTo.getMonth() - statsWindowMonths % 12;
	const dateFrom = new Date(`${dateFromYear.toFixed()}-${dateFromMonth.toFixed()}-01`);
	return await this.service.getStats(id, dateFrom, dateTo);
  }

  @Mutation(() => Transaction)
  async deposit(
	@Args({name: 'accountId', type: () => Int}) accountId: number,
	@Args({name: 'amount', type: () => Float}) amount: number,
  ) {
	if (amount < 0) throw new Error("amount < 0");
	return await this.service.deposit(accountId, amount);
  }

  @Mutation(() => Transaction)
  async withdraw(
	@Args({name: 'accountId', type: () => Int}) accountId: number,
	@Args({name: 'amount', type: () => Float}) amount: number,
  ) {
	if (amount < 0) throw new Error("amount < 0");
	return await this.service.withdraw(accountId, amount);
  }

  @Mutation(() => Transaction)
  async send(
	@Args({name: 'accountFromId', type: () => Int}) accountToId: number,
	@Args({name: 'toAccountId', type: () => Int}) accountFromId: number,
	@Args({name: 'amount', type: () => Float}) amount: number,
  ) {
	if (amount < 0) throw new Error("amount < 0");
	return await this.service.transfer(accountFromId, accountToId, amount);
  }
}
