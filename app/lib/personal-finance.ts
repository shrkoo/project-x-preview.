export type PersonalAccount = {
  id: string;
  name: string;
  bankName: string;
  openingBalance: number;
  createdAt: string;
  cardLast4?: string;
};

export type PersonalTransaction = {
  id: string;
  accountId: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  date: string;
  desc: string;
  source: "manual" | "sms" | "voice" | "photo";
  fingerprint?: string;
};

export type ParsedBankSms = {
  amount: number | null;
  date: string | null;
  bankName: string | null;
  cardLast4: string | null;
  type: "income" | "expense" | null;
  fingerprint: string;
  missing: string[];
};

export type PremiumFeature =
  | "deep-analysis" | "forecast" | "personal-reports" | "advanced-voice"
  | "anomaly-detection" | "savings-coach" | "receipt-ocr";

export const PREMIUM_FEATURES: Record<PremiumFeature, boolean> = {
  "deep-analysis": true,
  forecast: true,
  "personal-reports": true,
  "advanced-voice": true,
  "anomaly-detection": true,
  "savings-coach": true,
  "receipt-ocr": true
};

export function toLatinDigits(value: unknown): string {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, digit => {
    const persian = "۰۱۲۳۴۵۶۷۸۹".indexOf(digit);
    return String(persian >= 0 ? persian : "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
  });
}

const normalizeAmount = (value: string) => {
  const digits = toLatinDigits(value).replace(/[٬،,\s]/g, "").replace(/٫/g, ".");
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

const bankNames = [
  ["ملی", "بانک ملی"], ["ملت", "بانک ملت"], ["صادرات", "بانک صادرات"],
  ["تجارت", "بانک تجارت"], ["سامان", "بانک سامان"], ["پاسارگاد", "بانک پاسارگاد"],
  ["کشاورزی", "بانک کشاورزی"], ["مسکن", "بانک مسکن"], ["رفاه", "بانک رفاه"],
  ["شهر", "بانک شهر"], ["آینده", "بانک آینده"], ["پارسیان", "بانک پارسیان"],
  ["اقتصاد نوین", "بانک اقتصاد نوین"], ["قرض الحسنه مهر", "بانک مهر ایران"],
  ["melli", "بانک ملی"], ["mellat", "بانک ملت"], ["tejarat", "بانک تجارت"],
  ["saderat", "بانک صادرات"], ["saman", "بانک سامان"], ["pasargad", "بانک پاسارگاد"]
] as const;

function jalaliToGregorian(jy: number, jm: number, jd: number): string {
  let year = jy + 1595;
  let days = -355668 + 365 * year + Math.floor(year / 33) * 8 + Math.floor(((year % 33) + 3) / 4) + jd
    + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const monthDays = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 1;
  while (gm <= 12 && gd > monthDays[gm]) { gd -= monthDays[gm]; gm++; }
  return [String(gy).padStart(4, "0"), String(gm).padStart(2, "0"), String(gd).padStart(2, "0")].join("-");
}

function normalizeDate(raw: string): string | null {
  const value = toLatinDigits(raw).replace(/[.]/g, "/");
  const match = value.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year >= 1200 && year < 1600) return jalaliToGregorian(year, month, day);
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

export function parseBankSms(rawText: string): ParsedBankSms {
  const text = toLatinDigits(rawText).replace(/[\u200c\u200f\u202a-\u202e]/g, " ");
  const dateMatch = text.match(/\b\d{4}[/-]\d{1,2}[/-]\d{1,2}\b/);
  const date = dateMatch ? normalizeDate(dateMatch[0]) : null;
  const cardSection = text.match(/(?:کارت|card)[^\d]{0,12}([\d*Xx -]{12,24})/i);
  const cardDigits = cardSection?.[1].replace(/\D/g, "") || "";
  const cardMatch = text.match(/(?:\*{2,}|x{2,}|کارت\s*(?:به\s*نام)?\s*)[\s-]*(\d{4})\b/i)
    || text.match(/(?:^|\D)(\d{4})\s*[- ]?\d{4}\s*[- ]?\d{4}\s*[- ]?(\d{4})(?:\D|$)/);
  const cardLast4 = cardDigits.length >= 4 ? cardDigits.slice(-4) : cardMatch ? (cardMatch[2] || cardMatch[1]) : null;
  const bankName = bankNames.find(([alias]) => new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(text))?.[1] || null;
  const type = /واریز|دریافت|افزایش موجودی|deposit|credited|credit/i.test(text)
    ? "income"
    : /برداشت|خرید|پرداخت|کسر|انتقال از|withdraw|debit|purchase/i.test(text)
      ? "expense" : null;

  const labeled = text.match(/(?:مبلغ(?:\s*تراکنش)?|برداشت|واریز|مبلغ\s*انتقال|amount)\s*[:：]?\s*([\d][\d,٬،.\s]{1,})/i);
  let amount = labeled ? normalizeAmount(labeled[1]) : null;
  if (!amount) {
    const amountSource = cardSection ? text.replace(cardSection[0], " ") : text;
    const candidates = [...amountSource.matchAll(/(?:^|\D)(\d[\d,٬،]{2,})(?:\s*(?:ریال|تومان|IRR| toman))?/g)]
      .map(match => normalizeAmount(match[1]))
      .filter((value): value is number => value !== null && value >= 100);
    if (candidates.length) amount = Math.max(...candidates);
  }
  const fingerprint = [type || "unknown", amount || "", date || "", cardLast4 || "", bankName || ""].join("|");
  const missing = [
    ...(amount ? [] : ["amount"]),
    ...(date ? [] : ["date"]),
    ...(type ? [] : ["type"]),
    ...(bankName ? [] : ["bank"]),
    ...(cardLast4 ? [] : ["card"])
  ];
  return { amount, date, bankName, cardLast4, type, fingerprint, missing };
}

export function guessAccount(accounts: PersonalAccount[], parsed: ParsedBankSms): PersonalAccount | null {
  if (parsed.cardLast4) {
    const byCard = accounts.find(account => account.cardLast4 === parsed.cardLast4);
    if (byCard) return byCard;
  }
  if (parsed.bankName) {
    const byBank = accounts.find(account => account.bankName.trim() && account.bankName.includes(parsed.bankName!.replace(/^بانک\s*/, "")));
    if (byBank) return byBank;
  }
  return accounts.length === 1 ? accounts[0] : null;
}

export function calculateAccountBalance(account: PersonalAccount, transactions: PersonalTransaction[]): number {
  return transactions.reduce((balance, item) => {
    if (item.accountId !== account.id || !Number.isFinite(item.amount) || item.amount <= 0) return balance;
    return balance + (item.type === "income" ? item.amount : -item.amount);
  }, Number.isFinite(account.openingBalance) ? account.openingBalance : 0);
}

export function calculatePersonalTotals(transactions: PersonalTransaction[]) {
  return transactions.reduce((totals, item) => {
    if (!Number.isFinite(item.amount) || item.amount <= 0) return totals;
    if (item.type === "income") totals.income += item.amount;
    else totals.expense += item.amount;
    return totals;
  }, { income: 0, expense: 0 });
}

export function transactionFingerprint(item: Pick<PersonalTransaction, "accountId" | "type" | "amount" | "date" | "desc">): string {
  return [item.accountId, item.type, Math.round(item.amount), item.date, item.desc.trim().toLowerCase().replace(/\s+/g, " ")].join("|");
}

export function isDuplicateTransaction(
  candidate: PersonalTransaction,
  existing: PersonalTransaction[]
): boolean {
  const fingerprint = candidate.fingerprint || transactionFingerprint(candidate);
  return existing.some(item => (item.fingerprint || transactionFingerprint(item)) === fingerprint);
}

export function analyzePersonalFinance(accounts: PersonalAccount[], transactions: PersonalTransaction[], asOfDate: string) {
  const todayExpenses = transactions.filter(item => item.type === "expense" && item.date === asOfDate);
  const todayTotal = todayExpenses.reduce((sum, item) => sum + item.amount, 0);
  const priorDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(asOfDate + "T12:00:00");
    date.setDate(date.getDate() - index - 1);
    const key = date.toISOString().slice(0, 10);
    return transactions.filter(item => item.type === "expense" && item.date === key).reduce((sum, item) => sum + item.amount, 0);
  });
  const priorAverage = priorDays.length ? priorDays.reduce((sum, value) => sum + value, 0) / priorDays.length : 0;
  const balances = accounts.map(account => ({ accountId: account.id, name: account.name, balance: calculateAccountBalance(account, transactions) }));
  const categoryTotals = transactions.filter(item => item.type === "expense").reduce<Record<string, number>>((totals, item) => {
    totals[item.category] = (totals[item.category] || 0) + item.amount;
    return totals;
  }, {});
  const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0] || null;
  const unusual = todayTotal > 0 && priorAverage > 0 && todayTotal >= priorAverage * 2.5;
  return { todayExpense: todayTotal, priorDailyAverage: Math.round(priorAverage), unusual, balances, topCategory };
}

export type SyncAdapter<T> = {
  read(): T | null;
  write(value: T): void;
  export(value: T): string;
  import(serialized: string): T;
};

export function createLocalSyncAdapter<T>(storage: Pick<Storage, "getItem" | "setItem">, key: string): SyncAdapter<T> {
  return {
    read() {
      try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
    },
    write(value) { storage.setItem(key, JSON.stringify(value)); },
    export(value) { return JSON.stringify({ schema: "homa-personal-finance", version: 1, exportedAt: new Date().toISOString(), data: value }, null, 2); },
    import(serialized) {
      const parsed = JSON.parse(serialized);
      if (!parsed || parsed.schema !== "homa-personal-finance" || parsed.version !== 1 || !parsed.data) throw new Error("invalid_backup");
      return parsed.data as T;
    }
  };
}

export type PersonalGoal = { id: string; title: string; targetAmount: number; currentAmount: number; deadline?: string };
export type PersonalObligation = {
  id: string;
  type: "bill" | "installment" | "debt" | "receivable";
  title: string;
  amount: number;
  dueDate: string;
  status: "open" | "paid" | "received";
};

export function buildPersonalFinanceInsights(
  accounts: PersonalAccount[],
  transactions: PersonalTransaction[],
  asOfDate: string,
  goals: PersonalGoal[] = [],
  obligations: PersonalObligation[] = []
) {
  const asOf = new Date(asOfDate + "T12:00:00");
  const monthStart = asOfDate.slice(0, 7) + "-01";
  const previousMonthDate = new Date(asOf.getFullYear(), asOf.getMonth() - 1, 1);
  const previousMonthKey = previousMonthDate.getFullYear() + "-" + String(previousMonthDate.getMonth() + 1).padStart(2, "0");
  const currentMonth = transactions.filter(item => item.date >= monthStart && item.date <= asOfDate);
  const previousMonth = transactions.filter(item => item.date.startsWith(previousMonthKey));
  const sum = (items: PersonalTransaction[], type: "income" | "expense") =>
    items.filter(item => item.type === type).reduce((total, item) => total + item.amount, 0);
  const monthIncome = sum(currentMonth, "income");
  const monthExpense = sum(currentMonth, "expense");
  const previousMonthExpense = sum(previousMonth, "expense");
  const elapsedDays = Math.max(1, asOf.getDate());
  const monthLength = new Date(asOf.getFullYear(), asOf.getMonth() + 1, 0).getDate();
  const remainingDays = Math.max(0, monthLength - asOf.getDate());
  const averageDailyExpense = monthExpense / elapsedDays;
  const averageDailyNet = (monthIncome - monthExpense) / elapsedDays;
  const accountBalances = accounts.map(account => ({
    accountId: account.id,
    name: account.name,
    balance: calculateAccountBalance(account, transactions)
  }));
  const totalBalance = accountBalances.reduce((total, account) => total + account.balance, 0);
  const categoryTotals = currentMonth.filter(item => item.type === "expense").reduce<Record<string, number>>((result, item) => {
    result[item.category] = (result[item.category] || 0) + item.amount;
    return result;
  }, {});
  const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0] || null;
  const recurringGroups = new Map<string, { type: "income" | "expense"; amount: number; dates: Set<string>; desc: string; category: string }>();
  for (const item of transactions) {
    const key = [item.type, Math.round(item.amount), item.desc.trim().toLowerCase(), item.category].join("|");
    const group = recurringGroups.get(key) || {
      type: item.type, amount: item.amount, dates: new Set<string>(),
      desc: item.desc.trim(), category: item.category
    };
    group.dates.add(item.date.slice(0, 7));
    recurringGroups.set(key, group);
  }
  const recurringPatterns = [...recurringGroups.values()].filter(group => group.dates.size >= 2);
  const recurringIncome = recurringPatterns.filter(group => group.type === "income");
  const fixedExpenses = recurringPatterns.filter(group => group.type === "expense");
  const subscriptions = fixedExpenses.filter(group => /اشتراک|subscription|عضویت|تمدید|stream|cloud|music/i.test(group.desc + " " + group.category));
  const duplicateKeys = new Set<string>();
  const duplicateTransactions = transactions.filter(item => {
    const key = transactionFingerprint(item);
    if (duplicateKeys.has(key)) return true;
    duplicateKeys.add(key);
    return false;
  });
  const upcomingObligations = obligations
    .filter(item => item.status === "open" && item.dueDate >= asOfDate && item.dueDate <= new Date(asOf.getTime() + 7 * 86400000).toISOString().slice(0, 10))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const todayExpense = transactions.filter(item => item.type === "expense" && item.date === asOfDate).reduce((total, item) => total + item.amount, 0);
  const priorDailyExpense = Array.from({ length: 7 }, (_, index) => { const day = new Date(asOf); day.setDate(day.getDate() - index - 1); const key = day.toISOString().slice(0, 10); return transactions.filter(item => item.type === "expense" && item.date === key).reduce((total, item) => total + item.amount, 0); });
  const priorDailyAverage = priorDailyExpense.reduce((total, value) => total + value, 0) / 7;
  const unusual = todayExpense > 0 && priorDailyAverage > 0 && todayExpense >= priorDailyAverage * 2.5;
  return {
    asOfDate,
    todayExpense,
    priorDailyAverage: Math.round(priorDailyAverage),
    unusual,
    monthIncome,
    monthExpense,
    previousMonthExpense,
    expenseChangePercent: previousMonthExpense > 0 ? Math.round((monthExpense - previousMonthExpense) / previousMonthExpense * 100) : null,
    topCategory,
    accountBalances,
    totalBalance,
    estimatedRemainingExpense: Math.round(averageDailyExpense * remainingDays),
    projectedMonthEndBalance: Math.round(totalBalance + averageDailyNet * remainingDays),
    savingsCapacity: Math.max(0, Math.round(monthIncome - monthExpense)),
    recurringIncome: recurringIncome.map(({ type, amount, desc, category }) => ({ type, amount, desc, category })),
    fixedExpenses: fixedExpenses.map(({ type, amount, desc, category }) => ({ type, amount, desc, category })),
    subscriptions: subscriptions.map(({ amount, desc, category }) => ({ amount, desc, category })),
    upcomingObligations,
    goals: goals.map(goal => ({
      ...goal,
      progressPercent: goal.targetAmount > 0 ? Math.min(100, Math.round(goal.currentAmount / goal.targetAmount * 100)) : 0,
      remainingAmount: Math.max(0, goal.targetAmount - goal.currentAmount)
    })),
    duplicateTransactions
  };
}

export function suggestPersonalCategory(description: string): string {
  const value = String(description || "").toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/حقوق|دستمزد|salary|payroll|واریز حقوق/, "حقوق"],
    [/سوپر|خواربار|غذا|رستوران|کافه|grocery|food|restaurant|coffee/, "خوراک"],
    [/تاکسی|اسنپ|تپسی|بنزین|سوخت|مترو|اتوبوس|transport|taxi|fuel/, "حمل‌ونقل"],
    [/اجاره|مسکن|شارژ ساختمان|rent|housing/, "خانه"],
    [/دارو|درمان|پزشک|بیمارستان|health|pharmacy|medical/, "سلامت"],
    [/مدرسه|دانشگاه|شهریه|کتاب|education|tuition/, "آموزش"],
    [/قبض|آب|برق|گاز|اینترنت|bill|utility/, "قبض"],
    [/اشتراک|تمدید|subscription|membership|streaming/, "اشتراک"]
  ];
  return rules.find(([pattern]) => pattern.test(value))?.[1] || "عمومی";
}
