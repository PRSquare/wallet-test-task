/* eslint @typescript-eslint/no-unused-vars: "off" */
import { Field, ObjectType } from '@nestjs/graphql';
import { Account } from './account.model.js';
import { MonthlyStat } from './monthly_stats.model.js';

@ObjectType()
export class User {
  id: number;

  @Field((type) => String)
  name: string;

  // TODO: should it be nullable?
  @Field((type) => [Account], { nullable: true })
  accounts: Account[];

  // TODO: should it be nullable?
  @Field((type) => [MonthlyStat], { nullable: true })
  monthlyStats: MonthlyStat[];
}
