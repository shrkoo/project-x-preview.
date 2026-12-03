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
    return "خلاصه درآمد و هزینه شخصی:\n"
      + "درآمد ثبت‌شده یا واردشده: " + money(income, currency) + "\n"
      + "هزینه ثبت‌شده یا واردشده: " + money(expense, currency) + "\n"
      + (net >= 0 ? "مازاد جریان این دو رقم: " : "کسری جریان این دو رقم: ") + money(Math.abs(net), currency) + "\n\n"
      + "این محاسبه فقط بر اساس همین ارقام است و گزارش کامل وضعیت مالی محسوب نمی‌شود.");
  }
  if (/سود|زیان|درآمد خالص|حاشیه سود/.test(text) && values.length >= 2) {
    const revenue = income ?? values[0];
    const cost = expense ?? (income !== null ? values[0] : values[1]);
    const net = revenue - cost;
    return "مقایسه درآمد و هزینه شخصی:\n"
      + "درآمد: " + money(revenue, currency) + "\n"
      + "هزینه: " + money(cost, currency) + "\n"
      + (net >= 0 ? "مازاد: " : "کسری: ") + money(Math.abs(net), currency);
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
  const currency = String(context.currency || "").trim();
  const values = numbersIn(question);
  const items = validItems(context.items);
  const totalsAll = totals(items);
  const hasSelectedPeriod = Boolean(context.periodStart || context.periodEnd);
  const periodItems = items.filter(item => {
    if (!hasSelectedPeriod) return true;
    if (!item.date) return false;
    return (!context.periodStart || item.date >= context.periodStart) &&
      (!context.periodEnd || item.date <= context.periodEnd);
  });
  const periodTotals = totals(periodItems);
  const accounts = (context.accounts || []).filter(account =>
    account && typeof account.name === "string" && Number.isFinite(Number(account.balance))
  );

  const income = labeledAmount(text, "درآمد|دریافتی|حقوق دریافتی");
  const expense = labeledAmount(text, "هزینه|مخارج|خرج");

  if (/(?:کسب.?وکار|شرکت|حسابداری کسب|ثبت سند|پیش.?نویس سند|تراز آزمایشی|حقوق و دستمزد|فیش حقوقی|نقطه سربه.?سر|حاشیه سود|اظهارنامه مالیاتی|مالیات بر ارزش افزوده)/u.test(text)) {
    return "این قابلیت در نسخه شخصی هما فعال نیست. این نسخه فقط برای مدیریت مالی شخصی طراحی شده است؛ امکانات مالی کسب‌وکار جداگانه بررسی خواهند شد.";
  }

  if (/فاکتور|صورتحساب|رسید خرید/.test(text)) {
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
      reply += "\nاین رسید می‌تواند برای ثبت یک هزینه شخصی استفاده شود؛ پیش از ثبت، مبلغ و تاریخ را بررسی و ثبت را تأیید کن.";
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

  if (/ثبت هزینه|پیش.?نویس هزینه/.test(text)) {
    return "برای ثبت هزینه شخصی، از بخش «افزودن تراکنش» استفاده کن. شرح، مبلغ، تاریخ و دسته‌بندی را وارد کن و پیش از ذخیره، اطلاعات را بررسی کن.";
  }



  const arithmetic = arithmeticReply(text, values, currency);
  if (arithmetic) return arithmetic;

  if (/سود|زیان|درآمد خالص|حاشیه سود/.test(text)) {
    if (items.length) {
      const net = periodTotals.income - periodTotals.expense;
      return "تحلیل جریان مالی شخصی بر اساس تراکنش‌های ثبت‌شده:\n"
        + "درآمد ثبت‌شده در دوره: " + money(periodTotals.income, currency) + "\n"
        + "هزینه ثبت‌شده در دوره: " + money(periodTotals.expense, currency) + "\n"
        + (net >= 0 ? "مازاد جریان ثبت‌شده: " : "کسری جریان ثبت‌شده: ") + money(Math.abs(net), currency)
        + "\nانتقال بین حساب‌ها درآمد یا هزینه محسوب نشده است.";
    }
    return "برای محاسبه سود خالص، درآمد و هزینه‌های مرتبط را وارد کن. سود خالص برابر درآمد منهای هزینه است.";
  }

  if (/سلام|درود|صبح بخیر|عصر بخیر|شب بخیر/.test(text)) return "سلام، خوش آمدی. چه موضوعی را می‌خواهی بررسی کنیم؟";
  if (/ممنون|متشکرم|سپاس/.test(text)) return "خواهش می‌کنم. هر زمان پرسشی داشتی، در خدمتم.";
  if (/تو کی هستی|دستیار چه کار|چه کارهایی می.?توانی|کمک/.test(text)) {
    return "من دستیار مالی شخصی هما هستم. می‌توانم دخل‌وخرج ثبت‌شده را تحلیل کنم، هزینه‌ها را مقایسه کنم، الگوهای تکراری احتمالی را پیدا کنم، برای پس‌انداز برنامه‌ریزی کنم و رسید خرید را بررسی کنم. فقط از اطلاعاتی استفاده می‌کنم که در برنامه ثبت شده یا خودت ارائه می‌کنی.";
  }
  if (/سود چیست|مازاد چیست/.test(text)) return "در مدیریت مالی شخصی، مازاد جریان مالی یعنی درآمد ثبت‌شده منهای هزینه ثبت‌شده در همان دوره. این عدد فقط به داده‌های واردشده وابسته است.";

  const personalFinanceIntent = /تحلیل|گزارش|دخل.?خرج|مقایسه|درآمد|هزینه|سود|زیان|مانده|پس.?انداز|وضعیت مالی/.test(text);
  if (personalFinanceIntent && income === null && expense === null) {
    if (periodItems.length) {
      const net = periodTotals.income - periodTotals.expense;
      const expenseCount = periodItems.filter(item => item.kind === "expense").length;
      const averageExpense = expenseCount ? periodTotals.expense / expenseCount : 0;
      return "خلاصه مالی شخصی بر اساس تراکنش‌های ثبت‌شده:\n| شاخص | مبلغ |\n|---|---:|\n"
        + "| مجموع درآمد ثبت‌شده | " + money(periodTotals.income, currency) + " |\n"
        + "| مجموع هزینه ثبت‌شده | " + money(periodTotals.expense, currency) + " |\n"
        + "| خالص جریان ثبت‌شده | " + money(net, currency) + " |\n"
        + "| تعداد تراکنش‌ها | " + periodItems.length + " |\n"
        + "| میانگین هر هزینه ثبت‌شده | " + money(averageExpense, currency) + " |\n\n"
        + "این جمع‌ها فقط مربوط به داده‌های موجود در برنامه‌اند و لزوماً همه فعالیت مالی تو را پوشش نمی‌دهند. انتقال بین حساب‌ها درآمد یا هزینه محسوب نشده است.";
    }
    if (values.length >= 2) {
      const revenue = income ?? values[0];
      const cost = expense ?? (income !== null ? values[0] : values[1]);
      const net = revenue - cost;
      return "محاسبه بر اساس ارقام واردشده:\nدرآمد: " + money(revenue, currency)
        + "\nهزینه: " + money(cost, currency)
        + "\n" + (net >= 0 ? "مازاد: " : "کسری: ") + money(Math.abs(net), currency)
        + "\nاین نتیجه فقط بر اساس همین دو رقم است و گزارش کامل مالی محسوب نمی‌شود.";
    }
    return "برای تهیه تحلیل واقعی، هنوز تراکنش مالی کافی در اطلاعات در دسترس نیست. هیچ مبلغ نمونه‌ای را به‌جای اطلاعات تو قرار نمی‌دهم. ابتدا درآمدها و هزینه‌های واقعی‌ات را در برنامه ثبت کن؛ بعد می‌توانم آن‌ها را جمع‌بندی و مقایسه کنم.";
  }

  if (values.length) {
    return "مبالغ شناسایی‌شده: " + values.map(value => money(value, currency)).join("، ")
      + "\nموضوع عملیات مشخص نیست؛ می‌توانم جمع، تفریق، میانگین، درآمد، هزینه یا جریان مالی شخصی را محاسبه کنم.";
  }

  return "برای پاسخ دقیق، موضوع را از منظر مالی بررسی می‌کنم. در حالت آفلاین می‌توانم محاسبات، توضیح مفاهیم مالی و تحلیل داده‌های ثبت‌شده را انجام دهم. اگر داده‌ای در دسترس نباشد، آن را مشخص می‌کنم و از ساختن عدد واقعی خودداری می‌کنم.";
}
