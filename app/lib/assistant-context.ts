import { buildPersonalFinanceInsights } from "./personal-finance-insights.ts";
export type AssistantTransaction = {
  title?: string;
  category?: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  account?: string;
  fromAccount?: string;
  toAccount?: string;
  currency?: string;
};
export type AssistantAccount = { name: string; balance: number; type?: string; currency?: string; openingBalance?: number; bankName?: string };
type AssistantContextInput = {
  accountType: "personal" | "business";
  currency: string;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
  monthlyBudget?: number | null;
  categoryBudgets?: Record<string, number>;
  savingsGoalTarget?: number | null;
  savedForGoal?: number | null;
  now?: Date;
  maxTransactions?: number;
  periodStart?: string;
  periodEnd?: string;
  asOfDate?: string;
  calendar?: string;
  dateFormat?: string;
};
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function amountOf(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}
export function buildAssistantFinanceContext(input: AssistantContextInput): string {
  const now = input.now || new Date();
  const fallbackMonth = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  const periodStart = validDate(input.periodStart) ? input.periodStart : fallbackMonth + "-01";
  const periodEnd = validDate(input.periodEnd) ? input.periodEnd : fallbackMonth + "-" + String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, "0");
  const inCurrentPeriod = (date: string) => date >= periodStart && date <= periodEnd;
  const monthKey = periodStart === fallbackMonth + "-01" ? fallbackMonth : periodStart + "…" + periodEnd;
  const cleanItems = (Array.isArray(input.items) ? input.items : [])
    .filter(item => item && validDate(item.date) && ["income", "expense", "transfer"].includes(item.kind))
    .map(item => ({
      date: item.date,
      kind: item.kind,
      amount: amountOf(item.amount),
      title: String(item.title || "").trim().slice(0, 72),
      category: String(item.category || "").trim().slice(0, 48),
      account: String(item.account || "").trim().slice(0, 48),
      fromAccount: String(item.fromAccount || "").trim().slice(0, 48),
      toAccount: String(item.toAccount || "").trim().slice(0, 48),
      currency: String(item.currency || input.currency || "").trim().slice(0, 12)
    }))
    .filter(item => item.amount > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const totals = cleanItems.reduce((result, item) => {
    if (item.kind === "income") result.income += item.amount;
    if (item.kind === "expense") result.expense += item.amount;
    if (item.kind === "transfer") result.transfers += 1;
    if (inCurrentPeriod(item.date)) {
      if (item.kind === "income") result.monthIncome += item.amount;
      if (item.kind === "expense") result.monthExpense += item.amount;
    }
    return result;
  }, { income: 0, expense: 0, transfers: 0, monthIncome: 0, monthExpense: 0 });
  const accounts = (Array.isArray(input.accounts) ? input.accounts : [])
    .filter(item => item && typeof item.name === "string" && item.name.trim())
    .slice(0, 30)
    .map(item => ({
      name: item.name.trim().slice(0, 48),
      bankName: String(item.bankName || "").trim().slice(0, 48),
      balance: Number.isFinite(Number(item.balance)) ? Number(item.balance) : 0,
      ...(typeof item.type === "string" ? { type: item.type.slice(0, 24) } : {}),
      ...(typeof item.currency === "string" ? { currency: item.currency.slice(0, 12) } : {}),
      ...(Number.isFinite(Number(item.openingBalance)) ? { openingBalance: Number(item.openingBalance) } : {})
    }));
  const accountRefs = new Map(accounts.map((item, index) => [item.name, "account-" + (index + 1)]));
  const safeAccounts = accounts.map((item, index) => ({
    reference: "account-" + (index + 1),
    balance: item.balance,
    type: item.type || "other",
    currency: item.currency || input.currency
  }));
  const byCategory = new Map<string, number>();
  for (const item of cleanItems) {
    if (item.kind === "expense" && inCurrentPeriod(item.date)) {
      byCategory.set(item.category || "سایر", (byCategory.get(item.category || "سایر") || 0) + item.amount);
    }
  }
  const monthlyBudget = amountOf(input.monthlyBudget);
  const categoryBudgets = Object.entries(input.categoryBudgets || {})
    .slice(0, 40)
    .map(([category, amount]) => ({ category: String(category).slice(0, 48), limit: amountOf(amount), spent: byCategory.get(category) || 0 }))
    .filter(item => item.limit > 0)
    .map(item => ({ ...item, remaining: item.limit - item.spent, usedPercent: Math.round(item.spent / item.limit * 1000) / 10 }));
  const budgetStatus = {
    monthlyLimit: monthlyBudget || null,
    currentPeriodExpense: totals.monthExpense,
    remaining: monthlyBudget > 0 ? monthlyBudget - totals.monthExpense : null,
    usedPercent: monthlyBudget > 0 ? Math.round(totals.monthExpense / monthlyBudget * 1000) / 10 : null,
    categoryBudgets
  };
  const savingsTarget = amountOf(input.savingsGoalTarget);
  const savedForGoal = amountOf(input.savedForGoal);
  const savingsGoal = savingsTarget > 0 ? {
    target: savingsTarget,
    saved: savedForGoal,
    remaining: Math.max(0, savingsTarget - savedForGoal),
    progressPercent: Math.min(100, Math.round(savedForGoal / savingsTarget * 1000) / 10)
  } : null;
  const maxTransactions = Math.max(1, Math.min(80, Math.floor(input.maxTransactions || 60)));
  const recentTransactions = cleanItems.slice(0, maxTransactions).map((item, index) => ({
    reference: "transaction-" + (index + 1),
    date: item.date,
    kind: item.kind,
    amount: item.amount,
    category: item.category || "سایر",
    currency: item.currency,
    ...(item.account && accountRefs.has(item.account) ? { accountRef: accountRefs.get(item.account) } : {})
  }));
  const rawInsights = input.accountType === "personal" ? buildPersonalFinanceInsights({
    items: cleanItems, accounts, periodStart, periodEnd, currency: input.currency,
    asOfDate: validDate(input.asOfDate) ? input.asOfDate : new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  }) : null;
  const safePersonalInsights = rawInsights ? {
    dataCoverage: rawInsights.dataCoverage,
    currentPeriod: rawInsights.currentPeriod,
    previousComparablePeriod: rawInsights.previousComparablePeriod,
    comparison: rawInsights.comparison,
    savingsRatePercent: rawInsights.savingsRatePercent,
    categoryBreakdown: rawInsights.categoryBreakdown,
    recurringExpenseCandidates: rawInsights.recurringExpenseCandidates.map(({ category, occurrences, typicalIntervalDays, typicalAmount, estimatedMonthlyAmount }) => ({ category, occurrences, typicalIntervalDays, typicalAmount, estimatedMonthlyAmount })),
    unusualExpenses: rawInsights.unusualExpenses.map(({ category, date, amount, categoryMedian, multipleOfMedian }) => ({ category, date, amount, categoryMedian, multipleOfMedian })),
    cashFlowProjection: rawInsights.cashFlowProjection,
    possibleDuplicates: rawInsights.possibleDuplicates.map(({ date, amount, occurrences }) => ({ date, amount, occurrences })),
    accounts: {
      count: rawInsights.accounts.count,
      totalTrackedBalance: rawInsights.accounts.totalTrackedBalance,
      totalTrackedBalancesByCurrency: rawInsights.accounts.totalTrackedBalancesByCurrency,
      balances: rawInsights.accounts.balances.map(item => ({ reference: accountRefs.get(item.name) || "account-unmapped", balance: item.balance, type: item.type, currency: item.currency })),
      liabilities: rawInsights.accounts.liabilities,
      liquidity: rawInsights.accounts.liquidity,
      balanceDefinition: rawInsights.accounts.balanceDefinition
    }
  } : null;
  const payload = {
    scope: "PERSONAL FINANCE ONLY. Use only this user's personal accounts and records. Data may be incomplete and is not a verified full ledger.",
    accountType: input.accountType,
    dataAvailability: {
      source: "User-entered personal records in Homa AI",
      bankConnections: false,
      cloudSync: true,
      completeHistoryGuaranteed: false,
      omittedRecentTransactionCount: Math.max(0, cleanItems.length - maxTransactions)
    },
    currency: String(input.currency || "").slice(0, 12),
    period: {
      currentMonth: monthKey,
      start: periodStart,
      end: periodEnd,
      asOfDate: validDate(input.asOfDate) ? input.asOfDate : new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      calendar: String(input.calendar || "gregory").slice(0, 24),
      dateFormat: String(input.dateFormat || "YYYY-MM-DD").slice(0, 24)
    },
    totals: {
      recordedIncome: totals.income,
      recordedExpenses: totals.expense,
      recordedNet: totals.income - totals.expense,
      currentMonthIncome: totals.monthIncome,
      currentMonthExpenses: totals.monthExpense,
      currentMonthNet: totals.monthIncome - totals.monthExpense,
      recordedTransfers: totals.transfers,
      transactionCount: cleanItems.length
    },
    accounts: safeAccounts,
    accountBalanceSemantics: "Only each account's balance is a tracked account balance: opening balance plus linked income, expenses and transfers. recordedNet is income minus expenses and is not a bank balance. Unassigned legacy transactions are excluded from tracked account totals.",
    totalTrackedAccountBalances: accounts.filter(item => item.type !== "unassigned").reduce<Record<string, number>>((totals, item) => { const currency = item.currency || input.currency; totals[currency] = (totals[currency] || 0) + item.balance; return totals; }, {}),
    budgetStatus,
    savingsGoal,
    personalInsights: safePersonalInsights,
    recentTransactions,
    includedRecentTransactionCount: Math.min(cleanItems.length, maxTransactions),
    omittedTransactionCount: Math.max(0, cleanItems.length - maxTransactions)
  };
  return JSON.stringify(payload).slice(0, 12000);
}
