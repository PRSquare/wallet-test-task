/* eslint @typescript-eslint/no-unused-vars: "off" */
import { Field, Float, ObjectType } from '@nestjs/graphql';
import { Account } from './account.model.js';

@ObjectType()
export class Transaction {
  id: number;

  @Field((type) => Float)
  amount: number;

  @Field((type) => Date)
  createdAt: Date;
}
