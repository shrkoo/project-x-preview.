export type AssistantLanguage = {
  code: string;
  label: string;
  direction: "rtl" | "ltr";
  script: string;
};

const samples: Array<[RegExp,string,string,string]> = [
  [/[؀-ۿݐ-ݿ]/u, "ar", "Arabic", "rtl"],
  [/[Ѐ-ӿ]/u, "ru", "Cyrillic", "ltr"],
  [/[一-鿿]/u, "zh", "Han", "ltr"],
  [/[぀-ヿ]/u, "ja", "Japanese", "ltr"],
  [/[가-힯]/u, "ko", "Korean", "ltr"],
  [/[ऀ-ॿ]/u, "hi", "Devanagari", "ltr"]
];

export function detectAssistantLanguage(value: string, fallback = "en"): AssistantLanguage {
  const text = String(value || "").trim();
  if (!text) return describe(fallback);
  if (/[ڕڵۆێە]/u.test(text)) return describe("ckb");
  if (/[پچژگکی]/u.test(text) && /[؀-ۿ]/u.test(text)) return describe("fa");
  if (/[یڪگچپژ]/u.test(text) && /[؀-ۿ]/u.test(text)) return describe("fa");
  if (/[؀-ۿ]/u.test(text)) {
    if (/(میں|ہے|ہیں|اردو|آپ|کیا)/u.test(text)) return describe("ur");
    return describe("ar");
  }
  if (/[Ѐ-ӿ]/u.test(text)) return describe("ru");
  if (/[一-鿿]/u.test(text)) return describe("zh");
  if (/[぀-ヿ]/u.test(text)) return describe("ja");
  if (/[가-힯]/u.test(text)) return describe("ko");
  if (/[ऀ-ॿ]/u.test(text)) return describe("hi");
  const lower = text.toLocaleLowerCase();
  if (/[ıİğüşöç]/u.test(text) || /(merhaba|fatura|gider|gelir|nasıl|lütfen)/u.test(lower)) return describe("tr");
  if (/(hola|gastos|ingresos|factura|gracias|por favor)/u.test(lower)) return describe("es");
  if (/(bonjour|dépenses|revenus|facture|merci|comment)/u.test(lower)) return describe("fr");
  if (/(guten|ausgaben|einnahmen|rechnung|danke|bitte)/u.test(lower)) return describe("de");
  if (/(hello|the|and|please|expenses|income|invoice|what|how)/u.test(lower)) return describe("en");
  return describe(fallback);
}

export function describe(code: string): AssistantLanguage {
  const normalized = String(code || "en").toLowerCase().split(/[-_]/u)[0];
  const known: Record<string, [string,"rtl"|"ltr",string]> = {
    fa:["Persian","rtl","Arabic"], ckb:["Kurdish Sorani","rtl","Arabic"], ku:["Kurdish","ltr","Latin"],
    ar:["Arabic","rtl","Arabic"], ur:["Urdu","rtl","Arabic"], en:["English","ltr","Latin"],
    tr:["Turkish","ltr","Latin"], ru:["Russian","ltr","Cyrillic"], zh:["Chinese","ltr","Han"],
    ja:["Japanese","ltr","Japanese"], ko:["Korean","ltr","Hangul"], es:["Spanish","ltr","Latin"],
    fr:["French","ltr","Latin"], de:["German","ltr","Latin"], hi:["Hindi","ltr","Devanagari"]
  };
  const entry = known[normalized] || ["English","ltr","Latin"];
  return { code: known[normalized] ? normalized : "en", label: entry[0], direction: entry[1], script: entry[2] };
}

export function detectDocumentLanguage(value: string, fallback = "en"): AssistantLanguage {
  return detectAssistantLanguage(value, fallback);
}
