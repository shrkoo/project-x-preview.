export type PersonalAccountRecord = {
  id: string;
  name: string;
  bankName?: string;
  currency: string;
  openingBalance: number;
  createdAt: string;
  openingDate?: string;
  type?: string;
  last4?: string;
};
export type PersonalTransactionRecord = {
  id: string;
  accountId: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  date: string;
  desc?: string;
  source: "manual" | "sms" | "voice" | "photo";
  currency: string;
  createdAt?: string;
  updatedAt?: string;
};
export type PersonalTransferRecord = {
  id: string;
  kind: "transfer";
  amount: number;
  date: string;
  fromAccountId: string;
  toAccountId: string;
  currency: string;
};
export type PersonalCommitmentRecord = {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  status: "open" | "paid";
  category?: string;
  accountId?: string;
  currency?: string;
  kind?: "bill" | "installment" | "debt" | "receivable";
};
export type PersonalFinanceInput = {
  accounts: PersonalAccountRecord[];
  transactions: PersonalTransactionRecord[];
  transfers?: PersonalTransferRecord[];
  commitments?: PersonalCommitmentRecord[];
  currency: string;
  asOfDate: string;
  monthStart: string;
  monthEnd: string;
  savingsGoal?: { target: number; saved: number; deadline?: string } | null;
  lowBalanceThreshold?: number;
};

export function toLatinDigits(value: unknown): string {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, digit => {
    const fa = "۰۱۲۳۴۵۶۷۸۹".indexOf(digit);
    return String(fa >= 0 ? fa : "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
  });
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function amount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function median(values: number[]): number {
  const sorted = values.filter(Number.isFinite).sort((a,b)=>a-b);
  if (!sorted.length) return 0;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m-1] + sorted[m]) / 2;
}
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
}
function addDays(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
function normalizeText(value: unknown): string {
  return String(value || "").normalize("NFKC").toLocaleLowerCase().replace(/[\s‌\-_.]/g,"").trim();
}
function parseSmsAmount(raw: string): number {
  let value = toLatinDigits(raw).replace(/[٬]/g, ",").replace(/٫/g, ".").replace(/[^0-9.,]/g, "");
  if (!value) return 0;
  const comma = value.lastIndexOf(",");
  const dot = value.lastIndexOf(".");
  let decimal = "";
  if (comma >= 0 && dot >= 0) decimal = comma > dot ? "," : ".";
  else if (comma >= 0 && value.length - comma - 1 > 0 && value.length - comma - 1 <= 2) decimal = ",";
  else if (dot >= 0 && value.length - dot - 1 > 0 && value.length - dot - 1 <= 2) decimal = ".";
  if (decimal) {
    const index = value.lastIndexOf(decimal);
    value = value.slice(0,index).replace(/[.,]/g,"") + "." + value.slice(index+1).replace(/[.,]/g,"");
  } else value = value.replace(/[.,]/g,"");
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= Number.MAX_SAFE_INTEGER ? parsed : 0;
}
function jalaliToGregorianDate(year: number, month: number, day: number): string | undefined {
  const breaks = [-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
  if (year < breaks[0] || year >= breaks[breaks.length-1] || month < 1 || month > 12 || day < 1) return undefined;
  const div = (a:number,b:number) => Math.floor(a/b);
  const mod = (a:number,b:number) => a - Math.floor(a/b)*b;
  let leapJ = -14, jp = breaks[0], jm = 0, jump = 0;
  for (let index=1; index<breaks.length; index++) {
    jm = breaks[index];
    jump = jm-jp;
    if (year < jm) break;
    leapJ += div(jump,33)*8 + div(mod(jump,33),4);
    jp = jm;
  }
  const n = year-jp;
  leapJ += div(n,33)*8 + div(mod(n,33)+3,4);
  if (mod(jump,33)===4 && jump-n===4) leapJ += 1;
  const gregorianYear = year+621;
  const leapG = div(gregorianYear,4)-div((div(gregorianYear,100)+1)*3,4)-150;
  const march = 20+leapJ-leapG;
  let leap = mod(mod(n+1,33)-1,4);
  if (leap===-1) leap=4;
  const maxDay = month<=6?31:month<=11?30:(leap===0?30:29);
  if (day>maxDay) return undefined;
  const offset = month<=6?(month-1)*31+day-1:186+(month-7)*30+day-1;
  const date = new Date(Date.UTC(gregorianYear,2,march+offset,12));
  return validDate(date.toISOString().slice(0,10))?date.toISOString().slice(0,10):undefined;
}

export function calculatePersonalLedger(input: Pick<PersonalFinanceInput,"accounts"|"transactions"|"transfers"|"currency">) {
  const accounts = Array.isArray(input.accounts) ? input.accounts : [];
  const transactions = Array.isArray(input.transactions) ? input.transactions : [];
  const transfers = Array.isArray(input.transfers) ? input.transfers : [];
  const balances: Record<string, number> = {};
  const accountsById = new Map(accounts.map(account => [account.id, account]));
  for (const account of accounts) {
    const opening = Number(account.openingBalance);
    balances[account.id] = Number.isFinite(opening) ? opening : 0;
  }
  for (const tx of transactions) {
    const value = amount(tx.amount);
    const account = tx.accountId ? accountsById.get(tx.accountId) : undefined;
    if (!value || !account || !validDate(tx.date)) continue;
    if (tx.currency !== account.currency) continue;
    if (account.openingDate && validDate(account.openingDate) && tx.date < account.openingDate) continue;
    if (tx.type === "income") balances[tx.accountId] += value;
    if (tx.type === "expense") balances[tx.accountId] -= value;
  }
  for (const transfer of transfers) {
    const value = amount(transfer.amount);
    const from = accountsById.get(transfer.fromAccountId);
    const to = accountsById.get(transfer.toAccountId);
    if (!value || !from || !to || from.id === to.id || from.currency !== to.currency) continue;
    if (transfer.currency !== from.currency || !validDate(transfer.date)) continue;
    if ((from.openingDate && validDate(from.openingDate) && transfer.date < from.openingDate)
      || (to.openingDate && validDate(to.openingDate) && transfer.date < to.openingDate)) continue;
    balances[from.id] -= value;
    balances[to.id] += value;
  }
  const byAccount = accounts.map(account=>({
    ...account,
    balance: Math.round((balances[account.id] || 0)*100)/100
  }));
  const currentTransactions = transactions.filter(tx => {
    const account = tx.accountId ? accountsById.get(tx.accountId) : undefined;
    return !!account && account.currency === input.currency && tx.currency === account.currency
      && validDate(tx.date) && amount(tx.amount)
      && (!account.openingDate || !validDate(account.openingDate) || tx.date >= account.openingDate);
  });
  const income = currentTransactions.filter(tx=>tx.type==="income").reduce((sum,tx)=>sum+amount(tx.amount),0);
  const expenses = currentTransactions.filter(tx=>tx.type==="expense").reduce((sum,tx)=>sum+amount(tx.amount),0);
  return {
    accounts: byAccount,
    balances,
    totalTrackedAccountBalance: byAccount.filter(account=>account.type!=="unassigned" && account.currency===input.currency).reduce((sum,account)=>sum+account.balance,0),
    income,
    expenses,
    recordedNet: income-expenses,
    transactionCount: currentTransactions.length
  };
}

export function classifyPersonalCategory(description: string, kind: "income"|"expense"): string | null {
  const text = normalizeText(description);
  const rules: Array<[RegExp,string]> = kind === "income" ? [
    [/حقوق|salary|payroll|دستمزد/,"حقوق"],
    [/فروش|sale|درآمدفروش/,"فروش"],
    [/سود|interest|dividend|بهره/,"سرمایه‌گذاری"],
    [/هدیه|gift|جایزه|bonus/,"هدیه"]
  ] : [
    [/سوپر|خواربار|market|grocery|restaurant|رستوران|کافه|food|غذا/,"خوراک"],
    [/taxi|تاکسی|uber|snapp|اسنپ|بنزین|fuel|مترو|حمل/,"حمل‌ونقل"],
    [/rent|اجاره|خانه|مسکن|شارژ ساختمان/,"خانه"],
    [/دارو|pharmacy|doctor|درمان|بیمارستان|سلامت/,"سلامت"],
    [/internet|اینترنت|موبایل|شارژ|قبض|electric|water|برق|آب/,"قبض"],
    [/shop|خرید|clothes|لباس|shopping/,"خرید"],
    [/subscription|اشتراک|netflix|spotify|youtube|عضویت/,"اشتراک"],
    [/school|دانشگاه|آموزش|course|کتاب/,"آموزش"]
  ];
  return rules.find(([pattern])=>pattern.test(text))?.[1] || null;
}

export function findDuplicatePersonalTransaction(
  candidate: Pick<PersonalTransactionRecord,"accountId"|"type"|"amount"|"date"|"desc">,
  existing: PersonalTransactionRecord[]
): PersonalTransactionRecord | null {
  const title = normalizeText(candidate.desc);
  return existing.find(item =>
    item.accountId === candidate.accountId &&
    item.type === candidate.type &&
    amount(item.amount) === amount(candidate.amount) &&
    item.date === candidate.date &&
    (!title || normalizeText(item.desc) === title)
  ) || null;
}

export function parsePersonalBankSms(message: string): {
  amount: number;
  type: "income"|"expense";
  bankName?: string;
  last4?: string;
  date?: string;
  rawDate?: string;
} | null {
  const text = toLatinDigits(message).normalize("NFKC");
  const isIncome = /واریز|دریافت|وصول|بستانکار|deposit|credited|received/i.test(text);
  const isExpense = /برداشت|خرید|پرداخت|انتقال|بدهکار|کسر|withdraw|debit|purchase|charged/i.test(text);
  if (isIncome === isExpense) return null;
  const patterns = [
    /(?:مبلغ(?:\s+تراکنش)?|به\s+مبلغ|amount)\s*[:：]?\s*([\d,٬،.]+)/i,
    /(?:برداشت|واریز|خرید|پرداخت|انتقال|credited|debited|charged)\s*[:：]?\s*([\d,٬،.]+)/i
  ];
  let rawAmount = "";
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) { rawAmount = match[1]; break; }
  }
  if (!rawAmount) {
    const candidates = [...text.matchAll(/\d[\d,٬،.\s]{1,18}\d|\d+/g)]
      .map(match=>match[0].replace(/[\s,٬،.]/g,""))
      .filter(value=>value.length>=2 && value.length<=15 && Number.isSafeInteger(Number(value)) && Number(value)>0);
    rawAmount = candidates.sort((a,b)=>b.length-a.length)[0] || "";
  }
  const value = parseSmsAmount(rawAmount);
  if (!Number.isFinite(value) || value<=0) return null;
  const last4 = text.match(/(?:\*{2,}|x{2,}|×{2,})\s*(\d{4})/i)?.[1]
    || text.match(/(?:کارت|شماره\s*کارت|card|ending(?:\s+in)?)\s*[:：\-]*\s*(?:\d{0,8}[\*x×]{2,}\s*)?(\d{4})/i)?.[1];
  const banks: Array<[RegExp,string]> = [
    [/بانک\s*ملت|\bmellat\b/i,"ملت"],[/بانک\s*ملی|\bmelli\b/i,"ملی"],
    [/بانک\s*صادرات|\bsaderat\b/i,"صادرات"],[/بانک\s*تجارت|\btejarat\b/i,"تجارت"],
    [/بانک\s*سامان|\bsaman\b/i,"سامان"],[/بانک\s*پاسارگاد|\bpasargad\b/i,"پاسارگاد"],
    [/بانک\s*پارسیان|\bparsian\b/i,"پارسیان"],[/بانک\s*کشاورزی|\bkeshavarzi\b/i,"کشاورزی"],
    [/بانک\s*رفاه|\brefah\b/i,"رفاه"],[/بانک\s*آینده|\bayandeh\b/i,"آینده"],
    [/بانک\s*شهر|\bshahr\b/i,"شهر"],[/بانک\s*سپه|\bsepah\b/i,"سپه"],
    [/بلوبانک|\bblu\s*bank\b/i,"بلوبانک"],[/بانک\s*رسالت|\bresalat\b/i,"رسالت"]
  ];
  const bankName = banks.find(([pattern])=>pattern.test(text))?.[1];
  const dateMatch = text.match(/(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)
    || text.match(/(?<!\d)(13\d{2}|14\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
  let date: string | undefined;
  let rawDate: string | undefined;
  if (dateMatch) {
    rawDate = dateMatch[0];
    const year = Number(dateMatch[1]), month = Number(dateMatch[2]), day = Number(dateMatch[3]);
    if (year>=1900 && month>=1 && month<=12 && day>=1 && day<=31) {
      const candidate = String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
      if (validDate(candidate)) date = candidate;
    } else if (year>=1200 && year<=1599) {
      date = jalaliToGregorianDate(year,month,day);
    }
  }
  return { amount:value, type:isIncome?"income":"expense", ...(bankName?{bankName}:{}), ...(last4?{last4}:{}), ...(date?{date}:{}), ...(rawDate?{rawDate}:{}) };
}

export function analyzePersonalFinance(input: PersonalFinanceInput) {
  const ledger = calculatePersonalLedger(input);
  const items = input.transactions.filter(tx=>tx.currency===input.currency && validDate(tx.date) && amount(tx.amount) && tx.date<=input.asOfDate);
  const inPeriod = items.filter(tx=>tx.date>=input.monthStart && tx.date<=input.asOfDate);
  const previousStart = input.monthStart.slice(0,8) + "01";
  const previousMonthDate = new Date(input.monthStart+"T12:00:00Z");
  previousMonthDate.setUTCMonth(previousMonthDate.getUTCMonth()-1);
  const previousMonthStart = previousMonthDate.toISOString().slice(0,8)+"01";
  const previousMonthEnd = addDays(input.monthStart,-1);
  const elapsed = Math.max(1,dayDiff(input.monthStart,input.asOfDate)+1);
  const previousComparableEnd = [addDays(previousMonthStart,elapsed-1),previousMonthEnd].sort()[0];
  const previousExpenses = items.filter(tx=>tx.type==="expense"&&tx.date>=previousMonthStart&&tx.date<=previousComparableEnd);
  const currentIncome = inPeriod.filter(tx=>tx.type==="income").reduce((s,tx)=>s+amount(tx.amount),0);
  const currentExpenses = inPeriod.filter(tx=>tx.type==="expense").reduce((s,tx)=>s+amount(tx.amount),0);
  const previousExpenseTotal = previousExpenses.reduce((s,tx)=>s+amount(tx.amount),0);
  const categoryTotals = new Map<string,number>();
  for (const tx of inPeriod.filter(tx=>tx.type==="expense")) categoryTotals.set(tx.category||"سایر",(categoryTotals.get(tx.category||"سایر")||0)+amount(tx.amount));
  const topCategories = [...categoryTotals].map(([category,total])=>({category,amount:total})).sort((a,b)=>b.amount-a.amount);
  const recentExpense = items.filter(tx=>tx.type==="expense"&&dayDiff(tx.date,input.asOfDate)>=0&&dayDiff(tx.date,input.asOfDate)<30);
  const unusualExpenses = inPeriod.filter(tx=>tx.type==="expense").flatMap(tx=>{
    const baseline = median(recentExpense.filter(other=>other.category===tx.category&&other.id!==tx.id).map(other=>amount(other.amount)));
    return baseline>0&&amount(tx.amount)>=baseline*3?[{id:tx.id,desc:tx.desc||tx.category,category:tx.category,amount:amount(tx.amount),baseline,multiple:Math.round(amount(tx.amount)/baseline*10)/10}]:[];
  }).slice(0,8);
  const duplicateGroups = new Map<string,PersonalTransactionRecord[]>();
  for(const tx of items){
    const key=[tx.accountId,tx.type,tx.amount,tx.date,normalizeText(tx.desc)].join("|");
    const group=duplicateGroups.get(key)||[];group.push(tx);duplicateGroups.set(key,group);
  }
  const possibleDuplicates = [...duplicateGroups.values()].filter(group=>group.length>1).map(group=>({transactionIds:group.map(tx=>tx.id),amount:group[0].amount,date:group[0].date,desc:group[0].desc||""}));
  const recurringGroups = new Map<string,PersonalTransactionRecord[]>();
  for(const tx of items.filter(item=>item.type==="expense")){
    const key=[normalizeText(tx.desc),tx.category,tx.accountId].join("|");
    const group=recurringGroups.get(key)||[];group.push(tx);recurringGroups.set(key,group);
  }
  const subscriptions = [...recurringGroups.values()].flatMap(group=>{
    if(group.length<3)return [];
    const ordered=[...group].sort((a,b)=>a.date.localeCompare(b.date));
    const intervals=ordered.slice(1).map((item,index)=>dayDiff(ordered[index].date,item.date));
    const typical=median(intervals);
    if(typical<20||typical>40)return [];
    return [{desc:ordered[0].desc||ordered[0].category,category:ordered[0].category,accountId:ordered[0].accountId,occurrences:ordered.length,typicalAmount:median(ordered.map(item=>amount(item.amount))),estimatedMonthlyCost:Math.round(median(ordered.map(item=>amount(item.amount))))}];
  }).sort((a,b)=>b.estimatedMonthlyCost-a.estimatedMonthlyCost).slice(0,10);
  const daysInMonth = Math.max(1,dayDiff(input.monthStart,input.monthEnd)+1);
  const daysRemaining = Math.max(0,dayDiff(input.asOfDate,input.monthEnd));
  const avgDailyExpense = currentExpenses/elapsed;
  const projectedExpense = Math.round((currentExpenses+avgDailyExpense*daysRemaining)*100)/100;
  const upcoming = (input.commitments||[]).filter(item=>item.status==="open"&&validDate(item.dueDate)&&item.dueDate>=input.asOfDate&&item.dueDate<=addDays(input.asOfDate,14)&&amount(item.amount)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const upcomingInCurrency = upcoming.filter(item=>!item.currency||item.currency===input.currency);
  const upcomingTotal = upcomingInCurrency.filter(item=>item.kind!=="receivable").reduce((s,item)=>s+amount(item.amount),0);
  const upcomingReceivablesTotal = upcomingInCurrency.filter(item=>item.kind==="receivable").reduce((s,item)=>s+amount(item.amount),0);
  const savingsCapacity = Math.max(0,currentIncome-currentExpenses);
  const goal = input.savingsGoal&&amount(input.savingsGoal.target)?{
    target:amount(input.savingsGoal.target),saved:amount(input.savingsGoal.saved),
    remaining:Math.max(0,amount(input.savingsGoal.target)-amount(input.savingsGoal.saved)),
    progressPercent:Math.min(100,Math.round(amount(input.savingsGoal.saved)/amount(input.savingsGoal.target)*1000)/10),
    estimatedMonths:savingsCapacity>0?Math.ceil(Math.max(0,amount(input.savingsGoal.target)-amount(input.savingsGoal.saved))/savingsCapacity):null
  }:null;
  const todayExpenses = items.filter(tx => tx.type === "expense" && tx.date === input.asOfDate).reduce((sum, tx) => sum + amount(tx.amount), 0);
  const yesterdayDate = addDays(input.asOfDate, -1);
  const yesterdayExpenses = items.filter(tx => tx.type === "expense" && tx.date === yesterdayDate).reduce((sum, tx) => sum + amount(tx.amount), 0);
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(input.asOfDate, index - 6);
    const total = items.filter(tx => tx.type === "expense" && tx.date === date).reduce((sum, tx) => sum + amount(tx.amount), 0);
    return { date, expenses: total };
  });
  const lowThreshold = amount(input.lowBalanceThreshold);
  const lowBalanceAccounts = ledger.accounts.filter(account=>account.currency===input.currency&&account.type!=="unassigned"&&(account.balance<0||(lowThreshold>0&&account.balance<lowThreshold)));
  const upcomingWarnings = upcoming.filter(item=>item.kind!=="receivable"&&(item.currency===input.currency||!item.currency)).flatMap(item=>{
    const account = item.accountId?ledger.accounts.find(row=>row.id===item.accountId):null;
    return account&&account.balance<amount(item.amount)?[{id:item.id,title:item.title,dueDate:item.dueDate,amount:amount(item.amount),accountName:account.name,shortfall:amount(item.amount)-account.balance}]:[];
  });
  const projectedAccountBalances = ledger.accounts.filter(account=>account.currency===input.currency&&account.type!=="unassigned").map(account=>{
    const accountExpenses=inPeriod.filter(tx=>tx.type==="expense"&&tx.accountId===account.id).reduce((sum,tx)=>sum+amount(tx.amount),0);
    const expectedRemainingExpense=Math.round(accountExpenses/elapsed*daysRemaining*100)/100;
    return {accountId:account.id,name:account.name,currency:account.currency,currentBalance:account.balance,expectedRemainingExpense,projectedBalance:Math.round((account.balance-expectedRemainingExpense)*100)/100};
  });
  const recordedCreditLiabilities=ledger.accounts.filter(account=>account.type==="credit"&&account.balance<0).reduce((sum,account)=>sum+Math.abs(account.balance),0);
  const upcomingDebtAndInstallments=upcoming.filter(item=>item.kind==="debt"||item.kind==="installment").reduce((sum,item)=>sum+amount(item.amount),0);
  const savingsCoach={
    monthlySurplus:savingsCapacity,
    goalRemaining:goal?.remaining??null,
    estimatedMonthsAtCurrentSurplus:goal?.estimatedMonths??null,
    status:savingsCapacity>0?(goal?"on_track":"surplus_available"):"no_monthly_surplus"
  };
  return {
    ledger,
    currentMonth:{income:currentIncome,expenses:currentExpenses,net:currentIncome-currentExpenses,transactionCount:inPeriod.length},
    dailyPulse:{todayExpenses,yesterdayExpenses,changePercent:yesterdayExpenses>0?Math.round((todayExpenses-yesterdayExpenses)/yesterdayExpenses*1000)/10:null,lastSevenDays},
    previousComparable:{start:previousMonthStart,end:previousComparableEnd,expenses:previousExpenseTotal,changePercent:previousExpenseTotal>0?Math.round((currentExpenses-previousExpenseTotal)/previousExpenseTotal*1000)/10:null},
    topCategories,
    unusualExpenses,
    possibleDuplicates,
    subscriptions,
    recurringIncomeCandidates: (() => {
      const groups = new Map<string, PersonalTransactionRecord[]>();
      for (const tx of items.filter(item => item.type === "income")) {
        const key = [normalizeText(tx.desc), tx.category, tx.accountId].join("|");
        const group = groups.get(key) || [];
        group.push(tx);
        groups.set(key, group);
      }
      return [...groups.values()].flatMap(group => {
        if (group.length < 3) return [];
        const ordered = [...group].sort((a,b) => a.date.localeCompare(b.date));
        const intervals = ordered.slice(1).map((item,index) => dayDiff(ordered[index].date,item.date));
        const typical = median(intervals);
        if (typical < 6 || typical > 40) return [];
        return [{ description: ordered[0].desc || ordered[0].category, category: ordered[0].category, accountId: ordered[0].accountId, occurrences: ordered.length, typicalIntervalDays: Math.round(typical), typicalAmount: median(ordered.map(item => amount(item.amount))) }];
      }).slice(0,8);
    })(),
    upcomingCommitments:upcoming,
    upcomingCommitmentsTotal:upcomingTotal,
    upcomingReceivablesTotal,
    projectedMonthExpense:projectedExpense,
    estimatedRemainingExpense:Math.max(0,projectedExpense-currentExpenses),
    averageDailyExpense:Math.round(avgDailyExpense*100)/100,
    daysRemaining,
    savingsCapacity,
    savingsGoal:goal,
    lowBalanceAccounts,
    upcomingWarnings,
    projectedAccountBalances,
    recordedCreditLiabilities,
    upcomingDebtAndInstallments,
    savingsCoach,
    dataCoverage:{recordCount:items.length,accountCount:input.accounts.length,daysElapsed:elapsed,daysInMonth}
  };
}

export function buildAnonymousModelContext(input: {
  consent: boolean;
  currency: string;
  asOfDate: string;
  analysis: ReturnType<typeof analyzePersonalFinance>;
  transactions?: PersonalTransactionRecord[];
  syncStatus?: string;
  periodStart?: string;
  periodEnd?: string;
  monthlyBudget?: number;
  categoryBudgets?: Record<string, number>;
}) {
  if (!input.consent) return null;
  const accountsById = new Map(input.analysis.ledger.accounts.map(account => [account.id, account]));
  const records = (Array.isArray(input.transactions) ? input.transactions : []).filter(item => {
    const account = item?.accountId ? accountsById.get(item.accountId) : undefined;
    return !!account && account.currency === item.currency && validDate(item.date) && item.date <= input.asOfDate && amount(item.amount) > 0;
  });
  const currencyTotals = new Map<string,{income:number;expenses:number;transactionCount:number}>();
  const monthly = new Map<string,{currency:string;month:string;income:number;expenses:number;transactionCount:number}>();
  const categories = new Map<string,{currency:string;category:string;amount:number;count:number}>();
  for (const item of records) {
    const currency = item.currency;
    const value = amount(item.amount);
    const totals = currencyTotals.get(currency) || {income:0,expenses:0,transactionCount:0};
    if (item.type === "income") totals.income += value;
    else totals.expenses += value;
    totals.transactionCount += 1;
    currencyTotals.set(currency,totals);
    const monthKey = currency + "|" + item.date.slice(0,7);
    const month = monthly.get(monthKey) || {currency,month:item.date.slice(0,7),income:0,expenses:0,transactionCount:0};
    if (item.type === "income") month.income += value;
    else month.expenses += value;
    month.transactionCount += 1;
    monthly.set(monthKey,month);
    if (item.type === "expense") {
      const category = String(item.category || "Other").slice(0,40);
      const categoryKey = currency + "|" + category;
      const total = categories.get(categoryKey) || {currency,category,amount:0,count:0};
      total.amount += value;
      total.count += 1;
      categories.set(categoryKey,total);
    }
  }
  const allTimeTotalsByCurrency = Object.fromEntries([...currencyTotals.entries()].map(([currency,value])=>[currency,{
    income:Math.round(value.income*100)/100,expenses:Math.round(value.expenses*100)/100,
    net:Math.round((value.income-value.expenses)*100)/100,transactionCount:value.transactionCount
  }]));
  const historicalMonthlySummary = [...monthly.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.currency.localeCompare(b.currency)).map(item=>({
    currency:item.currency,month:item.month,income:Math.round(item.income*100)/100,
    expenses:Math.round(item.expenses*100)/100,net:Math.round((item.income-item.expenses)*100)/100,
    transactionCount:item.transactionCount
  }));
  const categoriesByCurrency = new Map<string,Array<{currency:string;category:string;amount:number;count:number}>>();
  for (const item of categories.values()) {
    const group = categoriesByCurrency.get(item.currency) || [];
    group.push(item);
    categoriesByCurrency.set(item.currency,group);
  }
  const historicalCategorySummary = [...categoriesByCurrency.entries()].flatMap(([currency,items])=>items.sort((a,b)=>b.amount-a.amount).slice(0,10).map(item=>({
    currency,category:item.category,amount:Math.round(item.amount*100)/100,count:item.count
  })));
  const expensesByCurrency = new Map<string,PersonalTransactionRecord[]>();
  for (const item of records.filter(record=>record.type==="expense")) {
    const group = expensesByCurrency.get(item.currency) || [];
    group.push(item);
    expensesByCurrency.set(item.currency,group);
  }
  const largestExpenses = [...expensesByCurrency.entries()].flatMap(([currency,items])=>items.sort((a,b)=>amount(b.amount)-amount(a.amount)).slice(0,10).map(item=>({
    currency,date:item.date,amount:amount(item.amount),category:String(item.category||"Other").slice(0,40)
  })));
  const currentPeriodTotalsByCurrency = {
    [input.currency]:{
      income:input.analysis.currentMonth.income,
      expenses:input.analysis.currentMonth.expenses,
      net:input.analysis.currentMonth.net
    }
  };
  const recurringIncomeCandidates = input.analysis.recurringIncomeCandidates.map(item=>({
    category:item.category,occurrences:item.occurrences,typicalIntervalDays:item.typicalIntervalDays,typicalAmount:item.typicalAmount
  }));
  const recurringExpenseCandidates = input.analysis.subscriptions.map(item=>({
    category:item.category,occurrences:item.occurrences,typicalAmount:item.typicalAmount,estimatedMonthlyCost:item.estimatedMonthlyCost
  }));
  return {
    accountType:"personal",
    currency:input.currency,
    period:{asOfDate:input.asOfDate,start:input.periodStart||null,end:input.periodEnd||null},
    dataAvailability:{syncStatus:input.syncStatus||"unknown",validTransactionCount:records.length,allTimeRecordCount:records.length,trackedAccountCount:input.analysis.dataCoverage.accountCount},
    totalsScope:"all_available_history",
    totalsByCurrency:allTimeTotalsByCurrency,
    currentPeriodTotalsByCurrency,
    monthTotals:input.analysis.currentMonth,
    monthComparison:input.analysis.previousComparable,
    historicalMonthlySummary,
    historicalCategorySummary,
    largestExpenses,
    dailyPulse:input.analysis.dailyPulse,
    categories:input.analysis.topCategories.slice(0,8),
    accountBalances:input.analysis.ledger.accounts.map(account=>({balance:account.balance,currency:account.currency,type:account.type})),
    upcomingPayments:{
      count:input.analysis.upcomingCommitments.filter(item=>item.kind!=="receivable").length,
      total:input.analysis.upcomingCommitmentsTotal,
      receivablesCount:input.analysis.upcomingCommitments.filter(item=>item.kind==="receivable").length,
      receivablesTotal:input.analysis.upcomingReceivablesTotal,
      warningCount:input.analysis.upcomingWarnings.length,
      dueDates:input.analysis.upcomingCommitments.filter(item=>item.kind!=="receivable").map(item=>({dueDate:item.dueDate,amount:item.amount,currency:item.currency||input.currency})),
      receivableDueDates:input.analysis.upcomingCommitments.filter(item=>item.kind==="receivable").map(item=>({dueDate:item.dueDate,amount:item.amount,currency:item.currency||input.currency}))
    },
    estimatedRemainingExpense:input.analysis.estimatedRemainingExpense,
    projectedMonthExpense:input.analysis.projectedMonthExpense,
    projectedAccountBalances:input.analysis.projectedAccountBalances.map(account=>({currency:account.currency,currentBalance:account.currentBalance,expectedRemainingExpense:account.expectedRemainingExpense,projectedBalance:account.projectedBalance})),
    recordedCreditLiabilities:input.analysis.recordedCreditLiabilities,
    upcomingDebtAndInstallments:input.analysis.upcomingDebtAndInstallments,
    savingsCapacity:input.analysis.savingsCapacity,
    savingsGoal:input.analysis.savingsGoal,
    savingsCoach:input.analysis.savingsCoach,
    budgetStatus:input.monthlyBudget&&input.monthlyBudget>0?{
      monthlyLimit:input.monthlyBudget,spent:input.analysis.currentMonth.expenses,
      remaining:Math.max(0,input.monthlyBudget-input.analysis.currentMonth.expenses),
      usedPercent:Math.round(input.analysis.currentMonth.expenses/input.monthlyBudget*1000)/10,
      categories:input.analysis.topCategories.slice(0,8).map(item=>({category:item.category,spent:item.amount,limit:Number(input.categoryBudgets?.[item.category])||null}))
    }:null,
    personalInsights:{
      dailyPulse:input.analysis.dailyPulse,
      previousComparable:input.analysis.previousComparable,
      recurringIncomeCandidates,
      recurringExpenseCandidates,
      unusualExpenseCount:input.analysis.unusualExpenses.length,
      possibleDuplicateCount:input.analysis.possibleDuplicates.length,
      upcomingWarningCount:input.analysis.upcomingWarnings.length
    },
    recurringIncomeCandidates,
    recurringExpenseCandidates,
    unusualExpenseCount:input.analysis.unusualExpenses.length,
    possibleDuplicateCount:input.analysis.possibleDuplicates.length,
    transactions:records.filter(item=>item.currency===input.currency).slice(-120).map(item=>({
      date:item.date,type:item.type,amount:amount(item.amount),category:String(item.category||"Other").slice(0,40)
    }))
  };
}) {
  if (!input.consent) return null;
  return {
    accountType:"personal",
    currency:input.currency,
    period:{asOfDate:input.asOfDate,start:input.periodStart||null,end:input.periodEnd||null},
    dataAvailability:{syncStatus:input.syncStatus||"unknown",validTransactionCount:input.analysis.dataCoverage.recordCount,trackedAccountCount:input.analysis.dataCoverage.accountCount},
    monthTotals:input.analysis.currentMonth,
    monthComparison:input.analysis.previousComparable,
    totalsByCurrency:{[input.currency]:{income:input.analysis.currentMonth.income,expenses:input.analysis.currentMonth.expenses,net:input.analysis.currentMonth.net}},
    historicalMonthlySummary:[
      {period:"current",start:input.periodStart||null,end:input.asOfDate,income:input.analysis.currentMonth.income,expenses:input.analysis.currentMonth.expenses,net:input.analysis.currentMonth.net},
      {period:"previous_comparable",start:input.analysis.previousComparable.start,end:input.analysis.previousComparable.end,expenses:input.analysis.previousComparable.expenses}
    ],
    historicalCategorySummary:input.analysis.topCategories.slice(0,8),
    dailyPulse:input.analysis.dailyPulse,
    categories:input.analysis.topCategories.slice(0,5),
    accountBalances:input.analysis.ledger.accounts.map(account=>({balance:account.balance,currency:account.currency,type:account.type})),
    upcomingPayments:{count:input.analysis.upcomingCommitments.filter(item=>item.kind!=="receivable").length,total:input.analysis.upcomingCommitmentsTotal,receivablesCount:input.analysis.upcomingCommitments.filter(item=>item.kind==="receivable").length,receivablesTotal:input.analysis.upcomingReceivablesTotal,warningCount:input.analysis.upcomingWarnings.length,dueDates:input.analysis.upcomingCommitments.filter(item=>item.kind!=="receivable").map(item=>({dueDate:item.dueDate,amount:item.amount,currency:item.currency||input.currency})),receivableDueDates:input.analysis.upcomingCommitments.filter(item=>item.kind==="receivable").map(item=>({dueDate:item.dueDate,amount:item.amount,currency:item.currency||input.currency}))},
    estimatedRemainingExpense:input.analysis.estimatedRemainingExpense,
    projectedMonthExpense:input.analysis.projectedMonthExpense,
    projectedAccountBalances:input.analysis.projectedAccountBalances.map(account=>({currency:account.currency,currentBalance:account.currentBalance,expectedRemainingExpense:account.expectedRemainingExpense,projectedBalance:account.projectedBalance})),
    recordedCreditLiabilities:input.analysis.recordedCreditLiabilities,
    upcomingDebtAndInstallments:input.analysis.upcomingDebtAndInstallments,
    savingsCapacity:input.analysis.savingsCapacity,
    savingsGoal:input.analysis.savingsGoal,
    savingsCoach:input.analysis.savingsCoach,
    budgetStatus:input.monthlyBudget&&input.monthlyBudget>0?{
      monthlyLimit:input.monthlyBudget,spent:input.analysis.currentMonth.expenses,
      remaining:Math.max(0,input.monthlyBudget-input.analysis.currentMonth.expenses),
      usedPercent:Math.round(input.analysis.currentMonth.expenses/input.monthlyBudget*1000)/10,
      categories:input.analysis.topCategories.slice(0,8).map(item=>({category:item.category,spent:item.amount,limit:Number(input.categoryBudgets?.[item.category])||null}))
    }:null,
    personalInsights:{
      dailyPulse:input.analysis.dailyPulse,
      previousComparable:input.analysis.previousComparable,
      recurringIncomeCandidates:input.analysis.recurringIncomeCandidates.map(item=>({category:item.category,occurrences:item.occurrences,typicalIntervalDays:item.typicalIntervalDays,typicalAmount:item.typicalAmount})),
      recurringExpenseCandidates:input.analysis.subscriptions.map(item=>({category:item.category,occurrences:item.occurrences,typicalAmount:item.typicalAmount,estimatedMonthlyCost:item.estimatedMonthlyCost})),
      unusualExpenseCount:input.analysis.unusualExpenses.length,
      possibleDuplicateCount:input.analysis.possibleDuplicates.length,
      upcomingWarningCount:input.analysis.upcomingWarnings.length
    },
    recurringIncomeCandidates:input.analysis.recurringIncomeCandidates.map(item=>({category:item.category,occurrences:item.occurrences,typicalIntervalDays:item.typicalIntervalDays,typicalAmount:item.typicalAmount})),
    recurringExpenseCandidates:input.analysis.subscriptions.map(item=>({category:item.category,occurrences:item.occurrences,typicalAmount:item.typicalAmount,estimatedMonthlyCost:item.estimatedMonthlyCost})),
    unusualExpenseCount:input.analysis.unusualExpenses.length,
    possibleDuplicateCount:input.analysis.possibleDuplicates.length,
    transactions:(Array.isArray(input.transactions)?input.transactions:[]).filter(item => item && item.currency === input.currency && validDate(item.date) && item.date <= input.asOfDate && amount(item.amount)).slice(-120).map(item => ({
      date:item.date,type:item.type,amount:amount(item.amount),category:String(item.category||"Other").slice(0,40)
    }))
  };
}
