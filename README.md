Wallet
======

Backend for a wallet: NestJS + Prisma + GraphQL + Docker.

The full task description is provided separately. You are responsible for
everything in your final repository, including what came with this template.

Before submitting, answer every `<!-- OWNER: ... -->` block in
[`DECISIONS.md`](DECISIONS.md) yourself, in your own words.


## Getting started

```bash
make up     # docker compose up (database + app replicas behind nginx)
make down   # stop and remove containers and volumes
```

## queries

### Alice
``` json
{
  "data": {
    "user": {
      "name": "Alice",
      "accounts": [
        {
          "currency": "USD",
          "balance": 6473.01,
          "available": 6473.01,
          "transactions": [
            {
              "amount": 2500.1,
              "createdAt": "2025-12-15T09:00:00.000Z"
            },
            {
              "amount": 0.1,
              "createdAt": "2026-01-02T10:00:00.000Z"
            },
            {
              "amount": 0.2,
              "createdAt": "2026-01-02T10:05:00.000Z"
            },
            {
              "amount": 2500.1,
              "createdAt": "2026-01-15T09:00:00.000Z"
            },
            {
              "amount": 50,
              "createdAt": "2026-01-25T11:00:00.000Z"
            },
            {
              "amount": 0.3,
              "createdAt": "2026-02-01T00:00:00.000Z"
            },
            {
              "amount": 49.99,
              "createdAt": "2026-02-03T11:00:00.000Z"
            },
            {
              "amount": 75.25,
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": 100,
              "createdAt": "2026-02-28T22:00:00.000Z"
            },
            {
              "amount": 2500.1,
              "createdAt": "2026-03-12T09:00:00.000Z"
            },
            {
              "amount": 500,
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": 1000,
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": 200,
              "createdAt": "2026-04-01T12:00:00.000Z"
            },
            {
              "amount": 45.67,
              "createdAt": "2026-01-06T03:00:00.000Z"
            },
            {
              "amount": 1000,
              "createdAt": "2026-01-10T12:00:00.000Z"
            },
            {
              "amount": 199.99,
              "createdAt": "2026-01-20T14:00:00.000Z"
            },
            {
              "amount": 20,
              "createdAt": "2026-01-31T23:59:59.999Z"
            },
            {
              "amount": 12.34,
              "createdAt": "2026-02-01T04:30:00.000Z"
            },
            {
              "amount": 33.33,
              "createdAt": "2026-02-10T10:00:00.000Z"
            },
            {
              "amount": 33.33,
              "createdAt": "2026-02-11T10:00:00.000Z"
            },
            {
              "amount": 33.33,
              "createdAt": "2026-02-12T10:00:00.000Z"
            },
            {
              "amount": 150,
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": 1100,
              "createdAt": "2026-02-20T12:00:00.000Z"
            },
            {
              "amount": 64.5,
              "createdAt": "2026-03-07T10:00:00.000Z"
            },
            {
              "amount": 25,
              "createdAt": "2026-03-09T10:00:00.000Z"
            },
            {
              "amount": 9.97,
              "createdAt": "2026-12-01T08:00:00.000Z"
            },
            {
              "amount": 45.67,
              "createdAt": "2026-01-05T18:00:00.000Z"
            },
            {
              "amount": 300,
              "createdAt": "2026-03-05T10:00:00.000Z"
            },
            {
              "amount": 80,
              "createdAt": "2026-03-06T10:00:00.000Z"
            },
            {
              "amount": 25,
              "createdAt": "2026-03-08T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "USD",
          "balance": 301.23,
          "available": 301.23,
          "transactions": [
            {
              "amount": 1000,
              "createdAt": "2026-01-10T12:00:00.000Z"
            },
            {
              "amount": 1.23,
              "createdAt": "2026-02-01T00:00:01.000Z"
            },
            {
              "amount": 500,
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": 200,
              "createdAt": "2026-04-01T12:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": 972.62,
          "available": 972.62,
          "transactions": [
            {
              "amount": 1012,
              "createdAt": "2026-02-20T12:00:00.000Z"
            },
            {
              "amount": 19.99,
              "createdAt": "2026-03-03T10:00:00.000Z"
            },
            {
              "amount": 0.7,
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": 19.99,
              "createdAt": "2026-02-22T10:00:00.000Z"
            },
            {
              "amount": 19.99,
              "createdAt": "2026-02-23T10:00:00.000Z"
            },
            {
              "amount": 19.99,
              "createdAt": "2026-02-24T10:00:00.000Z"
            },
            {
              "amount": 0.1,
              "createdAt": "2026-03-26T10:00:00.000Z"
            },
            {
              "amount": 500,
              "createdAt": "2026-04-02T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": 0,
          "available": 0,
          "transactions": []
        }
      ],
      "monthlyStats": [
        {
          "month": "2025-12-01T00:00:00.000Z",
          "income": 2500.1,
          "expense": 0,
          "count": 1
        },
        {
          "month": "2026-01-01T00:00:00.000Z",
          "income": 3550.4,
          "expense": 1311.3300000000002,
          "count": 10
        },
        {
          "month": "2026-02-01T00:00:00.000Z",
          "income": 1319.73,
          "expense": 1277.0975999999998,
          "count": 14
        },
        {
          "month": "2026-03-01T00:00:00.000Z",
          "income": 4022.4452,
          "expense": 969.608,
          "count": 11
        },
        {
          "month": "2026-04-01T00:00:00.000Z",
          "income": 200,
          "expense": 200,
          "count": 2
        },
        {
          "month": "2026-12-01T00:00:00.000Z",
          "income": 0,
          "expense": 9.97,
          "count": 1
        }
      ]
    }
  }
}
```
### Bob
``` json
{
  "data": {
    "user": {
      "name": "Bob",
      "accounts": [
        {
          "currency": "USD",
          "balance": 560.5700000000002,
          "available": 560.5700000000002,
          "transactions": [
            {
              "amount": 150,
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": 1800,
              "createdAt": "2026-01-15T09:00:00.000Z"
            },
            {
              "amount": 125,
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": 10,
              "createdAt": "2026-03-19T10:00:00.000Z"
            },
            {
              "amount": 400,
              "createdAt": "2026-04-05T10:00:00.000Z"
            },
            {
              "amount": 75.25,
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": 250,
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": 500,
              "createdAt": "2026-02-18T12:00:00.000Z"
            },
            {
              "amount": 88.88,
              "createdAt": "2026-03-01T07:59:59.999Z"
            },
            {
              "amount": 400,
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": 0.1,
              "createdAt": "2026-03-15T10:00:00.000Z"
            },
            {
              "amount": 0.1,
              "createdAt": "2026-03-16T10:00:00.000Z"
            },
            {
              "amount": 0.1,
              "createdAt": "2026-03-17T10:00:00.000Z"
            },
            {
              "amount": 400,
              "createdAt": "2026-04-20T10:00:00.000Z"
            },
            {
              "amount": 60,
              "createdAt": "2026-03-18T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": 309.40000000000003,
          "available": 309.40000000000003,
          "transactions": [
            {
              "amount": 0.1,
              "createdAt": "2026-03-26T10:00:00.000Z"
            },
            {
              "amount": 460,
              "createdAt": "2026-02-18T12:00:00.000Z"
            },
            {
              "amount": 50,
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": 0.7,
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": 200,
              "createdAt": "2026-02-19T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": 116.67,
          "available": 116.67,
          "transactions": [
            {
              "amount": 200,
              "createdAt": "2026-02-19T10:00:00.000Z"
            },
            {
              "amount": 100,
              "createdAt": "2026-03-04T10:00:00.000Z"
            },
            {
              "amount": 50,
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": 33.33,
              "createdAt": "2026-03-02T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-02-01T00:00:00.000Z",
          "income": 837.8,
          "expense": 791.25,
          "count": 6
        },
        {
          "month": "2026-01-01T00:00:00.000Z",
          "income": 1800,
          "expense": 250,
          "count": 2
        },
        {
          "month": "2026-03-01T00:00:00.000Z",
          "income": 64.108,
          "expense": 639.9324,
          "count": 12
        },
        {
          "month": "2026-04-01T00:00:00.000Z",
          "income": 400,
          "expense": 400,
          "count": 2
        }
      ]
    }
  }
}
```

### Charlie
``` json
{
  "data": {
    "user": {
      "name": "Charlie",
      "accounts": [
        {
          "currency": "USD",
          "balance": 927.23,
          "available": 927.23,
          "transactions": [
            {
              "amount": 250,
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": 1000,
              "createdAt": "2026-01-01T01:00:00.000Z"
            },
            {
              "amount": 120,
              "createdAt": "2026-03-02T10:00:00.000Z"
            },
            {
              "amount": 125,
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": 77.77,
              "createdAt": "2026-01-22T10:00:00.000Z"
            },
            {
              "amount": 120,
              "createdAt": "2026-02-06T10:00:00.000Z"
            },
            {
              "amount": 5000,
              "createdAt": "2026-03-03T10:00:00.000Z"
            },
            {
              "amount": 120,
              "createdAt": "2026-02-05T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": 300,
          "available": 300,
          "transactions": [
            {
              "amount": 300,
              "createdAt": "2026-03-05T10:00:00.000Z"
            },
            {
              "amount": 300,
              "createdAt": "2026-03-04T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-01-01T00:00:00.000Z",
          "income": 1250,
          "expense": 77.77,
          "count": 3
        },
        {
          "month": "2026-03-01T00:00:00.000Z",
          "income": 120,
          "expense": 0,
          "count": 1
        },
        {
          "month": "2026-02-01T00:00:00.000Z",
          "income": 0,
          "expense": 365,
          "count": 3
        }
      ]
    }
  }
}
```
