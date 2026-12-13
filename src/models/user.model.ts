import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Account } from './account.model.js';

@ObjectType()
export class User {
  id: number;

  @Field(type => String)
  name: string;

  @Field(type => [Account], {nullable: true})
  accounts: Account[];
}
