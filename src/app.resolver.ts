import { Inject } from '@nestjs/common';
import { Query, Resolver, Args, ResolveField, Parent } from '@nestjs/graphql';
import { AppService } from './app.service.js';
import { User } from './models/user.model.js';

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
}
