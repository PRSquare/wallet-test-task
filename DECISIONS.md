# Decisions

Why this project is built the way it is, in the owner's own words. Each
`<!-- OWNER: ... -->` block is for you to replace with your answer.


## Money type

Chosen: `amount` is `Float` / `DOUBLE PRECISION`.

Float is double precision since both prisma [Prisma docs](https://www.prisma.io/docs/orm/v6/reference/prisma-schema-reference#float) and graphql [GraphQL docs](https://spec.graphql.org/draft/#sec-Float) maps Float to a double precision. Since it is a prototype I used default number type in the codebase to avoid dealing with extra dependencies and to simplify the code, and it should be fine unless we are dealing with crypto. In the future it's better to use something like Decimal.js to deal with finance-related compute.

## Primary keys and seed data

Chosen: `SERIAL` ids.

The first insert fails due to serial sequence mismatch. In seed migration the id values which ment to be auto incremented were inserted manually, which broke the serial sequence. Since in the data records have a relations I is not possible to simply remove/change ids, so I reset the serial sequence for all tables affected by seed migration [in this migration](prisma/migrations/20261214102903_fix_id_pk/migration.sql)


## Balance and available

Chosen: 
	balance: COMPLETED incoming - COMPLETED outgoing
	available: COMPLETED incoming - COMPLETED outgoing - HELD outgoing

For examplee look at [README](./README.md)
	
## Monthly stats

Chosen: Monthly stats are in UTC. encome and expenses - all compleete transactions to/from the account respectively. Different currencies are converted to single currency (USD) in CurrencyConversionService which in prototype is just a lookup table

## Mutations and concurrency

Chosen: Postgre advisory lock

The app takes lock for account from which funds are being withdrawn and calculates it's balance. This way balance cann not be decreased by another instance of the app.

## Nested data in GraphQL

Chosen: There is a field resolvers for accounts and monthly stats. Transactions are loaded for account query anyway because they are needed to calculate the balance and available funds. They are also being loaded for monthlyStats. If this is going to become a performance bottleneck then the first considiration is to move the service logic for monthly stats to a sql query, since postgres has all necessary functions. I did not do that because for now I would prefere it to stay in application code for better testability and to avoid service logic spread - when logic is segmented between layers within a single service.
The queries hiting the database for the readme transaction are:

roughly this queries will run to get full query:
``` sql
SELECT * FROM users WHERE name = ?; -- user
SELECT * FROM accounts acc LEFT JOIN transactions t ON t.accout_from=acc.id OR t.account_to=acc.id WHERE acc.user_id=?; -- account: balance, available
SELECT * FROM accounts acc LEFT JOIN transactions t ON t.accout_from=acc.id OR t.account_to=acc.id WHERE acc.user_id=?; -- for monthly stats
```


## Database initialization

Chosen: Migrations are being applied on migrate traget in docker-compose.yml

## Dockerfile

Chosen: 
COPY --from=prod-deps /app/package*.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist


## Template conventions

Chosen: Removed all 

Task explicitly told me not to use AI. I did not ;)

## What I delegated

Chosen: watch previous answer :P
