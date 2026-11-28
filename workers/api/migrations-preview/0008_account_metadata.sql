ALTER TABLE accounts ADD COLUMN type TEXT NOT NULL DEFAULT 'cash' CHECK(type IN ('cash','bank','card','wallet'));
ALTER TABLE accounts ADD COLUMN initial_balance REAL NOT NULL DEFAULT 0 CHECK(initial_balance >= 0);
