export type AssistantCopy = {
  confirmDelete: string;
  send: string;
  noMessages: string;
  result: string;
  noHistory: string;
  history: string;
  newChat: string;
  search: string;
  save: string;
  cancel: string;
  rename: string;
  delete: string;
};

const translations: Record<string, AssistantCopy> = {
  fa: {
    confirmDelete: "این گفتگو حذف شود؟", send: "ارسال",
    noMessages: "برای شروع، پرسشت را از دستیار هما بپرس.", result: "پاسخ",
    noHistory: "هنوز گفتگویی ثبت نشده است", history: "تاریخچه گفتگوها",
    newChat: "گفتگوی جدید", search: "جست‌وجوی گفتگوها", save: "ذخیره",
    cancel: "انصراف", rename: "تغییر نام", delete: "حذف"
  },
  ku: {
    confirmDelete: "ئەم گفتوگۆیە بسڕدرێتەوە؟", send: "ناردن",
    noMessages: "بۆ دەستپێکردن، پرسیارەکەت لە دەستیار هەما بکە.", result: "وەڵام",
    noHistory: "هێشتا هیچ گفتوگۆیەک نییە", history: "مێژووی گفتوگۆکان",
    newChat: "گفتوگۆی نوێ", search: "گەڕان لە گفتوگۆکان", save: "پاشەکەوت",
    cancel: "پاشگەزبوونەوە", rename: "گۆڕینی ناو", delete: "سڕینەوە"
  },
  en: {
    confirmDelete: "Delete this conversation?", send: "Send",
    noMessages: "Start a conversation by asking the Homa AI Assistant a question.", result: "Response",
    noHistory: "No conversations yet", history: "Conversation history",
    newChat: "New chat", search: "Search conversations", save: "Save",
    cancel: "Cancel", rename: "Rename", delete: "Delete"
  },
  ar: {
    confirmDelete: "هل تريد حذف هذه المحادثة؟", send: "إرسال",
    noMessages: "ابدأ محادثة بطرح سؤالك على مساعد Homa AI.", result: "الرد",
    noHistory: "لا توجد محادثات بعد", history: "سجل المحادثات",
    newChat: "محادثة جديدة", search: "البحث في المحادثات", save: "حفظ",
    cancel: "إلغاء", rename: "إعادة تسمية", delete: "حذف"
  },
  tr: {
    confirmDelete: "Bu konuşmayı silmek istiyor musunuz?", send: "Gönder",
    noMessages: "Homa AI Assistant'a soru sorarak başlayın.", result: "Yanıt",
    noHistory: "Henüz konuşma yok", history: "Konuşma geçmişi",
    newChat: "Yeni sohbet", search: "Konuşmalarda ara", save: "Kaydet",
    cancel: "İptal", rename: "Yeniden adlandır", delete: "Sil"
  }
};

export function getAssistantCopy(language: string): AssistantCopy {
  const code = String(language || "en").toLowerCase().split(/[-_]/u)[0];
  return translations[code] || translations.en;
}
