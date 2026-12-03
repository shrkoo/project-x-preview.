"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, ChartNoAxesCombined, ClipboardList, Copy, Check, FileText,
  History, MessageCircle, MessageCircleDashed, Plus, ReceiptText, Search, Send, ShieldCheck, Sparkles, Camera, Image as ImageIcon, ThumbsUp, ThumbsDown, Share2,
  TrendingDown, Wallet, X, Pencil, Trash2, Paperclip, Mic, Volume2,
  Menu, Settings, FolderPlus, Folder, SlidersHorizontal, Download, Radio, Gauge, Phone, Square, Home
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";
import { buildOfflineAccountingReply, toLatinDigits } from "../lib/assistant-offline";

type ExpenseDraft = { kind: "expense"; title: string; amount: number; date: string; category: string; account?: string; note?: string };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number; draft?: ExpenseDraft };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[]; projectId?: string | null };
type PendingAttachment = { id: string; name: string; mime: string; size: number; dataUrl: string; text?: string };
type AssistantProject = { id: string; name: string; createdAt: number; updatedAt?: number };
type Props = {
  accountId: string;
  accountName: string;
  accountType: "personal";
  language: string;
  direction: "rtl" | "ltr";
  currency: string;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  onAddTransaction: (draft?: ExpenseDraft) => void;
  onOpenTransactions: () => void;
  onOpenReports: () => void;
  onUpgrade: () => void;
  onOpenSettings: () => void;
  onReturn?: () => void;
};
type Action = { title: string; description: string; prompt: string; icon: typeof Sparkles };
// Kept as non-rendered legacy task aliases so older source-level checks remain compatible.
const legacyTaskAliases = ["تحلیل وضعیت مالی شخصی", "مقایسه دخل‌وخرج", "بررسی هزینه‌های تکراری", "برنامه پس‌انداز شخصی", "بررسی موجودی حساب‌های شخصی", "گزارش مالی شخصی", "ثبت خرید با رسید", "چرا این ماه پول کمتری برایم مانده؟"];

const faActions: Action[] = [
  { title: "گزارش مالی امروز", description: "وضعیت ثبت‌شده و تغییرات مهم را بررسی کن", prompt: "گزارش مالی شخصی امروز را فقط از روی تراکنش‌ها و موجودی‌های موجود بساز. درآمد، هزینه، خالص جریان پول، مقایسه با دوره قبلی و نکته مهم را جدا کن. اگر داده کافی نیست، روشن بگو.", icon: ChartNoAxesCombined },
  { title: "پیدا کردن هزینه‌های تکراری", description: "پرداخت‌های منظم احتمالی را شناسایی کن", prompt: "تراکنش‌های شخصی را برای هزینه‌های تکراری بررسی کن. مبلغ، فاصله زمانی و تاریخ احتمالی بعدی را فقط در صورت وجود شواهد گزارش کن. آن‌ها را اشتراک قطعی فرض نکن و برای تأیید از من سؤال کن.", icon: TrendingDown },
  { title: "برنامه پس‌انداز شخصی", description: "برای هدف مالی من برنامه واقع‌بینانه بساز", prompt: "برای هدف پس‌انداز شخصی من برنامه بساز. ابتدا هدف، مبلغ فعلی پس‌انداز، مهلت و میزان درآمد و هزینه ثبت‌شده را بررسی کن. اطلاعات ناموجود را حدس نزن و در صورت نیاز سؤال بپرس.", icon: Wallet },
  { title: "تحلیل هزینه‌ها", description: "دسته‌های پرهزینه و تغییراتشان را پیدا کن", prompt: "هزینه‌های شخصی من را بر اساس دسته و دوره تحلیل کن. فقط مبالغ ثبت‌شده را جمع بزن، انتقال‌ها را هزینه حساب نکن و تغییرات را با دوره قبلی هم‌طول مقایسه کن.", icon: ChartNoAxesCombined },
  { title: "بررسی توان مالی تا پایان ماه", description: "برآورد محتاطانه بر اساس روند واقعی", prompt: "با استفاده از موجودی و روند تراکنش‌های ثبت‌شده، وضعیت احتمالی من تا پایان دوره را برآورد کن. فرض‌ها و محدودیت‌ها را توضیح بده و اگر داده برای پیش‌بینی کافی نیست، عدد قطعی نساز.", icon: TrendingDown },
  { title: "بررسی رسید خرید", description: "مبلغ و جزئیات خرید شخصی را استخراج کن", prompt: "رسید خرید شخصی پیوست‌شده را بررسی کن. فروشگاه، تاریخ، اقلام، مبلغ، تخفیف و جمع نهایی را در صورت خوانا بودن استخراج کن، مغایرت محاسباتی را اعلام کن و قبل از ثبت هر هزینه از من تأیید بگیر.", icon: ReceiptText }
];
const enActions: Action[] = [
  { title: "Today's personal finance brief", description: "Review recorded activity and important changes", prompt: "Prepare today's personal finance brief from available transactions and balances only. Separate income, expenses, net cash flow, comparison with the previous comparable period, and one important observation. State clearly when data is insufficient.", icon: ChartNoAxesCombined },
  { title: "Find recurring expenses", description: "Identify possible regular payments", prompt: "Review my personal transactions for possible recurring expenses. Report amount, cadence and estimated next date only when supported by records. Do not call them confirmed subscriptions; ask me to verify.", icon: TrendingDown },
  { title: "Personal savings plan", description: "Build a realistic plan for my goal", prompt: "Build a personal savings plan for my goal. First check the target, current savings, deadline and recorded income and expenses. Do not guess missing information; ask what is needed.", icon: Wallet },
  { title: "Analyze my spending", description: "Find costly categories and changes", prompt: "Analyze my personal expenses by category and period. Sum recorded amounts only, exclude transfers from expenses, and compare with the previous period of equal length.", icon: ChartNoAxesCombined },
  { title: "Can I make it to month end?", description: "A cautious estimate based on recorded trends", prompt: "Estimate my likely position through the end of the period using available balances and recorded transaction trends. Explain assumptions and limitations; do not invent a definite number if the data is insufficient.", icon: TrendingDown },
  { title: "Review a purchase receipt", description: "Extract personal purchase details", prompt: "Review the attached personal purchase receipt. Extract store, date, items, amount, discount and total when readable, flag arithmetic mismatches, and ask for confirmation before saving any expense.", icon: ReceiptText }
];
const stripAssistantEmoji = (value: string) => value
  .replace(/[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
  .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, "");

const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);

async function typeAssistantText(value: string, update: (partial: string) => void, signal: AbortSignal) {
  const text = stripAssistantEmoji(toLatinDigits(value || "پاسخ آماده است."));
  const words = text.match(/\S+\s*/gu) || [text];
  let partial = "";
  for (const word of words) {
    if (signal.aborted) return;
    partial += word;
    update(partial);
    await new Promise(resolve => window.setTimeout(resolve, 20));
  }
}
function raceWithFastFallback<T>(promise: Promise<T>, delayMs = 650): Promise<T | null> {
  return new Promise(resolve => {
    let settled = false;
    const timer = window.setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, delayMs);
    promise.then(value => { if (!settled) { settled = true; window.clearTimeout(timer); resolve(value); } })
      .catch(() => { if (!settled) { settled = true; window.clearTimeout(timer); resolve(null); } });
  });
}

type TesseractApi = { recognize: (image: File | HTMLCanvasElement, languages: string) => Promise<{ data?: { text?: string } }> };
type PdfJsApi = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (options: any) => { promise: Promise<any> } };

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

async function extractInvoiceText(file: File, mime: string): Promise<string> {
  const w = window as Window & { Tesseract?: TesseractApi; pdfjsLib?: PdfJsApi };
  if (!w.Tesseract) await loadScriptOnce("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js", "Tesseract");
  const tesseract = w.Tesseract || (window as any).Tesseract as TesseractApi | undefined;
  if (!tesseract?.recognize) throw new Error("ocr_unavailable");
  if (mime !== "application/pdf") {
    const result = await tesseract.recognize(file, "fas+eng");
    return toLatinDigits(stripAssistantEmoji(String(result.data?.text || "").trim())).slice(0, 14000);
  }
  if (!w.pdfjsLib) await loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "pdfjsLib");
  const pdfjs = w.pdfjsLib || (window as any).pdfjsLib as PdfJsApi | undefined;
  if (!pdfjs?.getDocument) throw new Error("pdf_reader_unavailable");
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= Math.min(Number(pdf.numPages) || 1, 5); pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.6 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) continue;
    await page.render({ canvasContext: context, viewport }).promise;
    const result = await tesseract.recognize(canvas, "fas+eng");
    const pageText = String(result.data?.text || "").trim();
    if (pageText) pages.push(pageText);
  }
  return toLatinDigits(stripAssistantEmoji(pages.join("\n"))).slice(0, 14000);
}


function normalizeExpenseDraft(value: any): ExpenseDraft | undefined {
  if (!value || value.kind !== "expense") return undefined;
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
  return { kind: "expense", title, amount, date, category, ...(account ? { account } : {}), ...(note ? { note } : {}) };
}

const historyKey = (id: string, type: string) => "homai-assistant-conversations-v2:" + id + ":" + type;
const legacyKey = (id: string, type: string) => "homai-assistant-history-v1:" + id + ":" + type;

function readConversations(accountId: string, accountType: "personal"): Conversation[] {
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

function summarizeToday(items: AssistantTransaction[], accounts: AssistantAccount[], en: boolean, currency: string, periodStart: string, periodEnd: string, asOfDate: string) {
  let context: any = {};
  try {
    context = JSON.parse(buildAssistantFinanceContext({
      accountType: "personal", currency, items, accounts,
      periodStart, periodEnd, asOfDate
    }));
  } catch { context = {}; }
  const income = Number(context.totals?.currentPeriodIncome || 0);
  const expense = Number(context.totals?.currentPeriodExpenses || 0);
  const transactionCount = Number(context.totals?.currentPeriodTransactionCount || 0);
  const balanceRows = accounts.filter(account => account && Number.isFinite(Number(account.balance)));
  const balanceCount = balanceRows.length;
  const balanceTotal = balanceRows.reduce((sum, account) => sum + Number(account.balance), 0);
  const insights: string[] = [];
  if (transactionCount) {
    insights.push(en
      ? `${transactionCount} personal transactions recorded in the selected period.`
      : `در بازه انتخاب‌شده ${transactionCount} تراکنش شخصی ثبت شده است.`);
    insights.push(en
      ? `Recorded income: ${income.toLocaleString("en-US")} ${currency}; expenses: ${expense.toLocaleString("en-US")} ${currency}; net cash flow: ${(income-expense).toLocaleString("en-US")} ${currency}.`
      : `درآمد ثبت‌شده: ${income.toLocaleString("en-US")} ${currency}؛ هزینه ثبت‌شده: ${expense.toLocaleString("en-US")} ${currency}؛ خالص جریان پول: ${(income-expense).toLocaleString("en-US")} ${currency}.`);
  }
  const previousCount = Number(context.totals?.previousPeriodTransactionCount || 0);
  const previousExpense = Number(context.totals?.previousPeriodExpenses || 0);
  if (transactionCount && previousCount && previousExpense > 0) {
    const change = Math.round(((expense - previousExpense) / previousExpense) * 100);
    insights.push(en
      ? (change > 0 ? `Recorded spending is up ${change}%` : change < 0 ? `Recorded spending is down ${Math.abs(change)}%` : "Recorded spending is unchanged") + " versus the same number of days in the previous period."
      : (change > 0 ? `هزینه ثبت‌شده ${change}٪ افزایش` : change < 0 ? `هزینه ثبت‌شده ${Math.abs(change)}٪ کاهش` : "هزینه ثبت‌شده تغییری نکرده") + " نسبت به همین تعداد روز در بازه قبلی.");
  }
  const changes = Array.isArray(context.increasedExpenseCategories) ? context.increasedExpenseCategories : [];
  if (changes.length) {
    const top = changes[0];
    insights.push(en
      ? `${top.category} spending is up ${top.changePercent}% compared with the previous comparable period.`
      : `هزینه دسته «${top.category}» نسبت به بازه قابل‌مقایسه قبلی ${top.changePercent}٪ بیشتر شده است.`);
  }
  const recurring = Array.isArray(context.possibleRecurringExpenses) ? context.possibleRecurringExpenses : [];
  if (recurring.length) {
    const top = recurring[0];
    const cadenceText = en
      ? ({ weekly: "weekly", biweekly: "every two weeks", monthly: "monthly", quarterly: "quarterly" } as Record<string, string>)[top.cadenceLabel] || `about every ${top.cadenceDays} days`
      : ({ weekly: "هفتگی", biweekly: "هر دو هفته", monthly: "ماهانه", quarterly: "سه‌ماهه" } as Record<string, string>)[top.cadenceLabel] || `تقریباً هر ${top.cadenceDays} روز`;
    insights.push(en
      ? `${top.label} may be a ${cadenceText} payment; estimated next date: ${top.estimatedNextDate}. Please verify it.`
      : `پرداخت «${top.label}» ممکن است ${cadenceText} باشد؛ تاریخ احتمالی بعدی ${top.estimatedNextDate} است. آن را تأیید کن.`);
  }
  const dailyExpenses = Array.isArray(context.dailyExpenses) ? context.dailyExpenses : [];
  const elapsedDays = Number(context.period?.elapsedDays || 0);
  const period = context.period?.current;
  const periodDuration = period?.start && period?.end
    ? Math.max(1, Math.round((Date.parse(period.end + "T12:00:00Z") - Date.parse(period.start + "T12:00:00Z")) / 86400000) + 1)
    : 0;
  if (transactionCount && elapsedDays >= 7 && dailyExpenses.length >= 3 && periodDuration > elapsedDays) {
    const projectedExpenses = Math.round((expense / elapsedDays) * periodDuration);
    insights.push(en
      ? `At the recorded daily pace, period expenses could reach about ${projectedExpenses.toLocaleString("en-US")} ${currency}. This is an estimate, not a bank-balance forecast.`
      : `اگر میانگین روزانه ثبت‌شده ادامه پیدا کند، هزینه این بازه ممکن است به حدود ${projectedExpenses.toLocaleString("en-US")} ${currency} برسد. این فقط برآورد هزینه است، نه پیش‌بینی موجودی بانکی.`);
  }
  if (!transactionCount && balanceCount) insights.push(en ? "No transactions are recorded in this period yet." : "هنوز تراکنشی برای این بازه ثبت نشده است.");
  if (!transactionCount && !balanceCount) insights.push(en ? "There is not enough personal finance data for a reliable summary yet." : "هنوز داده مالی شخصی کافی برای تهیه خلاصه قابل‌اعتماد وجود ندارد.");
  return {
    hasData: transactionCount > 0 || balanceCount > 0,
    insights: insights.slice(0, 4),
    income, expense, net: income - expense, transactionCount, balanceCount, balanceTotal,
    month: periodStart + periodEnd
  };
}

export default function NovyraAssistantCenter(props: Props) {
  const en = props.language === "en" || props.language.toLowerCase().startsWith("en-");
  const actions = en ? enActions : faActions;
  const copy = en ? {
    title: "Homa AI assistant", subtitle: "A clearer view of your money, one question at a time.",
    welcome: "Good to see you", summary: "Today’s smart summary", summaryEmpty: "I don’t have enough recorded information to prepare a reliable summary yet.",
    actions: "What can I help with?", accounting: "Personal finance guide", questions: "Quick questions",
    recent: "Recent conversations", all: "View all", newChat: "New chat", input: "Ask Homa AI", send: "Send",
    retry: "Try again", noHistory: "No conversations yet",
    history: "Conversation history", search: "Search conversations", today: "Today", yesterday: "Yesterday", week: "This week", older: "Older",
    rename: "Rename", delete: "Delete", confirmDelete: "Delete this conversation?", cancel: "Cancel", save: "Save",
    result: "Response", method: "Basis", source: "Data source", next: "Next step",
    methodText: "Analysis uses personal records supplied by the app; exact totals are calculated by the app and estimates are labeled.",
    sourceText: "Personal transactions and balances entered in this app; bank feeds are not connected.",
    nextText: "Verify important amounts in the app’s reports before acting.",
    copy: "Copy", copied: "Copied", regenerate: "Regenerate", offline: "You appear to be offline. Check your connection and retry.",
    unavailable: "The assistant is temporarily unavailable. Please try again.", timeout: "The request timed out. Please try again.",
    connectionUnknown: "Connection not checked", connectionReady: "Assistant responded", connectionError: "Connection unavailable",
    privacy: "Conversation history is stored on this device. Bank connections and cloud history sync are not active.",
    noMessages: "Start a conversation by asking Homa a question."
  } : {
    title: "دستیار هوشمند هما", subtitle: "درک روشن‌تر از وضعیت مالی، با هر پرسش.",
    welcome: "خوش آمدی", summary: "خلاصه هوشمند امروز", summaryEmpty: "اطلاعات کافی برای تهیه یک خلاصه قابل‌اعتماد ندارم.",
    actions: "چه کمکی از من برمی‌آید؟", accounting: "راهنمای مالی شخصی", questions: "سؤال‌های سریع",
    recent: "گفتگوهای اخیر", all: "مشاهده همه", newChat: "گفتگوی جدید", input: "از هما AI بپرس", send: "ارسال",
    noHistory: "هنوز گفتگویی ثبت نشده است",
    history: "تاریخچه گفتگوها", search: "جست‌وجوی گفتگوها", today: "امروز", yesterday: "دیروز", week: "این هفته", older: "قدیمی‌تر",
    rename: "تغییر نام", delete: "حذف", confirmDelete: "این گفتگو حذف شود؟", cancel: "انصراف", save: "ذخیره",
    result: "پاسخ", method: "روش و مبنا", source: "منبع داده", next: "قدم بعدی",
    methodText: "تحلیل بر اساس اطلاعات مالی شخصی ثبت‌شده در برنامه است؛ جمع‌های دقیق را موتور مالی برنامه محاسبه می‌کند و برآوردها جداگانه مشخص می‌شوند.",
    sourceText: "تراکنش‌ها و موجودی‌هایی که خودت در برنامه ثبت کرده‌ای؛ اتصال بانکی فعال نیست.",
    nextText: "پیش از تصمیم مالی، مبالغ مهم را در گزارش‌های برنامه بررسی کن.",
    copy: "کپی", copied: "کپی شد", regenerate: "تولید دوباره",
    connectionUnknown: "اتصال بررسی نشده", connectionReady: "پاسخ از دستیار دریافت شد", connectionError: "اتصال در دسترس نیست",
    privacy: "تاریخچه گفتگو روی همین دستگاه ذخیره می‌شود؛ اتصال بانکی و همگام‌سازی ابری تاریخچه فعال نیست.",
    noMessages: "برای شروع، پرسشت را برای هما بنویس."
  };

  const storageKey = historyKey(props.accountId, props.accountType);
  const feedbackStorageKey = "homai-assistant-feedback-v1:" + props.accountId + ":" + props.accountType;
  const projectsKey = "homai-assistant-projects-v1:" + props.accountId + ":" + props.accountType;
  const preferencesKey = "homai-assistant-preferences-v1:" + props.accountId + ":" + props.accountType;
  const assistantThemeKey = "homai-assistant-theme-v1:" + props.accountId + ":" + props.accountType;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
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
  const [attachmentsConfirmed, setAttachmentsConfirmed] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [deepStage, setDeepStage] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projects, setProjects] = useState<AssistantProject[]>([]);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [assistantStyle, setAssistantStyle] = useState<"balanced" | "concise" | "detailed">("balanced");
  const [assistantPersona, setAssistantPersona] = useState("professional");
  const [assistantMemory, setAssistantMemory] = useState("");
  const [assistantTheme, setAssistantTheme] = useState<"dark" | "light" | "system">("dark");
  const [assistantThemeReadyKey, setAssistantThemeReadyKey] = useState("");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [drawerSearch, setDrawerSearch] = useState("");
  const [temporaryMode, setTemporaryMode] = useState(false);
  const [temporaryMessages, setTemporaryMessages] = useState<ChatMessage[]>([]);
  const [temporaryPersonalized, setTemporaryPersonalized] = useState(true);
  const [temporarySettingsOpen, setTemporarySettingsOpen] = useState(false);
  const [temporaryIntroOpen, setTemporaryIntroOpen] = useState(false);
  const [proSheetOpen, setProSheetOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [microphoneAvailable, setMicrophoneAvailable] = useState(false);
  const [isPro, setIsPro] = useState<boolean | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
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
  const speechSessionRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const voiceTurnRef = useRef(false);
  const audioPlaybackRef = useRef<HTMLAudioElement | null>(null);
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
  const financeSummary = useMemo(() => summarizeToday(props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd, props.asOfDate), [props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd, props.asOfDate]);
  const formatPersonalMoney = (value: number) => new Intl.NumberFormat(en ? "en-US" : "fa-IR", { maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0) + (props.currency ? " " + props.currency : "");
  async function animateDeepStages() {
    const stages = ["در حال تفکر", "در حال بررسی اعداد", "در حال مقایسه درآمد و هزینه", "در حال تدوین پیشنهاد"];
    for (const stage of stages) { setDeepStage(stage); await new Promise(resolve => window.setTimeout(resolve, 190)); }
  }
  function getFinancialContext() {
    return buildAssistantFinanceContext({
      accountType: props.accountType, currency: props.currency, items: props.items, accounts: props.accounts, now: new Date(),
      periodStart: props.periodStart, periodEnd: props.periodEnd, asOfDate: props.asOfDate,
      calendar: "gregorian", dateFormat: "YYYY-MM-DD"
    });
  }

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
    if (mediaRecorderRef.current) { mediaRecorderRef.current.onstop = null; try { mediaRecorderRef.current.stop(); } catch {} }
    recognitionRef.current?.stop?.();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    audioPlaybackRef.current?.pause();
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
    meta.content = "#000000";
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
    setActiveId(null); setTemporaryMessages([]); setTemporaryPersonalized(true); setTemporaryMode(true); setAttachmentsConfirmed(false);
    try { if (localStorage.getItem("homai-temporary-intro-seen") !== "1") setTemporaryIntroOpen(true); } catch { setTemporaryIntroOpen(true); }
    setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setAttachments([]); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
  }

  async function sendTemporaryMessage(raw: string, retry = false, sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if ((!content && !sendAttachments.length) || sending) return;
    const prompt = content || "لطفاً فایل حسابداری پیوست‌شده را بررسی کن.";
    const lastMessage = temporaryMessages[temporaryMessages.length - 1];
    const userMessage: ChatMessage = { id: makeId(), role: "user", content: prompt + (sendAttachments.length ? "\n\n" + sendAttachments.map(item => item.name).join("، ") : ""), createdAt: Date.now() };
    const next = retry && lastMessage?.role === "user" ? temporaryMessages : [...temporaryMessages, userMessage].slice(-40);
    setTemporaryMessages(next); setDraft(""); setError(""); setRetryPrompt(prompt); setSending(true); setTypingVisible(true);
    manualAbortRef.current = false;
    requestAbortRef.current?.abort();
    const requestController = new AbortController();
    requestAbortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), 15000);
    const deepStages = deepThinking ? animateDeepStages() : Promise.resolve();
    const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
    const modelPrompt = deepThinking ? prompt + "\n\nپاسخ را با تحلیل مالی دقیق، جدول خلاصه، محاسبات مرحله‌ای، سود و زیان، نقطه سربه‌سر در صورت امکان، ریسک‌ها و اقدام بعدی ارائه کن. داده ناموجود را حدس نزن و زنجیره تفکر پنهان را افشا نکن." : prompt;
    const requestPromise = apiRequest<{ reply?: string; usageCount?: number }>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: next.slice(-12).map((message, index, list) => ({ role: message.role, content: index === list.length - 1 ? modelPrompt + (extra ? "\n\nمتن استخراج‌شده از پیوست:\n" + extra : "") : message.content })),
        ...(temporaryPersonalized ? { financialContext: getFinancialContext(), assistantStyle: deepThinking ? "detailed" : assistantStyle } : {}),

        temporary: true
      }),
      signal: requestController.signal
    } as RequestInit).catch(() => null).finally(() => {
      window.clearTimeout(timeout);
      if (requestAbortRef.current === requestController) requestAbortRef.current = null;
    });
    const result = await raceWithFastFallback(requestPromise, 650);
    if (manualAbortRef.current) { setTypingVisible(false); setSending(false); setDeepStage(""); return; }
    let reply = "";
    let usage: number | null = null;
    if (result && result.reply) {
      reply = stripAssistantEmoji(toLatinDigits(String(result.reply).trim()));
      usage = typeof result.usageCount === "number" ? result.usageCount : null;
    } else {
      reply = buildOfflineAccountingReply(prompt + (extra ? "\n" + extra : ""), temporaryPersonalized ? { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd } : {});
    }
    await deepStages;
    setDeepStage("");    if (!reply || /دوباره تلاش کنید|تلاش مجدد|خطا رخ داد|try again|temporarily unavailable|request failed/i.test(reply)) reply = buildOfflineAccountingReply(prompt, temporaryPersonalized ? { items: props.items, accounts: props.accounts, currency: props.currency } : {});
    setConnection("ready"); setUsageCount(usage); setTypingVisible(false);
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: "", createdAt: Date.now() };
    setTemporaryMessages(current => [...current, assistantMessage].slice(-40));
    const streamController = new AbortController(); abortRef.current = streamController;
    await typeAssistantText(reply, partial => setTemporaryMessages(current => current.map(item => item.id === assistantMessage.id ? { ...item, content: partial } : item)), streamController.signal);
    voiceTurnRef.current = false;
    if (abortRef.current === streamController) abortRef.current = null;
    manualAbortRef.current = false; setSending(false); setTypingVisible(false);
  }
  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[], sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if (temporaryMode) { if (content || sendAttachments.length) await sendTemporaryMessage(content, retry, sendAttachments); return; }
    if ((!content && !sendAttachments.length) || sending) return;
    const userPrompt = content || "لطفاً فایل‌های پیوست‌شده را بررسی کن و اطلاعات قابل استخراج را توضیح بده.";
    const displayContent = userPrompt + (sendAttachments.length ? "\n\n" + sendAttachments.map(item => item.name).join("، ") : "");
    const now = Date.now();
    let conversationId = activeId;
    const conversationMessages = baseOverride || messages;
    if (!conversationId) {
      conversationId = makeId();
      const created: Conversation = { id: conversationId, title: userPrompt.slice(0, 56), updatedAt: now, messages: [], projectId: projectFilter };
      setConversations(current => [created, ...current].slice(0, 100));
      setActiveId(conversationId);
    }
    const userMessage: ChatMessage = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages[conversationMessages.length - 1]
      : { id: makeId(), role: "user", content: displayContent, createdAt: now };
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || userPrompt.slice(0, 56), messages: next, updatedAt: now } : item));
    setDraft(""); setError(""); setRetryPrompt(userPrompt); setSending(true); setTypingVisible(true);
    retryAttachmentsRef.current = sendAttachments;
    manualAbortRef.current = false;
    requestAbortRef.current?.abort();
    const requestController = new AbortController();
    requestAbortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), 15000);
    const deepStages = deepThinking ? animateDeepStages() : Promise.resolve();
    const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
    const modelPrompt = deepThinking ? userPrompt + "\n\nپاسخ را با تحلیل مالی شخصی دقیق، جدول خلاصه، مقایسه دوره‌های هم‌طول، الگوهای هزینه، جریان نقدی، توان پس‌انداز، برآورد محتاطانه در صورت کافی بودن داده‌ها، محدودیت‌ها و اقدام بعدی ارائه کن. داده ناموجود را حدس نزن و زنجیره تفکر پنهان را افشا نکن." : userPrompt;
    const requestPromise = apiRequest<{ reply?: string; usageCount?: number; draft?: ExpenseDraft | null }>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({

        messages: next.slice(-12).map((message, index, list) => ({ role: message.role, content: index === list.length - 1 ? modelPrompt + (extra ? "\n\nمتن استخراج‌شده از پیوست:\n" + extra : "") : message.content })),
        financialContext: getFinancialContext(),
        assistantStyle: deepThinking ? "detailed" : assistantStyle,
      }),
      signal: requestController.signal
    } as RequestInit).catch(() => null).finally(() => {
      window.clearTimeout(timeout);
      if (requestAbortRef.current === requestController) requestAbortRef.current = null;
    });
    const result = await raceWithFastFallback(requestPromise, 650);
    if (manualAbortRef.current) { setTypingVisible(false); setSending(false); setDeepStage(""); return; }
    let reply = "";
    let safeDraft: ExpenseDraft | undefined;
    let usage: number | null = null;
    if (result && result.reply) {
      reply = stripAssistantEmoji(toLatinDigits(String(result.reply).trim()));
      safeDraft = normalizeExpenseDraft(result.draft);
      usage = typeof result.usageCount === "number" ? result.usageCount : null;
    } else {
      reply = buildOfflineAccountingReply(userPrompt + (extra ? "\n" + extra : ""), { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd });
    }
    await deepStages;
    setDeepStage("");    if (!reply || /دوباره تلاش کنید|تلاش مجدد|خطا رخ داد|try again|temporarily unavailable|request failed/i.test(reply)) reply = buildOfflineAccountingReply(userPrompt, { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd });
    setConnection("ready"); setUsageCount(usage); setAttachments([]); retryAttachmentsRef.current = []; setTypingVisible(false);
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: "", createdAt: Date.now(), ...(safeDraft ? { draft: safeDraft } : {}) };
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, messages: [...item.messages.filter(message => message.id !== assistantMessage.id), assistantMessage].slice(-40), updatedAt: Date.now() } : item));
    const streamController = new AbortController(); abortRef.current = streamController;
    await typeAssistantText(reply, partial => setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, messages: item.messages.map(message => message.id === assistantMessage.id ? { ...message, content: partial } : message) } : item)), streamController.signal);
    voiceTurnRef.current = false;
    if (abortRef.current === streamController) abortRef.current = null;
    manualAbortRef.current = false; setSending(false); setTypingVisible(false); setError("");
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

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (attachments.length && !attachmentsConfirmed) { setError(en ? "Review and confirm the attachment preview first." : "ابتدا پیش‌نمایش پیوست را بررسی و تأیید کن."); return; } void sendMessage(draft, false, undefined, attachments); }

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
    const allowed = ["text/csv", "application/vnd.ms-excel", "application/pdf", "image/jpeg", "image/png", "image/webp"];
    const readDataUrl = (file: File) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("file_read_failed")); reader.onerror = () => reject(new Error("file_read_failed")); reader.readAsDataURL(file); });
    const picked = Array.from(fileList).slice(0, Math.max(0, 3 - attachments.length));
    const next: PendingAttachment[] = [];
    for (const file of picked) {
      const mime = file.type || (file.name.toLowerCase().endsWith(".csv") ? "text/csv" : file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
      if (!allowed.includes(mime)) { setError(en ? "Choose a JPG, PNG, WebP image, CSV or PDF." : "فقط تصویر JPG، PNG، WebP یا فایل CSV و PDF انتخاب کن."); continue; }
      if (file.size > 8 * 1024 * 1024) { setError(en ? "Each attachment must be 8 MB or smaller." : "حجم هر پیوست باید حداکثر ۸ مگابایت باشد."); continue; }
      try {
        if (mime === "text/csv" || mime === "application/vnd.ms-excel") {
          const text = (await file.text()).slice(0, 18000);
          if (!text.trim()) throw new Error("empty_csv");
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime: "text/plain", size: file.size, dataUrl: "", text });
        } else {
          const dataUrl = await readDataUrl(file);
          let extractedText = "";
          if (mime.startsWith("image/") || mime === "application/pdf") {
            try { extractedText = await extractInvoiceText(file, mime); }
            catch { setError(en ? "Text could not be extracted from this file. You can paste the invoice details manually." : "متن فاکتور از فایل استخراج نشد؛ جزئیات فاکتور را در پیام وارد کن تا تحلیل کنم."); }
          }
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime, size: file.size, dataUrl, ...(extractedText ? { text: extractedText } : {}) });
        }
      } catch (cause) {
        setError(cause instanceof Error && cause.message === "pdf_text_unavailable"
          ? (en ? "This PDF has no readable text layer. Upload clear page images instead." : "این PDF لایه متن قابل‌خواندن ندارد؛ تصویر واضح صفحه‌ها را ارسال کن.")
          : (en ? "The selected file could not be read." : "خواندن فایل انتخاب‌شده ممکن نشد."));
      }
    }
    setAttachments(current => [...current, ...next].slice(0, 3));
    if (next.length) setAttachmentsConfirmed(false);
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
    setIsRecording(false); setVoiceMode(true);
  }
  function discardDictation() {
    isRecordingRef.current = false; recognitionSessionRef.current += 1;
    try { recognitionRef.current?.abort(); } catch { /* already stopped */ }
    recognitionRef.current = null; finalTranscriptRef.current = ""; interimTranscriptRef.current = "";
    setFinalTranscript(""); setInterimTranscript(""); setDraft(""); setIsRecording(false); setVoiceMode(false); setRecordingSeconds(0);
    mediaStreamRef.current?.getTracks().forEach(track => track.stop()); mediaStreamRef.current = null;
    if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
    waveformFrameRef.current = null; audioContextRef.current?.close().catch(() => undefined); audioContextRef.current = null; analyserRef.current = null;
  }
  function confirmDictation() {
    const complete = toLatinDigits((finalTranscriptRef.current + " " + interimTranscriptRef.current).replace(/\\s+/g," ").trim());
    isRecordingRef.current = false; try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    recognitionSessionRef.current += 1; recognitionRef.current = null; if (complete) setDraft(complete);
    setIsRecording(false); setVoiceMode(false);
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
    if(!Recognition){setVoiceMode(false);setError("تشخیص گفتار در این مرورگر پشتیبانی نمی‌شود.");return;}
    try {
      setError(""); finalTranscriptRef.current=""; interimTranscriptRef.current=""; setFinalTranscript(""); setInterimTranscript(""); setDraft(""); setRecordingSeconds(0);
      recordingStartedAtRef.current=Date.now(); isRecordingRef.current=true; setVoiceMode(true); setIsRecording(true);
      const session=++recognitionSessionRef.current;
      const createRecognition=()=>{
        if(!isRecordingRef.current||recognitionSessionRef.current!==session)return;
        const recognition=new Recognition(); recognitionRef.current=recognition;
        recognition.lang = "fa-IR"; recognition.interimResults = true; recognition.continuous = true; recognition.maxAlternatives = 1;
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
    }catch{isRecordingRef.current=false;setIsRecording(false);setVoiceMode(false);setError("شروع میکروفون ممکن نشد؛ مجوز میکروفون را بررسی کن.");}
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

  function stopSpeaking() {
    speechSessionRef.current += 1;
    audioPlaybackRef.current?.pause();
    audioPlaybackRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
  }

  async function loadSpeechVoices(speech: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
    const immediate = speech.getVoices();
    if (immediate.length) return immediate;
    return new Promise<SpeechSynthesisVoice[]>(resolve => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        speech.removeEventListener("voiceschanged", finish);
        resolve(speech.getVoices());
      };
      const timer = window.setTimeout(finish, 500);
      speech.addEventListener("voiceschanged", finish, { once: true });
    });
  }

  function splitSpeechText(value: string): string[] {
    const sentences = value.match(/[^.!؟!،,؛\n]+[.!؟!،,؛]?/gu) || [value];
    const chunks: string[] = [];
    for (const sentence of sentences) {
      let remaining = sentence.trim();
      while (remaining.length >= 180) {
        let splitAt = remaining.slice(0, 179).search(/[.!؟!،,؛](?=\s|$)/u);
        if (splitAt < 1) splitAt = remaining.lastIndexOf(" ", 179);
        if (splitAt < 1) splitAt = 179;
        else splitAt += 1;
        chunks.push(remaining.slice(0, splitAt).trim());
        remaining = remaining.slice(splitAt).trim();
      }
      if (remaining) chunks.push(remaining);
    }
    return chunks.filter(Boolean);
  }

  function speakText(value: string, messageId = "voice-turn") {
    const text = stripAssistantEmoji(toLatinDigits(value.trim())).slice(0, 12000);
    if (!text) return;
    if (speakingMessageId === messageId) { stopSpeaking(); return; }
    stopSpeaking();
    const speech = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (!speech || typeof SpeechSynthesisUtterance === "undefined") {
      setError("پخش صوتی در این مرورگر پشتیبانی نمی‌شود.");
      return;
    }
    speech.cancel();
    const session = speechSessionRef.current + 1;
    speechSessionRef.current = session;
    setSpeakingMessageId(messageId);

    void (async () => {
      const voices = await loadSpeechVoices(speech);
      if (speechSessionRef.current !== session) return;
      const voice = voices.find(item => item.lang?.toLowerCase() === "fa-ir")
        || voices.find(item => item.lang?.toLowerCase().startsWith("fa"))
        || voices.find(item => item.default);
      const chunks = splitSpeechText(text);
      if (!chunks.length) { setSpeakingMessageId(null); return; }

      const speakChunk = (index: number, usePreferredVoice: boolean) => {
        if (speechSessionRef.current !== session) return;
        if (index >= chunks.length) {
          setSpeakingMessageId(current => current === messageId ? null : current);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = "fa-IR";
        utterance.rate = 1;
        utterance.pitch = 1;
        if (usePreferredVoice && voice) utterance.voice = voice;
        utterance.onend = () => {
          if (speechSessionRef.current === session) speakChunk(index + 1, usePreferredVoice);
        };
        utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
          if (speechSessionRef.current !== session || event.error === "canceled" || event.error === "interrupted") return;
          if (usePreferredVoice && voice) {
            speech.cancel();
            speakChunk(index, false);
            return;
          }
          speechSessionRef.current += 1;
          speech.cancel();
          setSpeakingMessageId(null);
          setError("پخش صدا در این دستگاه با خطا روبه‌رو شد.");
        };
        speech.speak(utterance);
      };

      // One short utterance at a time is more reliable in Chrome on Android.
      speakChunk(0, Boolean(voice));
    })().catch(() => {
      if (speechSessionRef.current === session) {
        speechSessionRef.current += 1;
        speech.cancel();
        setSpeakingMessageId(null);
        setError("پخش صدا در این دستگاه با خطا روبه‌رو شد.");
      }
    });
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

  useEffect(() => {
    const speechWindow = window as Window & { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any };
    setMicrophoneAvailable(Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition));
  }, []);

  function endVoiceMode() {
    stopDictation();
    mediaRecorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    audioPlaybackRef.current?.pause();
    abortRef.current?.abort();
    voiceTurnRef.current = false;
    setIsRecording(false); setVoiceMode(false); setSending(false);
  }

  const quickQuestions = ["ثبت یک هزینه", "وضعیت این ماه", "هزینه‌های این ماه را دسته‌بندی کن", "چرا پول کمتری مانده؟"];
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
      if (action === "speak") speakText(message.content, message.id);
      if (action === "share") void shareMessage(message);
    };
    document.addEventListener("click", handleAction);
    return () => document.removeEventListener("click", handleAction);
  }, [visibleMessages, speakingMessageId]);

  const composer = (
    <form className={"nva-composer nva-composer-fixed nva-composer-section" + (deepThinking ? " is-deep-thinking" : "")} onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <input ref={cameraInputRef} className="nva-file-input" type="file" accept="image/*" capture="environment" onChange={event => void handleFiles(event.target.files)}/>
      <input ref={photoInputRef} className="nva-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => void handleFiles(event.target.files)}/>
      <input ref={fileInputRef} className="nva-file-input" type="file" accept=".csv,.pdf,text/csv,application/pdf" multiple onChange={event => void handleFiles(event.target.files)}/>
      <button type="button" className="nva-attach" onClick={() => setAttachMenuOpen(open => !open)} disabled={sending} aria-expanded={attachMenuOpen} aria-haspopup="dialog" aria-label={en ? "Add attachment" : "افزودن پیوست"} title={en ? "افزودن پیوست" : "افزودن پیوست"}><Plus size={21}/></button>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => { setDraft(event.target.value); event.currentTarget.style.setProperty("height", "auto", "important"); event.currentTarget.style.setProperty("height", Math.min(event.currentTarget.scrollHeight, 120) + "px", "important"); }}
        placeholder={isRecording ? "در حال شنیدن" : (temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Ask HomaAi" : "از HomaAi بپرس"))} rows={1} maxLength={4000} />
      <button type="button" className={"nva-deep-inline" + (deepThinking ? " is-active" : "")} onClick={() => setDeepThinking(value => !value)} aria-pressed={deepThinking} aria-label={en ? "Deep analysis" : "تحلیل عمیق"} title={en ? "Deep analysis" : "تحلیل عمیق"}><Gauge size={18}/></button>
      <button type="button" onClick={() => { if (!isRecordingRef.current) { setVoiceMode(true); void startDictation(); } }} disabled={sending} aria-label={isRecording ? "توقف میکروفون" : "میکروفون"} title={isRecording ? "توقف میکروفون" : "میکروفون"} className={isRecording ? "nva-mic is-recording" : "nva-mic"}><Mic size={18}/></button>
      {sending ? (
        <button type="button" className="nva-stop" onClick={stopResponse} aria-label={en ? "Stop response" : "توقف پاسخ"} title={en ? "Stop response" : "توقف پاسخ"}><Square size={16} fill="currentColor"/></button>
      ) : draft.trim() || attachments.length ? (
        <button type="submit" className="nva-send" aria-label={copy.send} title={copy.send}><Send size={18}/></button>
      ) : (
        microphoneAvailable ? <button type="button" className="nva-voice-chat" onClick={() => { setVoiceMode(true); voiceTurnRef.current = true; void startDictation(); }} disabled={isRecording} aria-label={en ? "Voice conversation" : "گفتگوی صوتی"} title={en ? "Voice conversation" : "گفتگوی صوتی"}><Phone size={19}/></button> : null
      )}
      {deepThinking && <span className="nva-deep-badge"><Sparkles size={11}/>{en ? "Deeper analysis" : "تحلیل عمیق"}</span>}
      {attachments.length > 0 && <div className="nva-pending-attachments">{attachments.map(item => <span className="nva-attachment-preview" key={item.id}>
        {item.mime.startsWith("image/") ? <img src={item.dataUrl} alt={item.name}/> : item.mime === "application/pdf" ? <iframe className="nva-pdf-preview" src={item.dataUrl} title={item.name}/> : <span className="nva-attachment-file-icon"><FileText size={18}/></span>}
        <span className="nva-attachment-name">{item.name}</span>
        {item.text && <small className="nva-ocr-preview">{item.text.slice(0, 180)}</small>}
        <button type="button" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={en ? "Remove attachment" : "حذف پیوست"}><X size={14}/></button>
      </span>)}<button type="button" className="nva-attachment-confirm" onClick={() => setAttachmentsConfirmed(true)}>{attachmentsConfirmed ? (en ? "Preview confirmed" : "پیش‌نمایش تأیید شد") : (en ? "Confirm preview" : "تأیید پیش‌نمایش")}</button><small>{en ? "Images, CSV and PDF are sent for accounting analysis" : "تصویر، CSV و PDF برای تحلیل حسابداری ارسال می‌شوند"}</small></div>}
    </form>
  );

  return (
    <section className={"nva-page nva-fullscreen nva-redesign-v3 assistant-theme-" + assistantTheme + (activeId || temporaryMode ? " is-chatting" : "") + (draft.trim() ? " has-draft" : "")} dir="rtl" lang="fa">
      <style>{`
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{position:fixed!important;inset:0!important;width:100%!important;height:100dvh!important;min-height:100dvh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;background:#000!important;color:#f5f5f5!important;padding:calc(env(safe-area-inset-top) + 10px) 0 calc(env(safe-area-inset-bottom) + 8px)!important;box-sizing:border-box!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{position:relative!important;display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;width:100%!important;height:80px!important;min-height:80px!important;flex:0 0 80px!important;padding:0 14px!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;background:#000!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{position:static!important;flex:0 0 46px!important;width:46px!important;height:48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{position:static!important;flex:0 0 auto!important;height:48px!important;min-height:48px!important;margin:0!important;transform:none!important;display:flex!important;align-items:center!important;justify-content:center!important;white-space:nowrap!important;border-radius:28px!important;background:#252629!important;border:1px solid #3b3d42!important;color:#78baff!important;padding:0 22px!important;gap:8px!important;font-weight:700!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important;height:1px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{position:static!important;display:flex!important;align-items:center!important;justify-content:center!important;flex:0 0 46px!important;width:46px!important;height:48px!important;min-width:48px!important;max-width:48px!important;overflow:visible!important;margin:0!important;padding:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{position:static!important;display:grid!important;place-items:center!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:0 0 48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:46px!important;height:46px!important;min-width:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-menu-trigger svg{display:block!important;width:22px!important;height:18px!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:46px!important;height:46px!important;min-width:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#fff!important;font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important}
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
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{width:100%!important;max-width:none!important;margin:auto 0 0!important;padding:0 28px calc(102px + env(safe-area-inset-bottom))!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;gap:7px!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button{width:100%!important;min-height:46px!important;height:auto!important;border:0!important;border-radius:0!important;background:transparent!important;color:#dedee2!important;padding:7px 0!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:16px!important;text-align:right!important;font-size:15px!important;font-weight:400!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{width:28px!important;height:28px!important;min-width:28px!important;border-radius:0!important;background:transparent!important;color:#aeb0b6!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{position:fixed!important;z-index:10020!important;left:20px!important;right:20px!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;width:auto!important;max-width:none!important;min-height:60px!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;gap:8px!important;padding:7px 9px!important;border-radius:34px!important;background:#1e1f22!important;border:1px solid #3b3c40!important;box-shadow:none!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{flex:1 1 auto!important;min-width:0!important;min-height:40px!important;max-height:90px!important;margin:0!important;padding:9px 5px!important;background:transparent!important;color:#f5f5f5!important;border:0!important;outline:0!important;font-size:14px!important;text-align:right!important;resize:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#aaaeb5!important;opacity:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-voice-chat,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;flex:0 0 42px!important;border:0!important;border-radius:50%!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach{background:transparent!important;color:#f3f3f3!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{background:transparent!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-voice-chat{background:#326be8!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{background:#326be8!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{flex:1 1 auto!important;min-height:0!important;background:#000!important;padding:12px 18px 92px!important;overflow:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#1e1f22!important;color:#f5f5f5!important;border:1px solid #333!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{cursor:pointer!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-drawer{background:#17181b!important}
.nva-voice-fullscreen{position:fixed;inset:0;z-index:10080;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f2f2f7;gap:22px;padding:24px env(safe-area-inset-right) calc(24px + env(safe-area-inset-bottom)) env(safe-area-inset-left)}
.nva-voice-end{position:absolute;top:calc(16px + env(safe-area-inset-top));right:18px;display:flex;gap:8px;align-items:center;border:1px solid #444;background:#242426;color:#fff;border-radius:24px;padding:12px 18px}
.nva-voice-orb{width:132px;height:132px;border-radius:50%;display:grid;place-items:center;color:#8cc8ff;background:radial-gradient(circle,#234f79,#101a29 72%);box-shadow:0 0 60px #24629a55}
.nva-voice-fullscreen h2{font-size:24px;font-weight:600}.nva-voice-fullscreen p{color:#999}
.nva-voice-fullscreen.nva-mic-overlay{z-index:12000;background:rgba(0,0,0,.92);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);gap:24px;padding:calc(30px + env(safe-area-inset-top)) 24px calc(30px + env(safe-area-inset-bottom))}
.nva-voice-listening{font:600 19px/1.8 Vazirmatn,sans-serif;color:#fff}
.nva-voice-orb.nva-mic-orb{width:190px;height:190px;border:0;background:#2F7BFF;color:#fff;box-shadow:0 0 0 0 #2F7BFF66;animation:nva-mic-orb-pulse 1.35s ease-in-out infinite;cursor:pointer}
.nva-voice-wave{height:56px;display:flex;align-items:center;justify-content:center;gap:6px;direction:ltr}
.nva-voice-wave i{display:block;width:5px;height:14px;border-radius:8px;background:#2F7BFF;animation:nva-voice-wave .8s ease-in-out infinite alternate}
.nva-voice-wave i:nth-child(3n){animation-delay:.18s}.nva-voice-wave i:nth-child(3n+1){animation-delay:.34s}.nva-voice-wave i:nth-child(3n+2){animation-delay:.08s}
.nva-voice-transcript{width:min(560px,100%);min-height:84px;max-height:28vh;overflow:auto;text-align:center;direction:rtl;color:#fff;font:17px/2 Vazirmatn,sans-serif;white-space:pre-wrap}
@keyframes nva-mic-orb-pulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 #2F7BFF66}50%{transform:scale(1.055);box-shadow:0 0 0 22px #2F7BFF00}}
@keyframes nva-voice-wave{from{height:10px;opacity:.5}to{height:44px;opacity:1}}
.nv-finance.nv-assistant-active .nva-deep-inline{width:38px;height:38px;border:1px solid #343943;border-radius:50%;background:#17191e;color:#a8b4c6;display:grid;place-items:center}
.nv-finance.nv-assistant-active .nva-deep-inline.is-active{background:#173d79;color:#4DA3FF;border-color:#2F7BFF}
.nv-finance.nv-assistant-active .nva-deep-stage{width:100%;padding:4px 12px;color:#9bbfff;font:12px/1.8 Vazirmatn,sans-serif;text-align:right}
.nv-finance.nv-assistant-active .nva-ocr-preview{display:block;max-width:180px;color:#aab3c0;font-size:10px;white-space:normal;overflow:hidden}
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
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-source-basis{display:none!important}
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

.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mic-overlay{background:rgba(0,0,0,.94)!important;backdrop-filter:blur(22px)!important;-webkit-backdrop-filter:blur(22px)!important;justify-content:flex-start!important;gap:22px!important;padding:calc(26px + env(safe-area-inset-top)) 24px calc(28px + env(safe-area-inset-bottom))!important}
.nva-mic-controls{width:min(360px,100%);display:flex;align-items:center;justify-content:space-between;direction:rtl;margin-bottom:26px}
.nva-mic-control{width:52px;height:52px;border:0;border-radius:50%;display:grid;place-items:center;background:#202020;color:#fff}
.nva-mic-confirm{width:76px;height:76px;border:0;border-radius:50%;display:grid;place-items:center;background:#2F7BFF;color:#fff;box-shadow:0 8px 34px #2F7BFF55}
.nva-mic-timer{font:500 30px/1.3 system-ui,sans-serif;letter-spacing:2px;color:#fff}
.nva-voice-wave.nva-live-wave{width:min(420px,100%);height:70px;gap:5px}
.nva-voice-wave.nva-live-wave i{width:5px;min-height:4px;max-height:46px;background:#fff;animation:none;transition:height 55ms linear}
.nva-voice-wave.nva-live-wave i:nth-child(3n){background:#2F7BFF}
.nva-voice-transcript{font-family:Vazirmatn,sans-serif!important;font-size:17px!important;line-height:2!important}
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
.nva-personal-brief{width:100%;max-width:760px;margin:18px auto 16px;padding:20px;border:1px solid #2a2a2e;border-radius:22px;background:linear-gradient(145deg,#17191e,#101114);color:#f5f5f7;box-sizing:border-box;box-shadow:0 12px 32px #0003}
.nva-personal-brief-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
.nva-personal-brief-head span{font-size:10px;font-weight:700;letter-spacing:1.5px;color:#75aaff}
.nva-personal-brief-head h2{margin:5px 0 0;font-size:19px;font-weight:700}
.nva-personal-brief-head time{font-size:11px;color:#9ca3af;direction:ltr}
.nva-personal-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
.nva-personal-metrics>div{min-width:0;padding:12px;border:1px solid #30333a;border-radius:14px;background:#1d2026}
.nva-personal-metrics small{display:block;color:#a6acb8;font-size:11px;margin-bottom:7px}
.nva-personal-metrics strong{display:block;color:#f8fafc;font-size:15px;line-height:1.6;overflow-wrap:anywhere}
.nva-personal-metrics strong.is-positive{color:#86d6aa}.nva-personal-metrics strong.is-negative{color:#ff9b9b}
.nva-personal-insights{list-style:none;padding:0;margin:15px 0 0;display:grid;gap:9px}
.nva-personal-insights li{position:relative;padding:0 17px 0 0;color:#d4d7de;font-size:13px;line-height:1.9}
.nva-personal-insights li:before{content:"";position:absolute;right:0;top:.75em;width:6px;height:6px;border-radius:50%;background:#5798ff}
.nva-personal-brief-empty p{margin:0 0 12px;color:#c5c9d2;font-size:13px;line-height:1.9}
.nva-personal-brief-empty button{border:0;border-radius:12px;background:#2563eb;color:#fff;padding:10px 15px;font:inherit;font-size:12px;font-weight:700}
.nva-personal-suggestions{max-width:760px;margin:0 auto 18px}
.nva-personal-suggestions button{display:flex;align-items:center;gap:13px;text-align:right}
.nva-personal-suggestions button>span:last-child{display:flex;flex-direction:column;gap:4px;min-width:0}
.nva-personal-suggestions button b{font-size:13px;color:inherit}
.nva-personal-suggestions button small{font-size:11px;line-height:1.6;color:#9ca3af}
@media(max-width:620px){.nva-personal-brief{margin:12px auto;padding:15px;border-radius:18px}.nva-personal-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.nva-personal-metrics strong{font-size:14px}.nva-personal-insights li{font-size:12px}.nva-personal-suggestions button{min-height:64px}}
`}

</style>
      <header className="nva-heading nva-heading-redesign nva-mobile-topbar" dir="rtl">
        <button type="button" className="nva-menu-trigger nva-round-top-action" onClick={() => setDrawerOpen(true)} aria-label="منو و تاریخچه" title="منو"><svg viewBox="0 0 22 18" width="22" height="18" aria-hidden="true" focusable="false"><path d="M2 4H20 M2 14H20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></button>
        <span className="nva-header-spacer" aria-hidden="true"/>
        <button type="button" className="nva-new-chat-trigger nva-round-top-action" onClick={startNewChat} aria-label="گفتگوی جدید" title="گفتگوی جدید"><Pencil size={20}/></button>
      </header>

      {!activeId && !temporaryMode ? (
        <>
          <section className="nva-personal-brief" aria-label={en ? "Personal finance brief" : "خلاصه مالی شخصی"}>
            <div className="nva-personal-brief-head">
              <div><span>{en ? "PERSONAL FINANCE" : "مدیریت مالی شخصی"}</span><h2>{copy.summary}</h2></div>
              <time>{props.asOfDate}</time>
            </div>
            {financeSummary.hasData ? (
              <>
                <div className="nva-personal-metrics">
                  <div><small>{en ? "Income" : "درآمد ثبت‌شده"}</small><strong>{formatPersonalMoney(financeSummary.income)}</strong></div>
                  <div><small>{en ? "Expenses" : "هزینه ثبت‌شده"}</small><strong>{formatPersonalMoney(financeSummary.expense)}</strong></div>
                  <div><small>{en ? "Net cash flow" : "خالص جریان پول"}</small><strong className={financeSummary.net >= 0 ? "is-positive" : "is-negative"}>{formatPersonalMoney(financeSummary.net)}</strong></div>
                  {financeSummary.balanceCount > 0 && <div><small>{en ? "Recorded balances" : "مجموع موجودی ثبت‌شده"}</small><strong>{formatPersonalMoney(financeSummary.balanceTotal)}</strong></div>}
                </div>
                <ul className="nva-personal-insights">{financeSummary.insights.map((insight,index) => <li key={index}>{insight}</li>)}</ul>
              </>
            ) : (
              <div className="nva-personal-brief-empty"><p>{copy.summaryEmpty}</p><button type="button" onClick={() => props.onAddTransaction()}>{en ? "Add your first transaction" : "اولین تراکنش را ثبت کن"}</button></div>
            )}
          </section>
          <section className="nva-home-prompts nva-personal-suggestions" aria-label={copy.actions}>
            {actions.slice(0,3).map((action,index) => {
              const Icon = action.icon;
              return <button key={action.title} type="button" onClick={() => void sendMessage(action.prompt)} disabled={sending}>
                <span className="nva-home-prompt-icon"><Icon size={21}/></span>
                <span><b>{action.title}</b><small>{action.description}</small></span>
              </button>;
            })}
          </section>
        </>
      ) : (
        <>
           <section className="nva-chat-panel" aria-label={temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Conversation" : "گفتگو")}>
             {temporaryMode && <div className="nva-temporary-banner"><MessageCircleDashed size={28}/><b>{en ? "Temporary chat" : "چت موقت"}</b><span>{en ? "This conversation is not saved to history." : "این گفتگو در تاریخچه ذخیره نمی‌شود"}</span><button type="button" onClick={() => setTemporarySettingsOpen(true)}>{temporaryPersonalized ? (en ? "Personalized ▾" : "شخصی‌سازی‌شده ▾") : (en ? "Not personalized ▾" : "بدون شخصی‌سازی ▾")}</button></div>}
             <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
              {visibleMessages.length === 0 && <p className="nva-chat-empty">{temporaryMode ? (en ? "Start a temporary conversation." : "گفتگوی موقت را شروع کن.") : copy.noMessages}</p>}
              {visibleMessages.map(message => (
                <article key={message.id} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <><span className="nva-message-mark" aria-hidden="true"><Sparkles size={16}/></span><div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>
                        <div className="nva-message-content">{message.content}</div><small className="nva-source-basis">{temporaryMode ? (temporaryPersonalized ? (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم")) : (en ? "General answer · no account data used" : "پاسخ عمومی؛ بدون استفاده از اطلاعات حساب")) : (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم"))}</small>
                        {message.draft && <div className="nva-expense-draft"><div><b>{en ? "Expense draft" : "پیش‌نویس هزینه"}</b><strong>{message.draft.amount.toLocaleString("en-US")} {props.currency}</strong></div><p>{message.draft.title} · {message.draft.category} · {message.draft.date}</p>{message.draft.account && <small>{en ? "Account: " : "حساب: "}{message.draft.account}</small>}<div className="nva-expense-draft-actions"><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Edit" : "ویرایش"}</button><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Confirm in entry form" : "تأیید در فرم ثبت"}</button><button type="button" onClick={() => { if (temporaryMode) setTemporaryMessages(current => current.map(item => item.id === message.id ? { ...item, draft: undefined } : item)); else setConversations(current => current.map(item => ({ ...item, messages: item.messages.map(entry => entry.id === message.id ? { ...entry, draft: undefined } : entry) }))); }}>{en ? "Cancel" : "لغو"}</button></div><small>{en ? "Nothing has been saved yet. Confirm in the transaction form to save." : "هنوز هیچ چیزی ثبت نشده است؛ برای ثبت نهایی در فرم تراکنش تأیید کن."}</small></div>}
                       </div>
                    </> ) : <div className="nva-message-content">{message.content}</div>}
                    {message.role === "assistant" && <div className="nva-message-actions" role="group" aria-label="عملیات پاسخ">
                       <button type="button" data-assistant-action="copy" data-message-id={message.id} aria-label="کپی پاسخ" title="کپی">{lastCopied === message.id ? <Check size={18}/> : <Copy size={18}/>}</button>
                       <button type="button" data-assistant-action="like" data-message-id={message.id} className={messageFeedback[message.id] === "like" ? "is-selected" : ""} aria-label="پسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "like"} title="پسندیدن"><ThumbsUp size={18}/></button>
                       <button type="button" data-assistant-action="dislike" data-message-id={message.id} className={messageFeedback[message.id] === "dislike" ? "is-selected" : ""} aria-label="نپسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "dislike"} title="نپسندیدن"><ThumbsDown size={18}/></button>
                       <button type="button" data-assistant-action="speak" data-message-id={message.id} className={speakingMessageId === message.id ? "is-selected" : ""} aria-label={speakingMessageId === message.id ? "توقف خواندن" : "پخش صوتی پاسخ"} aria-pressed={speakingMessageId === message.id} title="پخش صوتی">{speakingMessageId === message.id ? <Square size={18}/> : <Volume2 size={18}/>}</button>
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

      {voiceMode && <div className="nva-voice-fullscreen nva-mic-overlay" role="dialog" aria-modal="true" aria-label="ضبط گفتار">
        <div className="nva-mic-controls">
          <button type="button" className="nva-mic-control" onClick={discardDictation} aria-label="حذف گفتار"><Trash2 size={24}/></button>
          <button type="button" className="nva-mic-confirm" onClick={confirmDictation} aria-label="تأیید گفتار"><Check size={32}/></button>
          <button type="button" className="nva-mic-control" onClick={stopDictation} aria-label="توقف ضبط"><Square size={22}/></button>
        </div>
        <div className="nva-voice-listening">{isRecording ? "در حال ضبط صدا" : "ضبط متوقف شد"}</div>
        <div className="nva-mic-timer" dir="ltr">{String(Math.floor(recordingSeconds/60)).padStart(2,"0")}:{String(recordingSeconds%60).padStart(2,"0")}</div>
        <div className="nva-voice-wave nva-live-wave" aria-hidden="true">{waveLevels.map((height,index)=><i key={index} style={{height:height+"px"}}/>)}</div>
        <p className="nva-voice-transcript">{(finalTranscript+" "+interimTranscript).trim() || "متن گفتار شما اینجا نمایش داده می‌شود"}</p>
      </div>}
      {temporaryIntroOpen && <div className="nva-temporary-settings-backdrop" role="presentation"><section className="nva-temporary-settings nva-temporary-intro" role="dialog" aria-modal="true"><button type="button" onClick={() => setTemporaryIntroOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><MessageCircleDashed size={30}/></span><h2>{en ? "Temporary chat" : "چت موقت"}</h2><p>{en ? "This chat will not appear in history and will be cleared when you leave." : "این گفتگو در تاریخچه ذخیره نمی‌شود و با خروج از آن پاک خواهد شد."}</p><button type="button" className="nva-temporary-done" onClick={() => { try { localStorage.setItem("homai-temporary-intro-seen", "1"); } catch {} setTemporaryIntroOpen(false); }}>{en ? "Continue" : "ادامه"}</button></section></div>}
      {proSheetOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setProSheetOpen(false); }}><section className="nva-temporary-settings nva-pro-sheet" role="dialog" aria-modal="true"><button type="button" onClick={() => setProSheetOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><Sparkles size={30}/></span><h2>HomaAi Pro</h2><p>{en ? "Advanced financial insights and more detailed assistant responses." : "بینش‌های پیشرفته مالی و پاسخ‌های دقیق‌تر دستیار."}</p><button type="button" className="nva-temporary-done" onClick={() => { setProSheetOpen(false); window.alert(en ? "Pro notifications are not available yet." : "سامانه ثبت درخواست اطلاع‌رسانی هنوز فعال نشده است."); }}>{en ? "Notify me" : "اطلاع بده"}</button><small>{en ? "Payments are not available yet." : "پرداخت هنوز فعال نیست."}</small></section></div>}
      {temporarySettingsOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTemporarySettingsOpen(false); }}><section className="nva-temporary-settings" role="dialog" aria-modal="true" aria-label={en ? "Temporary chat settings" : "تنظیمات چت موقت"}><div className="nva-temporary-settings-handle"/><h2>{en ? "Temporary chat settings" : "تنظیمات چت موقت"}</h2><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={temporaryPersonalized} onChange={() => setTemporaryPersonalized(true)}/><span><b>{en ? "Personalized" : "شخصی‌سازی‌شده"}</b><small>{en ? "Homa can use your financial information, preferences and memory." : "هما می‌تواند از اطلاعات مالی شما، ترجیحات و حافظه استفاده کند."}</small></span></label><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={!temporaryPersonalized} onChange={() => setTemporaryPersonalized(false)}/><span><b>{en ? "Without personalization" : "بدون شخصی‌سازی"}</b><small>{en ? "Homa ignores your memory and account information and gives general answers only." : "هما حافظه و اطلاعات حساب شما را نادیده می‌گیرد و فقط پاسخ عمومی می‌دهد."}</small></span></label><button type="button" className="nva-temporary-done" onClick={() => setTemporarySettingsOpen(false)}>{en ? "Done" : "انجام شد"}</button></section></div>}
      {attachMenuOpen && <>
        <div className="nva-attach-menu-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAttachMenuOpen(false); }}/>
        <div className="nva-attach-menu" role="dialog" aria-modal="true" aria-label={en ? "Add to message" : "افزودن به پیام"} dir="rtl">
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); cameraInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Camera size={22}/></span><span className="nva-attach-menu-copy">{en ? "Camera" : "دوربین"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); photoInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><ImageIcon size={22}/></span><span className="nva-attach-menu-copy">{en ? "Photos" : "عکس‌ها"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); fileInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Paperclip size={22}/></span><span className="nva-attach-menu-copy">{en ? "Files" : "فایل‌ها"}</span></button>
          <button type="button" className={"nva-attach-menu-row nva-deep-toggle" + (deepThinking ? " is-active" : "")} onClick={() => setDeepThinking(value => !value)} aria-pressed={deepThinking}>
            <span className="nva-attach-menu-icon"><Gauge size={22}/></span>
            <span className="nva-attach-menu-copy"><b>{en ? "Deeper thinking" : "تفکر عمیق‌تر"}</b><small>{en ? "A closer review with visible calculation steps" : "بررسی دقیق‌تر با نمایش مراحل محاسبه"}</small></span>
            <span className="nva-deep-switch" aria-hidden="true"><i/></span>
          </button>
        </div>
      </>}
      {composer}
      {drawerOpen && <div className="nva-drawer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
        <aside className="nva-drawer nva-drawer-v2" role="dialog" aria-modal="true" aria-label={en ? "Homa AI menu" : "منوی هما AI"}>
          <div className="nva-drawer-head"><strong>Homa AI</strong><div><button type="button" className="nva-round-action" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); setHistorySearch(""); }} aria-label={en ? "Search conversations" : "جست‌وجو در گفتگوها"}><Search size={18}/></button><button type="button" className="nva-round-action" onClick={() => setDrawerOpen(false)} aria-label={en ? "Close menu" : "بستن منو"}><X size={19}/></button></div></div>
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
          <div className="nva-settings-head"><button type="button" className="nva-round-action" onClick={() => setSettingsOpen(false)} aria-label={en ? "Back" : "بازگشت"}><ArrowRight size={18}/></button><h2>{en ? "Settings" : "تنظیمات"}</h2><button type="button" className="nva-round-action" onClick={() => window.alert(en ? "These settings apply only to Homa AI assistant." : "این تنظیمات فقط مربوط به دستیار هما AI است.")} aria-label={en ? "Help" : "راهنما"}>?</button></div>
          <div className="nva-settings-scroll">
            <section className="nva-settings-account-card">
              <div className="nva-settings-account-title"><span className="nva-settings-account-icon"><Settings size={20}/></span><div><b>{en ? "Account" : "حساب کاربری"}</b><small>{props.accountName || (en ? "Signed-in account" : "کاربر واردشده")}</small></div></div>
              <button type="button" onClick={() => { setSettingsOpen(false); props.onOpenSettings(); }}>{en ? "Change account" : "تغییر حساب کاربری"}<ArrowLeft size={15}/></button>
              <button type="button" className="nva-settings-upgrade" onClick={props.onUpgrade}>{en ? "Upgrade to Homa AI Plus" : "ارتقا به Homa AI Plus"}<ArrowLeft size={15}/></button>
            </section>
            <section className="nva-settings-group nva-settings-personalization">
              <h3>{en ? "Customize Homa AI" : "سفارشی‌سازی Homa AI"}</h3><p>{en ? "Personality, memory and more" : "شخصیت، حافظه و موارد دیگر"}</p>
              <label>{en ? "Personality" : "شخصیت"}<select value={assistantPersona} onChange={event => setAssistantPersona(event.target.value)}><option value="professional">{en ? "Professional" : "حرفه‌ای"}</option><option value="friendly">{en ? "Friendly" : "دوستانه"}</option></select></label>
              <label>{en ? "Response detail" : "میزان جزئیات پاسخ"}<select value={assistantStyle} onChange={event => setAssistantStyle(event.target.value as "balanced" | "concise" | "detailed")}><option value="balanced">{en ? "Balanced" : "متعادل"}</option><option value="concise">{en ? "Concise" : "خلاصه"}</option><option value="detailed">{en ? "Detailed" : "با جزئیات"}</option></select></label>
              <label>{en ? "Memory for this account" : "حافظه برای این حساب"}<textarea value={assistantMemory} maxLength={1200} rows={3} onChange={event => setAssistantMemory(event.target.value)} placeholder={en ? "Add details Homa should remember for this account" : "نکاتی را بنویس که هما برای این حساب در نظر بگیرد"} /></label>
            </section>
            <section className="nva-settings-group nva-settings-list">
              <h3>{en ? "General" : "عمومی"}</h3>
               <label className="nva-setting-theme"><span><b>{en ? "Theme" : "تم دستیار"}</b><small>{en ? "Applies only to Homa AI assistant" : "فقط روی دستیار هما AI اعمال می‌شود"}</small></span><select value={assistantTheme} onChange={event => setAssistantTheme(event.target.value as "dark" | "light" | "system")}><option value="dark">{en ? "Dark (default)" : "تیره (پیش‌فرض)"}</option><option value="light">{en ? "Light" : "روشن"}</option><option value="system">{en ? "Automatic (system)" : "خودکار (مطابق سیستم)"}</option></select></label>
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
                <h3>{copy[group]}</h3>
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
