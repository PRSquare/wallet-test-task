/* eslint @typescript-eslint/no-unused-vars: "off" */
import { Field, Float, ObjectType } from '@nestjs/graphql';
import { Transaction } from './transaction.model.js';

@ObjectType()
export class Account {
  id: number;

  // TODO: add enum for currency?
  @Field((type) => String)
  currency: string;

  // TODO: consider using decimal
  @Field((type) => Float)
  balance: number;

  @Field((type) => Float)
  available: number;

  @Field((type) => [Transaction], { nullable: true })
  transactions: Transaction[];
}
