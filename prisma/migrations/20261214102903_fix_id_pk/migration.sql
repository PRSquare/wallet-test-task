SELECT setval(pg_get_serial_sequence('users', 'id'), coalesce(max(id)+1, 1), false) FROM "users";
SELECT setval(pg_get_serial_sequence('accounts', 'id'), coalesce(max(id)+1, 1), false) FROM "accounts";
SELECT setval(pg_get_serial_sequence('transactions', 'id'), coalesce(max(id)+1, 1), false) FROM "transactions";
