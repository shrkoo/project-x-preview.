import test from "node:test";
import assert from "node:assert/strict";
import { buildAssistantFinanceContext } from "./assistant-context.ts";

test("personal context calculates recorded totals and excludes transfers from income and expenses", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    asOfDate: "2026-12-03",
    items: [
      { kind: "income", amount: 1200, date: "2026-12-01", title: "Salary" },
      { kind: "expense", amount: 250, date: "2026-12-02", title: "Food", category: "Food" },
      { kind: "transfer", amount: 300, date: "2026-12-03", title: "Move money" },
      { kind: "expense", amount: 100, date: "2026-12-04", title: "Future record" }
    ],
    accounts: [{ name: "Cash", balance: 650 }, { name: "Bank", balance: 950 }]
  }));
  assert.equal(context.accountType, "personal");
  assert.equal(context.totals.allRecordedIncome, 1200);
  assert.equal(context.totals.allRecordedExpenses, 350);
  assert.equal(context.totals.currentPeriodIncome, 1200);
  assert.equal(context.totals.currentPeriodExpenses, 250);
  assert.equal(context.totals.currentPeriodNet, 950);
  assert.equal(context.totals.currentPeriodTransferCount, 1);
  assert.equal(context.totals.previousPeriodTransactionCount, 0);
  assert.equal(context.totals.currentPeriodTransactionCount, 3);
  assert.equal(context.accounts[0].balance, 650);
  assert.equal(context.dataAvailability.bankConnections, false);
  assert.equal(context.dataAvailability.cloudSync, false);
  assert.match(context.scope, /PERSONAL FINANCE ONLY/);
});

test("current partial period compares against the same elapsed number of days", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "EUR",
    now: new Date("2026-12-03T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    asOfDate: "2026-12-03",
    items: [
      { kind: "expense", amount: 20, date: "2026-11-01", category: "Food" },
      { kind: "expense", amount: 30, date: "2026-11-02", category: "Food" },
      { kind: "expense", amount: 40, date: "2026-11-03", category: "Food" },
      { kind: "expense", amount: 900, date: "2026-11-04", category: "Food" },
      { kind: "expense", amount: 100, date: "2026-12-01", category: "Food" },
      { kind: "expense", amount: 100, date: "2026-12-03", category: "Food" },
      { kind: "expense", amount: 700, date: "2026-12-04", category: "Food" }
    ],
    accounts: []
  }));
  assert.equal(context.period.previousComparable.start, "2026-11-01");
  assert.equal(context.period.previousComparable.end, "2026-11-03");
  assert.equal(context.period.previousComparable.durationDays, 3);
  assert.equal(context.totals.previousPeriodExpenses, 90);
  assert.equal(context.totals.currentPeriodExpenses, 200);
  assert.equal(context.increasedExpenseCategories[0].changePercent, 122);
});

test("recurring expense candidates use actual day gaps and remain unconfirmed", () => {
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
  assert.equal(context.possibleRecurringExpenses[0].cadenceDays, 30);
  assert.equal(context.possibleRecurringExpenses[0].cadenceLabel, "monthly");
  assert.equal(context.possibleRecurringExpenses[0].estimatedNextDate, "2027-01-02");
});

test("invalid dates and amounts are excluded and personal notes or internal IDs are never sent", () => {
  const context = buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    items: [
      { kind: "expense", amount: 10, date: "2026-02-31", title: "Invalid date", note: "private detail", id: "internal-id" },
      { kind: "expense", amount: Number.NaN, date: "2026-12-01", title: "Invalid amount" },
      { kind: "expense", amount: 20, date: "2026-12-01", title: "Valid record" }
    ],
    accounts: [{ name: "Cash", balance: Number.NaN }]
  });
  const parsed = JSON.parse(context);
  assert.equal(parsed.totals.transactionCount, 1);
  assert.equal(parsed.totals.allRecordedExpenses, 20);
  assert.equal(parsed.accounts[0].balance, 0);
  assert.equal(context.includes("internal-id"), false);
  assert.equal(context.includes("private detail"), false);
});

test("large finance contexts stay within the worker payload limit and report omitted records", () => {
  const items = Array.from({ length: 100 }, (_, index) => ({
    kind: "expense",
    amount: index + 1,
    date: "2026-12-" + String((index % 28) + 1).padStart(2, "0"),
    title: "Personal expense " + index + " " + "x".repeat(90)
  }));
  const parsed = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    asOfDate: "2026-12-03",
    items,
    accounts: []
  }));
  assert.ok(JSON.stringify(parsed).length <= 16000);
  assert.ok(parsed.dataAvailability.omittedRecentTransactionCount > 0);
});


test("recurring expense detector also recognizes weekly personal payments", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-03T12:00:00Z"),
    asOfDate: "2026-12-03",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    items: [
      { kind: "expense", amount: 8, date: "2026-11-19", title: "Coffee plan", category: "Subscriptions" },
      { kind: "expense", amount: 8, date: "2026-11-26", title: "Coffee plan", category: "Subscriptions" },
      { kind: "expense", amount: 8, date: "2026-12-03", title: "Coffee plan", category: "Subscriptions" }
    ],
    accounts: []
  }));
  assert.equal(context.possibleRecurringExpenses[0].cadenceDays, 7);
  assert.equal(context.possibleRecurringExpenses[0].cadenceLabel, "weekly");
  assert.equal(context.possibleRecurringExpenses[0].estimatedNextDate, "2026-12-10");
});
