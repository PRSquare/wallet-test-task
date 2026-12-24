import {
  Inject,
  Logger,
  InternalServerErrorException,
  BadRequestException,
} from '@nestjs/common';
import {
  Query,
  Resolver,
  Args,
  ResolveField,
  Parent,
  Mutation,
  Int,
  Float,
} from '@nestjs/graphql';
import {
  AppService,
  InvalidDateRangeError,
  InvalidAmountError,
} from './app.service.js';
import { User } from '../models/user.model.js';
import { Transaction } from '../models/transaction.model.js';

@Resolver(() => User)
export class AppResolver {
  private readonly logger = new Logger(AppResolver.name);
  constructor(@Inject(AppService) private readonly service: AppService) {}

  @Query(() => User)
  async user(@Args('name') name: string): Promise<User | null> {
    try {
      return await this.service.findUserByName(name);
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }

  @ResolveField()
  async accounts(@Parent() user: User) {
    const { id } = user;
    try {
      return await this.service.findAccountsByUserId(id);
    } catch (err) {
      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }

  @ResolveField()
  async monthlyStats(@Parent() user: User) {
    const { id } = user;
    try {
      return await this.service.getStats(id);
    } catch (err) {
      if (err instanceof Error) {
        if (err instanceof InvalidDateRangeError) {
          throw new BadRequestException(err.message);
        }
      }

      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }

  @Mutation(() => Transaction)
  async deposit(
    @Args({ name: 'accountId', type: () => Int }) accountId: number,
    @Args({ name: 'amount', type: () => Float }) amount: number,
  ) {
    try {
      return await this.service.deposit(accountId, amount);
    } catch (err) {
      if (err instanceof Error) {
        if (err instanceof InvalidAmountError) {
          throw new BadRequestException(err.message);
        }
      }

      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }

  @Mutation(() => Transaction)
  async withdraw(
    @Args({ name: 'accountId', type: () => Int }) accountId: number,
    @Args({ name: 'amount', type: () => Float }) amount: number,
  ) {
    try {
      return await this.service.withdraw(accountId, amount);
    } catch (err) {
      if (err instanceof Error) {
        if (err instanceof InvalidAmountError) {
          throw new BadRequestException(err.message);
        }
      }

      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }

  @Mutation(() => Transaction)
  async send(
    @Args({ name: 'accountFromId', type: () => Int }) accountFromId: number,
    @Args({ name: 'accountToId', type: () => Int }) accountToId: number,
    @Args({ name: 'amount', type: () => Float }) amount: number,
  ) {
    try {
      return await this.service.transfer(accountFromId, accountToId, amount);
    } catch (err) {
      if (err instanceof Error) {
        if (err instanceof InvalidAmountError) {
          throw new BadRequestException(err.message);
        }
      }

      this.logger.error(err);
      throw new InternalServerErrorException();
    }
  }
}
