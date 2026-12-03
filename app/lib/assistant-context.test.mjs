import test from "node:test";
import assert from "node:assert/strict";
import { buildAssistantFinanceContext } from "./assistant-context.ts";

test("assistant context calculates recorded totals and excludes transfers from income and expenses", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date(2026, 11, 1, 12),
    items: [
      { kind: "income", amount: 1200, date: "2026-12-01", title: "Salary", category: "Salary" },
      { kind: "expense", amount: 250, date: "2026-12-02", title: "Food", category: "Food" },
      { kind: "transfer", amount: 300, date: "2026-12-03", title: "Move money", fromAccount: "Cash", toAccount: "Bank" },
      { kind: "expense", amount: 100, date: "2026-11-30", title: "Earlier" }
    ],
    accounts: [{ name: "Cash", balance: 650 }, { name: "Bank", balance: 950 }]
  }));
  assert.equal(context.totals.recordedIncome, 1200);
  assert.equal(context.totals.recordedExpenses, 350);
  assert.equal(context.totals.recordedNet, 850);
  assert.equal(context.totals.currentMonthIncome, 1200);
  assert.equal(context.totals.currentMonthExpenses, 250);
  assert.equal(context.totals.recordedTransfers, 1);
  assert.equal(context.accounts[0].balance, 650);
  assert.equal(context.recentTransactions.length, 4);
});

test("assistant context sorts recent records, applies caps and reports omitted records", () => {
  const items = Array.from({ length: 6 }, (_, index) => ({
    kind: "expense",
    amount: index + 1,
    date: "2026-11-" + String(index + 1).padStart(2, "0"),
    title: "Expense " + index
  }));
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal", currency: "EUR", items, accounts: [],
    now: new Date(2026, 11, 1, 12), maxTransactions: 3
  }));
  assert.equal(context.recentTransactions.length, 3);
  assert.equal(context.recentTransactions[0].date, "2026-11-06");
  assert.equal(context.omittedTransactionCount, 3);
});

test("assistant context ignores invalid records and normalizes malformed balances", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal", currency: "IRR",
    items: [
      { kind: "expense", amount: Number.NaN, date: "2026-12-01", title: "bad amount" },
      { kind: "expense", amount: 10, date: "not-a-date", title: "bad date" },
      { kind: "expense", amount: 10, date: "2026-12-01", title: "valid" }
    ],
    accounts: [{ name: "Cash", balance: Number.NaN }],
    now: new Date(2026, 11, 1, 12)
  }));
  assert.equal(context.totals.transactionCount, 1);
  assert.equal(context.totals.recordedExpenses, 10);
  assert.equal(context.accounts[0].balance, 0);
});

test("assistant context excludes internal IDs and personal notes", () => {
  const context = buildAssistantFinanceContext({
    accountType: "business", currency: "USD",
    items: [{ kind: "expense", amount: 20, date: "2026-12-01", title: "Supplies", category: "Office", note: "private detail", id: "internal-id" }],
    accounts: [], now: new Date(2026, 11, 1, 12)
  });
  assert.equal(context.includes("internal-id"), false);
  assert.equal(context.includes("private detail"), false);
});


test("assistant context honors the selected regional calendar period instead of the Gregorian month", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "IRR",
    now: new Date(2026, 11, 1, 12),
    periodStart: "2026-11-22",
    periodEnd: "2026-12-21",
    asOfDate: "2026-12-01",
    calendar: "persian",
    dateFormat: "YYYY/MM/DD",
    items: [
      { kind: "income", amount: 100, date: "2026-11-21", title: "Before period" },
      { kind: "income", amount: 200, date: "2026-11-22", title: "Period start" },
      { kind: "expense", amount: 50, date: "2026-12-21", title: "Period end" },
      { kind: "expense", amount: 75, date: "2026-12-22", title: "After period" }
    ],
    accounts: []
  }));
  assert.equal(context.totals.currentMonthIncome, 200);
  assert.equal(context.totals.currentMonthExpenses, 50);
  assert.equal(context.totals.currentMonthNet, 150);
  assert.equal(context.period.start, "2026-11-22");
  assert.equal(context.period.end, "2026-12-21");
  assert.equal(context.period.asOfDate, "2026-12-01");
  assert.equal(context.period.calendar, "persian");
  assert.equal(context.period.dateFormat, "YYYY/MM/DD");
});


test("assistant context excludes impossible calendar dates", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date(2026, 11, 1, 12),
    items: [
      { kind: "income", amount: 100, date: "2026-02-31", title: "Invalid date" },
      { kind: "income", amount: 50, date: "2026-12-01", title: "Valid date" }
    ],
    accounts: []
  }));
  assert.equal(context.totals.recordedIncome, 50);
  assert.equal(context.totals.transactionCount, 1);
});


test("personal context compares equal-length periods and identifies evidence-based spending changes", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "EUR",
    now: new Date("2026-12-15T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-15",
    asOfDate: "2026-12-15",
    items: [
      { kind: "expense", amount: 100, date: "2026-11-16", title: "Groceries", category: "Food" },
      { kind: "expense", amount: 200, date: "2026-12-03", title: "Groceries", category: "Food" },
      { kind: "income", amount: 1000, date: "2026-12-01", title: "Salary", category: "Income" },
      { kind: "transfer", amount: 400, date: "2026-12-02", title: "Move money" }
    ],
    accounts: [{ name: "Personal account", balance: 800 }]
  }));
  assert.equal(context.accountType, "personal");
  assert.equal(context.dataAvailability.bankConnections, false);
  assert.equal(context.period.previousComparable.start, "2026-11-16");
  assert.equal(context.period.previousComparable.end, "2026-11-30");
  assert.equal(context.totals.currentPeriodIncome, 1000);
  assert.equal(context.totals.currentPeriodExpenses, 200);
  assert.equal(context.totals.currentPeriodTransferCount, 1);
  assert.equal(context.increasedExpenseCategories[0].changePercent, 100);
  assert.match(context.scope, /PERSONAL FINANCE ONLY/);
});

test("personal context marks repeated charges as possible, never confirmed subscriptions", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    asOfDate: "2026-12-03",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    items: [
      { kind: "expense", amount: 12, date: "2026-09-03", title: "Streaming", category: "Subscriptions" },
      { kind: "expense", amount: 12, date: "2026-10-03", title: "Streaming", category: "Subscriptions" },
      { kind: "expense", amount: 12, date: "2026-11-03", title: "Streaming", category: "Subscriptions" },
      { kind: "expense", amount: 12, date: "2026-12-03", title: "Streaming", category: "Subscriptions" }
    ],
    accounts: []
  }));
  assert.equal(context.possibleRecurringExpenses.length, 1);
  assert.equal(context.possibleRecurringExpenses[0].label, "Streaming");
  assert.equal(context.possibleRecurringExpenses[0].estimatedNextDate, "2027-01-03");
});

test("personal context excludes invalid records and does not invent activity when empty", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    items: [{ kind: "expense", amount: 10, date: "2026-02-31" }],
    accounts: []
  }));
  assert.equal(context.totals.transactionCount, 0);
  assert.equal(context.totals.currentPeriodTransactionCount, 0);
  assert.match(context.insights.join(" "), /داده کافی|تراکنش ثبت‌شده‌ای/);
});
