/* eslint @typescript-eslint/no-unused-vars: "off" */
import { Field, Int, Float, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class MonthlyStat {
  @Field((type) => Date)
  month: Date;

  @Field((type) => Float)
  income: number;

  @Field((type) => Float)
  expense: number;

  @Field((type) => Int)
  count: number;

  constructor(month: Date | string) {
    this.month = new Date(month);
    this.income = 0;
    this.expense = 0;
    this.count = 0;
  }
}
