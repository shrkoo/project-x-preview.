import test from "node:test";
import assert from "node:assert/strict";
import { calculateAccountBalances, calculatePersonalTotals, validateTransfer } from "./personal-ledger.ts";

const accounts = [
  { id: "bank", name: "Bank", type: "bank", currency: "USD", openingBalance: 1000, openingDate: "2026-01-01", createdAt: "2026-01-01" },
  { id: "cash", name: "Cash", type: "cash", currency: "USD", openingBalance: 100, openingDate: "2026-01-01", createdAt: "2026-01-01" },
  { id: "eur", name: "Euro", type: "bank", currency: "EUR", openingBalance: 500, openingDate: "2026-01-01", createdAt: "2026-01-01" }
];

test("opening balances and income/expense transactions produce accurate account balances", () => {
  const balances = calculateAccountBalances(accounts, [
    { id: "1", title: "Pay", category: "Salary", amount: 500, kind: "income", date: "2026-02-01", currency: "USD", accountId: "bank" },
    { id: "2", title: "Rent", category: "Housing", amount: 200, kind: "expense", date: "2026-02-02", currency: "USD", accountId: "bank" },
    { id: "3", title: "Old", category: "Other", amount: 300, kind: "expense", date: "2025-12-31", currency: "USD", accountId: "bank" }
  ]);
  assert.equal(balances.bank, 1300);
  assert.equal(balances.cash, 100);
  assert.equal(balances.eur, 500);
});

test("internal transfers reduce source and increase destination without becoming income or expense", () => {
  const items = [{ id: "t", title: "Move money", category: "Transfer", amount: 250, kind: "transfer", date: "2026-02-03", currency: "USD", fromAccountId: "bank", toAccountId: "cash" }];
  const balances = calculateAccountBalances(accounts, items);
  assert.equal(balances.bank, 750);
  assert.equal(balances.cash, 350);
  assert.deepEqual(calculatePersonalTotals(items, "USD"), { income: 0, expenses: 0, transfers: 1 });
});

test("personal totals never add amounts across currencies", () => {
  const items = [
    { id: "usd", title: "Salary", category: "Income", amount: 100, kind: "income", date: "2026-02-01", currency: "USD", accountId: "bank" },
    { id: "eur", title: "Salary", category: "Income", amount: 80, kind: "income", date: "2026-02-01", currency: "EUR", accountId: "eur" }
  ];
  assert.deepEqual(calculatePersonalTotals(items, "USD"), { income: 100, expenses: 0, transfers: 0 });
});

test("transfers reject same-account, cross-currency and invalid-amount requests", () => {
  assert.match(validateTransfer(accounts[0], accounts[0], 10) || "", /متفاوت/);
  assert.match(validateTransfer(accounts[0], accounts[2], 10) || "", /هم‌ارز/);
  assert.match(validateTransfer(accounts[0], accounts[1], 0) || "", /معتبر/);
  assert.equal(validateTransfer(accounts[0], accounts[1], 10), null);
});


test("negative opening balance represents personal credit-card debt", () => {
  const debt = { id: "credit", name: "Credit card", type: "card", currency: "USD", openingBalance: -350, openingDate: "2026-01-01", createdAt: "2026-01-01" };
  assert.equal(calculateAccountBalances([debt], [])[debt.id], -350);
});
