export type FinanceTransaction = {
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  category?: string;
  account?: string;
  fromAccount?: string;
  toAccount?: string;
};
export type FinanceAccount = { name: string; balance: number };
export type FinanceRecurringItem = { kind?: "income" | "expense"; amount: number; category?: string; frequency?: "weekly" | "monthly"; date?: string; lastGenerated?: string };
export type FinanceCommitment = { amount: number; dueDate: string; status: "open" | "paid"; kind?: string };
export type FinanceContextInput = {
  items: FinanceTransaction[];
  accounts: FinanceAccount[];
  commitments?: FinanceCommitment[];
  recurringItems?: FinanceRecurringItem[];
  currency: string;
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  monthlyBudget?: number | string;
  savingsGoal?: { target?: number; saved?: number; deadline?: string } | null;
  country?: string;
  calendar?: string;
  locale?: string;
  deep?: boolean;
  accountType?: "personal" | "business";
};

const validDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value + "T12:00:00Z"));
const finite = (value: unknown) => { const normalized = String(value ?? 0).replace(/[۰-۹]/gu, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/gu, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[,٬\s]/gu, "").replace(/[^0-9.+-]/gu, ""); const parsed = Number(normalized); return Number.isFinite(parsed) ? parsed : 0; };
const round = (value: number) => Math.round(value * 100) / 100;
const dayMs = 86400000;
const dayDiff = (a: string, b: string) => Math.max(0, Math.floor((Date.parse(b+"T12:00:00Z") - Date.parse(a+"T12:00:00Z")) / dayMs));
const addDays = (value: string, count: number) => new Date(Date.parse(value+"T12:00:00Z") + count*dayMs).toISOString().slice(0,10);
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
  return String(gy).padStart(4, "0") + "-" + String(gm).padStart(2, "0") + "-" + String(gd).padStart(2, "0");
}
function calendarMonthRange(value: string, calendar?: string): { start: string; end: string; key: string } {
  const date = new Date(value + "T12:00:00Z");
  if (calendar === "persian" && !Number.isNaN(date.getTime())) {
    try {
      const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", timeZone: "UTC" }).formatToParts(date);
      const year = Number(parts.find(part => part.type === "year")?.value);
      const month = Number(parts.find(part => part.type === "month")?.value);
      if (Number.isFinite(year) && Number.isFinite(month) && month >= 1 && month <= 12) {
        const nextYear = month === 12 ? year + 1 : year;
        const nextMonth = month === 12 ? 1 : month + 1;
        const start = jalaliToGregorian(year, month, 1);
        const nextStart = jalaliToGregorian(nextYear, nextMonth, 1);
        return { start, end: addDays(nextStart, -1), key: String(year) + "-" + String(month).padStart(2, "0") };
      }
    } catch { /* Fall back to the Gregorian calendar if Intl lacks Persian support. */ }
  }
  const start = value.slice(0, 7) + "-01";
  const nextDate = new Date(start + "T12:00:00Z");
  nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
  const nextStart = nextDate.toISOString().slice(0, 10);
  return { start, end: addDays(nextStart, -1), key: value.slice(0, 7) };
}

export function buildAssistantFinanceContext(input: FinanceContextInput) {
  const asOf = validDate(input.asOfDate) ? input.asOfDate : new Date().toISOString().slice(0,10);
  const calendarRange = calendarMonthRange(asOf, input.calendar);
  const start = input.calendar === "persian" ? calendarRange.start : validDate(input.periodStart) ? input.periodStart : calendarRange.start;
  const end = input.calendar === "persian" ? calendarRange.end : validDate(input.periodEnd) ? input.periodEnd : asOf;
  const windowDays = input.deep ? 365 : 90;
  const from = addDays(asOf, -(windowDays-1));
  const transactions = (Array.isArray(input.items) ? input.items : [])
    .filter(item => item && validDate(item.date) && item.date >= from && item.date <= asOf &&
      (item.kind === "income" || item.kind === "expense" || item.kind === "transfer") && finite(item.amount) > 0)
    .map(item => ({ amount: finite(item.amount), kind: item.kind, date: item.date, category: String(item.category || "Uncategorized").trim().slice(0,40), fromAccount: String(item.fromAccount || ""), toAccount: String(item.toAccount || "") }));
  const active = transactions.filter(item => item.kind !== "transfer" && !(item.fromAccount && item.toAccount && item.fromAccount !== item.toAccount));
  const transfersExcluded = transactions.length - active.length;
  const income = active.filter(item => item.kind === "income");
  const expenses = active.filter(item => item.kind === "expense");
  const sum = (rows: typeof active) => round(rows.reduce((total,item)=>total+item.amount,0));
  const categoryMap = new Map<string,number>();
  for (const item of expenses) categoryMap.set(item.category,(categoryMap.get(item.category)||0)+item.amount);
  const categoryTotals = [...categoryMap.entries()].map(([category,amount])=>({category,amount:round(amount),share:expenses.length?round(amount/sum(expenses)*100):0})).sort((a,b)=>b.amount-a.amount).slice(0,8);
  const monthlyMap = new Map<string,{income:number;expense:number;net:number;count:number}>();
  for (const item of active) {
    const key=calendarMonthRange(item.date,input.calendar).key, row=monthlyMap.get(key)||{income:0,expense:0,net:0,count:0};
    if(item.kind==="income"){row.income+=item.amount;row.net+=item.amount;} else {row.expense+=item.amount;row.net-=item.amount;}
    row.count+=1; monthlyMap.set(key,row);
  }
  const monthlyTrend=[...monthlyMap.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([month,row])=>({month,monthStart:input.calendar==="persian"?jalaliToGregorian(Number(month.slice(0,4)),Number(month.slice(5,7)),1):month+"-01",income:round(row.income),expense:round(row.expense),net:round(row.net),transactions:row.count}));
  const dailyMap = new Map<string,{income:number;expense:number;net:number;count:number}>();
  const weeklyMap = new Map<string,{income:number;expense:number;net:number;count:number}>();
  for (const item of active) {
    const dayRow=dailyMap.get(item.date)||{income:0,expense:0,net:0,count:0};
    if(item.kind==="income"){dayRow.income+=item.amount;dayRow.net+=item.amount;} else {dayRow.expense+=item.amount;dayRow.net-=item.amount;}
    dayRow.count+=1; dailyMap.set(item.date,dayRow);
    const weekday=new Date(item.date+"T12:00:00Z").getUTCDay();
    const weekStart=addDays(item.date,-((weekday+6)%7));
    const weekRow=weeklyMap.get(weekStart)||{income:0,expense:0,net:0,count:0};
    if(item.kind==="income"){weekRow.income+=item.amount;weekRow.net+=item.amount;} else {weekRow.expense+=item.amount;weekRow.net-=item.amount;}
    weekRow.count+=1; weeklyMap.set(weekStart,weekRow);
  }
  const dailyTrend=[...dailyMap.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(-30).map(([date,row])=>({date,income:round(row.income),expense:round(row.expense),net:round(row.net),transactions:row.count}));
  const weeklyTrend=[...weeklyMap.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([weekStart,row])=>({weekStart,income:round(row.income),expense:round(row.expense),net:round(row.net),transactions:row.count}));
  const effectiveEnd = end > asOf ? asOf : end;
  const periodLength=Math.max(1,dayDiff(start,effectiveEnd)+1);
  const previousStart=addDays(start,-periodLength), previousEnd=addDays(start,-1);
  const currentPeriod=active.filter(item=>item.date>=start&&item.date<=effectiveEnd);
  const previousPeriod=active.filter(item=>item.date>=previousStart&&item.date<=previousEnd);
  const totalsFor=(rows:typeof active)=>({income:sum(rows.filter(item=>item.kind==="income")),expense:sum(rows.filter(item=>item.kind==="expense")),net:round(sum(rows.filter(item=>item.kind==="income"))-sum(rows.filter(item=>item.kind==="expense"))),count:rows.length});
  const current=totalsFor(currentPeriod), previous=totalsFor(previousPeriod);
  const budget=finite(input.monthlyBudget);
  const monthStart=calendarRange.start;
  const daysInMonth=dayDiff(monthStart,addDays(calendarRange.end,1));
  const monthExpenses=sum(expenses.filter(item=>item.date>=monthStart&&item.date<=asOf));
  const elapsedMonth=Math.max(1,dayDiff(monthStart,asOf)+1);
  const remainingMonth=Math.max(0,daysInMonth-elapsedMonth);
  const dailyExpense=round(monthExpenses/elapsedMonth);
  const forecastBase=round(monthExpenses+dailyExpense*remainingMonth);
  const commitments=(input.commitments||[]).filter(item=>item&&item.status==="open"&&validDate(item.dueDate));
  const dueSoon=commitments.filter(item=>item.dueDate>=asOf&&dayDiff(asOf,item.dueDate)<=30);
  const overdueCommitments=commitments.filter(item=>item.dueDate<asOf);
  const dueDateMap=new Map<string,{count:number;amount:number}>();
  for(const item of commitments){const row=dueDateMap.get(item.dueDate)||{count:0,amount:0};row.count+=1;row.amount+=finite(item.amount);dueDateMap.set(item.dueDate,row);}
  const dueDateBuckets=[...dueDateMap.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(0,8).map(([dueDate,row])=>({dueDate,count:row.count,amount:round(row.amount)}));
  const commitmentKindMap=new Map<string,{count:number;amount:number}>();
  for(const item of commitments){const kind=String(item.kind||"bill");const row=commitmentKindMap.get(kind)||{count:0,amount:0};row.count+=1;row.amount+=finite(item.amount);commitmentKindMap.set(kind,row);}
  const commitmentKinds=[...commitmentKindMap.entries()].map(([kind,row])=>({kind,count:row.count,amount:round(row.amount)}));
  const recurringMap=new Map<string,{amount:number;count:number}>();
  for(const item of expenses){const key=item.category+"|"+Math.round(item.amount/100)*100;const row=recurringMap.get(key)||{amount:item.amount,count:0};row.count+=1;recurringMap.set(key,row);}
  const detectedRecurring=[...recurringMap.entries()].filter(([,row])=>row.count>=3).slice(0,6).map(([key,row])=>({kind:"expense" as const,category:key.split("|")[0],typicalAmount:round(row.amount),observations:row.count,frequency:"pattern",source:"pattern-detected"}));
  const configuredRecurring=(input.recurringItems||[]).filter(item=>item&&finite(item.amount)>0&&(item.kind==="income"||item.kind==="expense")).slice(0,12).map(item=>({kind:item.kind!,category:String(item.category||"Uncategorized").trim().slice(0,40),typicalAmount:round(finite(item.amount)),observations:1,frequency:item.frequency==="weekly"?"weekly":"monthly",source:"user-configured"}));
  const recurring=[...configuredRecurring,...detectedRecurring].slice(0,12);
  const anomalyCounts=new Map<string,number>();
  for(const item of expenses){
    const peer=expenses.filter(other=>other.category===item.category);
    if(peer.length<4) continue;
    const mean=peer.reduce((s,x)=>s+x.amount,0)/peer.length;
    const variance=peer.reduce((s,x)=>s+Math.pow(x.amount-mean,2),0)/peer.length;
    const sd=Math.sqrt(variance);
    if(sd>0&&item.amount>mean+2.5*sd) anomalyCounts.set(item.category,(anomalyCounts.get(item.category)||0)+1);
  }
  const anomalies=[...anomalyCounts.entries()].slice(0,5).map(([category,flaggedCount])=>({category,flaggedCount,reason:"Some recorded values are more than 2.5 standard deviations above this category’s observed mean. Review the source records."}));
  const accountBalances=(input.accounts||[]).filter(a=>a&&a.name&&a.balance!==undefined&&a.balance!==null&&Number.isFinite(finite(a.balance))).slice(0,30).map((a,i)=>({account:"Account "+(i+1),balance:round(finite(a.balance))}));
  const goal=input.savingsGoal&&finite(input.savingsGoal.target)>0?{target:round(finite(input.savingsGoal.target)),saved:round(finite(input.savingsGoal.saved)),progressPct:round(Math.min(100,finite(input.savingsGoal.saved)/finite(input.savingsGoal.target)*100)),deadline:validDate(input.savingsGoal.deadline)?input.savingsGoal.deadline:null}:null;
  const topTransactions=[...active].sort((a,b)=>b.amount-a.amount).slice(0,5).map(item=>({date:item.date,kind:item.kind,amount:item.amount,category:item.category}));
  const availableFrom=active.length?active.map(item=>item.date).sort()[0]:null;
  const availableTo=active.length?active.map(item=>item.date).sort().slice(-1)[0]:null;
  const formatNumber=(value:number)=>{try{return new Intl.NumberFormat(input.locale||undefined,{maximumFractionDigits:2}).format(value);}catch{return String(value);}};
  const formatAmount=(value:number)=>[formatNumber(value),String(input.currency||"").trim()].filter(Boolean).join(" ");
  const formatPercent=(value:number)=>formatNumber(value)+"%";
  const formatDate=(value:string|null|undefined)=>{if(!value)return null;const date=new Date(value+"T12:00:00Z");if(Number.isNaN(date.getTime()))return value;try{return new Intl.DateTimeFormat(input.locale||undefined,{dateStyle:"medium",calendar:input.calendar||undefined,timeZone:"UTC"}).format(date);}catch{return value;}};
  const formatted={
    totals:{income:formatAmount(sum(income)),expenses:formatAmount(sum(expenses)),net:formatAmount(round(sum(income)-sum(expenses)))},
    currentPeriod:{income:formatAmount(current.income),expense:formatAmount(current.expense),net:formatAmount(current.net),from:formatDate(start),to:formatDate(effectiveEnd)},
    previousEqualPeriod:{income:formatAmount(previous.income),expense:formatAmount(previous.expense),net:formatAmount(previous.net),from:formatDate(previousStart),to:formatDate(previousEnd)},
    accounts:accountBalances.map(item=>({account:item.account,balance:formatAmount(item.balance)})),
    expenseCategories:categoryTotals.map(item=>({category:item.category,amount:formatAmount(item.amount),share:formatPercent(item.share)})),
    budget:budget>0?{monthlyBudget:formatAmount(budget),monthExpenses:formatAmount(monthExpenses),remaining:formatAmount(round(budget-monthExpenses)),daysRemaining:remainingMonth}:null,
    savingsGoal:goal?{target:formatAmount(goal.target),saved:formatAmount(goal.saved),progress:formatPercent(goal.progressPct),deadline:formatDate(goal.deadline)}:null,
    commitments:{overdueCount:overdueCommitments.length,overdueAmount:formatAmount(round(overdueCommitments.reduce((total,item)=>total+finite(item.amount),0))),dueDateBuckets:dueDateBuckets.map(item=>({dueDate:formatDate(item.dueDate),count:item.count,amount:formatAmount(item.amount)})),byKind:commitmentKinds.map(item=>({kind:item.kind,count:item.count,amount:formatAmount(item.amount)}))},
    recurringPayments:recurring.map(item=>({kind:item.kind,category:item.category,typicalAmount:formatAmount(item.typicalAmount),frequency:item.frequency,source:item.source,observations:item.observations})),
    forecast:{recordedMonthExpenses:formatAmount(monthExpenses),dailyAverage:formatAmount(dailyExpense),projectedExpenses:formatAmount(forecastBase),min:formatAmount(round(forecastBase*.8)),max:formatAmount(round(forecastBase*1.2))},
    coverage:{from:formatDate(availableFrom||from),to:formatDate(availableTo||asOf),transactions:active.length,transfersExcluded}
  };
  const modelContext={
    scope:"Aggregated financial context only. No raw transaction titles, bank tokens, account identifiers or merchant details.",
    accountType:input.accountType||"unknown",
    currency:String(input.currency||"").slice(0,16),
    country:input.country||null,
    calendar:input.calendar||null,
    locale:input.locale||null,
    period:{from,to:asOf,days:windowDays,deep:Boolean(input.deep)},
    totals:{recordedIncome:sum(income),recordedExpenses:sum(expenses),recordedNet:round(sum(income)-sum(expenses)),transferCount:transactions.length-active.length,transactionCount:active.length},
    currentPeriod:{...current,start,end:effectiveEnd},
    previousEqualPeriod:{...previous,start:previousStart,end:previousEnd},
    accounts:accountBalances,
    expenseCategories:categoryTotals,
    dailyTrend,
    weeklyTrend,
    monthlyTrend,
    budget:budget>0?{monthlyBudget:budget,monthExpenses,remaining:round(budget-monthExpenses),daysRemaining:remainingMonth}:null,
    savingsGoal:goal,
    commitments:{openCount:commitments.length,overdueCount:overdueCommitments.length,overdueAmount:round(overdueCommitments.reduce((total,item)=>total+finite(item.amount),0)),dueWithin30Days:dueSoon.length,dueAmountWithin30Days:round(dueSoon.reduce((total,item)=>total+finite(item.amount),0)),dueDateBuckets,byKind:commitmentKinds},
    recurringPayments:recurring,
    anomalies,
    forecast:{period:"current calendar month",recordedMonthExpenses:monthExpenses,dailyAverage:dailyExpense,remainingDays:remainingMonth,projectedExpenses:forecastBase,min:round(forecastBase*.8),max:round(forecastBase*1.2),assumption:"Observed daily average continues; min/max are illustrative ±20% ranges, not guaranteed outcomes."},
    formatted,
    coverage:{requestedFrom:from,availableFrom,availableTo,transactions:active.length,transfersExcluded:transactions.length-active.length}
  };
  return {modelContext,topTransactions,transactionsCount:active.length,windowDays};
}
