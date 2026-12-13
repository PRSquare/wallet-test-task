import { Field, Int, Float, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class MonthlyStat {
  @Field(type => Date)
  month: Date;

  @Field(type => Float)
  income: number;

  @Field(type => Float)
  expense: number;

  @Field(type => Int)
  count: number;
}
