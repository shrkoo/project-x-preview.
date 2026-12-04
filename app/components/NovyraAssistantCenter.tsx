"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarClock, ChartNoAxesCombined, ClipboardList, Copy, Check, FileText,
  History, MessageCircle, MessageCircleDashed, Plus, ReceiptText, Search, Send, ShieldCheck, Sparkles, Camera, Image as ImageIcon, ThumbsUp, ThumbsDown, Share2,
  TrendingDown, Wallet, X, Pencil, Trash2, Paperclip, Mic,
  Menu, Settings, FolderPlus, Folder, SlidersHorizontal, Download, Radio, Gauge, Square, Home
} from "lucide-react";
import type { AssistantAccount, AssistantTransaction } from "../lib/assistant-context";
import { buildAssistantFinanceContext as buildStructuredFinanceContext } from "../lib/assistant/finance-context";
import { describe as describeAssistantLanguage, detectAssistantLanguage as detectLanguage } from "../lib/assistant/language";
import { assistantBrandFooter, cleanAssistantText, isFinancialAssistantContent } from "../lib/assistant/format";
import { getAssistantCopy } from "../lib/assistant/i18n";
import { streamAssistantChat } from "../lib/assistant/stream";
import { buildOfflineAccountingReply, toLatinDigits } from "../lib/assistant-offline";
import { getAssistantSuggestionText, getAssistantUiText } from "../lib/i18n-strings";
import { classifyPersonalCategory, parseNaturalLanguagePersonalTransaction, parseReceiptText, PERSONAL_FINANCE_PREMIUM } from "../lib/personal-finance-engine";


function detectAssistantLanguage(value: string, fallback = "en"): string {
  return detectLanguage(value, fallback).code;
}
function assistantTextDirection(value: string, fallback = "en"): "rtl" | "ltr" {
  return detectLanguage(value, fallback).direction;
}
function isFinanceAssistantReply(prompt: string, reply: string): boolean {
  return isFinancialAssistantContent(prompt + " " + reply);
}
function shouldShowTrendChart(prompt: string): boolean {
  return /(trend|over time|month.?by.?month|weekly|daily|monthly|chart|graph|روند|نمودار|ماهانه|هفتگی|روزانه|ڕەوت|مانگانە|هەفتانە|ڕۆژانە|اتجاه|شهري|أسبوعي|اتجاهات|eğilim|aylık|haftalık|günlük)/iu.test(prompt);
}
function resolveAssistantAnswerLanguage(prompt: string, previous: string, document: string, fallback: string): string {
  const current = String(prompt || "").trim();
  const hasScript = /[\u0620-\u064A\u066E-\u06D3\u067E\u0686\u0698\u06AF\u06A9\u06CC\u06D5\u0695\u06B5\u06C6\u06CE\u0400-\u04FF\u0900-\u097F\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/u.test(current);
  const shortEnglish = /^(hi|hey|hello|thanks|who|what|why|ok)[.!?]*$/iu.test(current);
  const simpleWords = current.length >= 3 && /^[\p{L}\s.!?,\u0027-]+$/u.test(current);
  if (current.length >= 10 || hasScript || shortEnglish || simpleWords) return detectAssistantLanguage(current, fallback);
  if (previous.trim()) return detectAssistantLanguage(previous, fallback);
  if (document.trim()) return detectAssistantLanguage(document, fallback);
  return detectAssistantLanguage(current, fallback);
}

function voiceLocaleForLanguage(language: string): string {
  const code = describeAssistantLanguage(language).code;
  const locales: Record<string,string> = { fa:"fa-IR", en:"en-US", ar:"ar-SA", tr:"tr-TR", ckb:"ckb-IQ", ku:"ckb-IQ", kmr:"ku-TR", ru:"ru-RU", zh:"zh-CN", es:"es-ES", fr:"fr-FR", de:"de-DE", hi:"hi-IN", ur:"ur-PK" };
  return locales[code] || "en-US";
}
function assistantDeepProgress(language: string): string {
  const code = describeAssistantLanguage(language).code;
  if (code === "fa") return "در حال تحلیل عمیق · در حال بررسی اعداد · در حال مقایسه درآمد و هزینه…";
  if (code === "ar") return "جارٍ التحليل العميق · مراجعة الأرقام · مقارنة الفترات…";
  if (code === "tr") return "Derin analiz sürüyor · veriler inceleniyor · dönemler karşılaştırılıyor…";
  return "Deep analysis in progress · reviewing figures · comparing periods…";
}
function assistantMemoryPrompt(language: string, memory: string, persona: string): string {
  const code = describeAssistantLanguage(language).code;
  const header = code === "fa" ? "دستورهای شخصی‌سازی کاربر: " : code === "ku" || code === "ckb" ? "ڕێنماییە تایبەتییەکانی بەکارهێنەر: " : code === "ar" ? "تفضيلات المستخدم: " : code === "tr" ? "Kullanıcı tercihleri: " : "User-provided assistant preferences: ";
  const tone = persona === "friendly"
    ? (code === "fa" ? "لحن پاسخ دوستانه و حرفه‌ای باشد." : code === "ku" || code === "ckb" ? "شێوازی وەڵامدانەوە دۆستانە و پیشەیی بێت." : code === "ar" ? "استخدم نبرة ودودة ومهنية." : code === "tr" ? "Samimi ve profesyonel bir ton kullan." : "Use a friendly and professional tone.")
    : (code === "fa" ? "لحن پاسخ رسمی و حرفه‌ای باشد." : code === "ku" || code === "ckb" ? "شێوازی وەڵامدانەوە فەرمی و پیشەیی بێت." : code === "ar" ? "استخدم نبرة رسمية ومهنية." : code === "tr" ? "Resmî ve profesyonel bir ton kullan." : "Use a formal and professional tone.");
  return "\n\n" + header + memory.trim() + "\n" + tone;
}

function assistantTimeoutText(language: string): string {
  const code = describeAssistantLanguage(language).code;
  if (code === "fa") return "زمان پاسخ‌گویی تمام شد؛ دوباره تلاش کن.";
  if (code === "ku" || code === "ckb") return "کاتی وەڵامدانەوە تەواو بوو؛ تکایە دووبارە هەوڵ بدە.";
  if (code === "ar") return "انتهت مهلة الطلب. يرجى المحاولة مرة أخرى.";
  if (code === "tr") return "İstek zaman aşımına uğradı. Lütfen yeniden deneyin.";
  return "The request timed out. Please try again.";
}
function attachmentTextPrefix(language: string): string {
  const code = describeAssistantLanguage(language).code;
  if (code === "fa") return "\n\nمتن استخراج‌شده از پیوست:\n";
  if (code === "ku" || code === "ckb") return "\n\nدەقی دەرهێنراو لە هاوپێچ:\n";
  if (code === "ar") return "\n\nالنص المستخرج من المرفق:\n";
  if (code === "tr") return "\n\nEkten çıkarılan metin:\n";
  return "\n\nExtracted text from attachment:\n";
}
function formatAssistantDate(value: string, locale?: string, calendar?: string): string {
  const date = new Date(value + "T12:00:00Z");
  if (Number.isNaN(date.getTime())) return value;
  try { return new Intl.DateTimeFormat(locale || undefined, { dateStyle: "medium", calendar: calendar || undefined, timeZone: "UTC" }).format(date); }
  catch { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(date); }
}
function formatAssistantMonth(value: string, locale?: string, calendar?: string): string {
  const date = new Date((/^\\d{4}-\\d{2}-\\d{2}$/u.test(value) ? value : value + "-01") + "T12:00:00Z");
  if (Number.isNaN(date.getTime())) return value;
  try { return new Intl.DateTimeFormat(locale || undefined, { month: "short", year: "numeric", calendar: calendar || undefined, timeZone: "UTC" }).format(date); }
  catch { return new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" }).format(date); }
}
function formatAssistantAmount(value: number, currency: string, locale?: string): string {
  let amount = String(value);
  try { amount = new Intl.NumberFormat(locale || undefined, { maximumFractionDigits: 2 }).format(value); }
  catch { amount = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value); }
  return currency ? amount + " " + currency : amount;
}

function deepFollowupPrompts(language: string): string[] {
  const code = describeAssistantLanguage(language).code;
  if (code === "fa") return ["علت اصلی این تغییر را دقیق‌تر بررسی کن", "یک سناریوی محتاطانه هم محاسبه کن", "برای این هدف برنامه عملی پیشنهاد بده"];
  if (code === "ku" || code === "ckb") return ["هۆکاری سەرەکی ئەم گۆڕانکارییە زیاتر ڕوون بکەرەوە", "دۆخێکی پارێزکارانەتر پیشان بدە", "بۆ ئەم ئامانجە پلانێکی کرداری پێشنیار بکە"];
  if (code === "ar") return ["حلّل السبب الرئيسي بمزيد من التفصيل", "اعرض سيناريو أكثر تحفظًا", "اقترح خطة عملية لهذا الهدف"];
  if (code === "tr") return ["Bu değişimin ana nedenini ayrıntılandır", "Daha temkinli bir senaryo göster", "Bu hedef için uygulanabilir bir plan öner"];
  return ["Explain the main driver in more detail", "Show a more conservative scenario", "Suggest a practical plan for this goal"];
}
type ExpenseDraft = { kind: "income" | "expense"; title: string; amount: number; date: string; category: string; account?: string; note?: string; source?: "manual" | "voice" | "photo" };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number; draft?: ExpenseDraft; answerLanguage?: string; deep?: boolean; finance?: boolean; chartData?: Array<{ month: string; income: number; expense: number; net: number; transactions: number }>; sourceBasis?: { from: string; to: string; transactions: number }; chartKind?: "daily" | "weekly" | "monthly" };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[]; projectId?: string | null };
type PendingAttachment = { id: string; name: string; mime: string; size: number; dataUrl: string; text?: string; ocrConfidence?: number | null; receipt?: ReturnType<typeof parseReceiptText>; file?: File; progress?: number | null; progressLabel?: string; status?: "reading" | "done" | "needs-review" | "error" };
type AssistantProject = { id: string; name: string; createdAt: number; updatedAt?: number };
type Props = {
  accountId: string;
  accountName: string;
  accountType: "personal" | "business";
  language: string;
  direction: "rtl" | "ltr";
  currency: string;
  monthlyBudget?: string;
  country?: string;
  calendar?: string;
  locale?: string;
  savingsGoal?: { target?: number; saved?: number; deadline?: string } | null;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  commitments: Array<{ id: string; title: string; amount: number; dueDate: string; kind?: "bill" | "installment" | "debt" | "receivable" | "subscription" | "check" | "promissory_note"; status: "open" | "paid"; instrumentNumber?: string; counterparty?: string; direction?: "payable" | "receivable" }>;
  onAddTransaction: (draft?: ExpenseDraft) => void;
  onOpenTransactions: () => void;
  onOpenReports: () => void;
  onUpgrade: () => void;
  onOpenSettings: () => void;
  onReturn?: () => void;
};
type Action = { title: string; description: string; prompt: string; icon: typeof Sparkles; onSelect?: () => void };
type SuggestionId = "balances" | "expense" | "income" | "invoice" | "week" | "topCategory" | "budget" | "today" | "commitments" | "savings" | "monthCompare" | "reduce";
let previousAssistantSuggestionSets: SuggestionId[][] = [];
function chooseAssistantSuggestions(props: Props & { monthlyBudget?: number | string }): SuggestionId[] {
  const relevant: SuggestionId[] = [];
  if (props.accounts.length) relevant.push("balances");
  if (props.commitments.some(item => item.status === "open" && item.dueDate >= props.asOfDate)) relevant.push("commitments");
  const expenses = props.items.filter(item => item.kind === "expense" && Number(item.amount) > 0 && item.date >= props.periodStart && item.date <= props.periodEnd);
  if (expenses.length) relevant.push("topCategory");
  if (Number(props.monthlyBudget) > 0) relevant.push("budget");
  const all: SuggestionId[] = ["balances","expense","income","invoice","week","topCategory","budget","today","commitments","savings","monthCompare","reduce"];
  const eligible = all.filter(id => id !== "budget" || Number(props.monthlyBudget) > 0)
    .filter(id => id !== "commitments" || relevant.includes("commitments"))
    .filter(id => id !== "topCategory" || relevant.includes("topCategory"));
  const shuffle = (values: SuggestionId[]) => {
    const result = [...values];
    for (let i=result.length-1;i>0;i-=1) { const j=Math.floor(Math.random()*(i+1)); [result[i],result[j]]=[result[j],result[i]]; }
    return result;
  };
  const recentIds = new Set(previousAssistantSuggestionSets.flat());
  const priority = [...new Set(relevant)].filter(id => !recentIds.has(id));
  let chosen = [...priority, ...shuffle(eligible.filter(id => !priority.includes(id) && !recentIds.has(id)))].slice(0,3);
  if (chosen.length < 3) chosen = [...chosen, ...shuffle(eligible.filter(id => !chosen.includes(id)))].slice(0,3);
  previousAssistantSuggestionSets = [...previousAssistantSuggestionSets, chosen].slice(-3);
  return chosen;
}

const faActions: Action[] = [
  { title: "رسید خرید را بخوان", description: "فروشگاه، تاریخ، شرح و مبلغ را از تصویر استخراج کن", prompt: "رسید خرید شخصی پیوست‌شده را بخوان. نام فروشگاه، تاریخ، شرح اقلام و مبلغ قابل پرداخت را استخراج کن. اطلاعات ناقص را مشخص کن و هیچ جمع یا مبلغی را خودت محاسبه نکن.", icon: ReceiptText },
  { title: "پیش‌نویس تراکنش شخصی", description: "درآمد یا هزینه را برای تأیید آماده کن", prompt: "با اطلاعاتی که می‌دهم پیش‌نویس درآمد یا هزینه شخصی بساز. اگر حساب، مبلغ، تاریخ یا دسته‌بندی مشخص نیست سؤال بپرس. قبل از تأیید من چیزی ثبت نکن.", icon: FileText },
  { title: "دسته‌بندی هزینه‌ها", description: "الگوی هزینه‌های شخصی را پیدا کن", prompt: "هزینه‌های شخصی ثبت‌شده را بر اساس دسته و دوره گروه‌بندی کن. فقط جمع‌های از پیش محاسبه‌شده موتور مالی را توضیح بده و انتقال‌ها را هزینه حساب نکن.", icon: ChartNoAxesCombined },
  { title: "چرا موجودی کمتر شده؟", description: "تغییر درآمد، هزینه و موجودی را بررسی کن", prompt: "با مقایسه دوره‌های قابل‌مقایسه توضیح بده چرا موجودی شخصی کمتر شده است. فقط از نتایج محاسبه‌شده و داده‌های موجود استفاده کن و موارد نامشخص را جدا کن.", icon: TrendingDown }
];
const enActions: Action[] = [
  { title: "Read a purchase receipt", description: "Extract merchant, date, items and amount from a photo", prompt: "Read the attached personal purchase receipt. Extract merchant, date, item descriptions and amount due. Flag missing information and do not calculate any totals yourself.", icon: ReceiptText },
  { title: "Prepare a personal transaction", description: "Prepare income or expense details for confirmation", prompt: "Prepare a personal income or expense draft from the details I provide. Ask for a missing account, amount, date or category. Do not save anything before my confirmation.", icon: FileText },
  { title: "Categorize personal spending", description: "Find patterns in recorded personal expenses", prompt: "Group recorded personal expenses by category and period. Explain only totals already calculated by the finance engine and do not count transfers as expenses.", icon: ChartNoAxesCombined },
  { title: "Why is my balance lower?", description: "Review changes in personal income, expenses and balances", prompt: "Explain why my personal balance is lower by comparing comparable periods. Use only precomputed results and available records; separate unknowns.", icon: TrendingDown }
];
const arActions: Action[] = [
  { title: "قراءة إيصال شراء", description: "استخراج المتجر والتاريخ والمواد والمبلغ من الصورة", prompt: "اقرأ إيصال الشراء الشخصي المرفق. استخرج اسم المتجر والتاريخ ووصف العناصر والمبلغ المستحق. وضّح المعلومات الناقصة ولا تحسب الإجماليات بنفسك.", icon: ReceiptText },
  { title: "إعداد مسودة معاملة", description: "إعداد دخل أو مصروف للمراجعة والتأكيد", prompt: "أعد مسودة دخل أو مصروف شخصي من التفاصيل التي أقدمها. اسأل عن الحساب أو المبلغ أو التاريخ أو الفئة الناقصة. لا تسجل أي شيء قبل تأكيدي.", icon: FileText },
  { title: "تصنيف المصروفات", description: "اكتشاف الأنماط في المصروفات المسجلة", prompt: "اجمع المصروفات الشخصية المسجلة حسب الفئة والفترة. اشرح الإجماليات التي حسبها محرك الحسابات فقط ولا تحتسب التحويلات كمصروفات.", icon: ChartNoAxesCombined },
  { title: "لماذا انخفض رصيدي؟", description: "مراجعة التغير في الدخل والمصروفات والأرصدة", prompt: "اشرح سبب انخفاض رصيدي الشخصي بمقارنة فترات متساوية. استخدم النتائج المحسوبة والسجلات المتاحة فقط وافصل المعلومات غير المعروفة.", icon: TrendingDown }
];
const trActions: Action[] = [
  { title: "Satın alma fişini oku", description: "Fotoğraftan mağaza, tarih, kalemler ve tutarı çıkar", prompt: "Ekli kişisel alışveriş fişini oku. Mağaza adını, tarihi, ürün açıklamalarını ve ödenecek tutarı çıkar. Eksik bilgileri belirt ve toplamları kendin hesaplama.", icon: ReceiptText },
  { title: "İşlem taslağı hazırla", description: "Onay için gelir veya gider taslağı oluştur", prompt: "Verdiğim bilgilerle kişisel gelir veya gider taslağı hazırla. Eksik hesap, tutar, tarih veya kategori varsa sor. Onayım olmadan hiçbir şeyi kaydetme.", icon: FileText },
  { title: "Giderleri kategorilere ayır", description: "Kaydedilmiş kişisel giderlerdeki örüntüleri bul", prompt: "Kaydedilmiş kişisel giderleri kategori ve döneme göre grupla. Yalnızca finans motorunun önceden hesapladığı toplamları açıkla ve transferleri gider sayma.", icon: ChartNoAxesCombined },
  { title: "Bakiyem neden azaldı?", description: "Gelir, gider ve bakiyedeki değişimleri incele", prompt: "Karşılaştırılabilir dönemleri karşılaştırarak kişisel bakiyemin neden azaldığını açıkla. Yalnızca önceden hesaplanmış sonuçları ve mevcut kayıtları kullan; bilinmeyenleri ayrı belirt.", icon: TrendingDown }
];
const kuActions: Action[] = [
  { title: "وەسڵی کڕین بخوێنەوە", description: "دەرکردنی فرۆشگا، بەروار، کاڵاکان و بڕ لە وێنە", prompt: "وەسڵی کڕینی کەسیی هاوپێچکراو بخوێنەوە. ناوی فرۆشگا، بەروار، وردەکاری کاڵاکان و کۆی پارەکە دەربهێنە. زانیاریی نەبوو دیاری بکە و کۆیەکان خۆت مەژمێرە.", icon: ReceiptText },
  { title: "ڕەشنووسی مامەڵە", description: "ئامادەکردنی داهات یان خەرجی بۆ پشتڕاستکردنەوە", prompt: "لەسەر ئەو زانیارییانەی پێت دەدەم ڕەشنووسی داهات یان خەرجی ئامادە بکە. ئەگەر هەژمار، بڕ، بەروار یان هاوپۆل نەبوو پرسیار بکە. بەبێ پشتڕاستکردنەوەی من هیچ شتێک تۆمار مەکە.", icon: FileText },
  { title: "هاوپۆلکردنی خەرجی", description: "دۆزینەوەی شێوازەکان لە خەرجییە تۆمارکراوەکان", prompt: "خەرجییە کەسییە تۆمارکراوەکان بەپێی هاوپۆل و ماوە کۆبکەرەوە. تەنها کۆی ژمێردراوی سیستەمی دارایی ڕوون بکەرەوە و گواستنەوەکان بە خەرجی مەژمێرە.", icon: ChartNoAxesCombined },
  { title: "بۆچی باڵانسەکەم کەم بووە؟", description: "پێداچوونەوە بە گۆڕانی داهات، خەرجی و باڵانس", prompt: "بە بەراوردکردنی ماوەی هاوشێوە ڕوون بکەرەوە بۆچی باڵانسی کەسیی من کەم بووە. تەنها ئەنجامی ژمێردراو و تۆمارە بەردەستەکان بەکاربهێنە و زانیاریی نەزانراو جیا بکەرەوە.", icon: TrendingDown }
];
const stripAssistantEmoji = (value: string) => value
  .replace(/[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
  .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, "");

const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);

type TesseractApi = { recognize: (image: File | HTMLCanvasElement, languages: string, options?: { logger?: (message: { status?: string; progress?: number }) => void }) => Promise<{ data?: { text?: string; confidence?: number; script?: string } }> };
type PdfJsApi = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (options: any) => { promise: Promise<any> } };
type XlsxApi = { read: (data: ArrayBuffer, options: Record<string, unknown>) => { SheetNames: string[]; Sheets: Record<string, unknown> }; utils: { sheet_to_csv: (sheet: unknown) => string } };

async function extractSpreadsheetText(file: File): Promise<string> {
  const w = window as Window & { XLSX?: XlsxApi };
  if (!w.XLSX) await loadScriptOnce("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", "XLSX");
  const xlsx = w.XLSX || (window as any).XLSX as XlsxApi | undefined;
  if (!xlsx?.read || !xlsx?.utils?.sheet_to_csv) throw new Error("spreadsheet_reader_unavailable");
  const workbook = xlsx.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  const text = workbook.SheetNames.slice(0, 8).map(name => "Sheet: " + name + "\n" + xlsx.utils.sheet_to_csv(workbook.Sheets[name])).join("\n\n").slice(0, 18000);
  if (!text.trim()) throw new Error("empty_spreadsheet");
  return text;
}

async function loadScriptOnce(src: string, marker: string): Promise<void> {
  const existing = document.querySelector<HTMLScriptElement>('script[data-assistant-cdn="' + marker + '"]');
  if (existing) {
    if ((window as any)[marker]) return;
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("cdn_load_failed")), { once: true });
    });
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src; script.async = true; script.dataset.assistantCdn = marker;
    script.onload = () => resolve(); script.onerror = () => reject(new Error("cdn_load_failed"));
    document.head.appendChild(script);
  });
}

type AttachmentProgress = (progress: number | null, label: string) => void;

function ocrLanguageForScript(script: string, fallback: string): string {
  const language = detectAssistantLanguage("", fallback);
  if (/arabic/i.test(script)) {
    if (language === "ur") return "urd+eng";
    if (language === "ckb" || language === "ku") return "kur+ara+fas+eng";
    if (language === "kmr") return "kmr+tur+eng";
    return "ara+fas+eng";
  }
  if (/latin/i.test(script) && ["fa","ar","ur","ckb","ku"].includes(language)) return "eng";
  if (/cyrillic/i.test(script)) return "rus+eng";
  if (/han|chinese/i.test(script)) return "chi_sim+eng";
  if (/devanagari/i.test(script)) return "hin+eng";
  if (/bengali/i.test(script)) return "ben+eng";
  if (/tamil/i.test(script)) return "tam+eng";
  if (/telugu/i.test(script)) return "tel+eng";
  if (/kannada/i.test(script)) return "kan+eng";
  if (/malayalam/i.test(script)) return "mal+eng";
  if (/gujarati/i.test(script)) return "guj+eng";
  if (/gurmukhi/i.test(script)) return "pan+eng";
  if (/thai/i.test(script)) return "tha+eng";
  if (/hebrew/i.test(script)) return "heb+eng";
  if (/greek/i.test(script)) return "ell+eng";
  if (/armenian/i.test(script)) return "hye+eng";
  if (/georgian/i.test(script)) return "kat+eng";
  if (/ethiopic/i.test(script)) return "amh+eng";
  if (/hangul|korean/i.test(script)) return "kor+eng";
  if (/japanese/i.test(script)) return "jpn+eng";
  if (language === "tr") return "tur+eng";
  if (language === "es") return "spa+eng";
  if (language === "fr") return "fra+eng";
  if (language === "de") return "deu+eng";
  if (language === "hi") return "hin+eng";
  if (language === "bn") return "ben+eng";
  if (language === "ta") return "tam+eng";
  if (language === "te") return "tel+eng";
  if (language === "kn") return "kan+eng";
  if (language === "ml") return "mal+eng";
  if (language === "gu") return "guj+eng";
  if (language === "pa") return "pan+eng";
  if (language === "th") return "tha+eng";
  if (language === "he") return "heb+eng";
  if (language === "el") return "ell+eng";
  if (language === "hy") return "hye+eng";
  if (language === "ka") return "kat+eng";
  if (language === "am") return "amh+eng";
  if (language === "vi") return "vie+eng";
  if (language === "pt") return "por+eng";
  if (language === "it") return "ita+eng";
  if (language === "nl") return "nld+eng";
  if (language === "id") return "ind+eng";
  if (language === "ur") return "urd+eng";
  if (language === "ru") return "rus+eng";
  if (language === "zh") return "chi_sim+eng";
  if (language === "fa") return "fas+eng";
  if (language === "ar") return "ara+eng";
  if (language === "ckb" || language === "ku") return "kur+ara+fas+eng";
  if (language === "kmr") return "kmr+tur+eng";
  return "eng";
}

async function detectOcrLanguages(tesseract: TesseractApi, image: File | HTMLCanvasElement, fallback: string): Promise<string> {
  try {
    const orientation = await tesseract.recognize(image, "osd");
    const script = String(orientation.data?.script || "");
    if (script) return ocrLanguageForScript(script, fallback);
  } catch { /* OSD data is optional; app language is the fallback. */ }
  return ocrLanguageForScript("", fallback);
}

async function recognizeWithOcrFallback(tesseract: TesseractApi, image: File | HTMLCanvasElement, languages: string, logger: (message: { status?: string; progress?: number }) => void) {
  try { return await tesseract.recognize(image, languages, { logger }); }
  catch {
    const fallback = languages.includes("kmr") ? "tur+eng" : languages.includes("kur") ? "ara+fas+eng" : "eng";
    if (fallback === languages) throw new Error("ocr_language_pack_unavailable");
    return tesseract.recognize(image, fallback, { logger });
  }
}

async function extractReceiptText(file: File, mime: string, onProgress?: AttachmentProgress, fallbackLanguage = "fa"): Promise<{ text: string; confidence: number | null }> {
  const w = window as Window & { Tesseract?: TesseractApi; pdfjsLib?: PdfJsApi };
  if (!w.Tesseract) await loadScriptOnce("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js", "Tesseract");
  const tesseract = w.Tesseract || (window as any).Tesseract as TesseractApi | undefined;
  if (!tesseract?.recognize) throw new Error("ocr_unavailable");
  let activePdfPageLabel = "";
  const logger = (message: { status?: string; progress?: number }) => {
    const value = Number(message.progress);
    onProgress?.(Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value * 100))) : null, activePdfPageLabel || String(message.status || "recognizing"));
  };
  if (mime !== "application/pdf") {
    const languages = await detectOcrLanguages(tesseract, file, fallbackLanguage);
    let result;
    if (languages === "fas+eng" && !onProgress) {
      try { result = await tesseract.recognize(file, "fas+eng"); }
      catch { result = await recognizeWithOcrFallback(tesseract, file, languages, logger); }
    } else result = await recognizeWithOcrFallback(tesseract, file, languages, logger);
    const firstPassText = String(result.data?.text || "");
    const detectedDocumentLanguage = detectAssistantLanguage(firstPassText, fallbackLanguage);
    const refinedLanguages = ocrLanguageForScript("", detectedDocumentLanguage);
    if (refinedLanguages !== languages) result = await recognizeWithOcrFallback(tesseract, file, refinedLanguages, logger);
    const confidence = Number(result.data?.confidence);
    return { text: toLatinDigits(stripAssistantEmoji(String(result.data?.text || "").trim())).slice(0, 14000), confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, confidence)) : null };
  }
  if (!w.pdfjsLib) await loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "pdfjsLib");
  const pdfjs = w.pdfjsLib || (window as any).pdfjsLib as PdfJsApi | undefined;
  if (!pdfjs?.getDocument) throw new Error("pdf_reader_unavailable");
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  const confidences: number[] = [];
  const totalPages = Math.min(Number(pdf.numPages) || 1, 5);
  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    activePdfPageLabel = "صفحه " + pageNumber + " از " + totalPages;
    onProgress?.(Math.round(((pageNumber - 1) / totalPages) * 100), activePdfPageLabel);
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent?.();
    const embeddedText = Array.isArray(textContent?.items) ? textContent.items.map((item: any) => String(item?.str || "")).join(" ").trim() : "";
    if (embeddedText.length > 80) {
      pages.push(embeddedText);
      onProgress?.(Math.round((pageNumber / totalPages) * 100), "PDF text");
      continue;
    }
    const viewport = page.getViewport({ scale: 1.6 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) continue;
    await page.render({ canvasContext: context, viewport }).promise;
    const languages = await detectOcrLanguages(tesseract, canvas, embeddedText ? detectAssistantLanguage(embeddedText, fallbackLanguage) : fallbackLanguage);
    let result = await recognizeWithOcrFallback(tesseract, canvas, languages, logger);
    const firstPassText = String(result.data?.text || "");
    const detectedDocumentLanguage = detectAssistantLanguage(firstPassText, embeddedText ? detectAssistantLanguage(embeddedText, fallbackLanguage) : fallbackLanguage);
    const refinedLanguages = ocrLanguageForScript("", detectedDocumentLanguage);
    if (refinedLanguages !== languages) result = await recognizeWithOcrFallback(tesseract, canvas, refinedLanguages, logger);
    const pageText = String(result.data?.text || "").trim();
    if (pageText) pages.push(pageText);
    const confidence = Number(result.data?.confidence);
    if (Number.isFinite(confidence)) confidences.push(Math.max(0, Math.min(100, confidence)));
    onProgress?.(Math.round((pageNumber / totalPages) * 100), "صفحه " + pageNumber + " از " + totalPages);
  }
  return { text: toLatinDigits(stripAssistantEmoji(pages.join("\n"))).slice(0, 14000), confidence: confidences.length ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length : null };
}


function normalizeExpenseDraft(value: any): ExpenseDraft | undefined {
  if (!value || (value.kind !== "expense" && value.kind !== "income")) return undefined;
  const title = typeof value.title === "string" ? value.title.trim().slice(0, 100) : "";
  const amount = Number(value.amount);
  const date = typeof value.date === "string" ? value.date : "";
  const category = typeof value.category === "string" ? value.category.trim().slice(0, 48) : "";
  const parsedDate = new Date(date + "T12:00:00Z");
  if (!title || !Number.isFinite(amount) || amount <= 0 || amount > 1e15 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date || !category) return undefined;
  const account = typeof value.account === "string" ? value.account.trim().slice(0, 48) : "";
  const note = typeof value.note === "string" ? value.note.trim().slice(0, 300) : "";
  const source = value.source === "voice" || value.source === "photo" ? value.source : "manual";
  return { kind: value.kind, title, amount, date, category, ...(account ? { account } : {}), ...(note ? { note } : {}), source };
}

const historyKey = (id: string, type: string) => "homai-assistant-conversations-v2:" + id + ":" + type;
const legacyKey = (id: string, type: string) => "homai-assistant-history-v1:" + id + ":" + type;

function readConversations(accountId: string, accountType: "personal" | "business"): Conversation[] {
  try {
    const raw = localStorage.getItem(historyKey(accountId, accountType));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => item && typeof item.id === "string" && Array.isArray(item.messages))
          .map((item: any) => ({
            id: item.id,
            title: typeof item.title === "string" ? item.title.slice(0, 80) : "گفت‌وگوی جدید",
            updatedAt: Number(item.updatedAt) || Date.now(),
            projectId: typeof item.projectId === "string" ? item.projectId : null,
            messages: item.messages
              .filter((message: any) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
              .slice(-40)
              .map((message: any) => {
                const normalized: ChatMessage = {
                  id: typeof message.id === "string" ? message.id : makeId(),
                  role: message.role,
                  content: message.content.slice(0, 8000),
                  createdAt: Number(message.createdAt) || Date.now()
                };
                const draft = normalizeExpenseDraft(message.draft);
                return draft ? { ...normalized, draft } : normalized;
              })
          }))
          .slice(0, 100);
      }
    }
    const old = JSON.parse(localStorage.getItem(legacyKey(accountId, accountType)) || "[]");
    if (Array.isArray(old) && old.length) {
      const messages: ChatMessage[] = old
        .filter((message: any) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
        .slice(-40)
        .map((message: any) => ({
          id: typeof message.id === "string" ? message.id : makeId(),
          role: message.role,
          content: message.content.slice(0, 8000),
          createdAt: Date.now()
        }));
      if (messages.length) return [{
        id: makeId(),
        title: messages.find(message => message.role === "user")?.content.slice(0, 56) || "گفت‌وگوی قبلی",
        updatedAt: Date.now(),
        messages
      }];
    }
  } catch { /* Corrupt local history is ignored; no remote data is affected. */ }
  return [];
}

function dayGroup(timestamp: number, now: Date) {
  const date = new Date(timestamp);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === start) return "today";
  if (day === start - 86400000) return "yesterday";
  if (now.getTime() - timestamp < 7 * 86400000) return "week";
  return "older";
}

function summarizeToday(items: AssistantTransaction[], accounts: AssistantAccount[], en: boolean, currency: string, periodStart: string, periodEnd: string) {
  const month = periodStart + "" + periodEnd;
  const valid = items.filter(item => item && typeof item.date === "string" && item.date >= periodStart && item.date <= periodEnd && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0);
  const income = valid.filter(item => item.kind === "income").reduce((sum, item) => sum + Number(item.amount), 0);
  const expense = valid.filter(item => item.kind === "expense").reduce((sum, item) => sum + Number(item.amount), 0);
  const balanceCount = accounts.filter(a => a && Number.isFinite(Number(a.balance))).length;
  const hasData = valid.length > 0 || balanceCount > 0;
  const insights: string[] = [];
  if (valid.length) {
    insights.push(en
      ? `${valid.length} recorded transactions this month.`
      : `این ماه ${valid.length} تراکنش معتبر ثبت شده است.`);
    insights.push(en
      ? `Recorded income: ${income.toLocaleString("en-US")} ${currency} · Expenses: ${expense.toLocaleString("en-US")} ${currency}`
      : `درآمد ثبت‌شده: ${income.toLocaleString("en-US")} ${currency} · هزینه ثبت‌شده: ${expense.toLocaleString("en-US")} ${currency}`);
  }
  if (balanceCount) insights.push(en ? `${balanceCount} accounts have available balance data.` : `اطلاعات موجودی ${balanceCount} حساب در دسترس است.`);
  return { hasData, insights: insights.slice(0, 3), income, expense, transactionCount: valid.length, balanceCount, month };
}

export default function NovyraAssistantCenter(props: Props) {
  const detectedLanguage = describeAssistantLanguage(props.language).code;
  const [regionPreferences, setRegionPreferences] = useState<{ calendar: string; digits: string; country?: string }>({ calendar: "gregorian", digits: "en" });
  const [storedSavingsGoal, setStoredSavingsGoal] = useState<{ target?: number; saved?: number; deadline?: string } | null>(null);
  const [storedRecurringItems, setStoredRecurringItems] = useState<Array<{ kind: "income" | "expense"; amount: number; category?: string; frequency?: "weekly" | "monthly"; date?: string; lastGenerated?: string }>>([]);
  const baseLocale = ({ fa: "fa-IR", en: "en-US", ar: "ar", tr: "tr-TR", ku: "ckb-IQ", ckb: "ckb-IQ", kmr: "ku-TR", ru: "ru-RU", zh: "zh-CN", hi: "hi-IN", ur: "ur-PK" } as Record<string, string>)[detectedLanguage] || "en-US";
  const assistantLocale = props.locale || baseLocale + "-u-nu-" + (regionPreferences.digits === "fa" ? "arabext" : "latn");
  const calendarPreference = props.calendar || regionPreferences.calendar;
  const assistantCalendar = calendarPreference === "jalali" ? "persian" : calendarPreference === "gregorian" ? "gregory" : calendarPreference;
  const assistantSavingsGoal = props.savingsGoal ?? storedSavingsGoal;
  const assistantCountry = props.country || regionPreferences.country || null;
  const language = ["fa", "en", "ar", "tr", "ku"].includes(detectedLanguage) ? detectedLanguage : "en";
  const uiLanguage = language;
  const en = uiLanguage !== "fa";
  const [suggestionIds, setSuggestionIds] = useState<SuggestionId[]>([]);
  const latestPropsRef = useRef(props);
  latestPropsRef.current = props;
  useEffect(() => {
    const refresh = () => setSuggestionIds(chooseAssistantSuggestions(latestPropsRef.current));
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);
  const actions = uiLanguage === "fa" ? faActions : uiLanguage === "ar" ? arActions : uiLanguage === "tr" ? trActions : uiLanguage === "ku" ? kuActions : enActions;
  const copy = getAssistantCopy(uiLanguage);

  const storageKey = historyKey(props.accountId, props.accountType);
  const feedbackStorageKey = "homai-assistant-feedback-v1:" + props.accountId + ":" + props.accountType;
  const projectsKey = "homai-assistant-projects-v1:" + props.accountId + ":" + props.accountType;
  const preferencesKey = "homai-assistant-preferences-v1:" + props.accountId + ":" + props.accountType;
  const assistantThemeKey = "homai-assistant-theme-v1:" + props.accountId + ":" + props.accountType;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [voiceSourcePending, setVoiceSourcePending] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [typingVisible, setTypingVisible] = useState(false);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState<"unknown" | "ready" | "error">("unknown");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [retryPrompt, setRetryPrompt] = useState("");
  const [lastCopied, setLastCopied] = useState("");
  const [messageFeedback, setMessageFeedback] = useState<Record<string, "like" | "dislike">>({});
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [imagePreview, setImagePreview] = useState<PendingAttachment | null>(null);
  const [textEditorAttachment, setTextEditorAttachment] = useState<PendingAttachment | null>(null);
  const [textEditorValue, setTextEditorValue] = useState("");
  const [sentAttachmentPreviews, setSentAttachmentPreviews] = useState<Record<string, PendingAttachment[]>>({});
  const [attachmentsConfirmed, setAttachmentsConfirmed] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [deepStage, setDeepStage] = useState("");
  // Checkpoint 1 quota stub: in-memory counters only; server enforcement is deferred to Checkpoint 2.
  const [imageQuotaUsed, setImageQuotaUsed] = useState<number | null>(null);
  const [deepQuotaUsed, setDeepQuotaUsed] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projects, setProjects] = useState<AssistantProject[]>([]);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [assistantStyle, setAssistantStyle] = useState<"balanced" | "concise" | "detailed">("balanced");
  const [assistantPersona, setAssistantPersona] = useState("professional");
  const [assistantMemory, setAssistantMemory] = useState("");
  const [assistantTheme, setAssistantTheme] = useState<"dark" | "light" | "system">("dark");
  const [financialDataConsent, setFinancialDataConsent] = useState(false);
  const [assistantThemeReadyKey, setAssistantThemeReadyKey] = useState("");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [drawerSearch, setDrawerSearch] = useState("");
  const [temporaryMode, setTemporaryMode] = useState(false);
  const [temporaryMessages, setTemporaryMessages] = useState<ChatMessage[]>([]);
  const [temporaryPersonalized, setTemporaryPersonalized] = useState(true);
  const [temporarySettingsOpen, setTemporarySettingsOpen] = useState(false);
  const [temporaryIntroOpen, setTemporaryIntroOpen] = useState(false);
  const [proSheetOpen, setProSheetOpen] = useState(false);
  const [isPro, setIsPro] = useState<boolean | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState(() => voiceLocaleForLanguage(props.language));
  const [interimTranscript, setInterimTranscript] = useState("");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(30).fill(4));
  const [usageCount, setUsageCount] = useState<number | null>(null);
  const [assistantStorageReadyKey, setAssistantStorageReadyKey] = useState("");
  const [cloudHistoryReadyKey, setCloudHistoryReadyKey] = useState("");
  const [cloudSyncStatus, setCloudSyncStatus] = useState<"syncing" | "ready" | "offline">("syncing");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const isRecordingRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const interimTranscriptRef = useRef("");
  const recordingStartedAtRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveformFrameRef = useRef<number | null>(null);
  const recognitionSessionRef = useRef(0);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const retryAttachmentsRef = useRef<PendingAttachment[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const manualAbortRef = useRef(false);
  const assistantOverlayRef = useRef<string | null>(null);
  const assistantBaseHistoryStateRef = useRef<any>(null);
  const assistantEntryHistoryStateRef = useRef<any>(null);

  const activeConversation = conversations.find(item => item.id === activeId) || null;
  const messages = activeConversation?.messages || [];
  const visibleMessages = temporaryMode ? temporaryMessages : messages;

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
      setRecordingSeconds(Math.min(120, elapsed));
      if (elapsed >= 120) stopDictation();
    }, 250);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 2000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(feedbackStorageKey) || "{}");
      setMessageFeedback(saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {});
    } catch { setMessageFeedback({}); }
  }, [feedbackStorageKey]);
  const financeSummary = useMemo(() => summarizeToday(props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd), [props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd]);
  const normalFinanceSnapshot = useMemo(() => buildStructuredFinanceContext({
    items: props.items, accounts: props.accounts, commitments: props.commitments, recurringItems: storedRecurringItems, accountType: props.accountType, currency: props.currency,
    periodStart: props.periodStart, periodEnd: props.periodEnd, asOfDate: props.asOfDate, monthlyBudget: props.monthlyBudget, country: assistantCountry || undefined, calendar: assistantCalendar || undefined, locale: assistantLocale || undefined, savingsGoal: assistantSavingsGoal, deep: false
  }).modelContext, [props.items, props.accounts, props.commitments, props.accountType, props.currency, props.periodStart, props.periodEnd, props.asOfDate, props.monthlyBudget, assistantCountry, assistantCalendar, assistantLocale, assistantSavingsGoal, storedRecurringItems, props.language]);
  const deepFinanceSnapshot = useMemo(() => buildStructuredFinanceContext({
    items: props.items, accounts: props.accounts, commitments: props.commitments, recurringItems: storedRecurringItems, accountType: props.accountType, currency: props.currency,
    periodStart: props.periodStart, periodEnd: props.periodEnd, asOfDate: props.asOfDate, monthlyBudget: props.monthlyBudget, country: assistantCountry || undefined, calendar: assistantCalendar || undefined, locale: assistantLocale || undefined, savingsGoal: assistantSavingsGoal, deep: true
  }).modelContext, [props.items, props.accounts, props.commitments, props.accountType, props.currency, props.periodStart, props.periodEnd, props.asOfDate, props.monthlyBudget, assistantCountry, assistantCalendar, assistantLocale, assistantSavingsGoal, storedRecurringItems, props.language]);
  const normalFinanceContext = useMemo(() => JSON.stringify(normalFinanceSnapshot), [normalFinanceSnapshot]);
  const deepFinanceContext = useMemo(() => JSON.stringify(deepFinanceSnapshot), [deepFinanceSnapshot]);
  function getFinancialContext(deep = false) { return deep ? deepFinanceContext : normalFinanceContext; }
  function getTrendChartKind(prompt: string): "daily" | "weekly" | "monthly" {
    if (/(daily|per day|روزانه|ڕۆژانە|يومي|günlük)/iu.test(prompt)) return "daily";
    if (/(weekly|per week|هفتگی|هەفتانە|أسبوعي|haftalık)/iu.test(prompt)) return "weekly";
    return "monthly";
  }
  function getTrendChart(deep = false, prompt = "") {
    const snapshot = deep ? deepFinanceSnapshot : normalFinanceSnapshot;
    const kind = getTrendChartKind(prompt);
    if (kind === "daily") return (snapshot.dailyTrend || []).map((row: any) => ({ month: row.date, income: row.income, expense: row.expense, net: row.net, transactions: row.transactions }));
    if (kind === "weekly") return (snapshot.weeklyTrend || []).map((row: any) => ({ month: row.weekStart, income: row.income, expense: row.expense, net: row.net, transactions: row.transactions }));
    return (snapshot.monthlyTrend || []).map((row: any) => ({ ...row, month: row.monthStart || row.month }));
  }
  function formatTrendLabel(value: string, kind: "daily" | "weekly" | "monthly") {
    return kind === "monthly" ? formatAssistantMonth(value, assistantLocale, assistantCalendar) : formatAssistantDate(value, assistantLocale, assistantCalendar);
  }
  function getSourceBasis(deep = false) { const context = deep ? deepFinanceSnapshot : normalFinanceSnapshot; const coverage = context.coverage; return { from: coverage.availableFrom || coverage.requestedFrom, to: coverage.availableTo || context.period.to, transactions: coverage.transactions }; }

  useEffect(() => {
    setStoredSavingsGoal(null);
    setRegionPreferences({ calendar: "gregorian", digits: "en" });
    try {
      const savedPreferences = JSON.parse(localStorage.getItem("novyra-preferences-v1") || "{}");
      if (savedPreferences && typeof savedPreferences === "object") {
        setRegionPreferences({
          calendar: savedPreferences.calendar === "jalali" ? "persian" : "gregory",
          digits: savedPreferences.digits === "fa" ? "fa" : "en",
          country: typeof savedPreferences.country === "string" ? savedPreferences.country : undefined
        });
      }
    } catch { /* Use the safe Gregorian/Latin-digit defaults. */ }
    try {
      const savedGoal = JSON.parse(localStorage.getItem("homa-personal-savings-goal-v1:" + props.accountId) || "null");
      if (savedGoal && Number.isFinite(Number(savedGoal.target)) && Number.isFinite(Number(savedGoal.saved))) {
        setStoredSavingsGoal({ target: Number(savedGoal.target), saved: Number(savedGoal.saved), deadline: typeof savedGoal.deadline === "string" ? savedGoal.deadline : typeof savedGoal.dueDate === "string" ? savedGoal.dueDate : undefined });
      }
    } catch { /* A missing or malformed goal remains unavailable. */ }
    try {
      const savedRecurring = JSON.parse(localStorage.getItem("novyra-recurring:" + props.accountId) || "[]");
      if (Array.isArray(savedRecurring)) {
        setStoredRecurringItems(savedRecurring.filter(item => item && (item.kind === "income" || item.kind === "expense") && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0).map(item => ({
          kind: item.kind,
          amount: Number(item.amount),
          category: typeof item.category === "string" ? item.category : undefined,
          frequency: item.frequency === "weekly" ? "weekly" : "monthly",
          date: typeof item.date === "string" ? item.date : undefined,
          lastGenerated: typeof item.lastGenerated === "string" ? item.lastGenerated : undefined
        })));
      }
    } catch { setStoredRecurringItems([]); }
  }, [props.accountId]);

  useEffect(() => {
    try { setFinancialDataConsent(localStorage.getItem("homa-financial-ai-consent:" + props.accountId) === "1"); } catch { setFinancialDataConsent(false); }
  }, [props.accountId]);

  useEffect(() => {
    setHistoryReady(false);
    setAssistantStorageReadyKey("");
    setCloudHistoryReadyKey("");
    setCloudSyncStatus("syncing");
    setProjectFilter(null);
    setAssistantThemeReadyKey("");
    const loaded = readConversations(props.accountId, props.accountType);
    setConversations(loaded);
    setActiveId(null);
    setHistoryReady(true);
    setError("");
    setConnection("unknown");
    let localProjects: AssistantProject[] = [];
    try {
      const savedProjects = JSON.parse(localStorage.getItem(projectsKey) || "[]");
      localProjects = Array.isArray(savedProjects) ? savedProjects.filter((item: any) => item && typeof item.id === "string" && typeof item.name === "string").slice(0, 30) : [];
      setProjects(localProjects);
      const savedTheme = localStorage.getItem(assistantThemeKey);
      setAssistantTheme(savedTheme === "light" || savedTheme === "system" ? savedTheme : "dark");
      setAssistantThemeReadyKey(assistantThemeKey);
      const savedPreferences = JSON.parse(localStorage.getItem(preferencesKey) || "{}");
      setAssistantStyle(savedPreferences.style === "concise" || savedPreferences.style === "detailed" ? savedPreferences.style : "balanced");
      setAssistantPersona(savedPreferences.persona === "friendly" || savedPreferences.persona === "professional" ? savedPreferences.persona : "professional");
      setAssistantMemory(typeof savedPreferences.memory === "string" ? savedPreferences.memory.slice(0, 1200) : "");
    } catch { setProjects([]); setAssistantStyle("balanced"); setAssistantPersona("professional"); setAssistantMemory(""); setAssistantTheme("dark"); setAssistantThemeReadyKey(assistantThemeKey); }
    setAssistantStorageReadyKey(preferencesKey);
    setCloudSyncStatus("offline");
    setCloudHistoryReadyKey(storageKey);
  }, [props.accountId, props.accountType, projectsKey, preferencesKey, assistantThemeKey, storageKey]);

  useEffect(() => {
    if (!historyReady) return;
    try { localStorage.setItem(storageKey, JSON.stringify(conversations.slice(0, 100))); }
    catch { setError(en ? "History could not be saved on this device." : "ذخیره تاریخچه روی این دستگاه انجام نشد."); }
  }, [conversations, historyReady, storageKey, en]);

  useEffect(() => {
    if (assistantStorageReadyKey !== preferencesKey) return;
    try { localStorage.setItem(projectsKey, JSON.stringify(projects.slice(0, 30))); }
    catch { setError(en ? "Projects could not be saved on this device." : "ذخیره پروژه‌ها انجام نشد."); }
  }, [projects, projectsKey, en, assistantStorageReadyKey, preferencesKey]);

  useEffect(() => {
    if (assistantStorageReadyKey !== preferencesKey) return;
    try { localStorage.setItem(preferencesKey, JSON.stringify({ style: assistantStyle, persona: assistantPersona, memory: assistantMemory })); }
    catch { /* Preferences remain available for this session. */ }
  }, [assistantStyle, assistantPersona, assistantMemory, preferencesKey, assistantStorageReadyKey]);

  useEffect(() => {
    if (assistantThemeReadyKey !== assistantThemeKey) return;
    try { localStorage.setItem(assistantThemeKey, assistantTheme); } catch { /* Theme remains selected for this session. */ }
  }, [assistantTheme, assistantThemeKey, assistantThemeReadyKey]);

  useEffect(() => {
    if (historyReady && cloudHistoryReadyKey === storageKey) setCloudSyncStatus("offline");
  }, [historyReady, cloudHistoryReadyKey, storageKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [visibleMessages, sending, activeId]);

  useEffect(() => () => {
    abortRef.current?.abort();
    requestAbortRef.current?.abort();
    recognitionRef.current?.stop?.();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.querySelector(".nva-page.nva-fullscreen") as HTMLElement | null;
    if (!viewport || !root) return;
    const updateKeyboardInset = () => {
      const keyboardInset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty("--nva-keyboard-inset", keyboardInset > 120 ? `${keyboardInset}px` : "0px");
    };
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    window.addEventListener("resize", updateKeyboardInset);
    updateKeyboardInset();
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      window.removeEventListener("resize", updateKeyboardInset);
      root.style.removeProperty("--nva-keyboard-inset");
    };
  }, []);

  useEffect(() => {
    setIsPro(null);
    try {
      const storedPlan = localStorage.getItem("novyra-plan:" + props.accountId);
      const trialExpiry = Number(localStorage.getItem("novyra-trial-expiry:" + props.accountId) || 0);
      setIsPro(storedPlan === "pro" && trialExpiry > Date.now());
    } catch { setIsPro(false); }
  }, [props.accountId]);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>("meta[name=\"theme-color\"]");
    if (!meta) return;
    const previousColor = meta.content;
    meta.content = "#0B0F17";
    return () => { meta.content = previousColor; };
  }, []);

  function returnToApp() {
    setDrawerOpen(false); setHistoryOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
    if (window.history.state?.__nvaAssistantOverlay) window.history.replaceState(assistantBaseHistoryStateRef.current, "", window.location.href);
    if (window.history.state?.__nvaAssistant) window.history.replaceState(assistantEntryHistoryStateRef.current, "", window.location.href);
    const homeButton = document.querySelector<HTMLButtonElement>(".homai-header-brand");
    if (homeButton) homeButton.click();
    else props.onReturn?.();
  }

  const activeAssistantOverlay = temporarySettingsOpen ? "temporarySettings" : settingsOpen ? "settings" : historyOpen ? "history" : drawerOpen ? "drawer" : attachMenuOpen ? "attachment" : null;

  useEffect(() => {
    const previousState = window.history.state;
    assistantEntryHistoryStateRef.current = previousState;
    window.history.pushState({ ...(previousState && typeof previousState === "object" ? previousState : {}), __nvaAssistant: true }, "", window.location.href);
    const onBack = () => {
      if (assistantOverlayRef.current) {
        assistantOverlayRef.current = null;
        setDrawerOpen(false); setHistoryOpen(false); setSettingsOpen(false); setAttachMenuOpen(false); setTemporarySettingsOpen(false);
        return;
      }
      returnToApp();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const overlay = assistantOverlayRef.current;
      if (overlay === "temporarySettings") setTemporarySettingsOpen(false);
      else if (overlay === "settings") setSettingsOpen(false);
      else if (overlay === "history") setHistoryOpen(false);
      else if (overlay === "drawer") setDrawerOpen(false);
      else if (overlay === "attachment") setAttachMenuOpen(false);
    };
    window.addEventListener("popstate", onBack);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("keydown", onEscape);
      if (window.history.state?.__nvaAssistantOverlay) window.history.replaceState(assistantBaseHistoryStateRef.current, "", window.location.href);
      if (window.history.state?.__nvaAssistant) window.history.replaceState(assistantEntryHistoryStateRef.current, "", window.location.href);
    };
  }, []);

  useEffect(() => {
    const previousOverlay = assistantOverlayRef.current;
    if (activeAssistantOverlay && !previousOverlay) {
      assistantBaseHistoryStateRef.current = window.history.state;
      window.history.pushState({ ...(window.history.state && typeof window.history.state === "object" ? window.history.state : {}), __nvaAssistantOverlay: activeAssistantOverlay }, "", window.location.href);
    } else if (activeAssistantOverlay && previousOverlay) {
      window.history.replaceState({ ...(window.history.state && typeof window.history.state === "object" ? window.history.state : {}), __nvaAssistantOverlay: activeAssistantOverlay }, "", window.location.href);
    } else if (!activeAssistantOverlay && previousOverlay && window.history.state?.__nvaAssistantOverlay) {
      window.history.replaceState(assistantBaseHistoryStateRef.current, "", window.location.href);
    }
    assistantOverlayRef.current = activeAssistantOverlay;
  }, [activeAssistantOverlay]);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch || (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))) { start = null; return; }
      start = touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24 ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch ? touch.clientX - start.x : 0;
      const dy = touch ? touch.clientY - start.y : 999;
      const inward = (start.x <= 24 && dx >= 80) || (start.x >= window.innerWidth - 24 && dx <= -80);
      start = null;
      if (!inward || Math.abs(dy) >= 56) return;
      event.stopImmediatePropagation();
      if (window.history.state?.__nvaAssistantOverlay || window.history.state?.__nvaAssistant) window.history.back();
      else if (assistantOverlayRef.current) {
        setDrawerOpen(false); setHistoryOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
      } else returnToApp();
    };
    window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    window.addEventListener("touchend", onTouchEnd, true);
    return () => {
      window.removeEventListener("touchstart", onTouchStart, true);
      window.removeEventListener("touchend", onTouchEnd, true);
    };
  }, []);


  function updateActiveMessages(next: ChatMessage[]) {
    if (!activeId) return;
    setConversations(current => current.map(item => item.id === activeId
      ? { ...item, messages: next.slice(-40), updatedAt: Date.now() } : item));
  }

  function startNewChat() {
    manualAbortRef.current = true;
    abortRef.current?.abort();
    requestAbortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setAttachmentsConfirmed(false);
    setActiveId(null); setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false); setAttachments([]);
  }

  function toggleTemporaryChat() {
    manualAbortRef.current = true;
    abortRef.current?.abort();
    requestAbortRef.current?.abort();
    if (temporaryMode) {
      setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
      setDraft(""); setError(""); setSending(false); setAttachments([]); setActiveId(null);
      return;
    }
    setActiveId(null); setTemporaryMessages([]); setTemporaryPersonalized(true); setTemporaryMode(true); setTemporaryIntroOpen(true); setAttachmentsConfirmed(false);
    setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setAttachments([]); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
  }

  async function sendTemporaryMessage(raw: string, retry = false, sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if ((!content && !sendAttachments.length) || sending) return;
    const prompt = content || "لطفاً فایل پیوست‌شده را بررسی کن.";
    const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
    const previousUser = [...temporaryMessages].reverse().find(item => item.role === "user")?.content || "";
    const answerLanguage = resolveAssistantAnswerLanguage(content, previousUser, extra, detectedLanguage);
    const documentLanguage = extra ? detectAssistantLanguage(extra, detectedLanguage) : answerLanguage;
    const deepPrompt = answerLanguage === "fa" ? "تحلیل عمیق فعال است: یافته‌ها، علت‌ها، ریسک‌ها، مقایسه با دوره مشابه، فرض‌ها و ۲ تا ۳ اقدام اولویت‌دار را توضیح بده؛ زنجیره تفکر پنهان را افشا نکن." : answerLanguage === "ar" ? "التحليل العميق مفعل: وضّح النتائج والأسباب والمخاطر والمقارنة والافتراضات والإجراءات ذات الأولوية دون كشف التفكير الداخلي." : answerLanguage === "tr" ? "Derin analiz etkin: bulguları, nedenleri, riskleri, dönem karşılaştırmasını, varsayımları ve öncelikli adımları açıkla." : "Deep analysis mode: explain findings, causes, risks, period comparison, assumptions and 2–3 prioritized actions without revealing hidden reasoning.";
    const concisePrompt = answerLanguage === "fa" ? "پاسخ را کوتاه و مستقیم بده." : answerLanguage === "ar" ? "أجب بإيجاز وبشكل مباشر." : answerLanguage === "tr" ? "Kısa ve doğrudan yanıt ver." : "Answer briefly and directly.";
    const personalizationPrompt = temporaryPersonalized && assistantMemory.trim() && financialDataConsent ? assistantMemoryPrompt(answerLanguage, assistantMemory, assistantPersona) : "";
    const modelPrompt = (deepThinking ? prompt + "\n\n" + deepPrompt : prompt + "\n\n" + concisePrompt) + personalizationPrompt;
    const lastMessage = temporaryMessages[temporaryMessages.length - 1];
    const userMessage: ChatMessage = { id: makeId(), role: "user", content: prompt + (sendAttachments.length ? "\n\n" + sendAttachments.map(item => item.name).join("، ") : ""), createdAt: Date.now() };
    if (sendAttachments.length) setSentAttachmentPreviews(current => ({ ...current, [userMessage.id]: sendAttachments.map(item => ({ ...item })) }));
    const next = retry && lastMessage?.role === "user" ? temporaryMessages : [...temporaryMessages, userMessage].slice(-40);
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: "", createdAt: Date.now(), answerLanguage, deep: deepThinking, finance: isFinanceAssistantReply(prompt, extra), chartData: shouldShowTrendChart(prompt) && temporaryPersonalized && financialDataConsent ? getTrendChart(deepThinking, prompt) : undefined, chartKind: shouldShowTrendChart(prompt) ? getTrendChartKind(prompt) : undefined, sourceBasis: temporaryPersonalized && financialDataConsent && isFinanceAssistantReply(prompt, extra) ? getSourceBasis(deepThinking) : undefined };
    setTemporaryMessages(current => [...current, ...(retry && lastMessage?.role === "user" ? [] : [userMessage]), assistantMessage].slice(-40));
    setDraft(""); setError(""); setRetryPrompt(prompt); setSending(true); setTypingVisible(true);
    setDeepStage(deepThinking ? assistantDeepProgress(answerLanguage) : "");
    manualAbortRef.current = false;
    requestAbortRef.current?.abort();
    const requestController = new AbortController();
    requestAbortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), deepThinking ? 90000 : 35000);
    let reply = "";
    let quotaRejected = false;
    try {
      const payload: Record<string, unknown> = {
        messages: next.slice(-12).map((message, index, list) => ({
          role: message.role,
          content: index === list.length - 1 ? modelPrompt + (extra ? attachmentTextPrefix(answerLanguage) + extra : "") : message.content
        })),
        financialDataConsent: temporaryPersonalized && financialDataConsent,
        answerLanguage,
        documentLanguage,
        assistantStyle: deepThinking ? "detailed" : "concise",
        deepThinking,
        imageCount: retry ? 0 : sendAttachments.filter(item => item.mime.startsWith("image/")).length,
        temporary: true
      };
      if (temporaryPersonalized && financialDataConsent) payload.financialContext = getFinancialContext(deepThinking);
      const result = await streamAssistantChat(payload, requestController.signal, partial => {
        if (manualAbortRef.current) return;
        setTypingVisible(false);
        setTemporaryMessages(current => current.map(item => item.id === assistantMessage.id ? { ...item, content: partial } : item));
      });
      reply = result.reply;
      if (typeof result.remainingToday === "number") setUsageCount(30 - result.remainingToday);
      if (typeof result.remainingDeepToday === "number") setDeepQuotaUsed(2 - result.remainingDeepToday);
      if (typeof result.remainingImagesToday === "number") setImageQuotaUsed(5 - result.remainingImagesToday);
      setConnection("ready");
    } catch (requestError) {
      const message = String((requestError as Error)?.message || requestError);
      if (manualAbortRef.current || requestController.signal.aborted) {
        if (!manualAbortRef.current) { const timeoutText = assistantTimeoutText(answerLanguage); setError(timeoutText); reply = timeoutText; }
      } else if (/سهمیه|quota|limit/i.test(message)) {
        quotaRejected = true; setError(message);
      } else if (answerLanguage === "fa") {
        reply = buildOfflineAccountingReply(prompt + (extra ? "\n" + extra : ""), temporaryPersonalized && financialDataConsent
          ? { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd, scope: "personal" }
          : { scope: "personal" });
      } else {
        reply = answerLanguage === "ar" ? "تعذر الاتصال بالمساعد الآن. يرجى المحاولة مرة أخرى." : answerLanguage === "tr" ? "Asistana şu anda bağlanılamıyor. Lütfen yeniden deneyin." : "The assistant is temporarily unavailable. Please try again.";
      }
      setConnection("error");
    } finally {
      window.clearTimeout(timeout);
      if (requestAbortRef.current === requestController) requestAbortRef.current = null;
    }
    if (manualAbortRef.current) {
      setTypingVisible(false); setSending(false); setDeepStage(""); manualAbortRef.current = false; return;
    }
    if (quotaRejected) { setTemporaryMessages(current => current.filter(item => item.id !== assistantMessage.id)); setTypingVisible(false); setSending(false); setDeepStage(""); return; }
    reply = cleanAssistantText(stripAssistantEmoji(toLatinDigits(reply)));
    if (reply) setTemporaryMessages(current => current.map(item => item.id === assistantMessage.id ? { ...item, content: reply } : item));
    setDeepStage(""); setTypingVisible(false); setSending(false);
  }

  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[], sendAttachments: PendingAttachment[] = [], inputSource: "manual" | "voice" | "photo" = "manual") {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if ((!content && !sendAttachments.length) || sending) return;
    if (temporaryMode) { await sendTemporaryMessage(content, retry, sendAttachments); return; }
    const userPrompt = content || "لطفاً فایل‌های پیوست‌شده را بررسی کن و اطلاعات قابل استخراج را توضیح بده.";
    const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
    const conversationMessages = baseOverride || messages;
    const previousUser = [...conversationMessages].reverse().find(item => item.role === "user")?.content || "";
    const answerLanguage = resolveAssistantAnswerLanguage(content, previousUser, extra, detectedLanguage);
    const documentLanguage = extra ? detectAssistantLanguage(extra, detectedLanguage) : answerLanguage;
    const prompt = userPrompt;
    const deepPrompt = answerLanguage === "fa" ? "تحلیل عمیق فعال است: یافته‌ها، علت‌ها، ریسک‌ها، مقایسه با دوره مشابه، فرض‌ها و ۲ تا ۳ اقدام اولویت‌دار را توضیح بده؛ زنجیره تفکر پنهان را افشا نکن." : answerLanguage === "ar" ? "التحليل العميق مفعل: وضّح النتائج والأسباب والمخاطر والمقارنة والافتراضات والإجراءات ذات الأولوية دون كشف التفكير الداخلي." : answerLanguage === "tr" ? "Derin analiz etkin: bulguları, nedenleri, riskleri, dönem karşılaştırmasını, varsayımları ve öncelikli adımları açıkla." : "Deep analysis mode: explain findings, causes, risks, period comparison, assumptions and 2–3 prioritized actions without revealing hidden reasoning.";
    const concisePrompt = answerLanguage === "fa" ? "پاسخ را کوتاه و مستقیم بده." : answerLanguage === "ar" ? "أجب بإيجاز وبشكل مباشر." : answerLanguage === "tr" ? "Kısa ve doğrudan yanıt ver." : "Answer briefly and directly.";
    const personalizationPrompt = financialDataConsent && assistantMemory.trim() ? assistantMemoryPrompt(answerLanguage, assistantMemory, assistantPersona) : "";
    const modelPrompt = (deepThinking ? prompt + "\n\n" + deepPrompt : prompt + "\n\n" + concisePrompt) + personalizationPrompt;
    const displayContent = userPrompt + (sendAttachments.length ? "\n\n" + sendAttachments.map(item => item.name).join("، ") : "");
    const now = Date.now();
    let conversationId = activeId;
    if (!conversationId) {
      conversationId = makeId();
      const created: Conversation = { id: conversationId, title: userPrompt.slice(0, 56), updatedAt: now, messages: [], projectId: projectFilter };
      setConversations(current => [created, ...current].slice(0, 100));
      setActiveId(conversationId);
    }
    const userMessage: ChatMessage = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages[conversationMessages.length - 1]
      : { id: makeId(), role: "user", content: displayContent, createdAt: now };
    if (sendAttachments.length) setSentAttachmentPreviews(current => ({ ...current, [userMessage.id]: sendAttachments.map(item => ({ ...item })) }));
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: "", createdAt: now, answerLanguage, deep: deepThinking, finance: isFinanceAssistantReply(userPrompt, extra), chartData: shouldShowTrendChart(userPrompt) && financialDataConsent ? getTrendChart(deepThinking, userPrompt) : undefined, chartKind: shouldShowTrendChart(userPrompt) ? getTrendChartKind(userPrompt) : undefined, sourceBasis: financialDataConsent && isFinanceAssistantReply(userPrompt, extra) ? getSourceBasis(deepThinking) : undefined };
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || userPrompt.slice(0, 56), messages: [...next, assistantMessage].slice(-40), updatedAt: now } : item));
    setDraft(""); setError(""); setRetryPrompt(userPrompt); setSending(true); setTypingVisible(true);
    setDeepStage(deepThinking ? assistantDeepProgress(answerLanguage) : "");
    retryAttachmentsRef.current = sendAttachments;
    manualAbortRef.current = false;
    requestAbortRef.current?.abort();
    const requestController = new AbortController();
    requestAbortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), deepThinking ? 90000 : 35000);
    let reply = "";
    let safeDraft: ExpenseDraft | undefined;
    let quotaRejected = false;
    try {
      const payload: Record<string, unknown> = {
        messages: next.slice(-12).map((message, index, list) => ({
          role: message.role,
          content: index === list.length - 1 ? modelPrompt + (extra ? attachmentTextPrefix(answerLanguage) + extra : "") : message.content
        })),
        financialDataConsent,
        answerLanguage,
        documentLanguage,
        assistantStyle: deepThinking ? "detailed" : "concise",
        deepThinking,
        imageCount: retry ? 0 : sendAttachments.filter(item => item.mime.startsWith("image/")).length
      };
      if (financialDataConsent) payload.financialContext = getFinancialContext(deepThinking);
      const result = await streamAssistantChat(payload, requestController.signal, partial => {
        if (manualAbortRef.current) return;
        setTypingVisible(false);
        setConversations(current => current.map(item => item.id === conversationId
          ? { ...item, messages: item.messages.map(message => message.id === assistantMessage.id ? { ...message, content: partial } : message) } : item));
      });
      reply = result.reply;
      if (typeof result.remainingToday === "number") setUsageCount(30 - result.remainingToday);
      if (typeof result.remainingDeepToday === "number") setDeepQuotaUsed(2 - result.remainingDeepToday);
      if (typeof result.remainingImagesToday === "number") setImageQuotaUsed(5 - result.remainingImagesToday);
      setConnection("ready");
    } catch (requestError) {
      const message = String((requestError as Error)?.message || requestError);
      if (manualAbortRef.current || requestController.signal.aborted) {
        if (!manualAbortRef.current) { const timeoutText = assistantTimeoutText(answerLanguage); setError(timeoutText); reply = timeoutText; }
      } else if (/سهمیه|quota|limit/i.test(message)) {
        quotaRejected = true; setError(message);
      } else if (answerLanguage === "fa" && financialDataConsent) {
        reply = buildOfflineAccountingReply(userPrompt + (extra ? "\n" + extra : ""), { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd, scope: "personal" });
      } else {
        reply = answerLanguage === "ar" ? "تعذر الاتصال بالمساعد الآن. يرجى المحاولة مرة أخرى." : answerLanguage === "tr" ? "Asistana şu anda bağlanılamıyor. Lütfen yeniden deneyin." : "The assistant is temporarily unavailable. Please try again.";
      }
      setConnection("error");
    } finally {
      window.clearTimeout(timeout);
      if (requestAbortRef.current === requestController) requestAbortRef.current = null;
    }
    if (manualAbortRef.current) {
      setTypingVisible(false); setSending(false); setDeepStage(""); manualAbortRef.current = false; return;
    }
    if (quotaRejected) { setConversations(current => current.map(item => item.id === conversationId ? { ...item, messages: item.messages.filter(message => message.id !== assistantMessage.id) } : item)); setTypingVisible(false); setSending(false); setDeepStage(""); return; }
    if (sendAttachments.length) {
      const receiptText = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
      if (receiptText) {
        const receipt = parseReceiptText(receiptText);
        if (receipt.missingFields.length) {
          const labels = receipt.missingFields.map(field => field === "merchant" ? "نام فروشگاه" : field === "amount" ? "مبلغ" : "تاریخ").join("، ");
          reply += "\n\nبرای ثبت رسید، این اطلاعات ناقص است: " + labels + ". لطفاً آن‌ها را تأیید یا تکمیل کن.";
        }
        if (receipt.amount && receipt.date && receipt.merchant) {
          safeDraft = { kind: "expense", title: receipt.merchant, amount: receipt.amount, date: receipt.date, category: classifyPersonalCategory(receipt.description || receipt.merchant, "expense"), note: receipt.description || "", source: "photo" };
        }
      }
    }
    if (!safeDraft && inputSource === "voice") {
      const targetAccount = props.accounts[0];
      const parsed = parseNaturalLanguagePersonalTransaction({ text: content, accountId: targetAccount?.id || "", asOfDate: props.asOfDate, currency: props.currency });
      if (parsed) safeDraft = { kind: parsed.type, title: parsed.desc || "تراکنش صوتی", amount: parsed.amount, date: parsed.date, category: parsed.category, account: targetAccount?.name, source: "voice" };
    }
    if (!safeDraft && content) {
      const targetAccount = props.accounts[0];
      const parsed = parseNaturalLanguagePersonalTransaction({ text: content, accountId: targetAccount?.id || "", asOfDate: props.asOfDate, currency: props.currency });
      if (parsed) safeDraft = { kind: parsed.type, title: parsed.desc || "تراکنش شخصی", amount: parsed.amount, date: parsed.date, category: parsed.category, account: targetAccount?.name, source: inputSource };
    }
    reply = cleanAssistantText(stripAssistantEmoji(toLatinDigits(reply)));
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, messages: item.messages.map(message => message.id === assistantMessage.id ? { ...message, content: reply, ...(safeDraft ? { draft: safeDraft } : {}) } : message), updatedAt: Date.now() } : item));
    setAttachments([]); retryAttachmentsRef.current = []; setTypingVisible(false); setDeepStage(""); setSending(false); setError("");
  }
  function regenerateMessage(messageId: string) {
    const targetIndex = messages.findIndex(message => message.id === messageId);
    if (targetIndex < 0) return;
    const previousUsers = messages.slice(0, targetIndex).map((message, index) => message.role === "user" ? index : -1).filter(index => index >= 0);
    const userIndex = previousUsers[previousUsers.length - 1];
    if (userIndex === undefined) return;
    const base = messages.slice(0, userIndex + 1);
    const prompt = base[base.length - 1]?.content;
    if (!prompt || !activeId) return;
    setConversations(current => current.map(item => item.id === activeId ? { ...item, messages: base, updatedAt: Date.now() } : item));
    void sendMessage(prompt, true, base);
  }

  function stopResponse() {
    if (!abortRef.current && !requestAbortRef.current) return;
    manualAbortRef.current = true;
    requestAbortRef.current?.abort();
    abortRef.current?.abort();
    setTypingVisible(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (attachments.some(item => item.status === "reading")) { setError(en ? "Wait until attachment reading is complete." : "تا پایان خواندن پیوست صبر کن."); return; } if (attachments.length && !attachmentsConfirmed) { setError(en ? "Review and confirm the attachment preview first." : "ابتدا پیش‌نمایش پیوست را بررسی و تأیید کن."); return; } const source = attachments.length ? "photo" : voiceSourcePending ? "voice" : "manual"; void sendMessage(draft, false, undefined, attachments, source); setVoiceSourcePending(false); }

  function selectConversation(id: string) {
    manualAbortRef.current = true;
    abortRef.current?.abort();
    requestAbortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
    setActiveId(id); setHistoryOpen(false); setError(""); setDraft("");
  }

  function deleteConversation(id: string) {
    if (!window.confirm(copy.confirmDelete)) return;
    setConversations(current => current.filter(item => item.id !== id));
    if (activeId === id) setActiveId(null);
    setCloudSyncStatus("offline");
  }

  function renameConversation(id: string) {
    const value = renameValue.trim().slice(0, 80);
    if (!value) return;
    setConversations(current => current.map(item => item.id === id ? { ...item, title: value, updatedAt: Date.now() } : item));
    setRenameId(null); setRenameValue("");
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setAttachMenuOpen(false);
    const allowed = ["text/csv", "application/vnd.ms-excel", "application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
    const readDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("file_read_failed"));
      reader.onerror = () => reject(new Error("file_read_failed"));
      reader.readAsDataURL(file);
    });
    const remainingSlots = Math.max(0, 8 - attachments.length);
    const allPicked = Array.from(fileList);
    const picked = allPicked.slice(0, remainingSlots);
    const candidates: PendingAttachment[] = [];
    for (const file of picked) {
      const lowerName = file.name.toLowerCase();
      const mime = lowerName.endsWith(".csv") ? "text/csv" : file.type || (lowerName.endsWith(".pdf") ? "application/pdf" : lowerName.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : lowerName.endsWith(".xls") ? "application/vnd.ms-excel" : "");
      if (!allowed.includes(mime)) { setError(en ? "Choose an image, PDF, CSV or Excel file." : "یک تصویر یا فایل PDF، CSV یا Excel انتخاب کن."); continue; }
      if (file.size > 8 * 1024 * 1024) { setError(en ? "Each attachment must be 8 MB or smaller." : "حجم هر پیوست باید حداکثر ۸ مگابایت باشد."); continue; }
      candidates.push({ id: makeId(), name: file.name.slice(0, 120), mime, size: file.size, dataUrl: "", file, progress: null, progressLabel: "", status: "reading" });
    }
    if (!candidates.length) return;
    setAttachmentsConfirmed(false);
    setAttachments(current => [...current, ...candidates].slice(0, 8));
    const updateAttachment = (id: string, patch: Partial<PendingAttachment>) => {
      setAttachments(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
    };
    for (const item of candidates) {
      const file = item.file;
      if (!file) continue;
      try {
        if (item.mime === "text/csv") {
          const text = (await file.text()).slice(0, 18000);
          if (!text.trim()) throw new Error("empty_csv");
          updateAttachment(item.id, { text, progress: 100, progressLabel: getAssistantUiText(uiLanguage, "done"), status: "done" });
          continue;
        }
        if (item.mime === "application/vnd.ms-excel" || item.mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
          updateAttachment(item.id, { progress: 18, progressLabel: getAssistantUiText(uiLanguage, "reading"), status: "reading" });
          const text = await extractSpreadsheetText(file);
          updateAttachment(item.id, { text, progress: 100, progressLabel: getAssistantUiText(uiLanguage, "done"), status: "done" });
          continue;
        }
        const dataUrl = await readDataUrl(file);
        updateAttachment(item.id, { dataUrl, progress: null, progressLabel: getAssistantUiText(uiLanguage, "reading"), status: "reading" });
        let extractedText = "";
        let ocrConfidence: number | null = null;
        let receipt: ReturnType<typeof parseReceiptText> | undefined;
        try {
          const mime = item.mime;
          const progressCallback: AttachmentProgress = (progress, label) => {
            updateAttachment(item.id, { progress, progressLabel: label.startsWith("صفحه ") ? label : getAssistantUiText(uiLanguage, "reading"), status: "reading" });
          };
          const extraction = await (progressCallback ? extractReceiptText(file, mime, progressCallback, detectedLanguage) : extractReceiptText(file, mime));
          extractedText = extraction.text;
          ocrConfidence = extraction.confidence;
          if (extractedText.trim()) receipt = parseReceiptText(extractedText);
        } catch {
          updateAttachment(item.id, { status: "error", progress: null, progressLabel: getAssistantUiText(uiLanguage, "failed") });
          setError(en ? "Text could not be extracted from this file. You can try again or paste the details." : "متن فایل استخراج نشد؛ دوباره تلاش کن یا جزئیات را دستی وارد کن.");
          continue;
        }
        updateAttachment(item.id, {
          ...(extractedText ? { text: extractedText } : {}),
          ...(ocrConfidence !== null ? { ocrConfidence } : {}),
          ...(receipt ? { receipt } : {}),
          progress: extractedText ? 100 : null,
          progressLabel: extractedText ? getAssistantUiText(uiLanguage, "done") : getAssistantUiText(uiLanguage, "needsConfirmation"),
          status: extractedText ? "done" : "needs-review"
        });
      } catch (cause) {
        updateAttachment(item.id, { status: "error", progress: null, progressLabel: getAssistantUiText(uiLanguage, "failed") });
        setError(cause instanceof Error && cause.message === "pdf_text_unavailable"
          ? (en ? "This PDF has no readable text layer. Upload clear page images instead." : "این PDF لایه متن قابل‌خواندن ندارد؛ تصویر واضح صفحه‌ها را ارسال کن.")
          : (en ? "The selected file could not be read." : "خواندن فایل انتخاب‌شده ممکن نشد."));
      }
    }
    setAttachmentsConfirmed(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (photoInputRef.current) photoInputRef.current.value = "";
  }


  function stopDictation() {
    isRecordingRef.current = false;
    try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
    waveformFrameRef.current = null; audioContextRef.current?.close().catch(() => undefined); audioContextRef.current = null; analyserRef.current = null;
    setIsRecording(false);
    if ((finalTranscriptRef.current + interimTranscriptRef.current).trim()) setVoiceSourcePending(true);
  }
  function discardDictation() {
    isRecordingRef.current = false; recognitionSessionRef.current += 1;
    try { recognitionRef.current?.abort(); } catch { /* already stopped */ }
    recognitionRef.current = null; finalTranscriptRef.current = ""; interimTranscriptRef.current = "";
    setFinalTranscript(""); setInterimTranscript(""); setDraft(""); setIsRecording(false);  setRecordingSeconds(0);
    mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
    waveformFrameRef.current = null; audioContextRef.current?.close().catch(() => undefined); audioContextRef.current = null; analyserRef.current = null;
  }
  function confirmDictation() {
    const complete = toLatinDigits((finalTranscriptRef.current + " " + interimTranscriptRef.current).replace(/\\s+/g," ").trim());
    isRecordingRef.current = false; try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    recognitionSessionRef.current += 1; recognitionRef.current = null; if (complete) { setDraft(complete); setVoiceSourcePending(true); }
    setIsRecording(false); 
    mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
    waveformFrameRef.current = null; audioContextRef.current?.close().catch(() => undefined); audioContextRef.current = null; analyserRef.current = null;
    requestAnimationFrame(() => { const field=textareaRef.current; if(!field)return; field.style.setProperty("height","auto","important"); field.style.setProperty("height",Math.min(field.scrollHeight,120)+"px","important"); field.focus(); });
  }
  async function startWaveform() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (!isRecordingRef.current) { stream.getTracks().forEach(track=>track.stop()); return; }
      mediaStreamRef.current=stream; const context=new AudioContext(), analyser=context.createAnalyser();
      analyser.fftSize=128; context.createMediaStreamSource(stream).connect(analyser); audioContextRef.current=context; analyserRef.current=analyser;
      const data=new Uint8Array(analyser.frequencyBinCount);
      const draw=()=>{ if(!isRecordingRef.current||!analyserRef.current)return; analyserRef.current.getByteFrequencyData(data); setWaveLevels(Array.from({length:30},(_,i)=>Math.max(4,Math.min(46,4+(data[Math.min(data.length-1,Math.floor(i*data.length/30))]||0)/6)))); waveformFrameRef.current=requestAnimationFrame(draw); };
      draw();
    } catch { setError("برای نمایش موج زنده، اجازه دسترسی به میکروفون لازم است."); }
  }
  function startDictation() {
    if(isRecordingRef.current)return;
    const speechWindow=window as Window & {SpeechRecognition?:new()=>any;webkitSpeechRecognition?:new()=>any};
    const Recognition=speechWindow.SpeechRecognition||speechWindow.webkitSpeechRecognition;
    if(!Recognition){setError("تشخیص گفتار در این مرورگر پشتیبانی نمی‌شود.");return;}
    try {
      setError(""); finalTranscriptRef.current=""; interimTranscriptRef.current=""; setFinalTranscript(""); setInterimTranscript(""); setDraft(""); setVoiceSourcePending(false); setRecordingSeconds(0);
      recordingStartedAtRef.current=Date.now(); isRecordingRef.current=true;  setIsRecording(true);
      const session=++recognitionSessionRef.current;
      const createRecognition=()=>{
        if(!isRecordingRef.current||recognitionSessionRef.current!==session)return;
        const recognition=new Recognition(); recognitionRef.current=recognition;
        if (!voiceLanguage) recognition.lang = "fa-IR";
    else recognition.lang = voiceLanguage; recognition.interimResults = true; recognition.continuous = true; recognition.maxAlternatives = 1;
        recognition.onresult=(event:any)=>{
          if(recognitionSessionRef.current!==session)return;
          let interim="";
          for(let index=event.resultIndex||0;index<event.results.length;index++){
            const result=event.results[index], phrase=String(result?.[0]?.transcript||"");
            if(result.isFinal)finalTranscriptRef.current+=phrase+" ";else interim+=phrase;
          }
          interimTranscriptRef.current=interim; setFinalTranscript(toLatinDigits(finalTranscriptRef.current)); setInterimTranscript(toLatinDigits(interim));
          setDraft(toLatinDigits((finalTranscriptRef.current+interim).replace(/\\s+/g," ").trim()));
          requestAnimationFrame(()=>{const field=textareaRef.current;if(!field)return;field.style.setProperty("height","auto","important");field.style.setProperty("height",Math.min(field.scrollHeight,120)+"px","important");});
        };
        recognition.onerror=(event:any)=>{if(recognitionSessionRef.current!==session)return;const code=String(event?.error||"");if(code==="no-speech"||code==="aborted")return;if(["not-allowed","service-not-allowed","audio-capture"].includes(code)){isRecordingRef.current=false;setIsRecording(false);setError(code==="audio-capture"?"میکروفون پیدا نشد یا در دسترس نیست.":"اجازه استفاده از میکروفون داده نشده است.");}};
        recognition.onend=()=>{if(recognitionSessionRef.current!==session||!isRecordingRef.current)return;window.setTimeout(()=>{if(isRecordingRef.current&&recognitionSessionRef.current===session)createRecognition();},250);};
        try{recognition.start();}catch{window.setTimeout(()=>{if(isRecordingRef.current&&recognitionSessionRef.current===session)createRecognition();},350);}
      };
      createRecognition(); void startWaveform();
    }catch{isRecordingRef.current=false;setIsRecording(false);setError("شروع میکروفون ممکن نشد؛ مجوز میکروفون را بررسی کن.");}
  }

  function setFeedback(messageId: string, value: "like" | "dislike") {
    setMessageFeedback(current => {
      const next = current[messageId] === value
        ? Object.fromEntries(Object.entries(current).filter(([id]) => id !== messageId))
        : { ...current, [messageId]: value };
      try { localStorage.setItem(feedbackStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  async function shareMessage(message: ChatMessage) {
    try {
      if (navigator.share) await navigator.share({ title: "پاسخ دستیار هما", text: message.content });
      else {
        const copied = await copyText(message.content);
        if (copied) { setLastCopied(message.id); setError("کپی شد"); window.setTimeout(() => setLastCopied(current => current === message.id ? "" : current), 2000); }
        else setError("اشتراک‌گذاری و کپی متن در این مرورگر در دسترس نیست.");
      }
    } catch (cause) {
      if (!(cause instanceof Error) || cause.name !== "AbortError") setError("اشتراک‌گذاری در این دستگاه انجام نشد.");
    }
  }

  function createProject() {
    const value = window.prompt(en ? "Project name" : "نام پروژه");
    const name = value?.trim().slice(0, 48);
    if (!name) return;
    const project = { id: makeId(), name, createdAt: Date.now() };
    setProjects(current => [project, ...current].slice(0, 30));
    setProjectFilter(project.id);
  }

  function assignProject(conversationId: string, projectId: string | null) {
    setConversations(current => current.map(item => item.id === conversationId ? { ...item, projectId, updatedAt: Date.now() } : item));
  }

  function renameProject(projectId: string) {
    const current = projects.find(item => item.id === projectId);
    if (!current) return;
    const value = window.prompt(en ? "Rename project" : "تغییر نام پروژه", current.name);
    const name = value?.trim().slice(0, 48);
    if (!name || name === current.name) return;
    setProjects(items => items.map(item => item.id === projectId ? { ...item, name, updatedAt: Date.now() } : item));
  }

  function deleteProject(projectId: string) {
    if (!window.confirm(en ? "Delete this project? Conversations will remain outside the project." : "این پروژه حذف شود؟ گفتگوها باقی می‌مانند و از پروژه خارج می‌شوند.")) return;
    setProjects(items => items.filter(item => item.id !== projectId));
    setConversations(items => items.map(item => item.projectId === projectId ? { ...item, projectId: null, updatedAt: Date.now() } : item));
    if (projectFilter === projectId) setProjectFilter(null);
    setCloudSyncStatus("offline");
  }

  function exportHistory() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), accountId: props.accountId, conversations, projects }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "homa-ai-assistant-history.json"; anchor.click();
    URL.revokeObjectURL(url);
  }

  function clearHistory() {
    if (!window.confirm(en ? "Delete all assistant conversations on this device for this account?" : "همه گفتگوهای دستیار این حساب از این دستگاه حذف شود؟")) return;
    setConversations([]); setActiveId(null); localStorage.removeItem(storageKey);
    setCloudSyncStatus("offline");
  }

  async function copyText(value: string) {
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); return true; } } catch {}
    try {
      const textarea = document.createElement("textarea");
      textarea.value = value; textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed"; textarea.style.opacity = "0";
      document.body.appendChild(textarea); textarea.select();
      const copied = document.execCommand("copy"); textarea.remove(); return copied;
    } catch { return false; }
  }

  async function copyMessage(message: ChatMessage) {
    const copied = await copyText(message.content);
    if (copied) { setLastCopied(message.id); setError("کپی شد"); window.setTimeout(() => setLastCopied(current => current === message.id ? "" : current), 2000); }
    else setError("کپی متن در این مرورگر ممکن نشد.");
  }

  const expenseItems = props.items.filter(item => item.kind === "expense" && Number(item.amount) > 0 && item.date >= props.periodStart && item.date <= props.periodEnd);
  const uncategorizedItems = expenseItems.filter(item => !item.category || ["عمومی", "سایر", "نامشخص"].includes(item.category.trim()));
  const upcomingCommitments = props.commitments.filter(item => item.status === "open" && item.dueDate >= props.asOfDate).sort((left,right)=>left.dueDate.localeCompare(right.dueDate)).slice(0,3);
  const categoryTotals = expenseItems.reduce<Record<string,number>>((totals,item)=>{const key=item.category||"نامشخص";totals[key]=(totals[key]||0)+Number(item.amount);return totals;},{});
  const topCategory = Object.entries(categoryTotals).sort((left,right)=>right[1]-left[1])[0];
  const accountSnapshot = props.accounts.map(item=>item.name+": "+Number(item.balance||0).toLocaleString("en-US")+" "+props.currency).join("؛ ");
  const suggestionIcons: Record<SuggestionId,typeof Sparkles> = {balances:Wallet,expense:ClipboardList,income:TrendingDown,invoice:ReceiptText,week:History,topCategory:ChartNoAxesCombined,budget:Wallet,today:FileText,commitments:CalendarClock,savings:ChartNoAxesCombined,monthCompare:ChartNoAxesCombined,reduce:BookOpen};
  const dynamicSuggestions: Action[] = suggestionIds.map(id => {
    const title = getAssistantSuggestionText(language,id);
    if(id==="expense") return {title,description:title,prompt:title,icon:suggestionIcons[id],onSelect:()=>props.onAddTransaction({kind:"expense",title:"",amount:0,date:props.asOfDate,category:"عمومی"})};
    if(id==="income") return {title,description:title,prompt:title,icon:suggestionIcons[id],onSelect:()=>props.onAddTransaction({kind:"income",title:"",amount:0,date:props.asOfDate,category:"عمومی"})};
    if(id==="invoice") return {title,description:title,prompt:title,icon:suggestionIcons[id],onSelect:()=>photoInputRef.current?.click()};
    if(id==="balances") return {title,description:title,prompt:props.accounts.length?title+"؛ "+accountSnapshot:title,icon:suggestionIcons[id]};
    if(id==="commitments") return {title,description:title,prompt:title+"؛ "+upcomingCommitments.map(item=>item.title+"، "+item.amount+" "+props.currency+"، "+item.dueDate).join("؛ "),icon:suggestionIcons[id]};
    if(id==="topCategory"&&topCategory) return {title,description:title,prompt:title+"؛ "+topCategory[0]+" · "+topCategory[1].toLocaleString("en-US")+" "+props.currency,icon:suggestionIcons[id]};
    return {title,description:title,prompt:title,icon:suggestionIcons[id]};
  });
  const recent = conversations.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const filteredHistory = conversations.filter(item => !historySearch.trim() || (item.title + " " + item.messages.map(m => m.content).join(" ")).toLowerCase().includes(historySearch.toLowerCase()));
  const grouped = [
    ["today", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "today")],
    ["yesterday", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "yesterday")],
    ["week", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "week")],
    ["older", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "older")]
  ] as const;

  useEffect(() => {
    const handleAction = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest<HTMLButtonElement>("[data-assistant-action]");
      if (!button) return;
      const message = visibleMessages.find(item => item.id === button.dataset.messageId);
      if (!message) return;
      const action = button.dataset.assistantAction;
      if (action === "copy") void copyMessage(message);
      if (action === "like") setFeedback(message.id, "like");
      if (action === "dislike") setFeedback(message.id, "dislike");
      if (action === "share") void shareMessage(message);
    };
    document.addEventListener("click", handleAction);
    return () => document.removeEventListener("click", handleAction);
  }, [visibleMessages]);

  const composer = (
    <form className={"nva-composer nva-composer-fixed nva-composer-section as-composer" + (deepThinking ? " is-deep-thinking" : "")} onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa AI Assistant" : "پیام به دستیار هما"}</label>
      <input ref={cameraInputRef} className="nva-file-input" type="file" accept="image/*" capture="environment" onChange={event => void handleFiles(event.target.files)}/>
      <input ref={photoInputRef} className="nva-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => void handleFiles(event.target.files)}/>
      <input ref={fileInputRef} className="nva-file-input" type="file" accept=".csv,.pdf,.xls,.xlsx,text/csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple onChange={event => void handleFiles(event.target.files)}/>
      <button type="button" className="nva-attach as-plus" onClick={() => setAttachMenuOpen(open => !open)} disabled={sending} aria-expanded={attachMenuOpen} aria-haspopup="dialog" aria-label={en ? "Add attachment" : "افزودن پیوست"} title={en ? "افزودن پیوست" : "افزودن پیوست"}><Plus size={21}/></button>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => { setDraft(event.target.value); event.currentTarget.style.setProperty("height", "auto", "important"); event.currentTarget.style.setProperty("height", Math.min(event.currentTarget.scrollHeight, 120) + "px", "important"); }}
        placeholder={isRecording ? "در حال شنیدن" : (temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Ask Homa AI Assistant" : "از دستیار هما بپرس"))} rows={1} maxLength={4000} />
      {isRecording && <span className="nva-inline-wave" role="img" aria-label="موج زنده میکروفون">{waveLevels.slice(0, 18).map((height, index) => <i key={index} style={{ height: height + "px" }}/>)}</span>}
      <select aria-label={en ? "Speech recognition language" : "زبان تشخیص گفتار"} title={en ? "Speech recognition language" : "زبان تشخیص گفتار"} value={voiceLanguage} onChange={event => setVoiceLanguage(event.target.value)} disabled={isRecording || sending} style={{maxWidth:78,minWidth:0,height:32,padding:"0 4px",fontSize:10,borderRadius:8,background:"transparent",color:"inherit",border:"1px solid rgba(128,128,128,.35)"}}><option value="fa-IR">فارسی</option><option value="en-US">English</option><option value="ar-SA">العربية</option><option value="tr-TR">Türkçe</option><option value="ckb-IQ">کوردی</option><option value="ku-TR">Kurdî</option><option value="ru-RU">Русский</option><option value="zh-CN">中文</option><option value="es-ES">Español</option><option value="fr-FR">Français</option><option value="de-DE">Deutsch</option><option value="hi-IN">हिन्दी</option><option value="ur-PK">اردو</option></select>
      <button type="button" onClick={() => { if (isRecordingRef.current) stopDictation(); else if (!sending) void startDictation(); }} disabled={sending} aria-label={isRecording ? "توقف میکروفون" : "میکروفون"} title={isRecording ? "توقف میکروفون" : "میکروفون"} className={isRecording ? "nva-mic is-recording" : "nva-mic"}><Mic size={18}/></button>
      {sending ? (
        <button type="button" className="nva-stop" onClick={stopResponse} aria-label={en ? "Stop response" : "توقف پاسخ"} title={en ? "Stop response" : "توقف پاسخ"}><Square size={16} fill="currentColor"/></button>
      ) : draft.trim() || attachments.length ? (
        <button type="submit" className="nva-send" aria-label={copy.send} title={copy.send}><Send size={18}/></button>
      ) : null}
      {deepThinking && <button type="button" className="nva-deep-badge as-deep-chip" onClick={() => setDeepThinking(false)} aria-label={en ? "Turn off deeper thinking" : "خاموش کردن تفکر عمیق‌تر"}><Sparkles size={11}/>{en ? "Deep analysis" : "تحلیل عمیق"} <span aria-hidden="true">×</span></button>}
      {attachments.length > 0 && <div className="as-attachment-tray" aria-label={en ? "Attachments" : "پیوست‌ها"}>
        {attachments.map(item => {
          const isImage = item.mime.startsWith("image/");
          const isLongText = Boolean(item.text && item.text.length > 800);
          const extension = item.name.split(".").pop()?.toUpperCase() || (item.mime === "application/pdf" ? "PDF" : "FILE");
          const fileKind = item.mime === "application/pdf" ? "pdf" : isImage ? "image" : item.mime.includes("excel") || extension === "CSV" ? "sheet" : "other";
          const statusLabel = item.status === "reading" ? (item.progressLabel || getAssistantUiText(uiLanguage, "reading")) : item.status === "error" ? getAssistantUiText(uiLanguage, "failed") : item.status === "done" ? getAssistantUiText(uiLanguage, "done") : getAssistantUiText(uiLanguage, "needsConfirmation");
          return <div className="as-attachment-item" key={item.id}>
            {isImage ? <div className="as-image-thumb">
              <button type="button" className="as-image-open" onClick={() => setImagePreview(item)} aria-label={getAssistantUiText(uiLanguage, "previewImage")}><img src={item.dataUrl} alt={item.name}/></button>
              <button type="button" className="as-attachment-remove" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={getAssistantUiText(uiLanguage, "remove")}><X size={14}/></button>
            </div> : isLongText ? <div className="as-text-card">
              <button type="button" className="as-text-open" onClick={() => { setTextEditorAttachment(item); setTextEditorValue(item.text || ""); }}>
                <span className="as-file-icon as-file-sheet"><FileText size={20}/></span>
                <span className="as-file-copy"><b>{item.text?.split(/\r?\n/)[0]?.slice(0, 44) || item.name}</b><small>{getAssistantUiText(uiLanguage, "text")} · {new Intl.NumberFormat("fa-IR").format(item.text?.length || 0)} {en ? "characters" : "کاراکتر"}</small></span>
              </button>
              <button type="button" className="as-attachment-remove" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={getAssistantUiText(uiLanguage, "remove")}><X size={14}/></button>
            </div> : <div className="as-file-card">
              <span className={"as-file-icon as-file-" + fileKind}>{item.mime === "application/pdf" ? <FileText size={20}/> : isImage ? <ImageIcon size={20}/> : <FileText size={20}/>}</span>
              <span className="as-file-copy"><b>{item.name}</b><small>{extension} · {new Intl.NumberFormat(language === "fa" ? "fa-IR" : language === "ar" ? "ar" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(item.size / (1024 * 1024))} {en ? "MB" : "مگابایت"}</small></span>
              <button type="button" className="as-attachment-remove" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={getAssistantUiText(uiLanguage, "remove")}><X size={14}/></button>
            </div>}
            <div className="as-attachment-status">
              {item.status === "reading" ? <span className="as-progress-indeterminate" aria-hidden="true"/> : item.status === "done" ? <Check size={13}/> : item.status === "error" ? <X size={13}/> : <ShieldCheck size={13}/>}{item.progress !== null && item.progress !== undefined && item.status === "reading" ? <span className="as-progress-track"><i style={{ width: item.progress + "%" }}/></span> : null}
              <small>{statusLabel}{item.progress !== null && item.progress !== undefined && item.status === "reading" ? " · " + new Intl.NumberFormat("fa-IR").format(item.progress) + "٪" : ""}</small>
              {item.status === "error" && <button type="button" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); (item.mime.startsWith("image/") ? photoInputRef : fileInputRef).current?.click(); }}>{getAssistantUiText(uiLanguage, "retry")}</button>}
            </div>
            {item.receipt && <details className="as-receipt-details"><summary>{en ? "Review extracted receipt text" : "مشاهده متن استخراج‌شده رسید"}</summary><table className="nva-receipt-table"><tbody><tr><th>{en ? "Merchant" : "فروشگاه"}</th><td>{item.receipt.merchant || "—"}</td></tr><tr><th>{en ? "Amount" : "مبلغ"}</th><td>{item.receipt.amount ? item.receipt.amount.toLocaleString("en-US") + " " + props.currency : "—"}</td></tr><tr><th>{en ? "Date" : "تاریخ"}</th><td>{item.receipt.date || "—"}</td></tr><tr><th>{en ? "Description" : "شرح"}</th><td>{item.receipt.description || "—"}</td></tr></tbody></table>{item.ocrConfidence !== undefined && item.ocrConfidence !== null && <small className={item.ocrConfidence < 65 ? "nva-receipt-low-confidence" : "nva-receipt-confidence"}>{en ? "OCR confidence: " : "اطمینان خواندن متن: "}{Math.round(item.ocrConfidence)}٪</small>}<small>{item.receipt.missingFields.length ? getAssistantUiText(uiLanguage, "needsConfirmation") : getAssistantUiText(uiLanguage, "done")}</small>{item.text && <details className="nva-receipt-lines"><summary>{en ? "Recognized receipt lines" : "سطرهای خوانده‌شده"}</summary><p>{item.text.split(/\r?\n/).filter(Boolean).slice(0,16).join("\n")}</p></details>}</details>}{!item.receipt && item.text && <small className="nva-ocr-preview">{item.text.slice(0,180)}</small>}
          </div>;
        })}
        <button type="button" className="nva-attachment-confirm" onClick={() => setAttachmentsConfirmed(true)}>{attachmentsConfirmed ? (en ? "Preview confirmed" : "پیش‌نمایش تأیید شد") : (en ? "Confirm preview" : "تأیید پیش‌نمایش")}</button>
      </div>}
    </form>
  );

  return (
    <section className={"nva-page nva-fullscreen nva-redesign-v3 as-assistant-screen assistant-theme-" + assistantTheme + (activeId || temporaryMode ? " is-chatting" : "") + (draft.trim() ? " has-draft" : "")} dir={props.direction} lang={language}>
      <style>{`
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{position:fixed!important;inset:0!important;width:100%!important;height:100dvh!important;min-height:100dvh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;background:#0B0F17!important;color:#f5f5f5!important;padding:calc(env(safe-area-inset-top) + 10px) 0 calc(env(safe-area-inset-bottom) + 8px)!important;box-sizing:border-box!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{position:relative!important;display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;width:100%!important;height:80px!important;min-height:80px!important;flex:0 0 80px!important;padding:0 14px!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;background:#0B0F17!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{position:static!important;flex:0 0 46px!important;width:46px!important;height:48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{position:static!important;flex:0 0 auto!important;height:48px!important;min-height:48px!important;margin:0!important;transform:none!important;display:flex!important;align-items:center!important;justify-content:center!important;white-space:nowrap!important;border-radius:28px!important;background:#252629!important;border:1px solid #3b3d42!important;color:#78baff!important;padding:0 22px!important;gap:8px!important;font-weight:700!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important;height:1px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{position:static!important;display:flex!important;align-items:center!important;justify-content:center!important;flex:0 0 46px!important;width:46px!important;height:48px!important;min-width:48px!important;max-width:48px!important;overflow:visible!important;margin:0!important;padding:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{position:static!important;display:grid!important;place-items:center!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:0 0 48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:46px!important;height:46px!important;min-width:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-menu-trigger svg{display:block!important;width:22px!important;height:18px!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:46px!important;height:46px!important;min-width:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#0B0F17!important;color:#fff!important;font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer textarea{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;grid-template-columns:none!important;grid-template-rows:none!important;padding:0 14px!important;box-sizing:border-box!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 46px!important;width:46px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 auto!important;height:48px!important;min-height:48px!important;border-radius:28px!important;background:#252629!important;border:1px solid #3b3d42!important;color:#78baff!important;padding:0 22px!important;display:flex!important;align-items:center!important;gap:8px!important;font-weight:700!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 46px!important;width:46px!important;min-width:48px!important;max-width:48px!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:visible!important;margin:0!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{position:static!important;display:grid!important;place-items:center!important;grid-column:auto!important;grid-row:auto!important;flex:0 0 46px!important;width:46px!important;height:48px!important;min-width:48px!important;max-width:48px!important;margin:0!important;transform:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{display:grid!important;grid-area:temp!important;justify-self:start!important;align-self:center!important;}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger{background:#242426!important;border-color:#39393b!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{width:100%!important;max-width:none!important;margin:auto 0 0!important;padding:0 28px calc(102px + env(safe-area-inset-bottom))!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;gap:7px!important;background:#0B0F17!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button{width:100%!important;min-height:46px!important;height:auto!important;border:0!important;border-radius:0!important;background:transparent!important;color:#dedee2!important;padding:7px 0!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:16px!important;text-align:right!important;font-size:15px!important;font-weight:400!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{width:28px!important;height:28px!important;min-width:28px!important;border-radius:0!important;background:transparent!important;color:#aeb0b6!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{position:fixed!important;z-index:10020!important;left:20px!important;right:20px!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;width:auto!important;max-width:none!important;min-height:60px!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;gap:8px!important;padding:7px 9px!important;border-radius:34px!important;background:#1e1f22!important;border:1px solid #3b3c40!important;box-shadow:none!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{flex:1 1 auto!important;min-width:0!important;min-height:40px!important;max-height:90px!important;margin:0!important;padding:9px 5px!important;background:transparent!important;color:#f5f5f5!important;border:0!important;outline:0!important;font-size:14px!important;text-align:right!important;resize:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#aaaeb5!important;opacity:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;flex:0 0 44px!important;border:0!important;border-radius:50%!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach{background:transparent!important;color:#f3f3f3!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{background:transparent!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{background:#3B8FDD!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{flex:1 1 auto!important;min-height:0!important;background:#0B0F17!important;padding:12px 18px 92px!important;overflow:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#1e1f22!important;color:#f5f5f5!important;border:1px solid #333!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{cursor:pointer!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-drawer{background:#17181b!important}
.nva-voice-listening{font:600 19px/1.8 Vazirmatn,sans-serif;color:#fff}
.nv-finance.nv-assistant-active .nva-deep-inline{width:44px;height:44px;min-width:44px;min-height:44px;border:1px solid #343943;border-radius:50%;background:#17191e;color:#a8b4c6;display:grid;place-items:center}
.nv-finance.nv-assistant-active .nva-deep-inline.is-active{background:#173d79;color:#4DA3FF;border-color:#3B8FDD}
.nv-finance.nv-assistant-active .nva-deep-stage{width:100%;padding:4px 12px;color:#9bbfff;font:12px/1.8 Vazirmatn,sans-serif;text-align:right}
.nv-finance.nv-assistant-active .nva-ocr-preview{display:block;max-width:180px;color:#aab3c0;font-size:10px;white-space:normal;overflow:hidden}
.nv-finance.nv-assistant-active .nva-inline-wave{display:flex!important;align-items:center!important;justify-content:center!important;gap:2px!important;flex:0 0 76px!important;width:76px!important;min-width:76px!important;height:44px!important;direction:ltr!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-inline-wave i{display:block!important;width:3px!important;min-height:4px!important;max-height:40px!important;border-radius:4px!important;background:#3B8FDD!important;transition:height .08s linear!important}
.nv-finance.nv-assistant-active .nva-receipt-preview{display:flex!important;flex-direction:column!important;gap:7px!important;width:100%!important;max-width:100%!important;min-width:0!important;padding:8px!important;border:1px solid #343943!important;border-radius:12px!important;background:#101722!important;color:#e7edf5!important}
.nv-finance.nv-assistant-active .nva-receipt-table,.nv-finance.nv-assistant-active .nva-receipt-lines table{width:100%!important;border-collapse:collapse!important;font-size:11px!important;line-height:1.7!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-receipt-table th,.nv-finance.nv-assistant-active .nva-receipt-table td,.nv-finance.nv-assistant-active .nva-receipt-lines td{padding:4px 6px!important;border-bottom:1px solid #29313e!important;vertical-align:top!important}
.nv-finance.nv-assistant-active .nva-receipt-table th{width:76px!important;color:#9eb4cc!important;font-weight:600!important}
.nv-finance.nv-assistant-active .nva-receipt-low-confidence{color:#f3b66b!important}
.nv-finance.nv-assistant-active .nva-receipt-confidence{color:#8ac8a2!important}
.nv-finance.nv-assistant-active .nva-receipt-lines summary{cursor:pointer!important;color:#9bcaff!important;font-size:11px!important}
.nv-finance.nv-assistant-active .nva-receipt-lines{max-height:150px!important;overflow:auto!important}

.nv-finance.nv-assistant-active .nva-pdf-preview{width:58px;height:72px;border:0;border-radius:6px;background:#fff}
@media(max-width:390px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{padding-inline:22px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{left:12px!important;right:12px!important}}
/* Final mobile header geometry: fixed RTL columns prevent the temporary-chat control from being clipped. */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:grid!important;grid-template-columns:48px auto minmax(0,1fr) 48px!important;grid-template-rows:48px!important;grid-template-areas:"menu plus spacer temp"!important;direction:rtl!important;justify-content:stretch!important;align-items:center!important;column-gap:8px!important;width:calc(100% - 48px)!important;min-width:0!important;margin-left:24px!important;margin-right:24px!important;padding:0!important;overflow:visible!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{grid-area:menu!important;justify-self:end!important;align-self:center!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{grid-area:plus!important;justify-self:start!important;align-self:center!important;min-width:0!important;max-width:190px!important;height:48px!important;flex:none!important;padding:0 18px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{grid-area:spacer!important;display:block!important;width:100%!important;min-width:0!important;height:1px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{grid-area:temp!important;justify-self:start!important;align-self:center!important;display:flex!important;width:48px!important;min-width:48px!important;max-width:48px!important;height:48px!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:0 0 48px!important;margin:0!important;transform:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{background:transparent!important;color:#fff!important;border:0!important;box-shadow:none!important}
@media(max-width:380px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{grid-template-columns:44px auto minmax(0,1fr) 44px!important;column-gap:6px!important;padding-inline:10px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{width:44px!important;min-width:44px!important;max-width:44px!important;height:44px!important;flex-basis:44px!important}}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;flex-direction:row!important;direction:rtl!important;gap:8px!important;grid-template-columns:none!important;grid-template-areas:none!important;width:100%!important;margin:0!important;padding:0 12px!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{order:0!important;flex:0 0 46px!important;width:46px!important;height:46px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{order:1!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-temporary-trigger{order:2!important;flex:0 0 46px!important;width:46px!important;height:46px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-new-chat-trigger{order:3!important;flex:0 0 46px!important;width:46px!important;height:46px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-pro-chip{order:4!important;flex:0 0 auto!important;max-width:128px!important;min-height:44px!important;padding:0 10px!important;font-size:12px!important}


.nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:48px!important;height:48px!important;min-width:48px!important;flex:0 0 48px!important;border-radius:50%!important;display:grid!important;place-items:center!important;background:#242426!important;border:1px solid #39393b!important;color:#f5f5f5!important;padding:0!important;margin:0!important;box-shadow:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;direction:ltr!important;gap:7px!important;margin:12px 0 0!important;padding:0!important;flex-wrap:wrap!important;width:100%!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;border:0!important;border-radius:10px!important;background:transparent!important;color:#a6a6aa!important;display:grid!important;place-items:center!important;box-shadow:none!important;transition:background .16s ease,color .16s ease!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button:active,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{background:#24262b!important;color:#4DA3FF!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button svg{width:19px!important;height:19px!important;stroke-width:1.9!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message{width:100%!important;max-width:100%!important;align-items:flex-start!important;gap:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant{align-self:stretch!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user{width:auto!important;max-width:88%!important;align-self:flex-start!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-body{flex:1 1 auto!important;min-width:0!important;width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card{width:100%!important;max-width:100%!important;padding:0!important;margin:0!important;background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{display:block!important;width:100%!important;box-sizing:border-box!important;padding:2px 0!important;margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;color:#f2f2f5!important;font-size:16px!important;font-weight:400!important;line-height:1.95!important;text-align:right!important;direction:rtl!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{width:auto!important;padding:11px 17px!important;border:1px solid #252b85!important;border-radius:23px 23px 7px 23px!important;background:#111b86!important;color:#fff!important;font-size:16px!important;font-weight:400!important;line-height:1.75!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{justify-content:flex-end!important;direction:ltr!important;gap:7px!important;margin-top:14px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{width:38px!important;height:38px!important;min-width:38px!important;border-radius:50%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button[aria-pressed="true"]{color:#8abfff!important;background:#202a3b!important}

.nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-label{display:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}
.nva-page.nva-fullscreen.nva-redesign-v3 
@media(max-width:380px){.nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:44px!important;height:44px!important;min-width:44px!important;flex-basis:44px!important}}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant{position:relative!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark{position:absolute!important;left:0!important;top:2px!important;width:30px!important;height:30px!important;border-radius:10px!important;background:#eff6ff!important;color:#3b82f6!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-answer-card{padding-left:42px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-answer-card{padding-left:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;height:64px!important;min-height:64px!important;flex-basis:64px!important;justify-content:space-between!important;padding-inline:16px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:46px!important;height:46px!important;min-width:46px!important;flex-basis:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:0!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-plus-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-spacer{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-content{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user{align-self:stretch!important;max-width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{width:fit-content!important;max-width:88%!important;margin-left:auto!important;margin-right:0!important;padding:11px 17px!important;border:0!important;border-radius:22px!important;background:#1E40AF!important;color:#fff!important;font-size:17px!important;line-height:2!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{font-size:17px!important;line-height:2!important;color:#fff!important;border:0!important;background:transparent!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{position:relative!important;direction:ltr!important;justify-content:flex-end!important;gap:8px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button[aria-pressed="true"],.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{color:#4DA3FF!important;background:transparent!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-indicator{display:flex!important;align-items:center!important;gap:12px!important;min-height:40px!important;margin:12px 0!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-logo{display:grid!important;place-items:center!important;width:30px!important;height:30px!important;border-radius:50%!important;color:#4DA3FF!important;background:#142236!important;animation:nva-heartbeat 1.15s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots{display:flex!important;gap:5px!important;align-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i{width:5px!important;height:5px!important;border-radius:50%!important;background:#85858b!important;animation:nva-dot 1s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(2){animation-delay:.15s!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(3){animation-delay:.3s!important}
@keyframes nva-heartbeat{0%,100%{transform:scale(1)}15%{transform:scale(1.13)}30%{transform:scale(1)}45%{transform:scale(1.08)}}
@keyframes nva-dot{0%,80%,100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}\n.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic.is-recording{background:#dc2626!important;color:#fff!important;animation:nva-mic-pulse 1.15s ease-in-out infinite!important;box-shadow:0 0 0 0 #dc262688!important}\n@keyframes nva-mic-pulse{0%{box-shadow:0 0 0 0 #dc262688!important;transform:scale(1)}70%{box-shadow:0 0 0 10px #dc262600!important;transform:scale(1.05)}100%{box-shadow:0 0 0 0 #dc262600!important;transform:scale(1)}}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{position:fixed!important;z-index:1500!important;bottom:90px!important;left:50%!important;transform:translateX(-50%)!important;width:max-content!important;max-width:calc(100% - 32px)!important;padding:7px 12px!important;border-radius:10px!important;background:#292929!important;color:#fff!important;font-size:12px!important;line-height:1.6!important;box-shadow:0 4px 16px #0008!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-copy-toast{position:absolute!important;left:0!important;top:50%!important;transform:translateY(-50%)!important;font-size:11px!important;color:#4DA3FF!important;white-space:nowrap!important}
.nva-mic-controls{width:min(360px,100%);display:flex;align-items:center;justify-content:space-between;direction:rtl;margin-bottom:26px}
.nva-mic-control{width:52px;height:52px;border:0;border-radius:50%;display:grid;place-items:center;background:#202020;color:#fff}
.nva-mic-confirm{width:76px;height:76px;border:0;border-radius:50%;display:grid;place-items:center;background:#3B8FDD;color:#fff;box-shadow:0 8px 34px #3B8FDD55}
.nva-mic-timer{font:500 30px/1.3 system-ui,sans-serif;letter-spacing:2px;color:#fff}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{direction:rtl!important;justify-content:flex-start!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{border-radius:50%!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{position:fixed!important;z-index:15000!important;left:50%!important;bottom:calc(90px + env(safe-area-inset-bottom))!important;transform:translateX(-50%)!important;width:max-content!important;max-width:calc(100% - 32px)!important;padding:9px 15px!important;border:1px solid #333!important;border-radius:20px!important;background:#222!important;color:#fff!important;box-shadow:0 6px 22px #0008!important;font-size:12px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-new-chat-trigger{width:46px!important;height:46px!important;min-width:46px!important;max-width:46px!important;flex:0 0 46px!important;border-radius:50%!important;background:#2F2F2F!important;border:0!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user{align-self:flex-end!important;margin-inline-start:auto!important;margin-inline-end:0!important;max-width:88%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#1E40AF!important;color:#fff!important;border:0!important;border-radius:20px 20px 4px 20px!important;padding:10px 14px!important;text-align:right!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{background:transparent!important;border:0!important;box-shadow:none!important;color:#fff!important;font-family:Vazirmatn,sans-serif!important;font-size:17px!important;line-height:2!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{direction:rtl!important;justify-content:flex-start!important}

/* Homa accounting-first assistant home: match the supplied compact black mobile layout. */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{height:80px!important;min-height:80px!important;flex:0 0 80px!important;justify-content:space-between!important;padding:0 22px!important;gap:12px!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-menu-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:0 0 48px!important;border-radius:50%!important;background:#292929!important;border:1px solid #3b3b3b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-chip,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-plus-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{width:100%!important;max-width:560px!important;margin:auto auto 0!important;padding:0 28px calc(104px + env(safe-area-inset-bottom))!important;gap:12px!important;background:#000!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button{width:100%!important;min-height:48px!important;height:auto!important;border:0!important;border-radius:0!important;background:transparent!important;color:#dedee2!important;padding:5px 0!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:16px!important;text-align:right!important;font-size:18px!important;font-weight:400!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button>span:last-child{display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button b{font-size:18px!important;line-height:1.7!important;font-weight:400!important;color:#dedee2!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button small{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{width:32px!important;height:32px!important;min-width:32px!important;border-radius:0!important;background:transparent!important;color:#c5c7cc!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{left:20px!important;right:20px!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;min-height:60px!important;border-radius:34px!important;background:#303033!important;border:1px solid #454549!important;padding:7px 10px!important;gap:9px!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-deep-inline{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{background:transparent!important;color:#fff!important;border:0!important;box-shadow:none!important;width:38px!important;height:42px!important;min-width:38px!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach{width:38px!important;height:42px!important;min-width:38px!important;border:0!important;background:transparent!important;color:#fff!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{background:transparent!important;color:#f5f5f5!important;font-size:16px!important;min-height:38px!important}
@media(max-width:390px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{padding-inline:24px!important;gap:10px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button b{font-size:17px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{left:14px!important;right:14px!important}}
/* Final accounting-assistant mobile layout: three header actions only. */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{
  display:flex!important;flex-direction:row!important;direction:rtl!important;align-items:center!important;justify-content:space-between!important;
  width:100%!important;height:80px!important;min-height:80px!important;flex:0 0 80px!important;margin:0!important;padding:0 24px!important;
  gap:12px!important;box-sizing:border-box!important;background:#000!important;overflow:visible!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{order:0!important;flex:0 0 48px!important;width:48px!important;height:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{order:1!important;display:block!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-temporary-trigger{order:2!important;flex:0 0 48px!important;width:48px!important;height:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-new-chat-trigger{order:3!important;flex:0 0 48px!important;width:48px!important;height:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-temporary-trigger,
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-new-chat-trigger{
  border-radius:50%!important;background:#292929!important;border:1px solid #3b3b3b!important;color:#f5f5f5!important;
  display:grid!important;place-items:center!important;padding:0!important;box-shadow:none!important;
}
/* Reference-matched first screen: temporary chat, centered Pro pill, menu. */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty{
  display:grid!important;grid-template-columns:48px minmax(150px,160px) 48px!important;grid-template-areas:"menu pro temp"!important;
  justify-content:space-between!important;align-items:center!important;direction:rtl!important;width:100%!important;
  height:80px!important;min-height:80px!important;flex:0 0 80px!important;margin:0!important;padding:0 26px!important;
  column-gap:8px!important;box-sizing:border-box!important;background:#000!important;overflow:visible!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty>.nva-menu-trigger{grid-area:menu!important;width:48px!important;height:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty>.nva-pro-trigger{
  grid-area:pro!important;justify-self:center!important;width:160px!important;max-width:100%!important;height:44px!important;
  display:flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;padding:0 14px!important;
  border-radius:28px!important;background:#394149!important;border:1px solid #505a64!important;color:#72b9ff!important;
  font-size:17px!important;font-weight:600!important;white-space:nowrap!important;box-shadow:none!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty>.nva-pro-trigger svg{width:18px!important;height:18px!important;fill:#72b9ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty>.nva-temporary-trigger{grid-area:temp!important;width:48px!important;height:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions{
  flex:1 1 auto!important;min-height:0!important;display:flex!important;flex-direction:column!important;justify-content:center!important;
  align-items:stretch!important;gap:14px!important;width:100%!important;max-width:none!important;margin:0!important;
  padding:0 22px calc(88px + env(safe-area-inset-bottom))!important;background:#000!important;box-sizing:border-box!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-welcome{
  margin:0 0 18px!important;padding:0 8px!important;text-align:center!important;color:#dedee2!important;
  font-size:19px!important;line-height:1.9!important;font-weight:400!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions>button{
  width:100%!important;min-height:58px!important;height:58px!important;flex:0 0 58px!important;
  border:1px solid #44464b!important;border-radius:32px!important;background:#292a2d!important;color:#f5f5f5!important;
  padding:0 18px!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;
  gap:14px!important;text-align:right!important;font-size:16px!important;font-weight:500!important;box-shadow:none!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions>button b{font-size:16px!important;line-height:1.5!important;font-weight:500!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions>button small{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions .nva-home-prompt-icon{
  width:32px!important;height:32px!important;min-width:32px!important;border-radius:50%!important;background:#3a3b40!important;color:#d7d9de!important;
}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-deep-inline{display:none!important}
@media(max-width:390px){
 .nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar-empty{padding-inline:20px!important;grid-template-columns:46px minmax(142px,160px) 46px!important}
 .nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts.nva-accounting-suggestions{padding-inline:18px!important}
}


/* Scoped first-screen reference match: additive as-* classes only. */
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting){
   background:#000!important;color:#f5f5f5!important;border:0!important;border-left:0!important;border-inline-start:0!important;
   box-shadow:none!important;outline:0!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting)::before,
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting)::after{display:none!important;content:none!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-header{
   display:grid!important;grid-template-columns:44px minmax(0,1fr) auto 44px!important;
   grid-template-areas:"new spacer pro menu"!important;align-items:center!important;justify-content:stretch!important;
   direction:ltr!important;width:100%!important;height:64px!important;min-height:64px!important;flex:0 0 64px!important;
   padding:0 16px!important;margin:0!important;gap:8px!important;background:#000!important;box-sizing:border-box!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-new-chat{grid-area:new!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-menu{grid-area:menu!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-round{
   width:44px!important;height:44px!important;min-width:44px!important;max-width:44px!important;flex:0 0 44px!important;
   border-radius:50%!important;background:#2A2A2A!important;border:0!important;color:#f5f5f5!important;
   display:grid!important;place-items:center!important;padding:0!important;box-shadow:none!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-round svg{
   width:21px!important;height:21px!important;stroke-width:1.9!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-pro{
   grid-area:pro!important;justify-self:end!important;height:44px!important;min-height:44px!important;width:auto!important;
   min-width:118px!important;padding:0 13px!important;border-radius:999px!important;background:#3A3F47!important;
   border:1px solid #4B5563!important;color:#5B9DF5!important;display:flex!important;align-items:center!important;
   justify-content:center!important;gap:7px!important;font-size:15px!important;font-weight:600!important;
   white-space:nowrap!important;box-shadow:none!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-pro svg{
   width:18px!important;height:18px!important;fill:none!important;stroke:currentColor!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-sparkle{
   font-size:22px!important;line-height:1!important;color:#5B9DF5!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestions{
   flex:1 1 auto!important;min-height:0!important;width:100%!important;max-width:none!important;margin:0!important;
   padding:0 24px calc(88px + env(safe-area-inset-bottom))!important;display:flex!important;flex-direction:column!important;
   justify-content:flex-end!important;align-items:stretch!important;gap:28px!important;background:#000!important;
   box-sizing:border-box!important;direction:inherit!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestion{
   width:100%!important;min-height:24px!important;height:auto!important;flex:0 0 auto!important;padding:0!important;
   margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;color:#D1D5DB!important;
   display:flex!important;flex-direction:row!important;direction:inherit!important;align-items:center!important;
   justify-content:flex-start!important;gap:12px!important;text-align:start!important;font-size:17px!important;
   font-weight:400!important;line-height:1.65!important;box-shadow:none!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestion-icon{
   width:24px!important;height:24px!important;min-width:24px!important;flex:0 0 24px!important;
   display:grid!important;place-items:center!important;color:#D1D5DB!important;background:transparent!important;
   border:0!important;border-radius:0!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestion-icon svg{
   width:24px!important;height:24px!important;stroke:#D1D5DB!important;stroke-width:1.8!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestion-label{
   font-size:17px!important;color:#D1D5DB!important;font-weight:400!important;line-height:1.65!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer{
   position:fixed!important;z-index:10020!important;left:16px!important;right:16px!important;
   bottom:calc(var(--nva-keyboard-inset,0px) + 10px + env(safe-area-inset-bottom))!important;
   height:64px!important;min-height:64px!important;max-height:64px!important;width:auto!important;margin:0!important;
   padding:6px 12px!important;display:flex!important;align-items:center!important;gap:8px!important;
   border:0!important;border-radius:999px!important;background:#2B2B2B!important;box-shadow:none!important;
   direction:inherit!important;box-sizing:border-box!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer textarea{
   min-height:42px!important;max-height:48px!important;height:42px!important;flex:1 1 auto!important;min-width:0!important;
   margin:0!important;padding:7px 4px!important;border:0!important;outline:0!important;background:transparent!important;
   color:#fff!important;font-size:16px!important;line-height:1.7!important;text-align:start!important;
   direction:inherit!important;resize:none!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer textarea::placeholder{
   color:#9CA3AF!important;opacity:1!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-attach,
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-mic,
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-send,
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-stop{
   width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;flex:0 0 42px!important;
   border:0!important;border-radius:50%!important;background:transparent!important;color:#fff!important;
   box-shadow:none!important;display:grid!important;place-items:center!important;padding:0!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-send,
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-stop{
   background:#3B82F6!important;color:#fff!important;
 }
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer .nva-deep-badge{display:none!important}
 @media(max-width:390px){
   .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-header{padding-inline:12px!important;grid-template-columns:44px minmax(0,1fr) auto 44px!important}
   .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-suggestions{padding-inline:18px!important;gap:28px!important}
   .nv-finance.nv-assistant-active .nva-page.as-assistant-screen:not(.is-chatting) .as-composer{left:12px!important;right:12px!important}
 }


/* Checkpoint 1: assistant attachment tray and compact add menu. */
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-backdrop{background:rgba(0,0,0,.24)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attach-menu{position:fixed!important;z-index:10050!important;left:16px!important;right:auto!important;bottom:calc(86px + env(safe-area-inset-bottom) + var(--nva-keyboard-inset,0px))!important;width:min(330px,calc(100vw - 32px))!important;padding:12px!important;border:0!important;border-radius:32px!important;background:#2F2F2F!important;box-shadow:0 16px 42px rgba(0,0,0,.35)!important;display:flex!important;flex-direction:column!important;gap:4px!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-row{min-height:56px!important;height:56px!important;padding:0 10px!important;border:0!important;border-radius:18px!important;background:transparent!important;color:#f8fafc!important;display:flex!important;align-items:center!important;gap:12px!important;text-align:right!important;font-size:17px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-row .nva-attach-menu-icon{width:56px!important;height:56px!important;min-width:56px!important;flex:0 0 56px!important;border-radius:50%!important;background:#3A3F47!important;color:#fff!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-row .nva-attach-menu-copy{font-size:17px!important;color:#f8fafc!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-row .nva-attach-menu-copy small{display:none!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-usage{display:flex!important;flex-direction:column!important;gap:8px!important;margin:8px 8px 2px!important;padding-top:12px!important;border-top:1px solid #494949!important;color:#D1D5DB!important;font-size:13px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-usage button{align-self:flex-start!important;border:0!important;background:transparent!important;color:#8DBBFF!important;font-size:14px!important;padding:2px 0!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer.is-deep-thinking .as-plus{position:relative!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer.is-deep-thinking .as-plus::after{content:""!important;position:absolute!important;top:5px!important;right:5px!important;width:8px!important;height:8px!important;border-radius:50%!important;background:#5B9DF5!important;border:1px solid #2B2B2B!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer .as-deep-chip{position:absolute!important;right:8px!important;bottom:72px!important;z-index:10022!important;display:flex!important;align-items:center!important;gap:6px!important;padding:6px 12px!important;border-radius:999px!important;background:#29384D!important;color:#A9CEFF!important;font-size:13px!important;line-height:1.4!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-tray{position:absolute!important;left:0!important;right:0!important;bottom:72px!important;z-index:10021!important;display:flex!important;align-items:flex-start!important;gap:10px!important;max-width:100%!important;padding:0 2px 8px!important;overflow-x:auto!important;overflow-y:visible!important;scrollbar-width:none!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-tray::-webkit-scrollbar{display:none!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-item{position:relative!important;flex:0 0 auto!important;max-width:210px!important;display:flex!important;flex-direction:column!important;gap:5px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-thumb{position:relative!important;width:64px!important;height:64px!important;flex:0 0 64px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-open{display:block!important;width:64px!important;height:64px!important;padding:0!important;border:0!important;border-radius:14px!important;overflow:hidden!important;background:#2B2B2B!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-open img{width:64px!important;height:64px!important;object-fit:cover!important;display:block!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-remove{position:absolute!important;top:-7px!important;right:-7px!important;width:24px!important;height:24px!important;min-width:24px!important;border:1px solid #555!important;border-radius:50%!important;background:#171717!important;color:#fff!important;display:grid!important;place-items:center!important;padding:0!important;z-index:2!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-card,.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-card{width:200px!important;min-width:200px!important;height:64px!important;min-height:64px!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;gap:9px!important;padding:8px!important;border:0!important;border-radius:16px!important;background:#2B2B2B!important;color:#F9FAFB!important;text-align:start!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-open{display:flex!important;align-items:center!important;gap:9px!important;flex:1 1 auto!important;min-width:0!important;height:100%!important;padding:0!important;border:0!important;background:transparent!important;color:inherit!important;text-align:start!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-icon{width:40px!important;height:40px!important;min-width:40px!important;flex:0 0 40px!important;border-radius:11px!important;display:grid!important;place-items:center!important;background:#3A3F47!important;color:#D1D5DB!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-icon.as-file-pdf{background:#572D35!important;color:#FF9CA8!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-icon.as-file-image{background:#243D5B!important;color:#8DBBFF!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-icon.as-file-sheet{background:#234C3A!important;color:#8CE0AE!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-copy{min-width:0!important;flex:1 1 auto!important;display:flex!important;flex-direction:column!important;gap:3px!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-copy b{max-width:100%!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;font-size:12px!important;font-weight:600!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-file-copy small{font-size:10px!important;color:#9CA3AF!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-remove-inline{font-size:20px!important;color:#D1D5DB!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-status{display:flex!important;align-items:center!important;gap:5px!important;min-height:16px!important;color:#A7F3D0!important;font-size:10px!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-status small{font-size:10px!important;color:#D1D5DB!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-status button{border:0!important;background:transparent!important;color:#8DBBFF!important;font-size:10px!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-progress-indeterminate{width:13px!important;height:13px!important;border:2px solid #6B7280!important;border-top-color:#8DBBFF!important;border-radius:50%!important;animation:as-spin .8s linear infinite!important}
@keyframes as-spin{to{transform:rotate(360deg)}}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-progress-track{display:block!important;width:54px!important;height:4px!important;overflow:hidden!important;border-radius:999px!important;background:#4B5563!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-progress-track i{display:block!important;height:100%!important;border-radius:999px!important;background:#8DBBFF!important;transition:width .15s linear!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-remove-inline button{padding:0!important;border:0!important;background:transparent!important;color:#D1D5DB!important;font-size:19px!important;line-height:1!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer:has(.as-attachment-tray){height:140px!important;min-height:140px!important;max-height:140px!important;padding:0 12px 0!important;align-items:flex-end!important;background:transparent!important;border:0!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer:has(.as-attachment-tray)::before{content:""!important;position:absolute!important;left:0!important;right:0!important;bottom:0!important;height:64px!important;border-radius:999px!important;background:#2B2B2B!important;z-index:0!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer:has(.as-attachment-tray)>:not(.as-attachment-tray){position:relative!important;z-index:1!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer:has(.as-attachment-tray) .as-attachment-tray{bottom:72px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-composer:has(.as-attachment-tray) .as-deep-chip{bottom:144px!important}

.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-receipt-details{max-width:200px!important;color:#D1D5DB!important;font-size:11px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-receipt-details p{margin:4px 0!important;font-size:11px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-lightbox{position:fixed!important;inset:0!important;z-index:10120!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:24px!important;background:rgba(0,0,0,.94)!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-lightbox img{max-width:100%!important;max-height:88dvh!important;object-fit:contain!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-image-lightbox>button{position:absolute!important;top:calc(env(safe-area-inset-top) + 18px)!important;right:18px!important;width:42px!important;height:42px!important;border:0!important;border-radius:50%!important;background:#2B2B2B!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-backdrop{position:fixed!important;inset:0!important;z-index:10110!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;background:rgba(0,0,0,.45)!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-sheet{width:100%!important;max-width:560px!important;max-height:82dvh!important;padding:18px!important;border-radius:26px 26px 0 0!important;background:#202124!important;color:#fff!important;display:flex!important;flex-direction:column!important;gap:12px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-sheet header,.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-sheet footer{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-sheet textarea{width:100%!important;min-height:180px!important;max-height:55dvh!important;padding:12px!important;border:1px solid #444!important;border-radius:14px!important;background:#111!important;color:#fff!important;resize:vertical!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-text-editor-sheet button{padding:9px 14px!important;border:0!important;border-radius:999px!important;background:#3A3F47!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-attachments{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(76px,200px))!important;align-items:start!important;gap:7px!important;margin:0 0 8px!important;max-width:100%!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-image{width:76px!important;height:76px!important;object-fit:cover!important;border-radius:12px!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-file-card,.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-text-card{display:flex!important;align-items:center!important;gap:7px!important;padding:8px 10px!important;border-radius:12px!important;background:#2B2B2B!important;color:#E5E7EB!important;font-size:12px!important;max-width:210px!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-file-card span,.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-sent-text-card span{overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-attachment-tray+.nva-attachment-confirm{display:none!important}
 /* Checkpoint 1 reference surface: pure black first screen and compact 64px composer. */
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen{background:#000!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen .nva-mobile-topbar{background:#000!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen .nva-composer-section:not(:has(.as-attachment-tray)){min-height:64px!important;height:64px!important;padding:8px 10px!important;border-radius:34px!important;background:#2B2B2B!important;border:0!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-usage{display:flex!important;flex-direction:column!important;gap:6px!important;padding:10px 14px 4px!important;border-top:1px solid #303238!important;color:#AEB4BF!important;font-size:11px!important;line-height:1.7!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen .as-menu-usage span{display:block!important}
 .nv-finance.nv-assistant-active .nva-page.as-assistant-screen .nva-brand-footer{display:block!important;margin-top:12px!important;padding-top:9px!important;border-top:1px solid #34363b!important;color:#6B7280!important;font-size:11px!important;line-height:1.5!important}
`}


</style>
      {!activeId && !temporaryMode && (
        <>
          <header className="nva-heading nva-heading-redesign nva-mobile-topbar nva-mobile-topbar-empty as-header" dir={props.direction}>
            <button type="button" className="nva-new-chat-trigger nva-round-top-action as-round as-new-chat" onClick={() => { startNewChat(); setSuggestionIds(chooseAssistantSuggestions(latestPropsRef.current)); }} aria-label={en ? "New chat" : getAssistantSuggestionText(uiLanguage,"newChat")} title={en ? "New chat" : getAssistantSuggestionText(uiLanguage,"newChat")}><Pencil size={20}/></button>
            <button type="button" className="nva-pro-trigger as-pro" onClick={props.onUpgrade} aria-label={en ? "Get Pro" : "دریافت Pro"}><span>{en ? "Get Pro" : "دریافت Pro"}</span><span aria-hidden="true" className="as-sparkle">✦</span></button>
            <button type="button" className="nva-menu-trigger nva-round-top-action as-round as-menu" onClick={() => setDrawerOpen(true)} aria-label={getAssistantSuggestionText(uiLanguage,"menu")} title={getAssistantSuggestionText(uiLanguage,"menu")}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 8h14M5 16h14"/></svg></button>
          </header>
          <section className="nva-home-prompts nva-accounting-suggestions as-suggestions" aria-label={getAssistantSuggestionText(uiLanguage,"suggestions")}>
            {dynamicSuggestions.map(question => {
              const Icon = question.icon;
              return <button className="as-suggestion" key={question.title} type="button" onClick={() => question.onSelect ? question.onSelect() : void sendMessage(question.prompt)} disabled={sending}>
                <span className="nva-home-prompt-icon as-suggestion-icon"><Icon size={24}/></span>
                <span className="as-suggestion-label">{question.title}</span>
              </button>;
            })}
          </section>
        </>
      )}
      {imagePreview && <div className="as-image-lightbox" role="dialog" aria-modal="true" aria-label={getAssistantUiText(uiLanguage, "previewImage")} onClick={() => setImagePreview(null)}><button type="button" onClick={() => setImagePreview(null)} aria-label={getAssistantUiText(uiLanguage, "cancel")}><X size={22}/></button><img src={imagePreview.dataUrl} alt={imagePreview.name} onClick={event => event.stopPropagation()}/></div>}
      {textEditorAttachment && <div className="as-text-editor-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTextEditorAttachment(null); }}><section className="as-text-editor-sheet" role="dialog" aria-modal="true" aria-label={getAssistantUiText(uiLanguage, "editText")}><header><b>{getAssistantUiText(uiLanguage, "editText")}</b><button type="button" onClick={() => setTextEditorAttachment(null)} aria-label={getAssistantUiText(uiLanguage, "cancel")}><X size={18}/></button></header><textarea value={textEditorValue} onChange={event => setTextEditorValue(event.target.value)} rows={12} maxLength={18000}/><footer><button type="button" onClick={() => setTextEditorAttachment(null)}>{getAssistantUiText(uiLanguage, "cancel")}</button><button type="button" onClick={() => { setAttachments(current => current.map(item => item.id === textEditorAttachment.id ? { ...item, text: textEditorValue, size: new Blob([textEditorValue]).size } : item)); setAttachmentsConfirmed(false); setTextEditorAttachment(null); }}>{getAssistantUiText(uiLanguage, "save")}</button></footer></section></div>}
      {(activeId || temporaryMode) && (
        <>
          <header className="nva-heading nva-heading-redesign nva-mobile-topbar" dir={props.direction}>
            <button type="button" className="nva-menu-trigger nva-round-top-action" onClick={() => setDrawerOpen(true)} aria-label={getAssistantSuggestionText(uiLanguage,"menu")} title={getAssistantSuggestionText(uiLanguage,"menu")}><Menu size={21}/></button>
            <span className="nva-header-spacer" aria-hidden="true"/>
            <button type="button" className="nva-temporary-trigger nva-round-top-action" onClick={toggleTemporaryChat} aria-label="چت موقت" title="چت موقت"><MessageCircleDashed size={19}/></button>
            <button type="button" className="nva-new-chat-trigger nva-round-top-action" onClick={startNewChat} aria-label={en ? "New chat" : "گفتگوی جدید"} title={en ? "New chat" : "گفتگوی جدید"}><Pencil size={20}/></button>
          </header>
           <section className="nva-chat-panel" aria-label={temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Conversation" : "گفتگو")}>
             {temporaryMode && <div className="nva-temporary-banner"><MessageCircleDashed size={28}/><b>{en ? "Temporary chat" : "چت موقت"}</b><span>{en ? "This conversation is not saved to history." : "این گفتگو در تاریخچه ذخیره نمی‌شود"}</span><button type="button" onClick={() => setTemporarySettingsOpen(true)}>{temporaryPersonalized ? (en ? "Personalized ▾" : "شخصی‌سازی‌شده ▾") : (en ? "Not personalized ▾" : "بدون شخصی‌سازی ▾")}</button></div>}
             <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
              {visibleMessages.length === 0 && <p className="nva-chat-empty">{temporaryMode ? (en ? "Start a temporary conversation." : "گفتگوی موقت را شروع کن.") : copy.noMessages}</p>}
              {visibleMessages.map((message, messageIndex) => (
                <article key={message.id} dir={assistantTextDirection(message.content, message.answerLanguage || detectedLanguage)} lang={message.answerLanguage || detectAssistantLanguage(message.content, detectedLanguage)} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <><span className="nva-message-mark" aria-hidden="true"><Sparkles size={16}/></span><div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>{message.deep && <span className="nva-deep-result-badge">{message.answerLanguage === "fa" ? "تحلیل عمیق" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "شیکاریی قووڵ" : message.answerLanguage === "ar" ? "تحليل عميق" : message.answerLanguage === "tr" ? "Derin analiz" : "Deep analysis"}</span>}
                        <div className="nva-message-content" dir={assistantTextDirection(message.content, message.answerLanguage || detectedLanguage)}>{message.content}</div>{message.content && (message.finance || isFinanceAssistantReply("", message.content)) && <small className="nva-source-basis" style={{ display: "block", marginTop: 7, fontSize: 11, color: "#6B7280" }}>{message.sourceBasis ? (message.answerLanguage === "fa" ? "منبع محاسبه: " + formatAssistantDate(message.sourceBasis.from, assistantLocale, assistantCalendar) + " تا " + formatAssistantDate(message.sourceBasis.to, assistantLocale, assistantCalendar) + " · " + message.sourceBasis.transactions.toLocaleString(assistantLocale) + " تراکنش" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "سەرچاوەی ژمێردن: " + formatAssistantDate(message.sourceBasis.from, assistantLocale, assistantCalendar) + " تا " + formatAssistantDate(message.sourceBasis.to, assistantLocale, assistantCalendar) + " · " + message.sourceBasis.transactions.toLocaleString(assistantLocale) + " مامەڵە" : message.answerLanguage === "ar" ? "مصدر الحساب: " + formatAssistantDate(message.sourceBasis.from, assistantLocale, assistantCalendar) + " إلى " + formatAssistantDate(message.sourceBasis.to, assistantLocale, assistantCalendar) + " · " + message.sourceBasis.transactions.toLocaleString(assistantLocale) + " معاملة" : message.answerLanguage === "tr" ? "Hesaplama kaynağı: " + formatAssistantDate(message.sourceBasis.from, assistantLocale, assistantCalendar) + " – " + formatAssistantDate(message.sourceBasis.to, assistantLocale, assistantCalendar) + " · " + message.sourceBasis.transactions.toLocaleString(assistantLocale) + " işlem" : "Source: " + formatAssistantDate(message.sourceBasis.from, assistantLocale, assistantCalendar) + " to " + formatAssistantDate(message.sourceBasis.to, assistantLocale, assistantCalendar) + " · " + message.sourceBasis.transactions.toLocaleString(assistantLocale) + " transactions") : (message.answerLanguage === "fa" ? "داده حساب به مدل ارسال نشده است؛ فقط متن همین پیام یا سند بررسی شده است." : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "هیچ زانیارییەکی هەژمار هاوبەش نەکراوە؛ تەنها ئەم پەیامە یان بەڵگەنامەیە پشکنراوە." : message.answerLanguage === "ar" ? "لم تتم مشاركة بيانات الحساب؛ تمت مراجعة الرسالة أو المستند فقط." : message.answerLanguage === "tr" ? "Hesap verisi paylaşılmadı; yalnızca bu mesaj veya belge incelendi." : "No account data was shared; only this message or document was reviewed.")}</small>}
                        {message.chartData?.length && message.content && <div className="nva-trend-chart" aria-label={message.answerLanguage === "fa" ? "نمودار روند مالی" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "هێڵکاریی ڕەوتی دارایی" : message.answerLanguage === "ar" ? "مخطط الاتجاه المالي" : message.answerLanguage === "tr" ? "Finansal eğilim grafiği" : "Financial trend chart"} style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "rgba(128,128,128,.08)" }}>
                          <strong style={{ display: "block", marginBottom: 10, fontSize: 12 }}>{message.chartKind === "daily" ? (message.answerLanguage === "fa" ? "روند روزانه ثبت‌شده" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "ڕەوتی ڕۆژانەی تۆمارکراو" : message.answerLanguage === "ar" ? "الاتجاه اليومي المسجل" : message.answerLanguage === "tr" ? "Kaydedilen günlük eğilim" : "Recorded daily trend") : message.chartKind === "weekly" ? (message.answerLanguage === "fa" ? "روند هفتگی ثبت‌شده" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "ڕەوتی هەفتانەی تۆمارکراو" : message.answerLanguage === "ar" ? "الاتجاه الأسبوعي المسجل" : message.answerLanguage === "tr" ? "Kaydedilen haftalık eğilim" : "Recorded weekly trend") : (message.answerLanguage === "fa" ? "روند ماهانه ثبت‌شده" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "ڕەوتی مانگانەی تۆمارکراو" : message.answerLanguage === "ar" ? "الاتجاه الشهري المسجل" : message.answerLanguage === "tr" ? "Kaydedilen aylık eğilim" : "Recorded monthly trend")}</strong>
                          {message.chartData.slice(-6).map(row => { const maximum = Math.max(1, ...message.chartData!.map(item => Math.max(item.income, item.expense))); return <div key={row.month} style={{ display: "grid", gridTemplateColumns: "56px 1fr auto", gap: 8, alignItems: "center", marginTop: 8 }}>
                            <small style={{ fontSize: 10, opacity: .75 }}>{formatTrendLabel(row.month, message.chartKind || "monthly")}</small>
                            <div style={{ display: "grid", gap: 3 }}><span style={{ display: "block", height: 6, borderRadius: 4, width: String(Math.max(2, row.income / maximum * 100)) + "%", background: "#16A34A" }}/><span style={{ display: "block", height: 6, borderRadius: 4, width: String(Math.max(2, row.expense / maximum * 100)) + "%", background: "#D97706" }}/></div>
                            <small dir="ltr" style={{ fontSize: 10, whiteSpace: "nowrap" }}>{formatAssistantAmount(row.net, props.currency, assistantLocale)}</small>
                          </div>; })}
                          <div style={{ display: "flex", gap: 12, marginTop: 10, fontSize: 10, opacity: .75 }}><span>● {message.answerLanguage === "fa" ? "درآمد" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "داهات" : message.answerLanguage === "ar" ? "الدخل" : message.answerLanguage === "tr" ? "Gelir" : "Income"}</span><span>● {message.answerLanguage === "fa" ? "هزینه" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "خەرجی" : message.answerLanguage === "ar" ? "المصروفات" : message.answerLanguage === "tr" ? "Gider" : "Expense"}</span></div>
                        </div>}
                        {message.deep && message.content && <div className="nva-deep-followups" role="group" aria-label={message.answerLanguage === "fa" ? "پیشنهادهای ادامه تحلیل" : message.answerLanguage === "ku" || message.answerLanguage === "ckb" ? "پێشنیاری بەردەوامی شیکاری" : message.answerLanguage === "ar" ? "اقتراحات للمتابعة" : message.answerLanguage === "tr" ? "Devam önerileri" : "Suggested follow-ups"}>{deepFollowupPrompts(message.answerLanguage || detectedLanguage).map((prompt, index) => <button type="button" key={index} onClick={() => { setDraft(prompt); textareaRef.current?.focus(); }}>{prompt}</button>)}</div>}
                        {message.draft && <div className="nva-expense-draft"><div><b>{en ? "Expense draft" : "پیش‌نویس هزینه"}</b><strong>{formatAssistantAmount(message.draft.amount, props.currency, assistantLocale)}</strong></div><p>{message.draft.title} · {message.draft.category} · {formatAssistantDate(message.draft.date, assistantLocale, assistantCalendar)}</p>{message.draft.account && <small>{en ? "Account: " : "حساب: "}{message.draft.account}</small>}<div className="nva-expense-draft-actions"><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Edit" : "ویرایش"}</button><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Confirm in entry form" : "تأیید در فرم ثبت"}</button><button type="button" onClick={() => { if (temporaryMode) setTemporaryMessages(current => current.map(item => item.id === message.id ? { ...item, draft: undefined } : item)); else setConversations(current => current.map(item => ({ ...item, messages: item.messages.map(entry => entry.id === message.id ? { ...entry, draft: undefined } : entry) }))); }}>{en ? "Cancel" : "لغو"}</button></div><small>{en ? "Nothing has been saved yet. Confirm in the transaction form to save." : "هنوز هیچ چیزی ثبت نشده است؛ برای ثبت نهایی در فرم تراکنش تأیید کن."}</small></div>}
                        {message.content && (message.finance || isFinanceAssistantReply("", message.content)) && <div className="nva-brand-footer" style={{ borderTop: "1px solid rgba(107,114,128,.28)", marginTop: 12, paddingTop: 8, fontSize: 11, color: "#6B7280" }}>{assistantBrandFooter(message.answerLanguage || detectedLanguage)}</div>}
                       </div>
                    </> ) : <div className="nva-message-content">{sentAttachmentPreviews[message.id]?.length ? <div className="as-sent-attachments">{sentAttachmentPreviews[message.id].map(item => item.mime.startsWith("image/") ? <img key={item.id} className="as-sent-image" src={item.dataUrl} alt={item.name}/> : item.text && item.text.length > 800 ? <div key={item.id} className="as-sent-text-card"><FileText size={16}/><span>{item.name} · {getAssistantUiText(uiLanguage, "text")}</span></div> : <div key={item.id} className="as-sent-file-card"><FileText size={16}/><span>{item.name}</span></div>)}</div> : null}{message.content}</div>}
                    {message.role === "assistant" && <div className="nva-message-actions" role="group" aria-label="عملیات پاسخ">
                       <button type="button" data-assistant-action="copy" data-message-id={message.id} aria-label="کپی پاسخ" title="کپی">{lastCopied === message.id ? <Check size={18}/> : <Copy size={18}/>}</button>
                       <button type="button" data-assistant-action="like" data-message-id={message.id} className={messageFeedback[message.id] === "like" ? "is-selected" : ""} aria-label="پسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "like"} title="پسندیدن"><ThumbsUp size={18}/></button>
                       <button type="button" data-assistant-action="dislike" data-message-id={message.id} className={messageFeedback[message.id] === "dislike" ? "is-selected" : ""} aria-label="نپسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "dislike"} title="نپسندیدن"><ThumbsDown size={18}/></button>
                       <button type="button" data-assistant-action="share" data-message-id={message.id} aria-label="اشتراک‌گذاری پاسخ" title="اشتراک‌گذاری"><Share2 size={18}/></button>
                       
                     </div>}
                  </div>
                </article>
              ))}

              {typingVisible && <div className="nva-typing-indicator" role="status" aria-label="در حال نوشتن"><span className="nva-typing-logo"><Sparkles size={17}/></span><span className="nva-typing-dots"><i/><i/><i/></span></div>}
              {deepThinking && deepStage && <div className="nva-deep-stage" role="status">{deepStage}</div>}
              <div className="nva-scroll-anchor"/>
            </div>
          </section>
          {error && <div className="nva-error" role="status"><span>{error}</span></div>}
         </>
      )}

      {temporaryIntroOpen && <div className="nva-temporary-settings-backdrop" role="presentation"><section className="nva-temporary-settings nva-temporary-intro" role="dialog" aria-modal="true"><button type="button" onClick={() => setTemporaryIntroOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><MessageCircleDashed size={30}/></span><h2>{en ? "Temporary chat" : "چت موقت"}</h2><p>{en ? "This chat will not appear in history and will be cleared when you leave." : "این گفتگو در تاریخچه ذخیره نمی‌شود و با خروج از آن پاک خواهد شد."}</p><button type="button" className="nva-temporary-done" onClick={() => setTemporaryIntroOpen(false)}>{en ? "Continue" : "ادامه"}</button></section></div>}
      {proSheetOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setProSheetOpen(false); }}><section className="nva-temporary-settings nva-pro-sheet" role="dialog" aria-modal="true"><button type="button" onClick={() => setProSheetOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><Sparkles size={30}/></span><h2>هما Pro</h2><p>{en ? "Advanced financial insights and more detailed assistant responses." : "بینش‌های پیشرفته مالی و پاسخ‌های دقیق‌تر دستیار."}</p><button type="button" className="nva-temporary-done" onClick={() => { setProSheetOpen(false); window.alert(en ? "Pro notifications are not available yet." : "سامانه ثبت درخواست اطلاع‌رسانی هنوز فعال نشده است."); }}>{en ? "Notify me" : "اطلاع بده"}</button><small>{en ? "Payments are not available yet." : "پرداخت هنوز فعال نیست."}</small></section></div>}
      {temporarySettingsOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTemporarySettingsOpen(false); }}><section className="nva-temporary-settings" role="dialog" aria-modal="true" aria-label={en ? "Temporary chat settings" : "تنظیمات چت موقت"}><div className="nva-temporary-settings-handle"/><h2>{en ? "Temporary chat settings" : "تنظیمات چت موقت"}</h2><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={temporaryPersonalized} onChange={() => { setTemporaryPersonalized(true); setTemporaryMessages([]); }}/><span><b>{en ? "Personalized" : "شخصی‌سازی‌شده"}</b><small>{en ? "The Homa AI Assistant can use your financial information, preferences and memory." : "دستیار هما می‌تواند از اطلاعات مالی شما، ترجیحات و حافظه استفاده کند."}</small></span></label><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={!temporaryPersonalized} onChange={() => { setTemporaryPersonalized(false); setTemporaryMessages([]); }}/><span><b>{en ? "Without personalization" : "بدون شخصی‌سازی"}</b><small>{en ? "The Homa AI Assistant does not use your memory or account information and gives general answers only." : "دستیار هما حافظه و اطلاعات حساب شما را نادیده می‌گیرد و فقط پاسخ عمومی می‌دهد."}</small></span></label><button type="button" className="nva-temporary-done" onClick={() => setTemporarySettingsOpen(false)}>{en ? "Done" : "انجام شد"}</button></section></div>}
      {attachMenuOpen && <>
        <div className="nva-attach-menu-backdrop as-menu-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAttachMenuOpen(false); }}/>
        <div className="nva-attach-menu as-attach-menu" role="dialog" aria-modal="true" aria-label={en ? "Add to message" : "افزودن به پیام"} dir="rtl">
          <button type="button" className="nva-attach-menu-row as-menu-row" onClick={() => { setAttachMenuOpen(false); cameraInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Camera size={22}/></span><span className="nva-attach-menu-copy">{en ? "Camera" : "دوربین"}</span></button>
          <button type="button" className="nva-attach-menu-row as-menu-row" onClick={() => { setAttachMenuOpen(false); photoInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><ImageIcon size={22}/></span><span className="nva-attach-menu-copy">{en ? "Photos" : "عکس‌ها"}</span></button>
          <button type="button" className="nva-attach-menu-row as-menu-row" onClick={() => { setAttachMenuOpen(false); fileInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Paperclip size={22}/></span><span className="nva-attach-menu-copy">{en ? "Files" : "فایل‌ها"}</span></button>
          <button type="button" className={"nva-attach-menu-row nva-deep-toggle as-menu-row" + (deepThinking ? " is-active" : "")} onClick={() => setDeepThinking(value => !value)} aria-pressed={deepThinking}>
            <span className="nva-attach-menu-icon"><Gauge size={22}/></span>
            <span className="nva-attach-menu-copy"><b>{en ? "Deep analysis" : "تحلیل عمیق"}</b><small>{en ? "A deeper review with evidence, risks and assumptions" : "بررسی عمیق‌تر همراه با شواهد، ریسک‌ها و فرض‌ها"}</small></span>
            <span className="nva-deep-switch" aria-hidden="true"><i/></span>
          </button>
          <div className="as-menu-usage" aria-live="polite">
             <span>{en ? (imageQuotaUsed === null ? "Image limit: 5 per day · checked by server" : `Image analysis: ${imageQuotaUsed}/5 used`) : (imageQuotaUsed === null ? "سهمیه تصویر: روزانه ۵ عدد؛ کنترل با سرور" : `تحلیل تصویر: ${new Intl.NumberFormat("fa-IR").format(imageQuotaUsed)} از ۵`) }</span>
             <span>{en ? (deepQuotaUsed === null ? "Deep analysis: 2 per day · checked by server" : `Deep analysis: ${deepQuotaUsed}/2 used`) : (deepQuotaUsed === null ? "تحلیل عمیق: روزانه ۲ بار؛ کنترل با سرور" : `تحلیل عمیق: ${new Intl.NumberFormat("fa-IR").format(deepQuotaUsed)} از ۲`) }</span>
           </div>
        </div>
      </>}
      {composer}
      {drawerOpen && <div className="nva-drawer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
        <aside className="nva-drawer nva-drawer-v2" role="dialog" aria-modal="true" aria-label={en ? "Homa AI Assistant menu" : "منوی دستیار هما"}>
          <div className="nva-drawer-head"><strong>دستیار هما</strong><div><button type="button" className="nva-round-action" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); setHistorySearch(""); }} aria-label={en ? "Search conversations" : "جست‌وجو در گفتگوها"}><Search size={18}/></button><button type="button" className="nva-round-action" onClick={() => setDrawerOpen(false)} aria-label={en ? "Close menu" : "بستن منو"}><X size={19}/></button></div></div>
          <button type="button" className="nva-drawer-return" onClick={returnToApp}><Home size={16}/><span>{en ? "Back to app" : "بازگشت به برنامه"}</span></button>
          <div className="nva-drawer-links">
            <button type="button" onClick={() => { setDrawerOpen(false); setSettingsOpen(true); }}><SlidersHorizontal size={18}/><span>{en ? "Customize" : "سفارشی‌سازی"}</span></button>
            <button type="button" onClick={() => { setProjectFilter(null); setDrawerOpen(false); }}><Folder size={18}/><span>{en ? "Projects" : "پروژه‌ها"}</span></button>
            <button type="button" onClick={() => window.alert(en ? "Remote control is coming soon." : "قابلیت کنترل از راه دور به‌زودی در دسترس خواهد بود.")}><Radio size={18}/><span>{en ? "Remote control" : "کنترل از راه دور"}</span><small>{en ? "Coming soon" : "به‌زودی"}</small></button>
          </div>
          <div className="nva-drawer-section-title"><Folder size={15}/>{en ? "Projects" : "پروژه‌ها"}<button type="button" onClick={createProject} aria-label={en ? "Create project" : "ساخت پروژه"}><Plus size={16}/></button></div>
          {projects.map(project => <div className="nva-project-row-wrap" key={project.id}><button type="button" className={projectFilter === project.id ? "nva-project-row active" : "nva-project-row"} onClick={() => { setProjectFilter(project.id); setDrawerOpen(false); }}><Folder size={14}/>{project.name}<small>{conversations.filter(item => item.projectId === project.id).length}</small></button><button type="button" className="nva-project-edit" onClick={() => renameProject(project.id)} aria-label={en ? "Rename project" : "تغییر نام پروژه"}><Pencil size={13}/></button><button type="button" className="nva-project-delete" onClick={() => deleteProject(project.id)} aria-label={en ? "Delete project" : "حذف پروژه"}><Trash2 size={13}/></button></div>)}
          <div className="nva-drawer-divider"/>
          <div className="nva-drawer-section-title"><History size={15}/>{en ? "Recent conversations" : "گفتگوهای اخیر"}</div>
          <div className="nva-drawer-chat-list">
            {conversations.filter(item => !projectFilter || item.projectId === projectFilter).slice().sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,5).map(item => <div className="nva-drawer-chat-row" key={item.id}>
              <button type="button" className="nva-drawer-chat" onClick={() => { selectConversation(item.id); setDrawerOpen(false); }}>{item.title}</button>
              <button type="button" className="nva-project-edit" aria-label="تغییر نام گفتگو" onClick={() => { setRenameId(item.id); setRenameValue(item.title); setDrawerOpen(false); setHistoryOpen(true); }}><Pencil size={14}/></button>
              <button type="button" className="nva-project-delete" aria-label="حذف گفتگو" onClick={() => deleteConversation(item.id)}><Trash2 size={14}/></button>
            </div>)}
            {!conversations.length && <p className="nva-drawer-empty">{copy.noHistory}</p>}
          </div>
          <button type="button" className="nva-drawer-all" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); }}>{en ? "View all" : "مشاهده همه"}<ArrowLeft size={15}/></button>
          <div className="nva-drawer-footer">
            <button type="button" className="nva-drawer-compose" onClick={() => { startNewChat(); setDrawerOpen(false); }}><Pencil size={17}/>{en ? "Chat" : "چت"}</button>
            <button type="button" className="nva-drawer-settings" onClick={() => { setDrawerOpen(false); setSettingsOpen(true); }} aria-label={en ? "Settings" : "تنظیمات"}><Settings size={19}/></button>
          </div>
        </aside>
      </div>}
      {settingsOpen && <div className="nva-settings-backdrop nva-settings-fullscreen" role="presentation">
        <section className="nva-settings-sheet nva-settings-v2" role="dialog" aria-modal="true" aria-label={en ? "Assistant settings" : "تنظیمات دستیار"}>
          <div className="nva-settings-head"><button type="button" className="nva-round-action" onClick={() => setSettingsOpen(false)} aria-label={en ? "Back" : "بازگشت"}><ArrowRight size={18}/></button><h2>{en ? "Settings" : "تنظیمات"}</h2><button type="button" className="nva-round-action" onClick={() => window.alert(en ? "These settings apply only to the Homa AI Assistant." : "این تنظیمات فقط مربوط به دستیار هما AI است.")} aria-label={en ? "Help" : "راهنما"}>?</button></div>
          <div className="nva-settings-scroll">
            <section className="nva-settings-account-card">
              <div className="nva-settings-account-title"><span className="nva-settings-account-icon"><Settings size={20}/></span><div><b>{en ? "Account" : "حساب کاربری"}</b><small>{props.accountName || (en ? "Signed-in account" : "کاربر واردشده")}</small></div></div>
              <button type="button" onClick={() => { setSettingsOpen(false); props.onOpenSettings(); }}>{en ? "Change account" : "تغییر حساب کاربری"}<ArrowLeft size={15}/></button>
              <button type="button" className="nva-settings-upgrade" onClick={props.onUpgrade}>{en ? "Upgrade to Pro ✦" : "ارتقا به Pro ✦"}<ArrowLeft size={15}/></button>
            </section>
            <section className="nva-settings-group nva-settings-personalization">
              <h3>{en ? "Customize Homa AI Assistant" : "سفارشی‌سازی دستیار هما"}</h3><p>{en ? "Personality, memory and more" : "شخصیت، حافظه و موارد دیگر"}</p>
              <label>{en ? "Personality" : "شخصیت"}<select value={assistantPersona} onChange={event => setAssistantPersona(event.target.value)}><option value="professional">{en ? "Professional" : "حرفه‌ای"}</option><option value="friendly">{en ? "Friendly" : "دوستانه"}</option></select></label>
              <label>{en ? "Response detail" : "میزان جزئیات پاسخ"}<select value={assistantStyle} onChange={event => setAssistantStyle(event.target.value as "balanced" | "concise" | "detailed")}><option value="balanced">{en ? "Balanced" : "متعادل"}</option><option value="concise">{en ? "Concise" : "خلاصه"}</option><option value="detailed">{en ? "Detailed" : "با جزئیات"}</option></select></label>
              <label>{en ? "Memory for this account" : "حافظه برای این حساب"}<textarea value={assistantMemory} maxLength={1200} rows={3} onChange={event => setAssistantMemory(event.target.value)} placeholder={en ? "Add details Homa should remember for this account" : "نکاتی را بنویس که دستیار هما برای این حساب در نظر بگیرد"} /></label>
            </section>
            <section className="nva-settings-group nva-settings-list">
              <h3>{en ? "General" : "عمومی"}</h3>
              <label className="nva-setting-theme"><span><b>{en ? "Share anonymized finance context with AI" : "اجازه استفاده از داده مالی ناشناس برای پاسخ هوشمند"}</b><small>{en ? "Off by default. Only the minimum account and transaction details needed for a financial answer will be sent." : "به‌صورت پیش‌فرض خاموش است. فقط داده حداقلی و ناشناس لازم برای پاسخ مالی ارسال می‌شود."}</small></span><input type="checkbox" checked={financialDataConsent} onChange={event => { const enabled=event.target.checked; setFinancialDataConsent(enabled); try { localStorage.setItem("homa-financial-ai-consent:" + props.accountId, enabled ? "1" : "0"); } catch {} }} /></label>
               <label className="nva-setting-theme"><span><b>{en ? "Theme" : "تم دستیار"}</b><small>{en ? "Applies only to the Homa AI Assistant" : "فقط روی دستیار هما AI اعمال می‌شود"}</small></span><select value={assistantTheme} onChange={event => setAssistantTheme(event.target.value as "dark" | "light" | "system")}><option value="dark">{en ? "Dark (default)" : "تیره (پیش‌فرض)"}</option><option value="light">{en ? "Light" : "روشن"}</option><option value="system">{en ? "Automatic (system)" : "خودکار (مطابق سیستم)"}</option></select></label>
              {[
                [en ? "Usage and limits" : "میزان استفاده و محدودیت‌ها", usageCount === null ? (en ? "Usage data unavailable" : "داده استفاده در دسترس نیست") : String(usageCount)],
                [en ? "Notifications" : "اعلان‌ها", en ? "Managed by app settings" : "مدیریت از تنظیمات برنامه"],
                [en ? "Safety" : "ایمنی", en ? "Assistant safety information" : "اطلاعات ایمنی دستیار"],
                [en ? "Security and sign-in" : "امنیت و ورود", en ? "Open existing account settings" : "رفتن به تنظیمات موجود حساب"],
                [en ? "Storage" : "فضای ذخیره‌سازی", new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(JSON.stringify(conversations).length / 1024) + " KB"],
                [en ? "Privacy center" : "مرکز حریم خصوصی", en ? "Local assistant data" : "داده‌های محلی دستیار"],
                [en ? "History and data" : "تاریخچه و داده‌ها", en ? "Export or delete assistant history" : "خروجی یا حذف تاریخچه دستیار"]
              ].filter(([label, detail]) => !settingsSearch.trim() || (label + " " + detail).toLowerCase().includes(settingsSearch.toLowerCase())).map(([label, detail]) => <div className="nva-settings-row" key={label}><div><b>{label}</b><small>{detail}</small></div>
                {label === (en ? "Storage" : "فضای ذخیره‌سازی") ? <button type="button" className="is-danger" onClick={() => { if (window.confirm(en ? "Clear local assistant history for this account?" : "تاریخچه محلی دستیار این حساب پاک شود؟")) { setConversations([]); setActiveId(null); localStorage.removeItem(storageKey); } }}>{en ? "Clear" : "پاک‌کردن"}</button>
                : label === (en ? "History and data" : "تاریخچه و داده‌ها") ? <span className="nva-settings-inline-actions"><button type="button" onClick={exportHistory}>{en ? "Export" : "خروجی"}</button><button type="button" className="is-danger" onClick={clearHistory}>{en ? "Delete" : "حذف"}</button></span>
                : label === (en ? "Security and sign-in" : "امنیت و ورود") || label === (en ? "Notifications" : "اعلان‌ها") ? <button type="button" onClick={() => { setSettingsOpen(false); props.onOpenSettings(); }}>{en ? "Open" : "بازکردن"}</button> : null}
              </div>)}
            </section>
          </div>
          <div className="nva-settings-search"><Search size={17}/><input value={settingsSearch} onChange={event => setSettingsSearch(event.target.value)} placeholder={en ? "Search settings" : "جستجوی تنظیمات"}/></div>
        </section>
      </div>}
      {historyOpen && (
        <div className="nva-history-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setHistoryOpen(false); }}>
          <section className="nva-history-sheet" role="dialog" aria-modal="true" aria-label={copy.history}>
            <div className="nva-history-head"><h2>{copy.history}</h2><button type="button" onClick={() => setHistoryOpen(false)} aria-label={en ? "Close" : "بستن"}><X size={19}/></button></div>
            <button type="button" className="nva-new-chat-sheet" onClick={startNewChat}><Plus size={16}/>{copy.newChat}</button>
            <div className="nva-history-search"><Search size={16}/><input value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder={copy.search}/></div>
            <div className="nva-history-list">
              {grouped.map(([group, items]) => items.length > 0 && <section key={group} className="nva-history-group">
                <h3>{group === "today" ? (en ? "Today" : "امروز") : group === "yesterday" ? (en ? "Yesterday" : "دیروز") : group === "week" ? (en ? "This week" : "این هفته") : (en ? "Older" : "قدیمی‌تر")}</h3>
                {items.map(item => <article className="nva-history-item" key={item.id}>
                  {renameId === item.id ? <form onSubmit={event => { event.preventDefault(); renameConversation(item.id); }}><input autoFocus value={renameValue} onChange={event => setRenameValue(event.target.value)}/><button type="submit">{copy.save}</button><button type="button" onClick={() => setRenameId(null)}>{copy.cancel}</button></form> : <>
                    <button type="button" className="nva-history-select" onClick={() => selectConversation(item.id)}><b>{item.title}</b><small>{item.messages.length} {en ? "messages" : "پیام"}</small></button>
                    <button type="button" className="nva-icon-action" aria-label={copy.rename} onClick={() => { setRenameId(item.id); setRenameValue(item.title); }}><Pencil size={15}/></button>
                    <select className="nva-project-select" aria-label={en ? "Move to project" : "انتقال به پروژه"} value={item.projectId || ""} onChange={event => assignProject(item.id, event.target.value || null)}><option value="">{en ? "No project" : "بدون پروژه"}</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
                    <button type="button" className="nva-icon-action is-danger" aria-label={copy.delete} onClick={() => deleteConversation(item.id)}><Trash2 size={15}/></button>
                  </>}
                </article>)}
              </section>)}
              {!filteredHistory.length && <div className="nva-empty-history">{copy.noHistory}</div>}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
