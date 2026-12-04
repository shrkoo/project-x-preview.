import test from "node:test";
import assert from "node:assert/strict";
import {
  toLatinDigits, calculatePersonalLedger, parsePersonalBankSms,
  findDuplicatePersonalTransaction, analyzePersonalFinance,
  classifyPersonalCategory, buildAnonymousModelContext
} from "./personal-finance-engine.ts";

test("account balances use opening balance and only transactions linked to that account",()=>{
  const result=calculatePersonalLedger({
    currency:"USD",
    accounts:[
      {id:"bank-1",name:"Bank",currency:"USD",openingBalance:500,createdAt:"2026-01-01"},
      {id:"cash-1",name:"Cash",currency:"USD",openingBalance:100,createdAt:"2026-01-01"}
    ],
    transactions:[
      {id:"i1",accountId:"bank-1",type:"income",amount:200,category:"Salary",date:"2026-12-01",source:"manual",currency:"USD"},
      {id:"e1",accountId:"bank-1",type:"expense",amount:50,category:"Food",date:"2026-12-02",source:"sms",currency:"USD"},
      {id:"e2",accountId:"cash-1",type:"expense",amount:25,category:"Food",date:"2026-12-02",source:"manual",currency:"USD"},
      {id:"legacy",accountId:"missing-account",type:"income",amount:9999,category:"Other",date:"2026-12-02",source:"manual",currency:"USD"}
    ]
  });
  assert.equal(result.balances["bank-1"],650);
  assert.equal(result.balances["cash-1"],75);
  assert.equal(result.totalTrackedAccountBalance,725);
  assert.equal(result.income,200);
  assert.equal(result.expenses,75);
  assert.notEqual(result.totalTrackedAccountBalance,result.recordedNet);
});

test("bank SMS parsing handles Persian and Latin digits, bank, card and Gregorian date",()=>{
  const parsed=parsePersonalBankSms("بانک ملت\nبرداشت از کارت 6037********1234\nمبلغ: ۱,۲۵۰,۰۰۰ ریال\nتاریخ: 2026/12/03");
  assert.deepEqual(parsed,{amount:1250000,type:"expense",bankName:"ملت",last4:"1234",date:"2026-12-03",rawDate:"2026/12/03"});
  assert.equal(parsePersonalBankSms("Deposit amount 2,450.00 card ending in 5678 date 2026-12-02")?.type,"income");
  assert.equal(toLatinDigits("۱۲۳٤٥"),"12345");
});

test("bank SMS parser converts Persian Jalali dates and decimal amounts without confusing separators",()=>{
  const parsed=parsePersonalBankSms("برداشت مبلغ 2,450.50 بانک ملت کارت ****1234 تاریخ 1405/08/18");
  assert.equal(parsed?.amount,2450.5);
  assert.equal(parsed?.type,"expense");
  assert.equal(parsed?.bankName,"ملت");
  assert.equal(parsed?.last4,"1234");
  assert.equal(parsed?.date,"2026-11-09");
  const persian=parsePersonalBankSms("واریز مبلغ ۱٬۲۵۰٬۰۰۰ بانک ملی تاریخ ۱۴۰۵/۰۸/۱۸");
  assert.equal(persian?.amount,1250000);
  assert.equal(persian?.type,"income");
  assert.equal(persian?.date,"2026-11-09");
});

test("duplicate detection requires same account, type, amount, date and normalized description",()=>{
  const original={id:"1",accountId:"a",type:"expense",amount:100,date:"2026-12-03",desc:"Cafe",category:"Food",source:"manual",currency:"USD"};
  assert.equal(findDuplicatePersonalTransaction({...original,id:"new",desc:" cafe "},[original])?.id,"1");
  assert.equal(findDuplicatePersonalTransaction({...original,id:"new",accountId:"b"},[original]),null);
});

test("deterministic insights cover comparisons, anomalies, subscriptions, upcoming payments and savings capacity",()=>{
  const transactions=[
    {id:"salary",accountId:"bank",type:"income",amount:3000,category:"Salary",date:"2026-12-01",desc:"Salary",source:"manual",currency:"USD"},
    ...[1,2,3,4,5].map(i=>({id:"food"+i,accountId:"bank",type:"expense",amount:20,category:"Food",date:"2026-12-0"+i,desc:"Lunch",source:"manual",currency:"USD"})),
    ...["2026-09-10","2026-10-10","2026-11-10"].map((date,i)=>({id:"sub"+i,accountId:"bank",type:"expense",amount:15,category:"Subscription",date,desc:"Music",source:"manual",currency:"USD"})),
    {id:"big",accountId:"bank",type:"expense",amount:500,category:"Food",date:"2026-12-06",desc:"Large meal",source:"manual",currency:"USD"}
  ];
  const result=analyzePersonalFinance({
    currency:"USD",asOfDate:"2026-12-07",monthStart:"2026-12-01",monthEnd:"2026-12-31",
    accounts:[{id:"bank",name:"Bank",currency:"USD",openingBalance:1000,createdAt:"2026-01-01"}],
    transactions,commitments:[{id:"bill",title:"Electricity",amount:120,dueDate:"2026-12-15",status:"open",currency:"USD",accountId:"bank"}],
    savingsGoal:{target:5000,saved:1000}
  });
  assert.equal(result.currentMonth.income,3000);
  assert.equal(result.dailyPulse.todayExpenses,0);
  assert.equal(result.dailyPulse.yesterdayExpenses,500);
  assert.equal(result.savingsCoach.monthlySurplus,result.savingsCapacity);
  assert.equal(result.savingsCoach.status,"on_track");
  assert.equal(result.projectedAccountBalances.length,1);
  assert.ok(result.projectedAccountBalances[0].projectedBalance<result.projectedAccountBalances[0].currentBalance);
  assert.equal(result.upcomingReceivablesTotal,0);
  assert.ok(result.currentMonth.expenses>=600);
  assert.ok(result.topCategories[0].amount>=600);
  assert.equal(result.upcomingCommitments.length,1);
  assert.equal(result.savingsCapacity,Math.max(0,result.currentMonth.income-result.currentMonth.expenses));
  assert.equal(result.ledger.balances.bank,3355); // opening balance + all-time income - all-time expenses, including prior-month subscriptions
  assert.equal(result.upcomingWarnings.length,0);
  assert.ok(result.subscriptions.some(item=>item.desc==="Music"));
  assert.ok(result.unusualExpenses.some(item=>item.id==="big"));
});

test("model context is not created without explicit consent and contains no account names or transaction descriptions",()=>{
  const analysis=analyzePersonalFinance({
    currency:"USD",asOfDate:"2026-12-03",monthStart:"2026-12-01",monthEnd:"2026-12-31",
    accounts:[{id:"id-secret",name:"My private account",currency:"USD",openingBalance:50,createdAt:"2026-01-01"}],
    transactions:[{id:"id-tx",accountId:"cash",type:"expense",amount:5,category:"Food",date:"2026-12-02",desc:"Private shop",source:"manual",currency:"USD"}]
  });
  assert.equal(buildAnonymousModelContext({consent:false,currency:"USD",asOfDate:"2026-12-03",analysis}),null);
  const context=buildAnonymousModelContext({consent:true,currency:"USD",asOfDate:"2026-12-03",analysis,transactions:[{id:"id-tx",accountId:"id-secret",type:"expense",amount:5,category:"Food",date:"2026-12-02",desc:"Private shop",source:"manual",currency:"USD"}]});
  assert.ok(context);
  assert.equal(JSON.stringify(context).includes("My private account"),false);
  assert.equal(JSON.stringify(context).includes("Private shop"),false);
  assert.equal(context?.transactions[0].accountId,undefined);
  assert.equal(context?.transactions[0].desc,undefined);
});

test("category suggestion only returns a rule-based match",()=>{
  assert.equal(classifyPersonalCategory("Snapp taxi ride","expense"),"حمل‌ونقل");
  assert.equal(classifyPersonalCategory("unknown item","expense"),null);
});
