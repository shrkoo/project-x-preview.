import { buildPersonalFinanceInsights } from "./personal-finance-insights.ts";
export type AssistantTransaction = {
  title?: string;
  category?: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  account?: string;
  accountId?: string;
  fromAccount?: string;
  toAccount?: string;
  fromAccountId?: string;
  toAccountId?: string;
  currency?: string;
  source?: "manual" | "sms" | "voice" | "photo";
};
export type AssistantAccount = { id?: string; name: string; balance: number; type?: string; currency?: string; openingBalance?: number; openingDate?: string; createdAt?: string; bankName?: string; last4?: string };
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
  syncStatus?: "syncing" | "synced" | "offline" | "conflict" | "error";
  recurringItems?: unknown[];
  commitments?: unknown[];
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
  const emptyTotals = () => ({ income: 0, expense: 0, transfers: 0, monthIncome: 0, monthExpense: 0, transactionCount: 0 });
  const totalsByCurrency: Record<string, ReturnType<typeof emptyTotals>> = {};
  for (const item of cleanItems) {
    const currency = item.currency || input.currency || "UNKNOWN";
    const bucket = totalsByCurrency[currency] || (totalsByCurrency[currency] = emptyTotals());
    bucket.transactionCount += 1;
    if (item.kind === "income") bucket.income += item.amount;
    if (item.kind === "expense") bucket.expense += item.amount;
    if (item.kind === "transfer") bucket.transfers += 1;
    if (inCurrentPeriod(item.date)) {
      if (item.kind === "income") bucket.monthIncome += item.amount;
      if (item.kind === "expense") bucket.monthExpense += item.amount;
    }
  }
  const totals = totalsByCurrency[input.currency] || emptyTotals();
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
  const byCategory = new Map<string, number>();
  const allTimeCategoryTotals = new Map<string, number>();
  const monthlyBuckets = new Map<string, { month: string; currency: string; income: number; expense: number; transfers: number; count: number }>();
  for (const item of cleanItems) {
    const currency = item.currency || input.currency || "UNKNOWN";
    const categoryKey = currency + "::" + (item.category || "Other");
    if (item.kind === "expense") {
      allTimeCategoryTotals.set(categoryKey, (allTimeCategoryTotals.get(categoryKey) || 0) + item.amount);
      if (inCurrentPeriod(item.date) && currency === input.currency) {
        byCategory.set(item.category || "Other", (byCategory.get(item.category || "Other") || 0) + item.amount);
      }
    }
    const month = item.date.slice(0, 7);
    const monthKey = currency + "::" + month;
    const bucket = monthlyBuckets.get(monthKey) || { month, currency, income: 0, expense: 0, transfers: 0, count: 0 };
    bucket.count += 1;
    if (item.kind === "income") bucket.income += item.amount;
    if (item.kind === "expense") bucket.expense += item.amount;
    if (item.kind === "transfer") bucket.transfers += 1;
    monthlyBuckets.set(monthKey, bucket);
  }
  const historicalMonthlySummary = Array.from(monthlyBuckets.values()).sort((a, b) => a.month.localeCompare(b.month) || a.currency.localeCompare(b.currency));
  const historicalCategorySummary = Array.from(allTimeCategoryTotals, ([key, amount]) => {
    const separator = key.indexOf("::");
    return { currency: key.slice(0, separator), category: key.slice(separator + 2), expense: amount };
  }).sort((a, b) => b.expense - a.expense);
  const recurringItems = (Array.isArray(input.recurringItems) ? input.recurringItems : []).slice(0, 100).flatMap((raw: any) => {
    const amount = amountOf(raw?.amount);
    const kind = raw?.kind === "income" ? "income" : raw?.kind === "expense" ? "expense" : null;
    if (!amount || !kind) return [];
    return [{
      title: String(raw?.title || "").trim().slice(0, 80),
      amount, kind,
      category: String(raw?.category || "Other").trim().slice(0, 48),
      frequency: String(raw?.frequency || "monthly").slice(0, 24),
      anchorDate: validDate(raw?.anchorDate) ? raw.anchorDate : null,
      lastGenerated: validDate(raw?.lastGenerated) ? raw.lastGenerated : null,
      endDate: validDate(raw?.endDate) ? raw.endDate : null,
      account: String(raw?.account || "").trim().slice(0, 48),
      active: raw?.completed !== true
    }];
  });
  const commitments = (Array.isArray(input.commitments) ? input.commitments : []).slice(0, 100).flatMap((raw: any) => {
    const amount = amountOf(raw?.amount);
    if (!amount || !validDate(raw?.dueDate)) return [];
    return [{
      title: String(raw?.title || "").trim().slice(0, 80),
      amount, dueDate: raw.dueDate,
      category: String(raw?.category || "Other").trim().slice(0, 48),
      note: String(raw?.note || "").trim().slice(0, 120),
      status: raw?.status === "paid" ? "paid" : "open",
      kind: ["bill","installment","debt","receivable"].includes(raw?.kind) ? raw.kind : "bill",
      currency: String(raw?.currency || input.currency || "").slice(0, 12),
      installmentNumber: Number.isInteger(raw?.installmentNumber) ? raw.installmentNumber : null,
      installmentCount: Number.isInteger(raw?.installmentCount) ? raw.installmentCount : null
    }];
  });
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
  const maxTransactions = Math.max(1, Math.min(80, Math.floor(input.maxTransactions || 80)));
  const payload = {
    scope: "PERSONAL FINANCE ONLY. Use only this user's personal accounts and records. Data may be incomplete and is not a verified full ledger.",
    accountType: input.accountType,
    dataAvailability: {
      source: "User-entered personal records in Homa AI",
      bankConnections: false,
      cloudSync: input.syncStatus === "synced",
      syncStatus: input.syncStatus || "unknown",
      completeHistoryGuaranteed: false,
      omittedRecentTransactionCount: Math.max(0, cleanItems.length - maxTransactions),
      recurringItemCount: recurringItems.length,
      commitmentCount: commitments.length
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
      currency: input.currency,
      recordedIncome: totals.income,
      recordedExpenses: totals.expense,
      recordedNet: totals.income - totals.expense,
      currentMonthIncome: totals.monthIncome,
      currentMonthExpenses: totals.monthExpense,
      currentMonthNet: totals.monthIncome - totals.monthExpense,
      recordedTransfers: totals.transfers,
      transactionCount: totals.transactionCount
    },
    totalsByCurrency,
    historicalMonthlySummary,
    historicalCategorySummary,
    recurringItems,
    commitments,
    accounts,
    accountBalanceSemantics: "Only each account's balance is a tracked account balance: opening balance plus linked income, expenses and transfers. recordedNet is income minus expenses and is not a bank balance. Unassigned legacy transactions are excluded from tracked account totals.",
    totalTrackedAccountBalances: accounts.filter(item => item.type !== "unassigned").reduce<Record<string, number>>((totals, item) => { const currency = item.currency || input.currency; totals[currency] = (totals[currency] || 0) + item.balance; return totals; }, {}),
    budgetStatus,
    savingsGoal,
    personalInsights: input.accountType === "personal" ? buildPersonalFinanceInsights({
      items: cleanItems,
      accounts,
      periodStart,
      periodEnd,
      currency: input.currency,
      asOfDate: validDate(input.asOfDate) ? input.asOfDate : new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    }) : null,
    recentTransactions: cleanItems.slice(0, maxTransactions),
    includedRecentTransactionCount: Math.min(cleanItems.length, maxTransactions),
    omittedTransactionCount: Math.max(0, cleanItems.length - maxTransactions)
  };
  // Keep the context valid JSON while shrinking detail arrays, never cut JSON mid-token.
  let serialized = JSON.stringify(payload);
  while (serialized.length > 22000) {
    if (payload.recentTransactions.length > 12) {
      payload.recentTransactions = payload.recentTransactions.slice(0, Math.max(12, Math.floor(payload.recentTransactions.length / 2)));
      payload.includedRecentTransactionCount = payload.recentTransactions.length;
      payload.omittedTransactionCount = Math.max(0, cleanItems.length - payload.includedRecentTransactionCount);
      payload.dataAvailability.omittedRecentTransactionCount = payload.omittedTransactionCount;
    } else if (payload.historicalMonthlySummary.length > 12) {
      payload.historicalMonthlySummary = payload.historicalMonthlySummary.slice(-Math.max(12, Math.floor(payload.historicalMonthlySummary.length / 2)));
    } else if (payload.historicalCategorySummary.length > 10) {
      payload.historicalCategorySummary = payload.historicalCategorySummary.slice(0, Math.max(10, Math.floor(payload.historicalCategorySummary.length / 2)));
    } else {
      break;
    }
    serialized = JSON.stringify(payload);
  }
  return serialized;
}
