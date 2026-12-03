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


export type AssistantUiKey =
  | "photoQuota" | "deepQuota" | "upgradePlus" | "reading" | "analyzing"
  | "done" | "needsConfirmation" | "failed" | "retry" | "editText"
  | "save" | "cancel" | "remove" | "previewImage" | "text" | "file";

const assistantUiStrings: Record<"fa" | "en" | "ar" | "tr", Record<AssistantUiKey, string>> = {
  fa: {
    photoQuota: "تحلیل عکس: ۵ از ۵",
    deepQuota: "تفکر عمیق‌تر: ۲ از ۲",
    upgradePlus: "ارتقا به Plus",
    reading: "در حال خواندن…",
    analyzing: "در حال تحلیل…",
    done: "تمام شد",
    needsConfirmation: "نیاز به تأیید",
    failed: "خطا در خواندن فایل",
    retry: "تلاش دوباره",
    editText: "ویرایش متن",
    save: "ذخیره",
    cancel: "انصراف",
    remove: "حذف پیوست",
    previewImage: "پیش‌نمایش تصویر",
    text: "متن",
    file: "فایل"
  },
  en: {
    photoQuota: "Image analysis: 5 of 5",
    deepQuota: "Deeper thinking: 2 of 2",
    upgradePlus: "Upgrade to Plus",
    reading: "Reading…",
    analyzing: "Analyzing…",
    done: "Done",
    needsConfirmation: "Needs confirmation",
    failed: "File reading failed",
    retry: "Try again",
    editText: "Edit text",
    save: "Save",
    cancel: "Cancel",
    remove: "Remove attachment",
    previewImage: "Image preview",
    text: "Text",
    file: "File"
  },
  ar: {
    photoQuota: "تحليل الصور: ٥ من ٥",
    deepQuota: "التفكير الأعمق: ٢ من ٢",
    upgradePlus: "الترقية إلى Plus",
    reading: "جارٍ القراءة…",
    analyzing: "جارٍ التحليل…",
    done: "اكتمل",
    needsConfirmation: "بحاجة إلى تأكيد",
    failed: "تعذرت قراءة الملف",
    retry: "حاول مرة أخرى",
    editText: "تعديل النص",
    save: "حفظ",
    cancel: "إلغاء",
    remove: "إزالة المرفق",
    previewImage: "معاينة الصورة",
    text: "نص",
    file: "ملف"
  },
  tr: {
    photoQuota: "Görsel analizi: 5 / 5",
    deepQuota: "Derin düşünme: 2 / 2",
    upgradePlus: "Plus'a yükselt",
    reading: "Okunuyor…",
    analyzing: "Analiz ediliyor…",
    done: "Tamamlandı",
    needsConfirmation: "Onay gerekiyor",
    failed: "Dosya okunamadı",
    retry: "Yeniden dene",
    editText: "Metni düzenle",
    save: "Kaydet",
    cancel: "Vazgeç",
    remove: "Eki kaldır",
    previewImage: "Görsel önizleme",
    text: "Metin",
    file: "Dosya"
  }
};

export function getAssistantUiText(language: string, key: AssistantUiKey): string {
  const locale = language === "en" || language === "ar" || language === "tr" ? language : "fa";
  return assistantUiStrings[locale][key];
}
