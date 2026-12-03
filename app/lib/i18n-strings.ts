export type AssistantSuggestionKey =
  | "balances" | "expense" | "income" | "invoice" | "week" | "topCategory"
  | "budget" | "today" | "commitments" | "savings" | "monthCompare" | "reduce"
  | "newChat" | "menu" | "suggestions";

const assistantSuggestionStrings = {
  fa: {
    balances: "بررسی موجودی حساب‌ها",
    expense: "ثبت هزینه جدید",
    income: "ثبت درآمد جدید",
    invoice: "تحلیل فاکتور (عکس بگیر)",
    week: "هزینه‌های این هفته را خلاصه کن",
    topCategory: "بیشترین دسته هزینه این ماه کدام است؟",
    budget: "بودجه این ماه چقدر مانده؟",
    today: "تراکنش‌های امروز را نشان بده",
    commitments: "اقساط و تعهدات نزدیک",
    savings: "پس‌انداز این ماه چقدر بود؟",
    monthCompare: "مقایسه هزینه این ماه با ماه قبل",
    reduce: "پیشنهاد برای کاهش هزینه",
    newChat: "گفتگوی جدید",
    menu: "منوی دستیار",
    suggestions: "پیشنهادهای حسابداری"
  },
  en: {
    balances: "Check account balances",
    expense: "Add a new expense",
    income: "Add new income",
    invoice: "Analyze an invoice (take a photo)",
    week: "Summarize this week's expenses",
    topCategory: "Which category had the highest spending this month?",
    budget: "How much of this month's budget remains?",
    today: "Show today's transactions",
    commitments: "Upcoming installments and commitments",
    savings: "How much did I save this month?",
    monthCompare: "Compare this month's expenses with last month",
    reduce: "Suggest ways to reduce expenses",
    newChat: "New chat",
    menu: "Assistant menu",
    suggestions: "Accounting suggestions"
  },
  ar: {
    balances: "تحقق من أرصدة الحسابات",
    expense: "إضافة مصروف جديد",
    income: "إضافة دخل جديد",
    invoice: "تحليل فاتورة (التقط صورة)",
    week: "لخّص مصروفات هذا الأسبوع",
    topCategory: "ما فئة الإنفاق الأعلى هذا الشهر؟",
    budget: "كم تبقّى من ميزانية هذا الشهر؟",
    today: "اعرض معاملات اليوم",
    commitments: "الأقساط والالتزامات القادمة",
    savings: "كم ادّخرت هذا الشهر؟",
    monthCompare: "قارن مصروفات هذا الشهر بالشهر الماضي",
    reduce: "اقترح طرقًا لتقليل المصروفات",
    newChat: "محادثة جديدة",
    menu: "قائمة المساعد",
    suggestions: "اقتراحات المحاسبة"
  },
  tr: {
    balances: "Hesap bakiyelerini kontrol et",
    expense: "Yeni gider ekle",
    income: "Yeni gelir ekle",
    invoice: "Faturayı analiz et (fotoğraf çek)",
    week: "Bu haftanın giderlerini özetle",
    topCategory: "Bu ay en yüksek harcama hangi kategoride?",
    budget: "Bu ayki bütçeden ne kadar kaldı?",
    today: "Bugünkü işlemleri göster",
    commitments: "Yaklaşan taksitler ve yükümlülükler",
    savings: "Bu ay ne kadar tasarruf ettim?",
    monthCompare: "Bu ayın giderlerini geçen ayla karşılaştır",
    reduce: "Giderleri azaltmak için öneriler sun",
    newChat: "Yeni sohbet",
    menu: "Asistan menüsü",
    suggestions: "Muhasebe önerileri"
  }
} as const;

export function getAssistantSuggestionText(
  language: string,
  key: AssistantSuggestionKey
): string {
  const locale = language === "en" || language === "ar" || language === "tr" ? language : "fa";
  return assistantSuggestionStrings[locale][key];
}
