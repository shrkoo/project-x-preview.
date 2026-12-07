export type OfflineFinanceItem = {
  amount: number;
  kind: "income" | "expense" | "transfer";
  date?: string;
  title?: string;
  category?: string;
};
export type OfflineFinanceAccount = { name: string; balance: number };
export type OfflineFinanceContext = {
  items?: OfflineFinanceItem[];
  accounts?: OfflineFinanceAccount[];
  currency?: string;
  periodStart?: string;
  periodEnd?: string;
  scope?: "personal" | "business";
};

export function toLatinDigits(value: string): string {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, digit => {
    const persian = "۰۱۲۳۴۵۶۷۸۹".indexOf(digit);
    return String(persian >= 0 ? persian : "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
  });
}

const normalizedText = (value: string) => toLatinDigits(value).replace(/[،٬]/g, ",").replace(/٫/g, ".");
const numbersIn = (value: string) =>
  (normalizedText(value).match(/-?\d[\d,]*(?:\.\d+)?/g) || [])
    .map(token => Number(token.replace(/,/g, "")))
    .filter(Number.isFinite);

const format = (value: number) => new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  minimumFractionDigits: Number.isInteger(value) ? 0 : 2
}).format(Number.isFinite(value) ? value : 0);
const money = (value: number, currency = "") => format(value) + (currency ? " " + currency : "");
const validItems = (items: OfflineFinanceItem[] = []) => items.filter(item =>
  item && ["income", "expense", "transfer"].includes(item.kind) &&
  Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0
);

function totals(items: OfflineFinanceItem[]) {
  return items.reduce((sum, item) => {
    if (item.kind === "income") sum.income += Number(item.amount);
    if (item.kind === "expense") sum.expense += Number(item.amount);
    if (item.kind === "transfer") sum.transfers += Number(item.amount);
    return sum;
  }, { income: 0, expense: 0, transfers: 0 });
}

function labeledAmount(text: string, labels: string): number | null {
  const match = text.match(new RegExp("(?:^|\\s)(?:" + labels + ")\\s*(?:کل|خالص|ماهانه|ثبت.?شده)?\\s*(?:[:：=]|مبلغ)?\\s*(-?\\d[\\d,]*(?:\\.\\d+)?)", "u"));
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : null;
}

function labeledFinanceReply(text: string, values: number[], currency: string): string | null {
  const income = labeledAmount(text, "درآمد|فروش|دریافتی");
  const expense = labeledAmount(text, "هزینه|مخارج|خرج|بهای تمام.?شده");
  if (income !== null && expense !== null) {
    const net = income - expense;
    const margin = income > 0 ? net / income * 100 : 0;
    return "گزارش درآمد و هزینه:\n"
      + "درآمد: " + money(income, currency) + "\n"
      + "هزینه: " + money(expense, currency) + "\n"
      + (net >= 0 ? "سود خالص: " : "زیان خالص: ") + money(Math.abs(net), currency) + "\n"
      + "حاشیه سود: " + format(margin) + "%\n\n"
      + (net >= 0 ? "درآمد از هزینه بیشتر است." : "هزینه از درآمد بیشتر است؛ ساختار هزینه‌ها را بررسی کن.");
  }
  if (/سود|زیان|درآمد خالص|حاشیه سود/.test(text) && values.length >= 2) {
    const revenue = income ?? values[0];
    const cost = expense ?? (income !== null ? values[0] : values[1]);
    const net = revenue - cost;
    const margin = revenue > 0 ? net / revenue * 100 : 0;
    return "تحلیل سود و زیان:\n"
      + "درآمد: " + money(revenue, currency) + "\n"
      + "هزینه: " + money(cost, currency) + "\n"
      + (net >= 0 ? "سود خالص: " : "زیان خالص: ") + money(Math.abs(net), currency) + "\n"
      + "حاشیه سود: " + format(margin) + "%";
  }
  if (income !== null || expense !== null) {
    const label = income !== null ? "درآمد" : "هزینه";
    const amount = income ?? expense ?? 0;
    return label + " شناسایی‌شده: " + money(amount, currency)
      + "\nبرای محاسبه سود خالص، مبلغ " + (income !== null ? "هزینه" : "درآمد") + " را هم وارد کن.";
  }
  return null;
}

function arithmeticReply(text: string, values: number[], currency: string): string | null {
  if (/میانگین|متوسط/.test(text) && values.length) {
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    return "محاسبه میانگین:\n"
      + "تعداد مبالغ: " + values.length + "\n"
      + "جمع مبالغ: " + money(values.reduce((sum, value) => sum + value, 0), currency) + "\n"
      + "میانگین: " + money(average, currency);
  }
  if (values.length < 2) return null;
  if (/جمع|مجموع|جمع بزن|حاصل جمع|روی هم|با هم/.test(text) || /\+/.test(text)) {
    const result = values.reduce((a, b) => a + b, 0);
    return "محاسبه جمع:\n" + values.map(format).join(" + ") + " = " + money(result, currency);
  }
  if (/تفریق|منهای|کم کن|اختلاف|باقی می.?ماند|باقیمانده/.test(text) || /\s-\s/.test(text)) {
    const result = values.slice(1).reduce((a, b) => a - b, values[0]);
    return "محاسبه تفریق:\n" + values.map(format).join(" - ") + " = " + money(result, currency);
  }
  if (/ضرب|چند برابر/.test(text) || /\*/.test(text)) {
    const result = values.reduce((a, b) => a * b, 1);
    return "محاسبه ضرب:\n" + values.map(format).join(" × ") + " = " + money(result, currency);
  }
  if (/تقسیم|سهم هر/.test(text) || /\//.test(text)) {
    if (values.slice(1).some(value => value === 0)) return "تقسیم بر صفر تعریف نشده است.";
    const result = values.slice(1).reduce((a, b) => a / b, values[0]);
    return "محاسبه تقسیم:\n" + values.map(format).join(" ÷ ") + " = " + money(result, currency);
  }
  return null;
}

export function buildOfflineAccountingReply(prompt: string, context: OfflineFinanceContext = {}): string {
  const question = String(prompt || "").trim();
  const text = normalizedText(question);
  if (context.scope === "personal" && /(حقوق\s*(?:پرسنل|کارکنان)|payroll|انبار|inventory|مالیات\s*شرکت|corporate\s*tax|فاکتور\s*رسمی|official\s*company\s*invoice|ترازنامه|trial\s*balance|حسابداری\s*شرکتی|company\s*accounting|company\s*profit|business\s*profit)/i.test(text)) return "این نسخه Homa AI فقط برای امور مالی شخصی است و قابلیت‌های حسابداری شرکتی را ارائه نمی‌کند.";
  const currency = String(context.currency || "").trim();
  const values = numbersIn(question);
  const items = validItems(context.items);
  const totalsAll = totals(items);
  const accounts = (context.accounts || []).filter(account =>
    account && typeof account.name === "string" && Number.isFinite(Number(account.balance))
  );

  const income = labeledAmount(text, "درآمد|فروش|دریافتی");
  const expense = labeledAmount(text, "هزینه|مخارج|خرج|بهای تمام.?شده");

  if (/فاکتور|صورتحساب/.test(text)) {
    const subtotal = labeledAmount(text, "جمع اقلام|جمع ردیف.?ها|مبلغ کالاها|مبلغ پایه|جمع قبل از مالیات");
    const statedDiscount = labeledAmount(text, "تخفیف|کسورات");
    const statedTax = labeledAmount(text, "مالیات|ارزش افزوده");
    const total = labeledAmount(text, "جمع کل|مبلغ نهایی|مجموع نهایی|مبلغ فاکتور");
    const discountRate = text.match(/(?:تخفیف|کسورات)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*%/u);
    const taxRate = text.match(/(?:مالیات|ارزش افزوده)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*%/u);
    const discount = subtotal !== null && discountRate ? subtotal * Number(discountRate[1]) / 100 : statedDiscount;
    const taxableBase = subtotal !== null ? Math.max(0, subtotal - (discount || 0)) : null;
    const tax = taxableBase !== null && taxRate ? taxableBase * Number(taxRate[1]) / 100 : statedTax;
    const computed = subtotal !== null && (discount !== null || tax !== null) ? subtotal - (discount || 0) + (tax || 0) : subtotal;
    const mismatch = total !== null && computed !== null && Math.abs(total - computed) > 1;
    const rows = text.split(/\n/u).map(line => line.trim()).filter(line => line && /[×x*]/i.test(line) && /\d/u.test(line)).slice(0, 10);
    let reply = "تحلیل فاکتور:\n| شرح | مبلغ |\n|---|---:|\n";
    if (subtotal !== null) reply += "| جمع اقلام | " + money(subtotal, currency) + " |\n";
    if (discount !== null) reply += "| تخفیف | " + money(discount, currency) + " |\n";
    if (tax !== null) reply += "| مالیات | " + money(tax, currency) + " |\n";
    if (computed !== null) reply += "| جمع محاسبه‌شده | " + money(computed, currency) + " |\n";
    if (total !== null) reply += "| جمع نهایی فاکتور | " + money(total, currency) + " |\n";
    if (rows.length) reply += "\nاقلامی که از متن فاکتور قابل تشخیص بودند:\n" + rows.map(row => "- " + row.slice(0, 180)).join("\n") + "\n";
    if (mismatch) reply += "\nهشدار مغایرت: جمع محاسبه‌شده با جمع نهایی به اندازه " + money(Math.abs((computed || 0) - total), currency) + " اختلاف دارد. فاکتور را پیش از ثبت بررسی کن.\n";
    else if (subtotal !== null && total !== null) reply += "\nجمع محاسبه‌شده با مبلغ نهایی اعلام‌شده تطبیق دارد.\n";
    else if (total === null && subtotal === null) reply += "\nمبالغ کافی برای تطبیق کامل استخراج نشدند. شرح اقلام، جمع قبل از مالیات، تخفیف، مالیات و جمع نهایی را دستی وارد کن.\n";
    if (total !== null || computed !== null) {
      const entryTotal = total ?? computed ?? 0;
      reply += "\nپیشنهاد ثبت سند، در صورت خرید:\n- بدهکار: موجودی کالا یا هزینه، " + money(Math.max(0, (subtotal ?? entryTotal) - (discount || 0)), currency) + "\n";
      if (tax !== null) reply += "- بدهکار: مالیات خرید، " + money(tax, currency) + "\n";
      reply += "- بستانکار: بانک یا حساب‌های پرداختنی، " + money(entryTotal, currency) + "\n";
      reply += "اگر فاکتور مربوط به فروش است، جهت ثبت حساب‌ها معکوس می‌شود. سود خالص دوره فقط با این فاکتور به‌تنهایی قابل محاسبه نیست.";
    }
    return reply;
  }

  const financeReply = labeledFinanceReply(text, values, currency);
  if (financeReply) return financeReply;

  if (/موجودی|مانده حساب|حساب.?ها/.test(text)) {
    if (accounts.length) {
      const total = accounts.reduce((sum, account) => sum + Number(account.balance), 0);
      return "خلاصه موجودی حساب‌ها:\n"
        + accounts.map(account => "- " + account.name + ": " + money(Number(account.balance), currency)).join("\n")
        + "\nجمع موجودی حساب‌ها: " + money(total, currency);
    }
    return "اطلاعات موجودی حساب‌ها در این گفتگو در دسترس نیست. نام هر حساب و مانده آن را بفرست تا جمع کل را محاسبه کنم.";
  }

  if (/ثبت سند|ثبت هزینه|پیش.?نویس سند|پیش.?نویس هزینه/.test(text)) {
    return "برای آماده‌کردن پیش‌نویس سند، این اطلاعات را وارد کن:\n"
      + "1. شرح معامله یا نام طرف حساب\n"
      + "2. مبلغ و واحد پول\n"
      + "3. تاریخ\n"
      + "4. حساب بدهکار و حساب بستانکار\n"
      + "5. دسته‌بندی یا مرکز هزینه\n\n"
      + "پس از دریافت اطلاعات، توازن بدهکار و بستانکار را بررسی می‌کنم. هیچ سندی بدون تأیید تو ثبت نمی‌شود.";
  }



  if (/مالیات|ارزش افزوده|عوارض/.test(text)) {
    const rateMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const rate = rateMatch ? Number(rateMatch[1]) : null;
    const base = values.find(value => value > 0 && value !== rate);
    if (rate !== null && base !== undefined) {
      const tax = base * rate / 100;
      return "محاسبه مالیات بر اساس نرخ اعلام‌شده:\n"
        + "مبلغ پایه: " + money(base, currency) + "\n"
        + "نرخ: " + format(rate) + "%\n"
        + "مالیات: " + money(tax, currency) + "\n"
        + "مبلغ نهایی: " + money(base + tax, currency)
        + "\n\nاین نتیجه فقط بر اساس نرخ واردشده محاسبه شده است.";
    }
    return "برای محاسبه مالیات، مبلغ مشمول و نرخ مالیات لازم است. نرخ قانونی را حدس نمی‌زنم.";
  }

  if (/تراز|ترازنامه|تراز آزمایشی/.test(text)) {
    const debit = labeledAmount(text, "جمع بدهکار|بدهکار");
    const credit = labeledAmount(text, "جمع بستانکار|بستانکار");
    if (debit !== null && credit !== null) {
      const difference = debit - credit;
      return "بررسی تراز آزمایشی:\n"
        + "جمع بدهکار: " + money(debit, currency) + "\n"
        + "جمع بستانکار: " + money(credit, currency) + "\n"
        + "اختلاف: " + money(Math.abs(difference), currency) + "\n"
        + (difference === 0 ? "وضعیت: تراز است." : "وضعیت: تراز نیست؛ ثبت‌ها و مانده حساب‌ها را بررسی کن.");
    }
    return "برای بررسی تراز، جمع ستون بدهکار و جمع ستون بستانکار را وارد کن تا اختلاف محاسبه شود.";
  }

  if (/حقوق|دستمزد|فیش حقوقی/.test(text)) {
    const salary = labeledAmount(text, "حقوق|دستمزد|خالص دریافتی");
    const countMatch = text.match(/(?:برای|تعداد)\s*(\d+)\s*(?:نفر|کارمند)/);
    const count = countMatch ? Number(countMatch[1]) : 1;
    if (salary !== null) {
      return "خلاصه حقوق:\n"
        + "مبلغ هر نفر: " + money(salary, currency) + "\n"
        + "تعداد افراد: " + count + "\n"
        + "جمع حقوق: " + money(salary * count, currency);
    }
    if (values.length) return "مبالغ حقوق شناسایی‌شده: " + values.map(value => money(value, currency)).join("، ") + "\nبرای جمع دقیق، مشخص کن هر مبلغ مربوط به یک نفر است یا کل حقوق.";
    return "برای محاسبه حقوق، مبلغ پایه، مزایا، کسورات و تعداد کارکنان را وارد کن.";
  }



  const arithmetic = arithmeticReply(text, values, currency);
  if (arithmetic) return arithmetic;

  if (/سود|زیان|درآمد خالص|حاشیه سود/.test(text)) {
    if (items.length) {
      const net = totalsAll.income - totalsAll.expense;
      const margin = totalsAll.income > 0 ? net / totalsAll.income * 100 : 0;
      return "تحلیل بر اساس تراکنش‌های ثبت‌شده:\n"
        + "درآمد ثبت‌شده: " + money(totalsAll.income, currency) + "\n"
        + "هزینه ثبت‌شده: " + money(totalsAll.expense, currency) + "\n"
        + (net >= 0 ? "سود خالص: " : "زیان خالص: ") + money(Math.abs(net), currency) + "\n"
        + "حاشیه سود: " + format(margin) + "%";
    }
    return "برای محاسبه سود خالص، درآمد و هزینه‌های مرتبط را وارد کن. سود خالص برابر درآمد منهای هزینه است.";
  }

  if (/سلام|درود|صبح بخیر|عصر بخیر|شب بخیر/.test(text)) return "سلام، خوش آمدی. چه موضوعی را می‌خواهی بررسی کنیم؟";
  if (/ممنون|متشکرم|سپاس/.test(text)) return "خواهش می‌کنم. هر زمان پرسشی داشتی، در خدمتم.";
  if (/تو کی هستی|دستیار چه کار|چه کارهایی می.?توانی|کمک/.test(text)) {
    return "من دستیار هوشمند هما هستم. می‌توانم اطلاعات مالی ثبت‌شده را تحلیل کنم، جمع و تفریق و میانگین بگیرم، سود و زیان و مالیات اعلام‌شده را محاسبه کنم، فاکتور و تراز را بررسی کنم و پیش‌نویس سند بسازم.";
  }
  if (/سود چیست/.test(text)) return "سود خالص از کسر مجموع هزینه‌های مرتبط از درآمد به دست می‌آید. اگر هزینه از درآمد بیشتر باشد، نتیجه زیان است.";
  if (/فاکتور چیست/.test(text)) return "فاکتور سندی است که فروشنده، خریدار، تاریخ، شرح کالا یا خدمت، تعداد، قیمت واحد، تخفیف، مالیات و مبلغ نهایی معامله را ثبت می‌کند.";
  if (/ترازنامه چیست/.test(text)) return "ترازنامه وضعیت مالی در یک تاریخ مشخص را نشان می‌دهد و بر پایه معادله دارایی = بدهی + حقوق مالکانه تنظیم می‌شود.";

  const accountingIntent = /تحلیل|ثبت درآمد|ثبت هزینه|درآمد|هزینه|سود|زیان|فاکتور|مالیات|حقوق|ثبت سند|تراز|مانده/.test(text);
  if (accountingIntent && income === null && expense === null) {
    if (items.length) {
      const net=totalsAll.income-totalsAll.expense, expenseCount=items.filter(item=>item.kind==="expense").length;
      const averageExpense=expenseCount?totalsAll.expense/expenseCount:0;
      return "تحلیل بر اساس داده‌های واقعی موجود در برنامه:\n| شاخص | مبلغ |\n|---|---:|\n"
        +"| درآمد ثبت‌شده | "+money(totalsAll.income,currency)+" |\n| هزینه ثبت‌شده | "+money(totalsAll.expense,currency)+" |\n"
        +"| "+(net>=0?"سود خالص":"زیان خالص")+" | "+money(Math.abs(net),currency)+" |\n| تعداد تراکنش‌ها | "+items.length+" |\n| میانگین هر هزینه | "+money(averageExpense,currency)+" |\n\n"
        +"محاسبه: "+money(totalsAll.income,currency)+" - "+money(totalsAll.expense,currency)+" = "+money(net,currency)
        +"\n\nپیشنهاد سند: بدهکار هزینه‌ها و بستانکار بانک/صندوق؛ برای درآمد، بدهکار بانک/صندوق و بستانکار درآمد. ثبت نهایی فقط با تأیید شما انجام می‌شود."
        +"\n\nبرای تکمیل تحلیل: 1. این تحلیل مربوط به کدام بازه زمانی است؟ 2. آیا تراکنش ثبت‌نشده یا بدهی/مطالبه دیگری وجود دارد؟";
    }
    if (values.length >= 2) { const revenue=income ?? values[0]; const cost=expense ?? (income !== null ? values[0] : values[1]); const net=revenue-cost; return "تحلیل ارقام شناسایی‌شده:\nدرآمد: "+money(revenue,currency)+"\nهزینه: "+money(cost,currency)+"\n"+(net>=0?"سود خالص: ":"زیان خالص: ")+money(Math.abs(net),currency)+"\nمحاسبه: "+format(revenue)+" - "+format(cost)+" = "+format(net)+".\nبرای دقیق‌تر شدن، مشخص کن این ارقام مربوط به چه بازه‌ای هستند و آیا مالیات یا هزینه دیگری باید لحاظ شود."; }
    const sampleIncome=100000,sampleExpense=65000,sampleNet=sampleIncome-sampleExpense;
    return "تحلیل اولیه حسابداری با داده‌های فعلی:\nدر این گفتگو هنوز عدد واقعی درآمد یا هزینه دریافت نشده است؛ ارقام زیر فقط نمونه آموزشی‌اند و اطلاعات واقعی شما نیستند.\n\n"
      +"| شاخص | مبلغ نمونه |\n|---|---:|\n| درآمد | "+format(sampleIncome)+" |\n| هزینه | "+format(sampleExpense)+" |\n| سود خالص | "+format(sampleNet)+" |\n\n"
      +"محاسبه مرحله‌ای: "+format(sampleIncome)+" - "+format(sampleExpense)+" = "+format(sampleNet)+".\n"
      +"پیشنهاد سند نمونه: بدهکار بانک "+format(sampleIncome)+" و بستانکار درآمد "+format(sampleIncome)+"؛ بدهکار هزینه "+format(sampleExpense)+" و بستانکار بانک "+format(sampleExpense)+". توازن هر سند برقرار است.\n\n"
      +"پیش‌نویس سند واقعی به شرح معامله، تاریخ و حساب‌های طرف سند نیاز دارد؛ هیچ سندی بدون تأیید شما ثبت نمی‌شود.\n\nبرای تحلیل واقعی: 1. مبلغ درآمد این دوره چقدر است؟ 2. مبلغ کل هزینه‌های همین دوره چقدر است؟";
  }

  if (values.length) {
    return "مبالغ شناسایی‌شده: " + values.map(value => money(value, currency)).join("، ")
      + "\nموضوع عملیات مشخص نیست؛ می‌توانم جمع، تفریق، میانگین، سود، هزینه، درآمد یا مالیات اعلام‌شده را محاسبه کنم.";
  }

  return "برای پاسخ دقیق، موضوع را از منظر مالی بررسی می‌کنم. در حالت آفلاین می‌توانم محاسبات، توضیح مفاهیم مالی و تحلیل داده‌های ثبت‌شده را انجام دهم. اگر داده‌ای در دسترس نباشد، آن را مشخص می‌کنم و از ساختن عدد واقعی خودداری می‌کنم.";
}
