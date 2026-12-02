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

const latinDigits = (value: string) => value.replace(/[۰-۹٠-٩]/g, digit =>
  String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit) >= 0 ? "۰۱۲۳۴۵۶۷۸۹".indexOf(digit) : "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
);
const numbersIn = (value: string) =>
  (latinDigits(value).match(/-?\d[\d,]*(?:\.\d+)?/g) || [])
    .map(token => Number(token.replace(/,/g, "")))
    .filter(Number.isFinite);

const format = (value: number) => new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  minimumFractionDigits: Number.isInteger(value) ? 0 : 2
}).format(value);
const money = (value: number, currency = "") => format(value) + (currency ? " " + currency : "");
const validItems = (items: OfflineFinanceItem[] = []) => items.filter(item =>
  item && ["income", "expense", "transfer"].includes(item.kind) &&
  Number.isFinite(Number(item.amount)) && Number(item.amount) > 0
);

function totals(items: OfflineFinanceItem[]) {
  return items.reduce((sum, item) => {
    if (item.kind === "income") sum.income += Number(item.amount);
    if (item.kind === "expense") sum.expense += Number(item.amount);
    if (item.kind === "transfer") sum.transfers += Number(item.amount);
    return sum;
  }, { income: 0, expense: 0, transfers: 0 });
}

function calculationReply(prompt: string, values: number[], currency: string): string | null {
  if (values.length < 2) return null;
  const text = latinDigits(prompt).replace(/[،٬]/g, ",");
  const isSum = /جمع|مجموع|جمع بزن|حاصل جمع|روی هم|با هم/.test(text) || /\+/.test(text);
  const isSubtract = /تفریق|منهای|کم کن|اختلاف|باقی می.?ماند|باقیمانده/.test(text) || /\s-\s/.test(text);
  const isMultiply = /ضرب|چند برابر/.test(text) || /\*/.test(text);
  const isDivide = /تقسیم|سهم هر/.test(text) || /\//.test(text);
  if (isSum) {
    const result = values.reduce((a, b) => a + b, 0);
    return "محاسبه جمع:\n" + values.map(format).join(" + ") + " = " + money(result, currency) +
      "\n\nجمع اعداد واردشده " + money(result, currency) + " است.";
  }
  if (isSubtract) {
    const result = values.slice(1).reduce((a, b) => a - b, values[0]);
    return "محاسبه تفریق:\n" + values.map(format).join(" - ") + " = " + money(result, currency) +
      "\n\nمانده پس از کسر اعداد واردشده " + money(result, currency) + " است.";
  }
  if (isMultiply) {
    const result = values.reduce((a, b) => a * b, 1);
    return "محاسبه ضرب:\n" + values.map(format).join(" × ") + " = " + money(result, currency) +
      "\n\nحاصل ضرب " + money(result, currency) + " است.";
  }
  if (isDivide) {
    if (values.slice(1).some(value => value === 0)) return "تقسیم بر صفر تعریف نشده است. مقسوم‌علیه را بررسی کن.";
    const result = values.slice(1).reduce((a, b) => a / b, values[0]);
    return "محاسبه تقسیم:\n" + values.map(format).join(" ÷ ") + " = " + format(result) +
      (currency ? " " + currency : "") + "\n\nنتیجه محاسبه " + format(result) + (currency ? " " + currency : "") + " است.";
  }
  return null;
}

export function buildOfflineAccountingReply(prompt: string, context: OfflineFinanceContext = {}): string {
  const question = String(prompt || "").trim();
  const normalized = latinDigits(question);
  const currency = String(context.currency || "").trim();
  const values = numbersIn(question);
  const items = validItems(context.items);
  const totalsAll = totals(items);
  const accounts = (context.accounts || []).filter(account =>
    account && typeof account.name === "string" && Number.isFinite(Number(account.balance))
  );

  const arithmetic = calculationReply(question, values, currency);
  if (arithmetic) return arithmetic;

  if (/مالیات|ارزش افزوده|عوارض/.test(normalized)) {
    const rateMatch = normalized.match(/(\d+(?:\.\d+)?)\s*%/);
    const base = values.find(value => value > 0 && (!rateMatch || value !== Number(rateMatch[1])));
    if (rateMatch && base !== undefined) {
      const rate = Number(rateMatch[1]);
      const tax = base * rate / 100;
      return "برآورد مالیات بر اساس نرخ واردشده:\n"
        + "مبلغ پایه: " + money(base, currency) + "\n"
        + "نرخ: " + format(rate) + "%\n"
        + "مالیات: " + money(tax, currency) + "\n"
        + "مبلغ با مالیات: " + money(base + tax, currency)
        + "\n\nاین محاسبه فقط بر اساس نرخ اعلام‌شده است؛ نرخ قانونی به کشور، نوع کالا یا خدمت و وضعیت مؤدی بستگی دارد.";
    }
    return "برای محاسبه دقیق مالیات، مبلغ مشمول مالیات، کشور یا حوزه مالیاتی و نرخ قابل‌اعمال لازم است. نرخ را حدس نمی‌زنم؛ اگر نرخ را وارد کنی، مبلغ مالیات و مبلغ نهایی را محاسبه می‌کنم.";
  }

  if (/ثبت سند|ثبت هزینه|شروع کنید|شروع کن|پیش.?نویس هزینه/.test(normalized)) {
    return "برای آماده‌کردن سند هزینه، این اطلاعات را بفرست:\n"
      + "1. شرح سند یا نام فروشنده\n"
      + "2. مبلغ و واحد پول\n"
      + "3. تاریخ\n"
      + "4. دسته هزینه\n"
      + "5. حساب پرداخت‌کننده\n\n"
      + "پس از دریافت اطلاعات، پیش‌نویس بدهکار و بستانکار را برای بررسی آماده می‌کنم. هیچ سندی بدون تأیید تو در حساب‌ها ثبت نمی‌شود.";
  }

  if (/درآمد/.test(normalized) && /هزینه/.test(normalized) && values.length >= 2) {
    const net = values[0] - values[1];
    return "محاسبه خالص درآمد پس از هزینه:\n"
      + "درآمد: " + money(values[0], currency) + "\n"
      + "هزینه: " + money(values[1], currency) + "\n"
      + "مانده خالص: " + money(net, currency);
  }

  if (/سود|زیان|درآمد خالص|حاشیه سود/.test(normalized)) {
    if (values.length >= 2) {
      const revenue = values[0];
      const cost = values[1];
      const profit = revenue - cost;
      const margin = revenue > 0 ? profit / revenue * 100 : 0;
      return "تحلیل سود بر اساس دو مبلغ واردشده:\n"
        + "درآمد: " + money(revenue, currency) + "\n"
        + "هزینه: " + money(cost, currency) + "\n"
        + "سود یا زیان خالص: " + money(profit, currency) + "\n"
        + "حاشیه سود: " + format(margin) + "%";
    }
    if (items.length) {
      const profit = totalsAll.income - totalsAll.expense;
      const margin = totalsAll.income > 0 ? profit / totalsAll.income * 100 : 0;
      return "بر اساس تراکنش‌های موجود در برنامه:\n"
        + "درآمد ثبت‌شده: " + money(totalsAll.income, currency) + "\n"
        + "هزینه ثبت‌شده: " + money(totalsAll.expense, currency) + "\n"
        + "سود یا زیان ثبت‌شده: " + money(profit, currency) + "\n"
        + "حاشیه سود: " + format(margin) + "%\n\n"
        + "این گزارش فقط تراکنش‌های در دسترس را پوشش می‌دهد و ممکن است همه اسناد حسابداری را شامل نشود.";
    }
    return "برای محاسبه سود خالص، مبلغ کل درآمد و هزینه‌های مرتبط را وارد کن. فرمول محاسبه: سود خالص = درآمد − هزینه.";
  }

  if (/موجودی|مانده حساب|حساب.?ها/.test(normalized)) {
    if (accounts.length) {
      const total = accounts.reduce((sum, account) => sum + Number(account.balance), 0);
      return "خلاصه موجودی حساب‌های در دسترس:\n"
        + accounts.map(account => "• " + account.name + ": " + money(Number(account.balance), currency)).join("\n")
        + "\n\nجمع موجودی حساب‌ها: " + money(total, currency);
    }
    return "در حال حاضر موجودی حسابی در اطلاعاتی که به دستیار رسیده وجود ندارد. حساب‌ها و مانده هرکدام را وارد کن تا جمع کل و اختلاف‌ها را محاسبه کنم.";
  }

  if (/هزینه|درآمد|تراکنش|جریان نقدی|گزارش مالی/.test(normalized)) {
    if (items.length) {
      const net = totalsAll.income - totalsAll.expense;
      const expenseByCategory = new Map<string, number>();
      for (const item of items) {
        if (item.kind === "expense") {
          const key = String(item.category || "بدون دسته‌بندی");
          expenseByCategory.set(key, (expenseByCategory.get(key) || 0) + Number(item.amount));
        }
      }
      const categories = [...expenseByCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      return "تحلیل تراکنش‌های در دسترس:\n"
        + "تعداد تراکنش‌ها: " + items.length + "\n"
        + "درآمد: " + money(totalsAll.income, currency) + "\n"
        + "هزینه: " + money(totalsAll.expense, currency) + "\n"
        + "خالص جریان ثبت‌شده: " + money(net, currency) + "\n"
        + (categories.length ? "\nبیشترین دسته‌های هزینه:\n" + categories.map(([name, amount]) => "• " + name + ": " + money(amount, currency)).join("\n") : "")
        + "\n\nانتقال بین حساب‌ها به‌عنوان درآمد یا هزینه محاسبه نشده است.";
    }
    if (values.length === 1) return "مبلغ " + money(values[0], currency) + " دریافت شد. مشخص کن این مبلغ درآمد است یا هزینه، مربوط به چه تاریخی و کدام دسته یا حساب است.";
  }

  if (/فاکتور|صورتحساب|ترازنامه|سند حسابداری/.test(normalized)) {
    return "برای بررسی سند یا فاکتور، متن یا تصویر خوانای آن را ارسال کن. مبلغ ردیف‌ها، تخفیف، مالیات و جمع نهایی را با هم تطبیق می‌دهم. برای ثبت حسابداری نیز نوع معامله، حساب بدهکار و حساب بستانکار باید مشخص باشد.";
  }

  if (values.length === 1) {
    return "مبلغ شناسایی‌شده: " + money(values[0], currency) + ". برای تحلیل دقیق‌تر، نوع عملیات را مشخص کن؛ مانند جمع، تفریق، محاسبه مالیات، سود، درآمد یا هزینه.";
  }

  return "من می‌توانم به‌صورت آفلاین محاسبات پایه مالی، جمع و تفریق مبالغ، برآورد سود، تحلیل درآمد و هزینه‌های ثبت‌شده و آماده‌سازی پیش‌نویس سند را انجام دهم.\n\nپرسشت را همراه با مبلغ‌ها و جزئیات معامله بنویس. برای نرخ‌های قانونی مالیات یا اطلاعاتی که در برنامه ثبت نشده‌اند، داده لازم را از تو می‌پرسم و عددی را حدس نمی‌زنم.";
}
