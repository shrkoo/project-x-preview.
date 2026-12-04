export type AssistantLanguage = {
  code: string;
  label: string;
  direction: "rtl" | "ltr";
  script: string;
};

export function detectAssistantLanguage(value: string, fallback = "en"): AssistantLanguage {
  const text = String(value || "").trim();
  if (!text) return describe(fallback);
  if (/[ڕڵۆێە]/u.test(text)) return describe("ckb");
  if (/[îû]/iu.test(text) || /\b(silav|spas|başî|çawa|rojbaş|kurdî|ez|tu)\b/iu.test(text)) return describe("kmr");
  if (/[ؠ-يٮ-ۓپچژگکیەڕڵۆێ]/u.test(text)) {
    if (/(میں|ہے|ہیں|اردو|آپ|کیا)/u.test(text)) return describe("ur");
    if (/[پچژگکی]/u.test(text) || /(ممنون|چطور|می‌|هزینه|درآمد|تومان|ریال|ماهانه|برای|چرا|کجا|آره|باید|هستم|شما|این)/u.test(text)) return describe("fa");
    if (/(مرحبا|كيف|ماذا|لماذا|شكرا|من فضلك|هذا|هذه|المالية|المصروفات|الدخل|الرصيد|العملة|شهري|أريد|هل)/u.test(text)) return describe("ar");
    const fallbackCode = describe(fallback).code;
    if (fallbackCode === "fa" || fallbackCode === "ar" || fallbackCode === "ku" || fallbackCode === "ckb" || fallbackCode === "ur") return describe(fallbackCode);
    return describe("ar");
  }
  if (/[Ѐ-ӿ]/u.test(text)) return describe("ru");
  if (/[一-鿿]/u.test(text)) return describe("zh");
  if (/[぀-ヿ]/u.test(text)) return describe("ja");
  if (/[가-힯]/u.test(text)) return describe("ko");
  if (/[ऀ-ॿ]/u.test(text)) return describe("hi");
  if (/[ঀ-৿]/u.test(text)) return describe("bn");
  if (/[஀-௿]/u.test(text)) return describe("ta");
  if (/[ಀ-೿]/u.test(text)) return describe("kn");
  if (/[ഀ-ൿ]/u.test(text)) return describe("ml");
  if (/[઀-૿]/u.test(text)) return describe("gu");
  if (/[਀-੿]/u.test(text)) return describe("pa");
  if (/[ఀ-౿]/u.test(text)) return describe("te");
  if (/[ก-๿]/u.test(text)) return describe("th");
  if (/[א-ת]/u.test(text)) return describe("he");
  if (/[Ͱ-Ͽ]/u.test(text)) return describe("el");
  if (/[Ա-Ֆ]/u.test(text)) return describe("hy");
  if (/[Ⴀ-ჿ]/u.test(text)) return describe("ka");
  if (/[ሀ-፿]/u.test(text)) return describe("am");
  const lower = text.toLocaleLowerCase();
  if (/[îû]/iu.test(text) || /\b(silav|spas|başî|çawa|rojbaş|kurdî|ez|tu)\b/iu.test(lower)) return describe("ku");
  if (/[ıİğüşöç]/u.test(text) || /\b(merhaba|fatura|gider|gelir|nasıl|lütfen|toplam|tarih|vergi|kdv|satıcı|alıcı|ödeme|tutar|miktar|birim)\b/u.test(lower)) return describe("tr");
  if (/[ăđơư]/iu.test(text) || /(xin chào|cảm ơn|không|được)/u.test(lower)) return describe("vi");
  if (/\b(hola|gastos|ingresos|factura|gracias|por favor|fecha|total|impuestos|subtotal)\b/u.test(lower)) return describe("es");
  if (/\b(bonjour|dépenses|revenus|facture|merci|comment|date|montant|total|tva)\b/u.test(lower)) return describe("fr");
  if (/\b(guten|ausgaben|einnahmen|rechnung|danke|bitte|datum|summe|betrag|mwst)\b/u.test(lower)) return describe("de");
  if (/\b(olá|despesas|receitas|fatura|obrigado|por favor)\b/u.test(lower)) return describe("pt");
  if (/\b(ciao|spese|entrate|fattura|grazie|per favore)\b/u.test(lower)) return describe("it");
  if (/\b(hallo|uitgaven|inkomsten|factuur|bedankt|alsjeblieft)\b/u.test(lower)) return describe("nl");
  if (/\b(halo|pengeluaran|pemasukan|tagihan|terima kasih|tolong)\b/u.test(lower)) return describe("id");
  if (/\b(hello|hi|hey|the|and|please|expenses|expense|income|invoice|what|how|monthly|spend|spending|show|balance|budget|who|are|you|my|this|read|check|total)\b/u.test(lower)) return describe("en");
  return describe(fallback);
}

export function describe(code: string): AssistantLanguage {
  const normalized = String(code || "en").toLowerCase().split(/[-_]/u)[0];
  const known: Record<string, [string,"rtl"|"ltr",string]> = {
    fa:["Persian","rtl","Arabic"], ckb:["Kurdish Sorani","rtl","Arabic"], ku:["Kurdish Sorani","rtl","Arabic"], kmr:["Kurdish Kurmanji","ltr","Latin"],
    ar:["Arabic","rtl","Arabic"], ur:["Urdu","rtl","Arabic"], he:["Hebrew","rtl","Hebrew"], en:["English","ltr","Latin"],
    tr:["Turkish","ltr","Latin"], ru:["Russian","ltr","Cyrillic"], zh:["Chinese","ltr","Han"],
    ja:["Japanese","ltr","Japanese"], ko:["Korean","ltr","Hangul"], es:["Spanish","ltr","Latin"],
    fr:["French","ltr","Latin"], de:["German","ltr","Latin"], hi:["Hindi","ltr","Devanagari"],
    bn:["Bengali","ltr","Bengali"], ta:["Tamil","ltr","Tamil"], te:["Telugu","ltr","Telugu"],
    kn:["Kannada","ltr","Kannada"], ml:["Malayalam","ltr","Malayalam"], gu:["Gujarati","ltr","Gujarati"],
    pa:["Punjabi","ltr","Gurmukhi"], th:["Thai","ltr","Thai"], el:["Greek","ltr","Greek"],
    hy:["Armenian","ltr","Armenian"], ka:["Georgian","ltr","Georgian"], am:["Amharic","ltr","Ethiopic"],
    vi:["Vietnamese","ltr","Latin"], pt:["Portuguese","ltr","Latin"], it:["Italian","ltr","Latin"],
    nl:["Dutch","ltr","Latin"], id:["Indonesian","ltr","Latin"]
  };
  const entry = known[normalized] || ["English","ltr","Latin"];
  return { code: known[normalized] ? normalized : "en", label: entry[0], direction: entry[1], script: entry[2] };
}

export function detectDocumentLanguage(value: string, fallback = "en"): AssistantLanguage {
  return detectAssistantLanguage(value, fallback);
}
