export type AssistantTransaction = {
  title?: string;
  category?: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  account?: string;
  fromAccount?: string;
  toAccount?: string;
};
export type AssistantAccount = { name: string; balance: number };
type AssistantContextInput = {
  accountType: "personal";
  currency: string;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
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
function shiftDate(value: string, days: number): string {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function daysBetween(start: string, end: string): number {
  return Math.max(1, Math.round((Date.parse(end + "T12:00:00Z") - Date.parse(start + "T12:00:00Z")) / 86400000) + 1);
}
function sumKinds(items: AssistantTransaction[]) {
  return items.reduce((result, item) => {
    if (item.kind === "income") result.income += item.amount;
    if (item.kind === "expense") result.expenses += item.amount;
    if (item.kind === "transfer") result.transferCount += 1;
    return result;
  }, { income: 0, expenses: 0, transferCount: 0 });
}
function groupExpenses(items: AssistantTransaction[]) {
  const groups = new Map<string, number>();
  for (const item of items) {
    if (item.kind !== "expense") continue;
    const key = item.category || "بدون دسته‌بندی";
    groups.set(key, (groups.get(key) || 0) + item.amount);
  }
  return [...groups.entries()].map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount).slice(0, 12);
}
function recurringCandidates(items: AssistantTransaction[]) {
  const groups = new Map<string, AssistantTransaction[]>();
  for (const item of items) {
    if (item.kind !== "expense") continue;
    const label = (item.title || item.category || "").trim().toLocaleLowerCase();
    if (!label) continue;
    const key = label + "|" + (item.category || "");
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  return [...groups.entries()].flatMap(([key, records]) => {
    const ordered = [...records].sort((a, b) => a.date.localeCompare(b.date));
    if (ordered.length < 3) return [];
    const amounts = ordered.map(item => item.amount);
    const average = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const stable = amounts.every(value => Math.abs(value - average) <= Math.max(1, average * 0.08));
    const gaps = ordered.slice(1).map((item, index) =>
      Math.max(1, Math.round((Date.parse(item.date + "T12:00:00Z") - Date.parse(ordered[index].date + "T12:00:00Z")) / 86400000))
    );
    const sortedGaps = [...gaps].sort((a, b) => a - b);
    const medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)] || 0;
    const cadence = [
      { label: "weekly", min: 6, max: 8 },
      { label: "biweekly", min: 13, max: 16 },
      { label: "monthly", min: 26, max: 35 },
      { label: "quarterly", min: 85, max: 100 }
    ].find(option => medianGap >= option.min && medianGap <= option.max);
    if (!stable || !cadence) return [];
    const latest = ordered[ordered.length - 1];
    return [{
      label: latest.title || latest.category || key.split("|")[0],
      category: latest.category || "",
      averageAmount: Math.round(average * 100) / 100,
      occurrences: ordered.length,
      cadenceDays: medianGap,
      cadenceLabel: cadence.label,
      estimatedNextDate: shiftDate(latest.date, medianGap)
    }];
  }).slice(0, 10);
}
export function buildAssistantFinanceContext(input: AssistantContextInput): string {
  const now = input.now || new Date();
  const fallbackMonth = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  const periodStart = validDate(input.periodStart) ? input.periodStart : fallbackMonth + "-01";
  const periodEnd = validDate(input.periodEnd) ? input.periodEnd : fallbackMonth + "-" + String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, "0");
  const asOfDate = validDate(input.asOfDate) ? input.asOfDate : new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const duration = daysBetween(periodStart, periodEnd);
  const elapsedDays = Math.max(0, Math.min(duration, daysBetween(periodStart, asOfDate)));
  const effectiveCurrentEnd = elapsedDays > 0
    ? (asOfDate < periodEnd ? asOfDate : periodEnd)
    : shiftDate(periodStart, -1);
  const previousStart = shiftDate(periodStart, -duration);
  const previousEnd = elapsedDays > 0 ? shiftDate(previousStart, elapsedDays - 1) : shiftDate(previousStart, -1);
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
      toAccount: String(item.toAccount || "").trim().slice(0, 48)
    }))
    .filter(item => item.amount > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const currentItems = cleanItems.filter(item => item.date >= periodStart && item.date <= effectiveCurrentEnd);
  const previousItems = cleanItems.filter(item => item.date >= previousStart && item.date <= previousEnd);
  const allTotals = sumKinds(cleanItems);
  const currentTotals = sumKinds(currentItems);
  const previousTotals = sumKinds(previousItems);
  const accounts = (Array.isArray(input.accounts) ? input.accounts : [])
    .filter(item => item && typeof item.name === "string" && item.name.trim())
    .slice(0, 30)
    .map(item => ({ name: item.name.trim().slice(0, 48), balance: Number.isFinite(Number(item.balance)) ? Number(item.balance) : 0 }));
  const maxTransactions = Math.max(1, Math.min(80, Math.floor(input.maxTransactions || 60)));
  const categoryCurrent = groupExpenses(currentItems);
  const categoryPrevious = new Map(groupExpenses(previousItems).map(item => [item.category, item.amount]));
  const categoryChanges = categoryCurrent.flatMap(item => {
    const prior = categoryPrevious.get(item.category);
    if (!prior || prior <= 0) return [];
    const changePercent = Math.round(((item.amount - prior) / prior) * 100);
    return changePercent >= 25 ? [{ category: item.category, currentAmount: item.amount, previousAmount: prior, changePercent }] : [];
  });
  const dailyExpenses = new Map<string, number>();
  for (const item of currentItems) if (item.kind === "expense") dailyExpenses.set(item.date, (dailyExpenses.get(item.date) || 0) + item.amount);
  const dailySpend = [...dailyExpenses.entries()].map(([date, amount]) => ({ date, amount })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  const recurring = recurringCandidates(cleanItems.filter(item => item.date >= shiftDate(asOfDate, -180) && item.date <= asOfDate));
  const insights: string[] = [];
  if (currentItems.length) {
    insights.push("دوره انتخاب‌شده: درآمد " + currentTotals.income + "، هزینه " + currentTotals.expenses + "، خالص جریان ثبت‌شده " + (currentTotals.income - currentTotals.expenses) + ".");
  } else {
    insights.push("در دوره انتخاب‌شده تراکنش ثبت‌شده‌ای وجود ندارد؛ درباره وضعیت مالی این دوره نتیجه‌گیری نکن.");
  }
  if (previousItems.length) {
    const delta = currentTotals.expenses - previousTotals.expenses;
    insights.push("مقایسه هزینه با دوره قبلی هم‌طول: " + (delta > 0 ? "افزایش " : delta < 0 ? "کاهش " : "بدون تغییر ") + Math.abs(delta) + ".");
  } else {
    insights.push("برای دوره قبلی داده کافی جهت مقایسه هزینه‌ها وجود ندارد.");
  }
  if (categoryChanges.length) insights.push("دسته‌های دارای افزایش هزینه حداقل ۲۵٪: " + categoryChanges.map(item => item.category + " (" + item.changePercent + "%)").join("، ") + ".");
  if (recurring.length) insights.push("چند هزینه با الگوی تکرار احتمالی شناسایی شده‌اند؛ این‌ها اشتراک قطعی نیستند و باید توسط کاربر تأیید شوند.");
  if (elapsedDays < 3) insights.push("برای پیش‌بینی روند دوره هنوز روزهای کافی ثبت نشده است.");
  const payload = {
    scope: "PERSONAL FINANCE ONLY. This is a partial record of transactions entered by the user in this app, not a bank feed or verified complete ledger. Do not infer business accounts, business revenue, payroll, tax filings, or external financial activity.",
    dataAvailability: {
      source: "User-entered records in this app, synced to the authenticated user ledger",
      bankConnections: false,
      cloudSync: true,
      completeHistoryGuaranteed: false,
      omittedRecentTransactionCount: Math.max(0, cleanItems.length - maxTransactions)
    },
    accountType: "personal",
    currency: String(input.currency || "").slice(0, 12),
    period: {
      current: { start: periodStart, end: periodEnd, asOfDate, calendar: String(input.calendar || "gregory").slice(0, 24), dateFormat: String(input.dateFormat || "YYYY-MM-DD").slice(0, 24) },
      previousComparable: { start: previousStart, end: previousEnd, durationDays: elapsedDays },
      elapsedDays
    },
    totals: {
      allRecordedIncome: allTotals.income,
      allRecordedExpenses: allTotals.expenses,
      allRecordedNet: allTotals.income - allTotals.expenses,
      currentPeriodIncome: currentTotals.income,
      currentPeriodExpenses: currentTotals.expenses,
      currentPeriodNet: currentTotals.income - currentTotals.expenses,
      previousPeriodIncome: previousTotals.income,
      previousPeriodExpenses: previousTotals.expenses,
      previousPeriodNet: previousTotals.income - previousTotals.expenses,
      previousPeriodTransactionCount: previousItems.length,
      currentPeriodTransferCount: currentTotals.transferCount,
      transactionCount: cleanItems.length,
      currentPeriodTransactionCount: currentItems.length
    },
    accounts,
    spendingByCategory: categoryCurrent,
    increasedExpenseCategories: categoryChanges,
    dailyExpenses: dailySpend,
    possibleRecurringExpenses: recurring,
    insights,
    recentTransactions: cleanItems.slice(0, maxTransactions)
  };
  let serialized = JSON.stringify(payload);
  while (serialized.length > 16000 && payload.recentTransactions.length) {
    payload.recentTransactions.pop();
    payload.dataAvailability.omittedRecentTransactionCount = cleanItems.length - payload.recentTransactions.length;
    serialized = JSON.stringify(payload);
  }
  return serialized;
}
