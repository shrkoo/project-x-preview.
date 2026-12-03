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
    accountType: "business", currency: "EUR", items, accounts: [],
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
    items: [{ kind: "expense", amount: 20, date: "2026-12-01", title: "Supplies", category: "Office", note: "private detail", id: "internal-id", accountId: "private-account-id", fromAccountId: "private-from-id" }],
    accounts: [{ id: "private-account-id", name: "Bank", balance: 100, type: "bank", currency: "USD", last4: "1234" }], now: new Date(2026, 11, 1, 12)
  });
  assert.equal(context.includes("internal-id"), false);
  assert.equal(context.includes("private-account-id"), false);
  assert.equal(context.includes("private-from-id"), false);
  assert.equal(context.includes("1234"), false);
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

test("personal assistant context includes deterministic insights without mixing business data", () => {
  const personal = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal",
    currency: "USD",
    now: new Date("2026-12-10T12:00:00Z"),
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    asOfDate: "2026-12-10",
    items: [
      { kind: "income", amount: 2000, date: "2026-12-02", category: "Salary" },
      { kind: "expense", amount: 400, date: "2026-12-03", category: "Food" },
      { kind: "transfer", amount: 1000, date: "2026-12-04", category: "Transfer" }
    ],
    accounts: [{ name: "Bank", balance: 900, type: "bank", currency: "USD", openingBalance: 700 }],
    monthlyBudget: 1000,
    categoryBudgets: { Food: 500 },
    savingsGoalTarget: 5000,
    savedForGoal: 1250
  }));
  assert.equal(personal.savingsGoal.target, 5000);
  assert.equal(personal.savingsGoal.remaining, 3750);
  assert.equal(personal.savingsGoal.progressPercent, 25);
  assert.equal(personal.accounts[0].type, "bank");
  assert.equal(personal.accounts[0].openingBalance, 700);
  assert.equal(personal.budgetStatus.remaining, 600);
  assert.equal(personal.budgetStatus.categoryBudgets[0].remaining, 100);
  assert.equal(personal.personalInsights.currentPeriod.income, 2000);
  assert.equal(personal.personalInsights.currentPeriod.expenses, 400);
  assert.equal(personal.personalInsights.accounts.totalTrackedBalance, 900);
  const business = JSON.parse(buildAssistantFinanceContext({
    accountType: "business",
    currency: "USD",
    now: new Date("2026-12-10T12:00:00Z"),
    items: [],
    accounts: []
  }));
  assert.equal(business.personalInsights, null);
});


test("assistant context keeps currencies separate and summarizes the full history by month and category", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal", currency: "USD", now: new Date("2026-12-10T12:00:00Z"), periodStart: "2026-11-01", periodEnd: "2026-12-31",
    items: [
      { kind: "income", amount: 1000, currency: "USD", date: "2026-11-02", category: "Salary" },
      { kind: "expense", amount: 300, currency: "USD", date: "2026-11-03", category: "Food" },
      { kind: "expense", amount: 900, currency: "EUR", date: "2026-11-04", category: "Rent" },
      { kind: "expense", amount: 100, currency: "USD", date: "2026-12-01", category: "Food" }
    ], accounts: []
  }));
  assert.equal(context.totals.recordedIncome, 1000);
  assert.equal(context.totals.recordedExpenses, 400);
  assert.equal(context.totalsByCurrency.EUR.expense, 900);
  assert.equal(context.historicalMonthlySummary.length, 3);
  assert.equal(context.historicalCategorySummary.find(item => item.currency === "EUR").expense, 900);
  assert.equal(context.personalInsights.currentPeriod.expenses, 400);
  assert.equal(context.personalInsights.dataCoverage.totalValidTransactions, 4);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(context)));
});


test("assistant context includes scheduled recurring items and due commitments separately from ledger totals", () => {
  const context = JSON.parse(buildAssistantFinanceContext({
    accountType: "personal", currency: "USD", now: new Date("2026-12-10T12:00:00Z"),
    items: [{ kind: "expense", amount: 40, currency: "USD", date: "2026-12-01", title: "Groceries", note: "Weekly shopping" }],
    accounts: [],
    recurringItems: [{ title: "Rent", amount: 900, kind: "expense", category: "Housing", frequency: "monthly", anchorDate: "2026-12-01", completed: false }],
    commitments: [{ title: "Phone installment", amount: 50, dueDate: "2026-12-20", category: "Debt", status: "open", installmentNumber: 2, installmentCount: 12 }]
  }));
  assert.equal(context.totals.recordedExpenses, 40);
  assert.equal(context.recurringItems[0].amount, 900);
  assert.equal(context.commitments[0].amount, 50);
  assert.equal(context.dataAvailability.recurringItemCount, 1);
  assert.equal(context.dataAvailability.commitmentCount, 1);
  assert.equal(context.recentTransactions[0].note, "Weekly shopping");
});
