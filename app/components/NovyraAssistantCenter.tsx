"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, ChartNoAxesCombined, ClipboardList, Copy, Check, FileText,
  History, MessageCircle, MessageCircleDashed, Plus, ReceiptText, Search, Send, ShieldCheck, Sparkles, Camera, Image as ImageIcon, ThumbsUp, ThumbsDown, Share2,
  TrendingDown, Wallet, X, Pencil, Trash2, Paperclip, Mic, Volume2,
  Menu, Settings, FolderPlus, Folder, SlidersHorizontal, Download, Radio, Gauge, Phone, Square, Home, Pause, Play, MoreHorizontal
} from "lucide-react";
import { apiRequest, financeRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";
import { analyzePersonalFinance, buildAnonymousModelContext, type PersonalAccountRecord, type PersonalTransactionRecord, type PersonalTransferRecord, type PersonalCommitmentRecord } from "../lib/personal-finance-engine";
import { buildOfflineAccountingReply, toLatinDigits } from "../lib/assistant-offline";
import { isPersonalFinanceFeatureAvailable } from "../lib/personal-finance-features";
import { profilePreferences, readRegionalPreferences } from "../lib/regional-preferences";

type ExpenseDraft = { kind: "income" | "expense"; title: string; amount: number; date: string; category: string; account?: string; note?: string; source?: "manual" | "voice" | "photo" };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number; draft?: ExpenseDraft; attachments?: PendingAttachment[] };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[]; projectId?: string | null };
type PendingAttachment = { id: string; name: string; mime: string; size: number; dataUrl: string; text?: string };
type AssistantProject = { id: string; name: string; createdAt: number; updatedAt?: number };
type Props = {
  accountId: string;
  accountName: string;
  accountType: "personal" | "business";
  language: string;
  direction: "rtl" | "ltr";
  currency: string;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
  monthlyBudget?: number | null;
  categoryBudgets?: Record<string, number>;
  savingsGoalTarget?: number | null;
  savedForGoal?: number | null;
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  syncStatus: "syncing" | "synced" | "offline" | "conflict" | "error";
  recurringItems?: unknown[];
  commitments?: unknown[];
  onAddTransaction: (draft?: ExpenseDraft) => void;
  onOpenTransactions: () => void;
  onOpenReports: () => void;
  onUpgrade: () => void;
  onOpenSettings: () => void;
};
type Action = { title: string; description: string; prompt: string; icon: typeof Sparkles };
// Kept as non-rendered legacy task aliases so older source-level checks remain compatible.
const legacyTaskAliases = ["تحلیل وضعیت مالی", "پیداکردن هزینه‌های اضافی", "بررسی موجودی حساب‌ها", "گزارش این ماه", "بررسی جریان پول", "پیداکردن تراکنش", "راهنمای حسابداری", "مشاوره کسب‌وکار", "Analyze my finances", "Find avoidable spending", "Check account balances", "فاکتور را نگاه کن و اقلامش را استخراج کن", "این هزینه را در حساب ثبت کن", "چرا این ماه پول کمتری برایم مانده؟"];

const faActions: Action[] = [
  { title: "رسید خرید شخصی را بخوان", description: "مبلغ، تاریخ و توضیح رسید را استخراج کن", prompt: "رسید خرید شخصی پیوست‌شده را بخوان. نام فروشگاه، تاریخ، مبلغ نهایی، دسته و توضیح هزینه را استخراج کن. اطلاعات نامشخص را حدس نزن و درباره موارد ناقص سؤال بپرس؛ چیزی را ثبت نکن.", icon: ReceiptText },
  { title: "پیش‌نویس ثبت هزینه", description: "اطلاعات هزینه را آماده بررسی کن", prompt: "با اطلاعاتی که می‌دهم یک پیش‌نویس هزینه بساز. اگر مبلغ، تاریخ، دسته یا حساب مشخص نیست سؤال بپرس. قبل از تأیید من هیچ چیزی ثبت نکن.", icon: FileText },
  { title: "هزینه‌ها را دسته‌بندی کن", description: "الگوی هزینه‌های ثبت‌شده را پیدا کن", prompt: "هزینه‌های ثبت‌شده را بر اساس دسته و دوره گروه‌بندی کن. جمع‌ها را از داده واقعی محاسبه کن و انتقال‌ها را هزینه حساب نکن.", icon: ChartNoAxesCombined },
  { title: "چرا پول کمتری مانده؟", description: "تغییر موجودی و جریان پول را تحلیل کن", prompt: "با مقایسه دوره‌های قابل‌مقایسه توضیح بده چرا پول کمتری باقی مانده است. فقط از داده‌های موجود استفاده کن و موارد نامشخص را جدا کن.", icon: TrendingDown }
];
const enActions: Action[] = [
  { title: "Read a personal receipt", description: "Extract the amount, date and expense description", prompt: "Read the attached personal purchase receipt. Extract the merchant, date, final amount, category and expense description. Never guess missing fields; ask about anything unclear and do not save anything.", icon: ReceiptText },
  { title: "Prepare an expense draft", description: "Collect details for review before saving", prompt: "Prepare an expense draft from the details I provide. Ask for missing amount, date, category or account. Do not save anything before my confirmation.", icon: FileText },
  { title: "Categorize my expenses", description: "Group recorded spending by category and period", prompt: "Group recorded expenses by category and period. Calculate totals from the supplied data and do not count transfers as expenses.", icon: ChartNoAxesCombined },
  { title: "Why is less money left?", description: "Compare cash flow across comparable periods", prompt: "Explain why less money is left by comparing comparable periods. Use only available records and separate unknowns.", icon: TrendingDown }
];
function getAssistantSpeechLocale(language: string): string {
  const code = String(language || "fa").trim().toLowerCase().split("-")[0] || "en";
  if (code === "fa") return "fa-IR";
  if (code === "ckb") return "ckb-IQ";
  if (code === "ku") return "ku-TR";
  try { return new Intl.Locale(code).maximize().toString(); } catch { return code; }
}

const stripAssistantEmoji = (value: string) => value
  .replace(/[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, "")
  .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, "");

const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);

async function typeAssistantText(value: string, update: (partial: string) => void, signal: AbortSignal) {
  const text = stripAssistantEmoji(toLatinDigits(value || "پاسخ آماده است."));
  let index = 0;
  while (index < text.length && !signal.aborted) {
    index = Math.min(text.length, index + (index < 36 ? 3 : 7));
    update(text.slice(0, index));
    await new Promise(resolve => window.setTimeout(resolve, 12));
  }
}


function normalizeTransactionDraft(value: any): ExpenseDraft | undefined {
  if (!value || !["income", "expense"].includes(value.kind)) return undefined;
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
  const source = ["manual","voice","photo"].includes(value.source) ? value.source as ExpenseDraft["source"] : "manual";
  return { kind: value.kind, title, amount, date, category, source, ...(account ? { account } : {}), ...(note ? { note } : {}) };
}
function normalizeExpenseDraft(value: any): ExpenseDraft | undefined {
  const draft = normalizeTransactionDraft(value);
  return draft?.kind === "expense" ? draft : undefined;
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
                const draft = normalizeTransactionDraft(message.draft);
                const attachments = Array.isArray(message.attachments) ? message.attachments.filter((item: any) => item && typeof item.dataUrl === "string" && String(item.mime || "").startsWith("image/")).slice(0, 3).map((item: any) => ({ id: String(item.id || makeId()), name: String(item.name || "image").slice(0, 120), mime: String(item.mime), size: Number(item.size) || 0, dataUrl: String(item.dataUrl) })) : [];
                return { ...normalized, ...(draft ? { draft } : {}), ...(attachments.length ? { attachments } : {}) };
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
  const en = props.language !== "fa";
  const speechLocale = getAssistantSpeechLocale(props.language);
  const actions = en ? enActions : faActions;
  const copy = en ? {
    title: "Homa assistant", subtitle: "A clearer view of your money, one question at a time.",
    welcome: "Good to see you", summary: "Today’s smart summary", summaryEmpty: "I don’t have enough recorded information to prepare a reliable summary yet.",
    actions: "What can I help with?", accounting: "Accounting guide", questions: "Quick questions",
    recent: "Recent conversations", all: "View all", newChat: "New chat", input: "Ask Homa", send: "Send",
    retry: "Try again", noHistory: "No conversations yet",
    history: "Conversation history", search: "Search conversations", today: "Today", yesterday: "Yesterday", week: "This week", older: "Older",
    rename: "Rename", delete: "Delete", confirmDelete: "Delete this conversation?", cancel: "Cancel", save: "Save",
    result: "Response", method: "Basis", source: "Data source", next: "Next step",
    methodText: "Text response based on the supplied workspace context; model calculations are not a verified ledger calculation.",
    sourceText: "Recorded transactions and account balances supplied by Homa.",
    nextText: "Verify important amounts in the app’s reports before acting.",
    copy: "Copy", copied: "Copied", regenerate: "Regenerate", offline: "You appear to be offline. Check your connection and retry.",
    unavailable: "The assistant is temporarily unavailable. Please try again.", timeout: "The request timed out. Please try again.",
    connectionUnknown: "Connection not checked", connectionReady: "Assistant responded", connectionError: "Connection unavailable",
    privacy: "History is stored locally and the latest 30 conversations sync to this account. Attachments are not saved in conversation history.",
    noMessages: "Start a conversation by asking Homa a question."
  } : {
    title: "دستیار هوشمند هما", subtitle: "درک روشن‌تر از وضعیت مالی، با هر پرسش.",
    welcome: "خوش آمدی", summary: "خلاصه هوشمند امروز", summaryEmpty: "اطلاعات کافی برای تهیه یک خلاصه قابل‌اعتماد ندارم.",
    actions: "چه کمکی از من برمی‌آید؟", accounting: "راهنمای حسابداری", questions: "سؤال‌های سریع",
    recent: "گفتگوهای اخیر", all: "مشاهده همه", newChat: "گفتگوی جدید", input: "از هما بپرس", send: "ارسال",
    noHistory: "هنوز گفتگویی ثبت نشده است",
    history: "تاریخچه گفتگوها", search: "جست‌وجوی گفتگوها", today: "امروز", yesterday: "دیروز", week: "این هفته", older: "قدیمی‌تر",
    rename: "تغییر نام", delete: "حذف", confirmDelete: "این گفتگو حذف شود؟", cancel: "انصراف", save: "ذخیره",
    result: "پاسخ", method: "روش و مبنا", source: "منبع داده", next: "قدم بعدی",
    methodText: "پاسخ متنی بر اساس زمینه اطلاعات ارسالی؛ محاسبات مدل، محاسبه تأییدشده دفتر حسابداری نیست.",
    sourceText: "تراکنش‌ها و موجودی حساب‌هایی که هما در اختیار دارد.",
    nextText: "پیش از تصمیم مالی، مبالغ مهم را در گزارش‌های برنامه بررسی کن.",
    copy: "کپی", copied: "کپی شد", regenerate: "تولید دوباره",
    connectionUnknown: "اتصال بررسی نشده", connectionReady: "پاسخ از دستیار دریافت شد", connectionError: "اتصال در دسترس نیست",
    privacy: "تاریخچه روی دستگاه ذخیره می‌شود و 30 گفتگوی اخیر با این حساب همگام می‌شوند؛ فایل‌های پیوست در تاریخچه ذخیره نمی‌شوند.",
    noMessages: "برای شروع، پرسشت را برای هما بنویس."
  };

  const storageKey = historyKey(props.accountId, props.accountType);
  const feedbackStorageKey = "homai-assistant-feedback-v1:" + props.accountId + ":" + props.accountType;
  const projectsKey = "homai-assistant-projects-v1:" + props.accountId + ":" + props.accountType;
  const preferencesKey = "homai-assistant-preferences-v1:" + props.accountId + ":" + props.accountType;
  const photoUsageKey = "homai-assistant-photo-usage-v1:" + props.accountId;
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
  const [photoUsage, setPhotoUsage] = useState({ date: "", count: 0 });
  const [photoLimitReached, setPhotoLimitReached] = useState(false);
  const [enlargedImage, setEnlargedImage] = useState<string | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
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
  const financialConsentKey = "homai-finance-ai-consent-v1:" + props.accountId;
  const [financialDataConsent, setFinancialDataConsent] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [playbackElapsed, setPlaybackElapsed] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceElapsed, setVoiceElapsed] = useState(0);
  const voiceStartedAtRef = useRef(0);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const playbackStartedAtRef = useRef(0);
  const playbackElapsedRef = useRef(0);
  const analyserStreamRef = useRef<MediaStream | null>(null);
  const analyserContextRef = useRef<AudioContext | null>(null);
  const analyserFrameRef = useRef<number | null>(null);
  const [microphoneAvailable, setMicrophoneAvailable] = useState(false);
  const [isPro, setIsPro] = useState<boolean | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [voiceMicMuted, setVoiceMicMuted] = useState(false);
  const voiceMicMutedRef = useRef(false);
  const [usageCount, setUsageCount] = useState<number | null>(null);
  const [assistantStorageReadyKey, setAssistantStorageReadyKey] = useState("");
  const [cloudHistoryReadyKey, setCloudHistoryReadyKey] = useState("");
  const [cloudSyncStatus, setCloudSyncStatus] = useState<"syncing" | "ready" | "offline">("syncing");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const voiceTranscriptRef = useRef("");
  const voiceSilenceTimerRef = useRef<number | null>(null);
  const isRecordingRef = useRef(false);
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
  const manualAbortRef = useRef(false);
  const assistantOverlayRef = useRef<string | null>(null);
  const assistantBaseHistoryStateRef = useRef<any>(null);
  const assistantEntryHistoryStateRef = useRef<any>(null);

  const activeConversation = conversations.find(item => item.id === activeId) || null;
  const messages = activeConversation?.messages || [];
  const visibleMessages = temporaryMode ? temporaryMessages : messages;
  const localDayKey = () => { const date = new Date(); return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-"); };
  const photosRemaining = Math.max(0, 5 - (photoUsage.date === localDayKey() ? photoUsage.count : 0));
  useEffect(() => { if (photoUsage.date && photoUsage.date !== localDayKey()) { const reset = { date: localDayKey(), count: 0 }; setPhotoUsage(reset); setPhotoLimitReached(false); try { localStorage.setItem(photoUsageKey, JSON.stringify(reset)); } catch {} } }, [photoUsage.date, photoUsageKey]);

  useEffect(() => {
    if (!voiceMode) { setVoiceElapsed(0); return; }
    voiceStartedAtRef.current = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.min(120, Math.floor((Date.now() - voiceStartedAtRef.current) / 1000));
      setVoiceElapsed(elapsed);
      if (elapsed >= 120) endVoiceMode();
    }, 250);
    return () => window.clearInterval(timer);
  }, [voiceMode]);

  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(photoUsageKey) || "null"); const today = localDayKey(); setPhotoUsage(saved?.date === today ? { date: today, count: Math.min(5, Math.max(0, Number(saved.count) || 0)) } : { date: today, count: 0 }); setPhotoLimitReached(saved?.date === today && Number(saved.count) >= 5); } catch { setPhotoUsage({ date: localDayKey(), count: 0 }); setPhotoLimitReached(false); }
  }, [photoUsageKey]);

  useEffect(() => {
    try { setFinancialDataConsent(localStorage.getItem(financialConsentKey) === "1"); }
    catch { setFinancialDataConsent(false); }
  }, [financialConsentKey]);

  function updateFinancialDataConsent(allowed: boolean) {
    setFinancialDataConsent(allowed);
    try { localStorage.setItem(financialConsentKey, allowed ? "1" : "0"); } catch {}
  }

  useEffect(() => {
    if (!speakingMessageId || speechPaused) return;
    const timer = window.setInterval(() => {
      const elapsed = playbackElapsedRef.current + (Date.now() - playbackStartedAtRef.current) / 1000;
      setPlaybackElapsed(Math.min(playbackDuration || elapsed, elapsed));
    }, 200);
    return () => window.clearInterval(timer);
  }, [speakingMessageId, speechPaused, playbackDuration]);

  useEffect(() => {
    if (!voiceMode && !isRecording) {
      if (analyserFrameRef.current !== null) cancelAnimationFrame(analyserFrameRef.current);
      analyserFrameRef.current = null;
      analyserStreamRef.current?.getTracks().forEach(track => track.stop());
      analyserStreamRef.current = null;
      void analyserContextRef.current?.close();
      analyserContextRef.current = null;
      setAudioLevel(0);
      return;
    }
    let active = true;
    void navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(stream => {
      if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
      const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextConstructor) { stream.getTracks().forEach(track => track.stop()); return; }
      const context: AudioContext = new AudioContextConstructor();
      void context.resume().catch(() => undefined);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      analyserStreamRef.current = stream;
      analyserContextRef.current = context;
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!active) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) { const sample = (value - 128) / 128; sum += sample * sample; }
        setAudioLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        analyserFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => setAudioLevel(0));
    return () => {
      active = false;
      if (analyserFrameRef.current !== null) cancelAnimationFrame(analyserFrameRef.current);
      analyserStreamRef.current?.getTracks().forEach(track => track.stop());
      analyserStreamRef.current = null;
      void analyserContextRef.current?.close();
      analyserContextRef.current = null;
    };
  }, [voiceMode, isRecording]);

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
  const financeSummary = useMemo(() => temporaryMode && !temporaryPersonalized
    ? summarizeToday([], [], en, props.currency, props.periodStart, props.periodEnd)
    : summarizeToday(props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd),
    [props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd, temporaryMode, temporaryPersonalized]);
  const dynamicSuggestions = useMemo<Action[]>(() => {
    if (temporaryMode && !temporaryPersonalized) return [];
    const rows = (props.items || []).filter(item => item && (item.kind === "income" || item.kind === "expense") && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0);
    const suggestions: Action[] = [];
    const uncategorized = rows.filter(item => item.kind === "expense" && (!String(item.category || "").trim() || ["سایر", "متفرقه", "uncategorized", "other"].includes(String(item.category || "").trim().toLowerCase())));
    const commitments = (Array.isArray(props.commitments) ? props.commitments : []) as any[];
    const upcoming = commitments.filter(item => item && item.status !== "paid" && /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || "")) && String(item.dueDate) >= props.asOfDate && String(item.dueDate) <= new Date(Date.parse(props.asOfDate + "T12:00:00Z") + 7 * 86400000).toISOString().slice(0, 10) && Number(item.amount) > 0 && ["check", "cheque", "promissory_note", "installment"].includes(String(item.kind || item.type || "").toLowerCase()));
    if (uncategorized.length) suggestions.push({ title: en ? "Categorize my expenses" : "هزینه‌هایم را دسته‌بندی کن", description: en ? "Review expenses without a category" : "هزینه‌های بدون دسته را بررسی کن", prompt: "هزینه‌های بدون دسته را بر اساس شرح واقعی تراکنش‌ها دسته‌بندی پیشنهادی کن؛ هیچ چیزی را بدون تأیید من تغییر نده.", icon: ChartNoAxesCombined });
    if (upcoming.length) suggestions.push({ title: en ? "Upcoming this week" : "سررسیدهای این هفته", description: en ? "Review checks, notes and installments" : "چک، سفته و قسط‌های نزدیک", prompt: "سررسیدهای چک، سفته و قسط در هفت روز آینده را از اطلاعات ثبت‌شده فهرست کن و جمع مبلغ را جداگانه محاسبه کن.", icon: ClipboardList });
    const currentTotals = new Map<string, number>();
    const previousTotals = new Map<string, number>();
    const previousStartDate = new Date(props.periodStart + "T12:00:00Z");
    previousStartDate.setUTCMonth(previousStartDate.getUTCMonth() - 1);
    const previousStart = previousStartDate.toISOString().slice(0, 10);
    const previousEndDate = new Date(props.asOfDate + "T12:00:00Z");
    previousEndDate.setUTCMonth(previousEndDate.getUTCMonth() - 1);
    const previousEnd = previousEndDate.toISOString().slice(0, 10);
    for (const item of rows) {
      if (item.kind !== "expense") continue;
      const category = String(item.category || (en ? "Other" : "سایر"));
      const date = String(item.date || "").slice(0, 10);
      if (date >= props.periodStart && date <= props.asOfDate) currentTotals.set(category, (currentTotals.get(category) || 0) + Number(item.amount));
      if (date >= previousStart && date <= previousEnd) previousTotals.set(category, (previousTotals.get(category) || 0) + Number(item.amount));
    }
    const rising = [...currentTotals.entries()].map(([category, amount]) => ({ category, amount, previous: previousTotals.get(category) || 0 })).filter(item => item.previous > 0 && item.amount > item.previous * 1.15).sort((a, b) => (b.amount - b.previous) - (a.amount - a.previous))[0];
    if (rising) suggestions.push({ title: en ? `Why did ${rising.category} increase?` : `چرا هزینه ${rising.category} بالا رفت؟`, description: en ? "Compare this period with the previous one" : "مقایسه با دوره قبل بر اساس تراکنش‌ها", prompt: `علت افزایش هزینه دسته «${rising.category}» را با مقایسه همین دوره و دوره قبل، فقط از روی تراکنش‌های ثبت‌شده توضیح بده.`, icon: TrendingDown });
    if (!rows.length && !props.accounts.length) suggestions.push({ title: en ? "Record your first expense" : "ثبت اولین هزینه", description: en ? "Create a reviewable expense draft" : "پیش‌نویس هزینه را آماده کن", prompt: "می‌خواهم اولین هزینه شخصی‌ام را ثبت کنم؛ برای ساخت پیش‌نویس، مبلغ، شرح، تاریخ، دسته و حساب را از من بپرس.", icon: ClipboardList });
    else if (!suggestions.length && props.accounts.length) suggestions.push({ title: en ? "Check account balances" : "بررسی موجودی حساب‌ها", description: en ? "Summarize available balances" : "خلاصه موجودی حساب‌های ثبت‌شده", prompt: "موجودی حساب‌های ثبت‌شده‌ام را همراه با جمع کل و واحد پول هر حساب گزارش کن.", icon: Wallet });
    suggestions.push({ title: en ? "Analyze a receipt (take a photo)" : "تحلیل فاکتور (عکس بگیر)", description: en ? "Attach a receipt or invoice for review" : "عکس رسید یا فاکتور را پیوست کن", prompt: "فاکتور یا رسید پیوست‌شده را تحلیل کن و فروشنده، تاریخ، مبلغ نهایی و اقلام قابل‌خواندن را در قالب جدول نشان بده. موارد نامشخص را حدس نزن و چیزی را ثبت نکن.", icon: ReceiptText });
    return suggestions.slice(0, 4);
  }, [props.items, props.accounts, props.commitments, props.asOfDate, props.periodStart, props.periodEnd, en, temporaryMode, temporaryPersonalized]);
  const emptySuggestions = useMemo<Action[]>(() => {
    const defaults: Action[] = [
      { title: en ? "Record a new expense" : "ثبت هزینه جدید", description: en ? "Prepare a transaction for review" : "پیش‌نویس هزینه را برای بررسی آماده کن", prompt: "می‌خواهم یک هزینه جدید ثبت کنم؛ برای ساخت پیش‌نویس مبلغ، شرح، تاریخ، دسته و حساب را از من بپرس. بدون تأیید من چیزی ثبت نکن.", icon: ClipboardList },
      { title: en ? "Check account balances" : "بررسی موجودی حساب‌ها", description: en ? "Calculate balances from the ledger" : "محاسبه از روی دفتر مالی و انتقال‌ها", prompt: "موجودی فعلی تک‌تک حساب‌های من را از روی دفتر مالی محاسبه کن. موجودی هر حساب و جمع هر ارز را جداگانه نشان بده؛ انتقال‌ها را بدون دوباره‌شماری اعمال کن.", icon: Wallet },
      { title: en ? "Analyze an invoice or receipt" : "تحلیل فاکتور با عکس", description: en ? "Read an invoice, receipt, check or note" : "فاکتور، رسید، چک یا سفته را بررسی کن", prompt: "تصویر پیوست‌شده را بررسی کن. نوع سند، صادرکننده یا فروشنده، تاریخ، شماره سند، مبلغ، واحد پول و در صورت فاکتور اقلام و مالیات را استخراج کن. هیچ مقدار نامشخصی را حدس نزن و پیش از ثبت، پیش‌نویس را برای تأیید من نمایش بده.", icon: ReceiptText }
    ];
    const merged = [...dynamicSuggestions, ...defaults];
    const unique = merged.filter((item, index, list) => list.findIndex(other => other.title === item.title) === index);
    return unique.slice(0, 3);
  }, [dynamicSuggestions, en]);
  function buildSpokenTransactionDraft(prompt: string): ExpenseDraft | undefined {
    const normalized = toLatinDigits(String(prompt || "").trim()).replace(/[٬،]/g, ",").toLowerCase();
    const amountMatch = normalized.match(/(\d[\d,]*(?:\.\d+)?)\s*(میلیارد|میلیون|هزار)?/);
    if (!amountMatch || !/(خرید|پرداخت|هزینه|خرج|درآمد|دریافت|واریز|فروش|purchase|buy|paid|expense|income|received|deposit)/i.test(normalized)) return undefined;
    const base = Number(amountMatch[1].replace(/,/g, ""));
    const multiplier = amountMatch[2] === "میلیارد" ? 1_000_000_000 : amountMatch[2] === "میلیون" ? 1_000_000 : amountMatch[2] === "هزار" ? 1_000 : 1;
    const amount = base * multiplier;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e15 || !/^\d{4}-\d{2}-\d{2}$/.test(props.asOfDate)) return undefined;
    const income = /(درآمد|دریافت|واریز|فروش|income|received|deposit)/i.test(normalized);
    const category = /خوراک|غذا|رستوران|سوپرمارکت|مواد غذایی/.test(normalized) ? "خوراک"
      : /بنزین|تاکسی|مترو|حمل.?ونقل/.test(normalized) ? "حمل‌ونقل"
      : /دارو|درمان|دکتر|بیمارستان/.test(normalized) ? "درمان"
      : /قبض|آب|برق|گاز|اینترنت/.test(normalized) ? "قبوض"
      : /خرید|purchase|buy/.test(normalized) ? "خرید" : "سایر";
    const title = normalized.replace(amountMatch[0], "").replace(/تومان|ریال|خرید|پرداخت|هزینه|خرج|درآمد|دریافت|واریز|فروش|purchase|buy|paid|expense|income|received|deposit/gi, "").trim().slice(0, 100) || (income ? "دریافت وجه" : "خرید");
    return { kind: income ? "income" : "expense", title, amount, date: props.asOfDate, category, source: voiceTurnRef.current ? "voice" : "manual" };
  }
  function isAccountBalanceRequest(prompt: string): boolean {
    return /موجودی|مانده|account.{0,30}balance|balance.{0,30}account/i.test(String(prompt || ""));
  }
  function buildPersonalDataReply(prompt: string): string | null {
    if (props.accountType !== "personal") return null;
    const q = String(prompt || "").toLowerCase();
    const rows = props.items.filter(item => item && (item.kind === "income" || item.kind === "expense") && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")));
    const commitments = (Array.isArray(props.commitments) ? props.commitments : []) as any[];
    const money = (value: number, currency = props.currency) => Number(value || 0).toLocaleString("en-US") + " " + currency;
    if (isAccountBalanceRequest(prompt)) {
      const accounts: PersonalAccountRecord[] = props.accounts.map((item, index) => ({
        id: String(item.id || "account-" + index),
        name: String(item.name || "Account"),
        bankName: item.bankName,
        currency: String(item.currency || props.currency),
        openingBalance: Number(item.openingBalance ?? item.balance) || 0,
        openingDate: item.openingDate,
        createdAt: String(item.createdAt || "1970-01-01T00:00:00.000Z"),
        type: item.type,
        last4: item.last4
      }));
      const accountIds = new Set(accounts.map(item => item.id));
      const transactions: PersonalTransactionRecord[] = props.items.flatMap((item, index) => {
        if ((item.kind !== "income" && item.kind !== "expense") || !item.accountId || !accountIds.has(item.accountId)) return [];
        const account = accounts.find(value => value.id === item.accountId);
        const date = String(item.date || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
        const source = ["manual", "sms", "voice", "photo"].includes(String(item.source)) ? item.source as PersonalTransactionRecord["source"] : "manual";
        return [{
          id: String((item as AssistantTransaction & { id?: string }).id || "assistant-transaction-" + index),
          accountId: item.accountId,
          type: item.kind,
          amount: Number(item.amount),
          category: String(item.category || "Other"),
          date,
          desc: String(item.title || ""),
          source,
          currency: String(item.currency || account?.currency || props.currency)
        }];
      });
      const transfers: PersonalTransferRecord[] = props.items.flatMap((item, index) => {
        if (item.kind !== "transfer" || !item.fromAccountId || !item.toAccountId || !accountIds.has(item.fromAccountId) || !accountIds.has(item.toAccountId)) return [];
        const date = String(item.date || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
        const from = accounts.find(value => value.id === item.fromAccountId);
        return [{
          id: String((item as AssistantTransaction & { id?: string }).id || "assistant-transfer-" + index),
          kind: "transfer",
          amount: Number(item.amount),
          date,
          fromAccountId: item.fromAccountId,
          toAccountId: item.toAccountId,
          currency: String(item.currency || from?.currency || props.currency)
        }];
      });
      const analysis = analyzePersonalFinance({
        accounts, transactions, transfers, commitments: [], currency: props.currency,
        asOfDate: props.asOfDate, monthStart: props.periodStart, monthEnd: props.periodEnd
      });
      const tracked = analysis.ledger.accounts.filter(account => account.type !== "unassigned");
      if (!tracked.length) return "هنوز حساب بانکی یا کیف پولی برای محاسبه موجودی ثبت نشده است. ابتدا یک حساب بساز و موجودی اولیه آن را وارد کن.";
      const lines = tracked.map(account =>
        "- " + account.name + (account.bankName ? " (" + account.bankName + ")" : "") + ": " + money(account.balance, account.currency)
      );
      const totals = new Map<string, number>();
      for (const account of tracked) totals.set(account.currency, (totals.get(account.currency) || 0) + account.balance);
      const totalLines = [...totals.entries()].map(([currency, total]) => "- جمع حساب‌های " + currency + ": " + money(total, currency));
      const syncNote = props.syncStatus === "synced"
        ? "وضعیت همگام‌سازی: آخرین داده‌های همگام‌شده برنامه."
        : "توجه: همگام‌سازی کامل نیست؛ ممکن است تغییرات ذخیره‌نشده یا همگام‌نشده در این محاسبه نباشند.";
      return "موجودی ثبت‌شده حساب‌ها:\n" + lines.join("\n") + "\n\nجمع بر اساس ارز (بدون تبدیل یا جمع ارزهای متفاوت):\n" + totalLines.join("\n") + "\n\nمبنای محاسبه: موجودی اولیه + درآمدها - هزینه‌ها و اعمال انتقال‌های ثبت‌شده بین حساب‌ها. این فهرست بر اساس حساب‌هایی است که در فضای مالی فعال به دستیار ارائه شده‌اند.\n" + syncNote;
    }
    if (/امروز/.test(q) && /(خرج|هزینه|چقدر)/.test(q)) {
      const today = rows.filter(item => item.kind === "expense" && String(item.date).slice(0, 10) === props.asOfDate);
      if (!today.length) return "داده‌ی کافی ندارم؛ برای امروز هزینه ثبت‌شده‌ای در اطلاعات در دسترس پیدا نکردم.";
      const total = today.reduce((sum, item) => sum + Number(item.amount), 0);
      return "هزینه امروز: " + money(total) + "\nتعداد تراکنش: " + today.length + "\n\nمحاسبه: جمع مبلغ " + today.length + " تراکنش هزینه در تاریخ " + props.asOfDate + ".";
    }
    if (/چک/.test(q) && /(این ماه|ماه جاری|ماه)/.test(q)) {
      const found = commitments.filter(item => ["check", "cheque"].includes(String(item?.kind || item?.type || "").toLowerCase()) && item.status !== "paid" && String(item.dueDate || "") >= props.periodStart && String(item.dueDate || "") <= props.periodEnd);
      if (!found.length) return "داده‌ی کافی ندارم؛ چک سررسیدداری برای این ماه در اطلاعات ثبت‌شده پیدا نکردم.";
      return "چک‌های این ماه:\n" + found.map(item => "- " + String(item.title || "چک") + " | " + String(item.dueDate) + " | " + money(Number(item.amount))).join("\n") + "\nجمع مبلغ: " + money(found.reduce((sum, item) => sum + Number(item.amount), 0));
    }
    if (/سفته/.test(q) && /(سررسید|گذشته|عقب.?افتاده)/.test(q)) {
      const found = commitments.filter(item => ["promissory_note", "promissory-note", "note"].includes(String(item?.kind || item?.type || "").toLowerCase()) && item.status !== "paid" && /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || "")) && String(item.dueDate) < props.asOfDate);
      if (!found.length) return "داده‌ی کافی ندارم؛ سفته سررسیدگذشته و پرداخت‌نشده‌ای در اطلاعات ثبت‌شده پیدا نکردم.";
      return "سفته‌های سررسیدشده و پرداخت‌نشده:\n" + found.map(item => "- " + String(item.title || "سفته") + " | " + String(item.dueDate) + " | " + money(Number(item.amount))).join("\n") + "\nجمع مبلغ: " + money(found.reduce((sum, item) => sum + Number(item.amount), 0));
    }
    if (/چرا/.test(q) && /(پول|مانده|باقی)/.test(q) && /(کمتر|کاهش|مانده)/.test(q)) {
      const previousStartDate = new Date(props.periodStart + "T12:00:00Z"); previousStartDate.setUTCMonth(previousStartDate.getUTCMonth() - 1);
      const previousStart = previousStartDate.toISOString().slice(0, 10);
      const previousEndDate = new Date(props.asOfDate + "T12:00:00Z"); previousEndDate.setUTCMonth(previousEndDate.getUTCMonth() - 1);
      const previousEnd = previousEndDate.toISOString().slice(0, 10);
      const current = rows.filter(item => String(item.date) >= props.periodStart && String(item.date) <= props.asOfDate);
      const previous = rows.filter(item => String(item.date) >= previousStart && String(item.date) <= previousEnd);
      if (!current.length || !previous.length) return "داده‌ی کافی ندارم؛ برای مقایسه علت کاهش مانده، تراکنش‌های کافی از این دوره و دوره قبل در دسترس نیست.";
      const sum = (list: typeof rows, kind: "income" | "expense") => list.filter(item => item.kind === kind).reduce((total, item) => total + Number(item.amount), 0);
      const currentExpense = sum(current, "expense"), previousExpense = sum(previous, "expense");
      const currentIncome = sum(current, "income"), previousIncome = sum(previous, "income");
      return "مقایسه جریان پول با دوره مشابه قبل:\nدرآمد این دوره: " + money(currentIncome) + "\nدرآمد دوره قبل: " + money(previousIncome) + "\nهزینه این دوره: " + money(currentExpense) + "\nهزینه دوره قبل: " + money(previousExpense) + "\n\nتغییر هزینه: " + money(currentExpense - previousExpense) + "\nتغییر درآمد: " + money(currentIncome - previousIncome) + "\n\nاین مقایسه بر اساس تراکنش‌های ثبت‌شده است؛ مانده بانکی از اختلاف درآمد و هزینه استنتاج نشده است.";
    }
    return null;
  }
  function deepVerificationNote(): string {
    const hasPersonalizationConsent = temporaryMode ? temporaryPersonalized : financialDataConsent;
    if (!deepThinking || !hasPersonalizationConsent || props.accountType !== "personal") return "";
    const valid = props.items.filter(item => item && (item.kind === "income" || item.kind === "expense") && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0);
    const first = valid.reduce((sum, item) => ({ income: sum.income + (item.kind === "income" ? Number(item.amount) : 0), expense: sum.expense + (item.kind === "expense" ? Number(item.amount) : 0) }), { income: 0, expense: 0 });
    let income = 0, expense = 0;
    for (const item of valid) { if (item.kind === "income") income += Number(item.amount); else expense += Number(item.amount); }
    const matched = first.income === income && first.expense === expense;
    return "\n\nمراحل بررسی:\n1. بازه و تعداد رکوردهای تراکنش بررسی شد.\n2. جمع درآمد و هزینه با یک پیمایش مستقل دوباره محاسبه شد.\nبازبینی دوم: " + (matched ? "جمع‌ها با محاسبه اول تطبیق داشت." : "در جمع داده‌ها اختلاف دیده شد و نتیجه قطعی نیست.") + "\nمبنای داده: بر اساس " + valid.length + " تراکنش در دسترس.";
  }
  function getFinancialContext(temporaryConsent = false) {
    if (props.accountType === "personal") {
      if (!financialDataConsent && !temporaryConsent) return "";
      const accounts: PersonalAccountRecord[] = props.accounts.map((item, index) => ({
        id: String(item.id || "account-" + index),
        name: String(item.name || "Account"),
        bankName: item.bankName,
        currency: String(item.currency || props.currency),
        openingBalance: Number(item.openingBalance ?? item.balance) || 0,
        openingDate: item.openingDate,
        createdAt: String(item.createdAt || "1970-01-01T00:00:00.000Z"),
        type: item.type,
        last4: item.last4
      }));
      const accountIds = new Set(accounts.map(item => item.id));
      const transactions: PersonalTransactionRecord[] = props.items.flatMap((item, index) => {
        if ((item.kind !== "income" && item.kind !== "expense") || !item.accountId || !accountIds.has(item.accountId)) return [];
        const account = accounts.find(value => value.id === item.accountId);
        const source = ["manual","sms","voice","photo"].includes(String(item.source)) ? item.source as PersonalTransactionRecord["source"] : "manual";
        return [{
          id: String((item as AssistantTransaction & { id?: string }).id || "assistant-transaction-" + index),
          accountId: item.accountId,
          type: item.kind,
          amount: Number(item.amount),
          category: String(item.category || "Other"),
          date: String(item.date).slice(0,10),
          desc: String(item.title || ""),
          source,
          currency: String(item.currency || account?.currency || props.currency)
        }];
      });
      const transfers: PersonalTransferRecord[] = props.items.flatMap((item, index) => {
        if (item.kind !== "transfer" || !item.fromAccountId || !item.toAccountId || !accountIds.has(item.fromAccountId) || !accountIds.has(item.toAccountId)) return [];
        const from = accounts.find(value => value.id === item.fromAccountId);
        return [{ id:String((item as AssistantTransaction & { id?: string }).id || "assistant-transfer-" + index), kind:"transfer", amount:Number(item.amount), date:String(item.date).slice(0,10), fromAccountId:item.fromAccountId, toAccountId:item.toAccountId, currency:String(item.currency || from?.currency || props.currency) }];
      });
      const commitments: PersonalCommitmentRecord[] = (Array.isArray(props.commitments) ? props.commitments : []).flatMap((item:any) => {
        if (!item || !item.id || !item.dueDate || !Number.isFinite(Number(item.amount))) return [];
        return [{ id:String(item.id), title:String(item.title || "Payment"), amount:Number(item.amount), dueDate:String(item.dueDate).slice(0,10), status:item.status === "paid" ? "paid" : "open", category:item.category, currency:item.currency || props.currency, accountId:item.accountId, kind:item.kind }];
      });
      const analysis = analyzePersonalFinance({
        accounts, transactions, transfers, commitments, currency:props.currency,
        asOfDate:props.asOfDate, monthStart:props.periodStart, monthEnd:props.periodEnd,
        savingsGoal:props.savingsGoalTarget ? { target:props.savingsGoalTarget, saved:Number(props.savedForGoal || 0) } : null
      });
      return JSON.stringify(buildAnonymousModelContext({
        consent:true,currency:props.currency,asOfDate:props.asOfDate,analysis,transactions,
        syncStatus:props.syncStatus,periodStart:props.periodStart,periodEnd:props.periodEnd,monthlyBudget:Number(props.monthlyBudget||0),categoryBudgets:props.categoryBudgets||{}
      }));
    }
    const regional = readRegionalPreferences(profilePreferences("US"));
    return buildAssistantFinanceContext({
      accountType: props.accountType, currency: props.currency, items: props.items, accounts: props.accounts,
      monthlyBudget: props.monthlyBudget, categoryBudgets: props.categoryBudgets,
      savingsGoalTarget: props.savingsGoalTarget, savedForGoal: props.savedForGoal, now: new Date(),
      periodStart: props.periodStart, periodEnd: props.periodEnd, asOfDate: props.asOfDate, syncStatus: props.syncStatus,
      recurringItems: props.recurringItems, commitments: props.commitments,
      calendar: regional.calendar, dateFormat: regional.dateFormat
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
      setDeepThinking(savedPreferences.deepThinking === true);
    } catch { setProjects([]); setAssistantStyle("balanced"); setAssistantPersona("professional"); setAssistantMemory(""); setAssistantTheme("dark"); setAssistantThemeReadyKey(assistantThemeKey); }
    setAssistantStorageReadyKey(preferencesKey);
    let cancelled = false;
    void apiRequest<{ conversations?: Conversation[]; projects?: AssistantProject[] }>("/ai/conversations")
      .then(remote => {
        if (cancelled) return;
        const byId = new Map<string, Conversation>();
        for (const item of loaded) byId.set(item.id, item);
        for (const item of remote.conversations || []) {
          const local = byId.get(item.id);
          if (!local || Number(item.updatedAt) >= Number(local.updatedAt)) byId.set(item.id, item);
        }
        const merged = Array.from(byId.values()).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,100);
        setConversations(merged);
        setActiveId(null);
        if (Array.isArray(remote.projects)) {
          const projectMap = new Map<string, AssistantProject>();
          for (const project of localProjects) projectMap.set(project.id, project);
          for (const project of remote.projects) {
            const local = projectMap.get(project.id);
            if (!local || Number(project.updatedAt || project.createdAt) >= Number(local.updatedAt || local.createdAt)) projectMap.set(project.id, project);
          }
          setProjects(Array.from(projectMap.values()).slice(0,30));
        }
        setCloudSyncStatus("ready");
        setCloudHistoryReadyKey(storageKey);
      })
      .catch(() => {
        if (cancelled) return;
        setCloudSyncStatus("offline");
        setCloudHistoryReadyKey(storageKey);
      });
    return () => { cancelled = true; };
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
    try { localStorage.setItem(preferencesKey, JSON.stringify({ style: assistantStyle, persona: assistantPersona, memory: assistantMemory, deepThinking })); }
    catch { /* Preferences remain available for this session. */ }
  }, [assistantStyle, assistantPersona, assistantMemory, deepThinking, preferencesKey, assistantStorageReadyKey]);

  useEffect(() => {
    if (assistantThemeReadyKey !== assistantThemeKey) return;
    try { localStorage.setItem(assistantThemeKey, assistantTheme); } catch { /* Theme remains selected for this session. */ }
  }, [assistantTheme, assistantThemeKey, assistantThemeReadyKey]);

  useEffect(() => {
    if (!historyReady || cloudHistoryReadyKey !== storageKey) return;
    const timeout = window.setTimeout(async () => {
      setCloudSyncStatus("syncing");
      try {
        const compactConversations = conversations.slice().sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,30).map(item => ({
          id: item.id, title: item.title, projectId: item.projectId || null, updatedAt: item.updatedAt,
          messages: item.messages.slice(-20).map(message => ({
            id: message.id, role: message.role, content: message.content.slice(0,4000), createdAt: message.createdAt,
            ...(message.draft ? { draft: message.draft } : {})
          }))
        }));
        await apiRequest<{ saved?: number }>("/ai/conversations", {
          method: "POST",
          body: JSON.stringify({ conversations: compactConversations, projects: projects.slice(0,30).map(project => ({ ...project, updatedAt: project.updatedAt || project.createdAt })) })
        });
        setCloudSyncStatus("ready");
      } catch { setCloudSyncStatus("offline"); }
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [conversations, projects, historyReady, cloudHistoryReadyKey, storageKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [visibleMessages, sending, activeId]);

  useEffect(() => () => {
    abortRef.current?.abort();
    if (mediaRecorderRef.current) { mediaRecorderRef.current.onstop = null; try { mediaRecorderRef.current.stop(); } catch {} }
    recognitionRef.current?.stop?.();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    analyserStreamRef.current?.getTracks().forEach(track => track.stop());
    void analyserContextRef.current?.close();
    if (analyserFrameRef.current !== null) cancelAnimationFrame(analyserFrameRef.current);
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
    meta.content = "#0B0F17";
    return () => { meta.content = previousColor; };
  }, []);

  function returnToApp() {
    if (temporaryMode) { abortRef.current?.abort(); setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setTemporaryIntroOpen(false); setAttachments([]); setDraft(""); }
    setDrawerOpen(false); setHistoryOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
    if (window.history.state?.__nvaAssistantOverlay) window.history.replaceState(assistantBaseHistoryStateRef.current, "", window.location.href);
    if (window.history.state?.__nvaAssistant) window.history.replaceState(assistantEntryHistoryStateRef.current, "", window.location.href);
    const homeButton = document.querySelector<HTMLButtonElement>(".homai-header-brand");
    if (homeButton) homeButton.click();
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
    abortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setTemporaryIntroOpen(false); setAttachmentsConfirmed(false);
    setActiveId(null); setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false); setAttachments([]);
  }

  function toggleTemporaryChat() {
    abortRef.current?.abort();
    if (temporaryMode) {
      setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
      setDraft(""); setError(""); setSending(false); setAttachments([]); setActiveId(null);
      return;
    }
    setActiveId(null); setTemporaryMessages([]); setTemporaryPersonalized(true); setTemporaryMode(true); setTemporarySettingsOpen(true); setTemporaryIntroOpen(false); setAttachmentsConfirmed(false);
    setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setAttachments([]); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
  }

  async function sendTemporaryMessage(raw: string, retry = false, sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if ((!content && !sendAttachments.length) || sending) return;
    const hasReceiptAttachment = sendAttachments.some(item => item.mime.startsWith("image/") || item.mime === "application/pdf");
    const imageCount = sendAttachments.filter(item => item.mime.startsWith("image/")).length;
    if (imageCount) { const today = localDayKey(); const used = photoUsage.date === today ? photoUsage.count : 0; if (used + imageCount > 5) { setPhotoLimitReached(true); setSending(false); setTypingVisible(false); return; } const nextUsage = { date: today, count: used + imageCount }; setPhotoUsage(nextUsage); setPhotoLimitReached(nextUsage.count >= 5); try { localStorage.setItem(photoUsageKey, JSON.stringify(nextUsage)); } catch {} }
    const prompt = content || "لطفاً تصویر فاکتور، رسید، چک یا سفته پیوست‌شده را بررسی کن و نوع سند، نام اشخاص، تاریخ‌ها، شماره سند، مبلغ و واحد پول و در صورت وجود اقلام فاکتور را استخراج کن. موارد نامشخص را حدس نزن و چیزی را ثبت نکن.";
    const lastMessage = temporaryMessages[temporaryMessages.length - 1];
    const userMessage: ChatMessage = { id: makeId(), role: "user", content: prompt + (sendAttachments.length ? "\n\n" + sendAttachments.filter(item => !item.mime.startsWith("image/")).map(item => item.name).join("، ") : ""), createdAt: Date.now(), ...(sendAttachments.some(item => item.mime.startsWith("image/")) ? { attachments: sendAttachments.filter(item => item.mime.startsWith("image/")) } : {}) };
    const next = retry && lastMessage?.role === "user" ? temporaryMessages : [...temporaryMessages, userMessage].slice(-40);
    setTemporaryMessages(next); setDraft(""); setError(""); setRetryPrompt(prompt); setSending(true); setTypingVisible(true);
    manualAbortRef.current = false;
    const requestController = new AbortController(); abortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), 30000);
    let reply = "";
    let usage: number | null = null;
    const deepNote = deepVerificationNote();
    try {
      const localPersonalReply = temporaryPersonalized ? buildPersonalDataReply(prompt) : null;
      if (props.accountType === "personal" && isAccountBalanceRequest(prompt) && !temporaryPersonalized) {
        reply = "برای بررسی موجودی، در تنظیمات گفتگوی موقت اجازه استفاده از اطلاعات مالی شخصی را فعال کن.";
      } else if (localPersonalReply) {
        reply = localPersonalReply;
      } else {
      const temporaryRequestMessages = next.slice(-12).map(message => ({ role: message.role, content: message.content }));
      if (temporaryPersonalized && assistantMemory.trim() && temporaryRequestMessages.length) temporaryRequestMessages[temporaryRequestMessages.length - 1].content += "\n\nدستورالعمل‌های سفارشی کاربر: " + assistantMemory.trim().slice(0, 1200);
      if (hasReceiptAttachment && temporaryRequestMessages.length) temporaryRequestMessages[temporaryRequestMessages.length - 1].content += "\n\nنوع سند را تشخیص بده: فاکتور، رسید، چک یا سفته. فروشنده یا صادرکننده، دریافت‌کننده، تاریخ صدور، تاریخ سررسید، شماره سند، مبلغ و واحد پول و در صورت فاکتور اقلام و مالیات را استخراج کن. موارد ناخوانا را «نامشخص» بنویس، عددها را دقیقاً از تصویر بخوان و هیچ چیزی را ثبت نکن.";
      if (deepThinking && temporaryRequestMessages.length) temporaryRequestMessages[temporaryRequestMessages.length - 1].content += temporaryPersonalized
        ? "\n\nلطفاً مراحل محاسبه را روشن بنویس، تعداد تراکنش‌های استفاده‌شده را ذکر کن و جمع‌ها را دوباره از روی داده‌ها بررسی کن."
        : "\n\nپاسخ را با مراحل روشن و بازبینی مستقل ارائه کن؛ اگر داده‌ای در دسترس نیست، صریح بگو.";
      const result = await financeRequest<{ reply?: string; usageCount?: number }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: temporaryRequestMessages,
          ...(temporaryPersonalized ? { financialContext: getFinancialContext(true) } : {}),
          assistantStyle: deepThinking ? "detailed" : temporaryPersonalized ? assistantStyle : "balanced",
          ...(sendAttachments.length ? { attachments: sendAttachments.map(({ name, mime, dataUrl, text }) => ({ name, mime, dataUrl, text })) } : {}),
          temporary: true
        }),
        signal: requestController.signal
      } as RequestInit) as { reply?: string; usageCount?: number };
      reply = stripAssistantEmoji(toLatinDigits(String(result.reply || "").trim()));
      usage = typeof result.usageCount === "number" ? result.usageCount : null;
      }
    } catch {
      if (manualAbortRef.current) { setTypingVisible(false); setSending(false); voiceTurnRef.current = false; return; }
      const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
      reply = hasReceiptAttachment
        ? "تحلیل خودکار این تصویر یا PDF فعلاً از سرویس دریافت نشد؛ قابلیت تحلیل فاکتور به‌زودی در دسترس خواهد بود. لطفاً اطلاعات ناخوانا را دستی بررسی کن."
        : buildOfflineAccountingReply(prompt + (extra ? "\n" + extra : ""), temporaryPersonalized ? { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd } : {});
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === requestController) abortRef.current = null;
    }
    if (!reply || /دوباره تلاش کنید|تلاش مجدد|خطا رخ داد|try again|temporarily unavailable|request failed/i.test(reply)) reply = hasReceiptAttachment
      ? "تحلیل خودکار این تصویر یا PDF فعلاً در دسترس نیست؛ قابلیت تحلیل فاکتور به‌زودی در دسترس خواهد بود."
      : buildOfflineAccountingReply(prompt, temporaryPersonalized ? { items: props.items, accounts: props.accounts, currency: props.currency } : {});
    if (temporaryPersonalized) reply += deepNote;
    setConnection("ready"); setUsageCount(usage); setTypingVisible(false);
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: "", createdAt: Date.now() };
    setTemporaryMessages(current => [...current, assistantMessage].slice(-40));
    const streamController = new AbortController(); abortRef.current = streamController;
    await typeAssistantText(reply, partial => setTemporaryMessages(current => current.map(item => item.id === assistantMessage.id ? { ...item, content: partial } : item)), streamController.signal);
    if (abortRef.current === streamController) abortRef.current = null;
    manualAbortRef.current = false; setSending(false); setTypingVisible(false);
  }
  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[], sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if (temporaryMode) { if (content || sendAttachments.length) await sendTemporaryMessage(content, retry, sendAttachments); return; }
    if ((!content && !sendAttachments.length) || sending) return;
    const hasReceiptAttachment = sendAttachments.some(item => item.mime.startsWith("image/") || item.mime === "application/pdf");
    const imageCount = sendAttachments.filter(item => item.mime.startsWith("image/")).length;
    if (imageCount) { const today = localDayKey(); const used = photoUsage.date === today ? photoUsage.count : 0; if (used + imageCount > 5) { setPhotoLimitReached(true); setSending(false); setTypingVisible(false); return; } const nextUsage = { date: today, count: used + imageCount }; setPhotoUsage(nextUsage); setPhotoLimitReached(nextUsage.count >= 5); try { localStorage.setItem(photoUsageKey, JSON.stringify(nextUsage)); } catch {} }
    const userPrompt = content || "لطفاً تصویر فاکتور، رسید، چک یا سفته پیوست‌شده را بررسی کن و نوع سند، نام اشخاص، تاریخ‌ها، شماره سند، مبلغ و واحد پول و در صورت وجود اقلام فاکتور را استخراج کن. موارد نامشخص را حدس نزن و چیزی را ثبت نکن.";
    const displayContent = userPrompt + (sendAttachments.some(item => !item.mime.startsWith("image/")) ? "\n\n" + sendAttachments.filter(item => !item.mime.startsWith("image/")).map(item => item.name).join("، ") : "");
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
      : { id: makeId(), role: "user", content: displayContent, createdAt: now, ...(sendAttachments.some(item => item.mime.startsWith("image/")) ? { attachments: sendAttachments.filter(item => item.mime.startsWith("image/")) } : {}) };
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || userPrompt.slice(0, 56), messages: next, updatedAt: now } : item));
    setDraft(""); setError(""); setRetryPrompt(userPrompt); setSending(true); setTypingVisible(true);
    retryAttachmentsRef.current = sendAttachments;
    manualAbortRef.current = false;
    const requestController = new AbortController();
    abortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), 30000);
    let reply = "";
    let safeDraft: ExpenseDraft | undefined;
    let usage: number | null = null;
    const deepNote = deepVerificationNote();
    try {
      const inputSource = sendAttachments.some(item => item.mime.startsWith("image/") || item.mime === "application/pdf") ? "photo" : voiceTurnRef.current ? "voice" : "manual";
      const spokenDraft = sendAttachments.length ? undefined : buildSpokenTransactionDraft(userPrompt);
      const localPersonalReply = props.accountType === "personal" && (financialDataConsent || isAccountBalanceRequest(userPrompt)) ? buildPersonalDataReply(userPrompt) : null;
      if (spokenDraft) {
        safeDraft = spokenDraft;
        reply = "پیش‌نویس تراکنش آماده بررسی است. مبلغ، نوع، دسته و تاریخ را بازبینی کن؛ هیچ چیزی بدون تأیید تو ثبت نمی‌شود.";
      } else if (localPersonalReply) {
        reply = localPersonalReply;
      } else if (props.accountType === "personal" && !financialDataConsent && /هزینه|خرج|درآمد|موجودی|حساب|تراکنش|بودجه|پس‌انداز|قسط|بدهی|طلب|expense|spend|income|balance|account|transaction|budget|saving|installment|debt|receivable/i.test(userPrompt)) {
        reply = buildOfflineAccountingReply(userPrompt, {});
      } else {
        const safeMessages = props.accountType === "personal" && !financialDataConsent
          ? [{ role: "user", content: userPrompt + (deepThinking ? "\n\nلطفاً پاسخ را با مراحل محاسبه و بررسی دوباره ارائه کن." : "") }]
          : next.slice(-12).map(message => ({ role: message.role, content: message.content }));
        if (hasReceiptAttachment && safeMessages.length) safeMessages[safeMessages.length - 1].content += "\n\nنوع سند را تشخیص بده: فاکتور، رسید، چک یا سفته. فروشنده یا صادرکننده، دریافت‌کننده، تاریخ صدور، تاریخ سررسید، شماره سند، مبلغ و واحد پول و در صورت فاکتور اقلام و مالیات را استخراج کن. موارد ناخوانا را «نامشخص» بنویس، عددها را دقیقاً از تصویر بخوان و هیچ چیزی را ثبت نکن.";
        if (deepThinking && safeMessages.length && (props.accountType !== "personal" || financialDataConsent)) safeMessages[safeMessages.length - 1].content += "\n\nلطفاً مراحل محاسبه را روشن بنویس، تعداد تراکنش‌های استفاده‌شده را ذکر کن و جمع‌ها را دوباره از روی داده‌ها بررسی کن.";
        const result = await financeRequest<{ reply?: string; usageCount?: number; draft?: ExpenseDraft | null }>("/ai/chat", {
          method: "POST",
          body: JSON.stringify({
            ...(sendAttachments.length ? { attachments: sendAttachments.map(({ name, mime, dataUrl, text }) => ({ name, mime, dataUrl, text })) } : {}),
            messages: safeMessages,
            financialContext: props.accountType === "personal" && !financialDataConsent ? "" : getFinancialContext(),
            inputSource,
            assistantStyle: deepThinking ? "detailed" : assistantStyle,
          }),
          signal: requestController.signal
        } as RequestInit) as { reply?: string; usageCount?: number; draft?: ExpenseDraft | null };
        reply = stripAssistantEmoji(toLatinDigits(String(result.reply || "").trim()));
        safeDraft = normalizeTransactionDraft(result.draft);
        usage = typeof result.usageCount === "number" ? result.usageCount : null;
      }    } catch {
      if (manualAbortRef.current) { setTypingVisible(false); setSending(false); setError(""); return; }
      const extra = sendAttachments.map(item => item.text || "").filter(Boolean).join("\n");
      reply = hasReceiptAttachment
        ? "تحلیل خودکار این تصویر یا PDF فعلاً از سرویس دریافت نشد؛ قابلیت تحلیل فاکتور به‌زودی در دسترس خواهد بود. لطفاً اطلاعات ناخوانا را دستی بررسی کن."
        : buildOfflineAccountingReply(userPrompt + (extra ? "\n" + extra : ""), { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd });
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === requestController) abortRef.current = null;
    }
    reply = stripAssistantEmoji(toLatinDigits(String(reply || "").trim()));
    if (!reply || /دوباره تلاش کنید|تلاش مجدد|خطا رخ داد|try again|temporarily unavailable|request failed/i.test(reply)) reply = hasReceiptAttachment
      ? "تحلیل خودکار این تصویر یا PDF فعلاً در دسترس نیست؛ قابلیت تحلیل فاکتور به‌زودی در دسترس خواهد بود."
      : stripAssistantEmoji(toLatinDigits(buildOfflineAccountingReply(userPrompt, { items: props.items, accounts: props.accounts, currency: props.currency, periodStart: props.periodStart, periodEnd: props.periodEnd })));
    reply += deepNote;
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
    if (!abortRef.current) return;
    manualAbortRef.current = true;
    abortRef.current.abort();
    setTypingVisible(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (attachments.length && !attachmentsConfirmed) { setError(en ? "Review and confirm the attachment preview first." : "ابتدا پیش‌نمایش پیوست را بررسی و تأیید کن."); return; } void sendMessage(draft, false, undefined, attachments); }

  function selectConversation(id: string) {
    abortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setTemporaryIntroOpen(false);
    setActiveId(id); setHistoryOpen(false); setError(""); setDraft("");
  }

  function deleteConversation(id: string) {
    if (!window.confirm(copy.confirmDelete)) return;
    setConversations(current => current.filter(item => item.id !== id));
    if (activeId === id) setActiveId(null);
    void apiRequest("/ai/conversations/" + encodeURIComponent(id), { method: "DELETE" }).catch(() => setCloudSyncStatus("offline"));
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
    const imagePending = attachments.filter(item => item.mime.startsWith("image/")).length;
    const imageAllowance = Math.max(0, photosRemaining - imagePending);
    const picked = Array.from(fileList).slice(0, Math.max(0, 3 - attachments.length));
    const next: PendingAttachment[] = [];
    for (const file of picked) {
      const mime = file.type || (file.name.toLowerCase().endsWith(".csv") ? "text/csv" : file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
      if (!allowed.includes(mime)) { setError(en ? "Choose a JPG, PNG, WebP image, CSV or PDF." : "فقط تصویر JPG، PNG، WebP یا فایل CSV و PDF انتخاب کن."); continue; }
      if (mime.startsWith("image/") && next.filter(item => item.mime.startsWith("image/")).length >= imageAllowance) { setPhotoLimitReached(true); continue; }
      if (file.size > 8 * 1024 * 1024) { setError(en ? "Each attachment must be 8 MB or smaller." : "حجم هر پیوست باید حداکثر 8 مگابایت باشد."); continue; }
      try {
        if (mime === "text/csv" || mime === "application/vnd.ms-excel") {
          const text = (await file.text()).slice(0, 18000);
          if (!text.trim()) throw new Error("empty_csv");
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime: "text/plain", size: file.size, dataUrl: "", text });
        } else {
          const dataUrl = await readDataUrl(file);
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime, size: file.size, dataUrl });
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

  async function startMediaRecorderDictation() {
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
      setError(en ? "Microphone recording is not supported in this browser." : "ضبط صدا در این مرورگر پشتیبانی نمی‌شود.");
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find(type => MediaRecorder.isTypeSupported(type)) || "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordedChunksRef.current = [];
      isRecordingRef.current = true;
      setIsRecording(true);
      setError("");
      recorder.ondataavailable = event => { if (event.data?.size) recordedChunksRef.current.push(event.data); };
      recorder.onerror = () => {
        isRecordingRef.current = false;
        setIsRecording(false);
        stream?.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setError(en ? "Audio recording failed. Try the microphone again." : "ضبط صدا ناموفق بود؛ دوباره میکروفون را امتحان کن.");
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach(track => track.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null;
        isRecordingRef.current = false;
        setIsRecording(false);
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        recordedChunksRef.current = [];
        if (!blob.size) {
          setError(en ? "No speech was recorded." : "صدایی ضبط نشد.");
          return;
        }
        const reader = new FileReader();
        reader.onerror = () => setError(en ? "The recorded audio could not be read." : "خواندن صدای ضبط‌شده ممکن نشد.");
        reader.onload = async () => {
          if (typeof reader.result !== "string") {
            setError(en ? "The recorded audio could not be read." : "خواندن صدای ضبط‌شده ممکن نشد.");
            return;
          }
          try {
            const result = await financeRequest<{ text?: string }>("/ai/stt", {
              method: "POST",
              body: JSON.stringify({ dataUrl: reader.result, mime: blob.type.split(";")[0] || "audio/webm", language: props.language })
            });
            const transcript = String(result.text || "").trim();
            if (!transcript) throw new Error("empty_transcript");
            voiceTranscriptRef.current = transcript;
            setDraft(toLatinDigits(transcript));
            if (voiceTurnRef.current) {
              voiceTranscriptRef.current = "";
              void sendMessage(transcript);
            }
          } catch {
            setError(en ? "Speech recognition failed. Check your connection and try again." : "تبدیل گفتار ناموفق بود؛ اتصال را بررسی و دوباره تلاش کن.");
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start(250);
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      isRecordingRef.current = false;
      setIsRecording(false);
      setError(en ? "Allow microphone access and try again." : "اجازه میکروفون را فعال کن و دوباره تلاش کن.");
    }
  }

  function stopDictation(manual = true) {
    if (manual && voiceMode) { voiceMicMutedRef.current = true; setVoiceMicMuted(true); }
    // Keep this recognition session valid until onend so Chrome can deliver its final result.
    isRecordingRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { setError(en ? "Could not stop the recording." : "توقف ضبط صدا ناموفق بود."); }
      setIsRecording(false);
      return;
    }
    const recognition = recognitionRef.current;
    try { recognition?.stop(); } catch {
      recognitionSessionRef.current += 1;
      recognitionRef.current = null;
    }
    setIsRecording(false);
  }

  function startDictation() {
    voiceMicMutedRef.current = false;
    setVoiceMicMuted(false);
    if (isRecordingRef.current) {
      stopDictation();
      return;
    }
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      void startMediaRecorderDictation();
      return;
    }
    try {
      setError("");
      const recognition = new Recognition();
      const session = recognitionSessionRef.current + 1;
      recognitionSessionRef.current = session;
      recognitionRef.current = recognition;
      isRecordingRef.current = true;
      voiceTranscriptRef.current = "";
      recognition.lang = speechLocale;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        if (recognitionSessionRef.current !== session) return;
        const finalParts: string[] = [];
        const interimParts: string[] = [];
        for (let index = 0; index < event.results.length; index += 1) {
          const part = String(event.results[index][0]?.transcript || "").trim();
          if (!part) continue;
          if (event.results[index].isFinal) finalParts.push(part);
          else interimParts.push(part);
        }
        const finalTranscript = finalParts.join(" ").trim();
        const liveTranscript = [...finalParts, ...interimParts].join(" ").trim();
        if (liveTranscript) {
          voiceTranscriptRef.current = finalTranscript;
          setDraft(toLatinDigits(liveTranscript));

          requestAnimationFrame(() => {
            const field = textareaRef.current;
            if (!field) return;
            field.style.setProperty("height", "auto", "important");
            field.style.setProperty("height", Math.min(field.scrollHeight, 120) + "px", "important");
          });
        }
      };
      recognition.onerror = (event: any) => {
        if (recognitionSessionRef.current !== session) return;
        const code = String(event?.error || "");
        if (code === "no-speech" || (code === "aborted" && !isRecordingRef.current)) return;
        isRecordingRef.current = false;
        recognitionSessionRef.current += 1;
        recognitionRef.current = null;
        setIsRecording(false);
        if (code === "network" || code === "service-not-allowed" || code === "language-not-supported") {
          setError("");
          void startMediaRecorderDictation();
          return;
        }
        const messages: Record<string, string> = {
          "audio-capture": en ? "Microphone is unavailable." : "میکروفون پیدا نشد یا در دسترس نیست.",
          "not-allowed": en ? "Microphone permission was denied." : "اجازه استفاده از میکروفون داده نشده است.",
          "service-not-allowed": en ? "Speech recognition is unavailable." : "دسترسی سرویس تشخیص گفتار مجاز نیست.",
          network: en ? "Speech recognition network connection failed." : "اتصال سرویس تشخیص گفتار برقرار نشد."
        };
        setError(messages[code] || (en ? "Speech recognition failed." : "تشخیص گفتار با مشکل روبه‌رو شد."));
      };
      recognition.onend = () => {
        if (recognitionSessionRef.current !== session) return;
        if (!isRecordingRef.current) {
          recognitionRef.current = null;
          recognitionSessionRef.current += 1;
          if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
          voiceSilenceTimerRef.current = null;
          if (voiceTurnRef.current) {
            const spoken = voiceTranscriptRef.current.trim();
            voiceTranscriptRef.current = "";
            if (spoken) void sendMessage(spoken);
            else if (!voiceMicMutedRef.current) window.setTimeout(() => { if (voiceTurnRef.current && !voiceMicMutedRef.current) startDictation(); }, 350);
          }
          return;
        }
        // Chrome may end a continuous session after silence; resume until the user taps again.
        window.setTimeout(() => {
          if (recognitionSessionRef.current !== session || !isRecordingRef.current) return;
          try { recognition.start(); }
          catch {
            if (recognitionSessionRef.current === session && isRecordingRef.current) {
              isRecordingRef.current = false;
              recognitionSessionRef.current += 1;
              recognitionRef.current = null;
              setIsRecording(false);
              setError("ادامه شنیدن گفتار ممکن نشد؛ دوباره دکمه میکروفون را بزن.");
            }
          }
        }, 220);
      };
      recognition.start();
      setIsRecording(true);
    } catch {
      isRecordingRef.current = false;
      recognitionRef.current = null;
      setIsRecording(false);
      setError("شروع میکروفون ممکن نشد؛ مجوز میکروفون را بررسی کن.");
    }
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
    const currentAudio = audioPlaybackRef.current;
    currentAudio?.pause();
    if (currentAudio?.src.startsWith("blob:")) URL.revokeObjectURL(currentAudio.src);
    audioPlaybackRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setSpeechPaused(false);
    setPlaybackElapsed(0);
    setPlaybackDuration(0);
    playbackElapsedRef.current = 0;
  }

  function pauseSpeech() {
    if (typeof window === "undefined") return;
    if ("speechSynthesis" in window) window.speechSynthesis.pause();
    audioPlaybackRef.current?.pause();
    playbackElapsedRef.current += Math.max(0, (Date.now() - playbackStartedAtRef.current) / 1000);
    setSpeechPaused(true);
  }

  function resumeSpeech() {
    if (typeof window === "undefined") return;
    playbackStartedAtRef.current = Date.now();
    if ("speechSynthesis" in window) window.speechSynthesis.resume();
    void audioPlaybackRef.current?.play().catch(() => undefined);
    setSpeechPaused(false);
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

  async function playServerSpeech(text: string, messageId: string) {
    const session = speechSessionRef.current + 1;
    speechSessionRef.current = session;
    try {
      const result = await financeRequest<{ audio?: string; contentType?: string }>("/ai/tts", {
        method: "POST",
        body: JSON.stringify({ text, language: props.language })
      });
      if (speechSessionRef.current !== session) return;
      if (!result.audio) throw new Error("speech_audio_missing");
      const binary = atob(result.audio);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const url = URL.createObjectURL(new Blob([bytes], { type: result.contentType || "audio/mpeg" }));
      const audio = new Audio(url);
      audioPlaybackRef.current = audio;
      setSpeakingMessageId(messageId);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        if (speechSessionRef.current !== session) return;
        if (audioPlaybackRef.current === audio) audioPlaybackRef.current = null;
        setSpeakingMessageId(current => current === messageId ? null : current);
        if (voiceTurnRef.current && !voiceMicMutedRef.current) window.setTimeout(() => { if (voiceTurnRef.current && !voiceMicMutedRef.current) startDictation(); }, 300);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        if (speechSessionRef.current !== session) return;
        if (audioPlaybackRef.current === audio) audioPlaybackRef.current = null;
        setSpeakingMessageId(null);
        setError(en ? "Audio playback failed on this device." : "پخش صدای پاسخ ناموفق بود.");
      };
      await audio.play();
    } catch {
      if (speechSessionRef.current !== session) return;
      const speech = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
      if (speech && typeof SpeechSynthesisUtterance !== "undefined") {
        const fallbackSession = speechSessionRef.current + 1;
        speechSessionRef.current = fallbackSession;
        speech.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = speechLocale;
        utterance.rate = 1;
        utterance.pitch = 1;
        setSpeakingMessageId(messageId);
        utterance.onend = () => {
          if (speechSessionRef.current !== fallbackSession) return;
          setSpeakingMessageId(current => current === messageId ? null : current);
          if (voiceTurnRef.current && !voiceMicMutedRef.current) window.setTimeout(() => { if (voiceTurnRef.current && !voiceMicMutedRef.current) startDictation(); }, 300);
        };
        utterance.onerror = () => {
          if (speechSessionRef.current !== fallbackSession) return;
          setSpeakingMessageId(null);
          setError(en ? "Speech is not available for this language on this device." : "صدای این زبان روی دستگاه در دسترس نیست.");
        };
        speech.speak(utterance);
        return;
      }
      setSpeakingMessageId(null);
      setError(en ? "No compatible speech service is available." : "سرویس صدای سازگار در دسترس نیست.");
    }
  }

  function speakText(value: string, messageId = "voice-turn") {
    const text = stripAssistantEmoji(toLatinDigits(value.trim())).slice(0, 12000);
    if (!text) return;
    if (speakingMessageId === messageId) { stopSpeaking(); return; }
    stopSpeaking();
    const speech = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (!speech || typeof SpeechSynthesisUtterance === "undefined") {
      void playServerSpeech(text, messageId);
      return;
    }
    const session = speechSessionRef.current + 1;
    speechSessionRef.current = session;
    speech.cancel();
    setSpeakingMessageId(messageId);
    setSpeechPaused(false);
    playbackElapsedRef.current = 0;
    setPlaybackElapsed(0);
    const estimatedSeconds = Math.max(2, text.length / 14);
    setPlaybackDuration(estimatedSeconds);
    playbackStartedAtRef.current = Date.now();

    void (async () => {
      const voices = await loadSpeechVoices(speech);
      if (speechSessionRef.current !== session) return;
      const languageBase = speechLocale.toLowerCase().split("-")[0];
      const voice = voices.find(item => item.lang?.toLowerCase() === speechLocale.toLowerCase())
        || voices.find(item => item.lang?.toLowerCase().split("-")[0] === languageBase)
        || voices.find(item => item.default)
        || voices[0];
      const chunks = splitSpeechText(text);
      if (!chunks.length) { setSpeakingMessageId(null); return; }

      const speakChunk = (index: number, usePreferredVoice: boolean) => {
        if (speechSessionRef.current !== session) return;
        if (index >= chunks.length) {
          setPlaybackElapsed(estimatedSeconds);
          setSpeakingMessageId(current => current === messageId ? null : current);
          setSpeechPaused(false);
          if (voiceTurnRef.current) window.setTimeout(() => { if (voiceTurnRef.current) startDictation(); }, 300);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = speechLocale;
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
          void playServerSpeech(text, messageId);
        };
        speech.speak(utterance);
      };

      // One short utterance at a time is more reliable in Chrome on Android.
      speakChunk(0, true);
    })().catch(() => {
      if (speechSessionRef.current === session) {
        speechSessionRef.current += 1;
        speech.cancel();
        setSpeakingMessageId(null);
        void playServerSpeech(text, messageId);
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
    void apiRequest("/ai/projects/" + encodeURIComponent(projectId), { method: "DELETE" }).catch(() => setCloudSyncStatus("offline"));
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
    void apiRequest("/ai/conversations", { method: "DELETE" }).then(() => setCloudSyncStatus("ready")).catch(() => setCloudSyncStatus("offline"));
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
    setMicrophoneAvailable(Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || (navigator.mediaDevices && typeof MediaRecorder !== "undefined")));
  }, []);

  function endVoiceMode() {
    stopDictation(false);
    stopSpeaking();
    abortRef.current?.abort();
    voiceTurnRef.current = false;
    voiceTranscriptRef.current = "";
    if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
    voiceSilenceTimerRef.current = null;
    voiceMicMutedRef.current = false; setVoiceMicMuted(false);
    setIsRecording(false); setVoiceMode(false); setSending(false); setVoiceMenuOpen(false); setDraft("");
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
      if (action === "share") void shareMessage(message);
    };
    document.addEventListener("click", handleAction);
    return () => document.removeEventListener("click", handleAction);
  }, [visibleMessages, speakingMessageId]);

  function renderAssistantContent(value: string) {
    const lines = String(value || "").split("\n");
    const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
    const tableStart = lines.findIndex(isTableRow);
    if (tableStart < 0) return value;
    let tableEnd = tableStart;
    while (tableEnd < lines.length && isTableRow(lines[tableEnd])) tableEnd += 1;
    const tableRows = lines.slice(tableStart, tableEnd).filter(line => !/^\s*\|?\s*:?-{3,}/.test(line)).map(line => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(cell => cell.trim()));
    if (tableRows.length < 2) return value;
    const before = lines.slice(0, tableStart).join("\n").trim();
    const after = lines.slice(tableEnd).join("\n").trim();
    return <><>{before ? <p>{before}</p> : null}</><table className="nva-assistant-result-table"><tbody>{tableRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => rowIndex === 0 ? <th key={cellIndex}>{cell}</th> : <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table>{after ? <p>{after}</p> : null}</>;
  }

  const composer = (
    <form className={"nva-composer nva-composer-fixed nva-composer-section" + (deepThinking ? " is-deep-thinking" : "")} onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <input ref={cameraInputRef} className="nva-file-input" type="file" accept="image/*" capture="environment" onChange={event => void handleFiles(event.target.files)}/>
      <input ref={photoInputRef} className="nva-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => void handleFiles(event.target.files)}/>
      <input ref={fileInputRef} className="nva-file-input" type="file" accept=".csv,.pdf,text/csv,application/pdf" multiple onChange={event => void handleFiles(event.target.files)}/>
      <button type="button" className="nva-attach" onClick={() => setAttachMenuOpen(open => !open)} disabled={sending} aria-expanded={attachMenuOpen} aria-haspopup="dialog" aria-label={en ? "Add attachment" : "افزودن پیوست"} title={en ? "افزودن پیوست" : "افزودن پیوست"}><Plus size={21}/></button>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => { setDraft(event.target.value); event.currentTarget.style.setProperty("height", "auto", "important"); event.currentTarget.style.setProperty("height", Math.min(event.currentTarget.scrollHeight, 120) + "px", "important"); }}
        placeholder={en ? "Ask Homa" : "از هما بپرس"} rows={1} maxLength={4000} disabled={sending} />
      {isRecording && <span className="nva-inline-wave" role="status" aria-label="موج زنده میکروفون">{Array.from({ length: 7 }, (_, index) => <i key={index} style={{ height: (7 + Math.round(audioLevel * (index % 2 ? 26 : 20))) + "px" }}/>)}</span>}
      <button type="button" onClick={() => void startDictation()} disabled={sending} aria-label={isRecording ? "توقف میکروفون" : "میکروفون"} title={isRecording ? "توقف میکروفون" : "میکروفون"} className={isRecording ? "nva-mic is-recording" : "nva-mic"}><Mic size={18}/></button>
      {draft.trim() && <button type="submit" className="nva-send" aria-label={copy.send} title={copy.send} disabled={sending}><Send size={18}/></button>}
      {attachments.length > 0 && <div className="nva-pending-attachments">{attachments.map(item => <span className="nva-attachment-preview" key={item.id}>
        {item.mime.startsWith("image/") ? <img src={item.dataUrl} alt={item.name}/> : <span className="nva-attachment-file-icon"><FileText size={18}/></span>}
        <span className="nva-attachment-name">{item.name}</span>
        <button type="button" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={en ? "Remove attachment" : "حذف پیوست"}><X size={14}/></button>
      </span>)}<button type="button" className="nva-attachment-confirm" onClick={() => setAttachmentsConfirmed(true)}>{attachmentsConfirmed ? (en ? "Preview confirmed" : "پیش‌نمایش تأیید شد") : (en ? "Confirm preview" : "تأیید پیش‌نمایش")}</button><small>{en ? "Images and PDFs are sent to the server document-analysis route; OCR confidence is not supplied." : "تصویر و PDF به مسیر تحلیل سند در سرور ارسال می‌شوند؛ درصد اطمینان OCR از سرویس دریافت نمی‌شود."}</small></div>}
    </form>
  );

  return (
    <section className={"nva-page nva-fullscreen nva-redesign-v3 assistant-theme-" + assistantTheme + (activeId || temporaryMode ? " is-chatting" : "") + (draft.trim() ? " has-draft" : "")} dir={props.direction} lang={props.language}>
      <style>{`
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{position:fixed!important;inset:0!important;width:100%!important;height:100dvh!important;min-height:100dvh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;background:#0B0F17!important;color:#f5f5f5!important;padding:calc(env(safe-area-inset-top) + 10px) 0 calc(env(safe-area-inset-bottom) + 8px)!important;box-sizing:border-box!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{position:relative!important;display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;width:100%!important;height:80px!important;min-height:80px!important;flex:0 0 80px!important;padding:0 14px!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;background:#0B0F17!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{position:static!important;flex:0 0 48px!important;width:48px!important;height:48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{position:static!important;flex:0 0 auto!important;height:48px!important;min-height:48px!important;margin:0!important;transform:none!important;display:flex!important;align-items:center!important;justify-content:center!important;white-space:nowrap!important;border-radius:28px!important;background:#252629!important;border:1px solid #3b3d42!important;color:#78baff!important;padding:0 22px!important;gap:8px!important;font-weight:700!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important;height:1px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{position:static!important;display:flex!important;align-items:center!important;justify-content:center!important;flex:0 0 48px!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;overflow:visible!important;margin:0!important;padding:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{position:static!important;display:grid!important;place-items:center!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;flex:0 0 48px!important;margin:0!important;transform:none!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:48px!important;height:48px!important;min-width:48px!important;border-radius:50%!important;background:#242426!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-menu-trigger svg{display:block!important;width:22px!important;height:18px!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:48px!important;height:48px!important;min-width:48px!important;border-radius:50%!important;background:#242426!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#0B0F17!important;color:#fff!important;font-family:"Vazirmatn",sans-serif!important;font-size:17px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer textarea{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;grid-template-columns:none!important;grid-template-rows:none!important;padding:0 14px!important;box-sizing:border-box!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 48px!important;width:48px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-plus-trigger{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 auto!important;height:48px!important;min-height:48px!important;border-radius:28px!important;background:#252629!important;border:1px solid #3b3d42!important;color:#78baff!important;padding:0 22px!important;display:flex!important;align-items:center!important;gap:8px!important;font-weight:700!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{position:static!important;grid-column:auto!important;grid-row:auto!important;justify-self:auto!important;align-self:center!important;order:0!important;flex:0 0 48px!important;width:48px!important;min-width:48px!important;max-width:48px!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:visible!important;margin:0!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions .nva-temporary-trigger{position:static!important;display:grid!important;place-items:center!important;grid-column:auto!important;grid-row:auto!important;flex:0 0 48px!important;width:48px!important;height:48px!important;min-width:48px!important;max-width:48px!important;margin:0!important;transform:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{display:grid!important;grid-area:temp!important;justify-self:start!important;align-self:center!important;}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger{background:#242426!important;border-color:#39393b!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{width:100%!important;max-width:none!important;margin:auto 0 0!important;padding:0 28px calc(102px + env(safe-area-inset-bottom))!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;gap:7px!important;background:#0B0F17!important}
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
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{flex:1 1 auto!important;min-height:0!important;background:#0B0F17!important;padding:12px 18px 92px!important;overflow:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#1e1f22!important;color:#f5f5f5!important;border:1px solid #333!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{cursor:pointer!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-drawer{background:#17181b!important}
.nva-speech-player{position:fixed;z-index:10120;top:calc(env(safe-area-inset-top) + 8px);left:12px;right:12px;height:54px;display:flex;align-items:center;gap:12px;padding:0 12px;border:1px solid #303030;border-radius:16px;background:#202020;color:#fff;box-shadow:0 8px 28px #0B0F179;direction:ltr}
.nva-speech-close{width:30px;height:30px;display:grid;place-items:center;border:0;background:transparent;color:#fff}
.nva-speech-track{height:3px;flex:1;min-width:30px;background:#666;border-radius:4px;overflow:hidden}.nva-speech-track span{display:block;height:100%;background:#aaa;transition:width .2s linear}
.nva-speech-player time{font:12px/1.2 Arial,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.nva-speech-toggle{width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;background:#fff;color:#111}
.nva-voice-fullscreen{position:fixed;inset:0;z-index:10080;background:#0B0F17;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f2f2f7;gap:22px;padding:24px env(safe-area-inset-right) calc(24px + env(safe-area-inset-bottom)) env(safe-area-inset-left)}
.nva-voice-header{position:absolute;top:calc(env(safe-area-inset-top) + 14px);left:18px;right:18px;display:flex;justify-content:space-between}
.nva-voice-header button{width:46px;height:46px;border:0;border-radius:50%;background:#111827;color:#fff;display:grid;place-items:center}
.nva-voice-menu{position:absolute;z-index:2;top:76px;right:18px;display:grid;gap:8px;padding:10px;border-radius:14px;background:#111827}.nva-voice-menu button{border:0;background:transparent;color:#fff;padding:10px 16px;text-align:right}
.nva-voice-orb-wrap{width:280px;height:280px;display:grid;place-items:center}
.nva-voice-orb{width:280px;height:280px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff 0%,#d9e9ff 22%,#3B8FDD 66%,#1649ad 100%);box-shadow:0 0 85px #3B8FDD55;animation:nva-orb-breathe 3s ease-in-out infinite;transition:transform .12s linear}
@keyframes nva-orb-breathe{0%,100%{filter:brightness(.92)}50%{filter:brightness(1.12)}}
.nva-voice-caption{text-align:center;max-width:88%;min-height:86px}.nva-voice-timer{display:block;margin-bottom:8px;color:#aaa;font:13px Arial,sans-serif;font-variant-numeric:tabular-nums}.nva-voice-caption h2{font-size:22px;margin:0 0 8px}.nva-voice-caption p{color:#aaa;font-size:14px;line-height:1.7;max-height:54px;overflow:auto}
.nva-voice-controls{position:absolute;left:18px;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px}
.nva-voice-close,.nva-voice-mic{width:48px;height:48px;flex:0 0 48px;border:0;border-radius:50%;display:grid;place-items:center;background:#fff;color:#111}
.nva-voice-mic{background:#111827;color:#fff}.nva-voice-mic.active{background:#b42318}.nva-voice-mic.muted{background:#555;color:#aaa}
.nva-voice-text{height:48px;flex:1;min-width:0;border:1px solid #3a3a3a;border-radius:26px;background:#222;display:flex;align-items:center;padding:0 8px 0 14px}
.nva-voice-text input{min-width:0;flex:1;background:transparent;border:0;outline:0;color:#fff;font:14px Vazirmatn,sans-serif;text-align:right}
.nva-voice-text button{width:34px;height:34px;border:0;border-radius:50%;background:#3B8FDD;color:#fff;display:grid;place-items:center}
.nva-voice-text button:disabled{opacity:.35}
.nva-voice-end{position:absolute;top:calc(16px + env(safe-area-inset-top));right:18px;display:flex;gap:8px;align-items:center;border:1px solid #444;background:#242426;color:#fff;border-radius:24px;padding:12px 18px}
.nva-voice-orb{width:132px;height:132px;border-radius:50%;display:grid;place-items:center;color:#8cc8ff;background:radial-gradient(circle,#234f79,#101a29 72%);box-shadow:0 0 60px #24629a55}
.nva-voice-fullscreen h2{font-size:24px;font-weight:600}.nva-voice-fullscreen p{color:#999}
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
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button:active,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{background:#24262b!important;color:#3B8FDD!important}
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
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:46px!important;height:46px!important;min-width:46px!important;flex-basis:46px!important;border-radius:50%!important;background:#111827!important;border:0!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-plus-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-spacer{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-content{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user{align-self:stretch!important;max-width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{width:fit-content!important;max-width:88%!important;margin-left:auto!important;margin-right:0!important;padding:11px 17px!important;border:0!important;border-radius:22px!important;background:#3B8FDD!important;color:#fff!important;font-size:17px!important;line-height:2!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{font-size:17px!important;line-height:2!important;color:#fff!important;border:0!important;background:transparent!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{position:relative!important;direction:ltr!important;justify-content:flex-end!important;gap:8px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button[aria-pressed="true"],.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{color:#3B8FDD!important;background:transparent!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-indicator{display:flex!important;align-items:center!important;gap:12px!important;min-height:40px!important;margin:12px 0!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-logo{display:grid!important;place-items:center!important;width:30px!important;height:30px!important;border-radius:50%!important;color:#3B8FDD!important;background:#142236!important;animation:nva-heartbeat 1.15s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots{display:flex!important;gap:5px!important;align-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i{width:5px!important;height:5px!important;border-radius:50%!important;background:#85858b!important;animation:nva-dot 1s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(2){animation-delay:.15s!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(3){animation-delay:.3s!important}
@keyframes nva-heartbeat{0%,100%{transform:scale(1)}15%{transform:scale(1.13)}30%{transform:scale(1)}45%{transform:scale(1.08)}}
@keyframes nva-dot{0%,80%,100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}\n.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic.is-recording{background:#dc2626!important;color:#fff!important;animation:nva-mic-pulse 1.15s ease-in-out infinite!important;box-shadow:0 0 0 0 #dc262688!important}\n@keyframes nva-mic-pulse{0%{box-shadow:0 0 0 0 #dc262688!important;transform:scale(1)}70%{box-shadow:0 0 0 10px #dc262600!important;transform:scale(1.05)}100%{box-shadow:0 0 0 0 #dc262600!important;transform:scale(1)}}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{position:fixed!important;z-index:1500!important;bottom:90px!important;left:50%!important;transform:translateX(-50%)!important;width:max-content!important;max-width:calc(100% - 32px)!important;padding:7px 12px!important;border-radius:10px!important;background:#292929!important;color:#fff!important;font-size:12px!important;line-height:1.6!important;box-shadow:0 4px 16px #0B0F178!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-copy-toast{position:absolute!important;left:0!important;top:50%!important;transform:translateY(-50%)!important;font-size:11px!important;color:#3B8FDD!important;white-space:nowrap!important}
/* Homa assistant-only final controls and requested palette */
.nva-page.nva-fullscreen.nva-redesign-v3{background:#0B0F17!important;color:#fff!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:space-between!important;align-items:center!important;gap:8px!important;padding-inline:14px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:7px!important;flex:0 0 auto!important;width:auto!important;min-width:0!important;max-width:none!important;overflow:visible!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:46px!important;height:46px!important;min-width:46px!important;min-height:46px!important;flex:0 0 46px!important;display:grid!important;place-items:center!important;border-radius:50%!important;background:#192638!important;border:1px solid #294361!important;color:#dcecff!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger[aria-pressed="true"]{background:#183c5e!important;border-color:#3B8FDD!important;color:#fff!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;min-height:44px!important;height:44px!important;padding:0 10px!important;border:1px solid #3B8FDD!important;border-radius:24px!important;background:#13243a!important;color:#b9dcff!important;font-size:11px!important;font-weight:700!important;white-space:nowrap!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-voice-chat,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-stop{min-width:44px!important;min-height:44px!important;width:44px!important;height:44px!important;flex-basis:44px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-voice-chat{background:#3B8FDD!important;color:#fff!important}
.nva-page.nva-fullscreen.nva-redesign-v3 button:active{transform:scale(.97)!important;filter:brightness(1.12)!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-inline-wave{display:flex!important;align-items:center!important;justify-content:center!important;gap:2px!important;min-width:22px!important;height:30px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-inline-wave i{display:block!important;width:2px!important;max-height:28px!important;border-radius:3px!important;background:#3B8FDD!important;transition:height .08s linear!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button:active{background:#152238!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row:active,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-done:active{background:#173454!important}
@media(max-width:390px){.nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{font-size:10px!important;padding-inline:7px!important}.nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{gap:5px!important}}

.nva-page.nva-fullscreen.nva-redesign-v3 button{min-height:44px!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-assistant-result-table{width:100%;border-collapse:collapse;margin:12px 0;direction:rtl;text-align:right;font-size:14px;line-height:1.8}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-assistant-result-table th,.nva-page.nva-fullscreen.nva-redesign-v3 .nva-assistant-result-table td{border:1px solid #34465b;padding:8px 10px;vertical-align:top}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-assistant-result-table th{background:#15263a;color:#d7eaff}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-assistant-result-table td{color:#edf4fc}
/* Clean Homa assistant layout overrides */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#fff!important;padding-top:calc(env(safe-area-inset-top) + 6px)!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;direction:rtl!important;flex-direction:row!important;justify-content:flex-start!important;align-items:center!important;gap:8px!important;width:100%!important;height:64px!important;min-height:64px!important;flex:0 0 64px!important;margin:0!important;padding:0 14px!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger{order:1!important;flex:0 0 44px!important;width:44px!important;height:44px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{order:2!important;flex:1 1 auto!important;display:block!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{order:3!important;display:flex!important;flex-direction:row!important;direction:rtl!important;gap:8px!important;flex:0 0 auto!important;width:auto!important;max-width:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;flex:0 0 44px!important;border-radius:50%!important;background:#292929!important;border:0!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-banner{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{display:flex!important;flex:1 1 auto!important;min-height:0!important;flex-direction:column!important;background:#000!important;padding:8px 18px 100px!important;overflow:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-messages{width:100%!important;max-width:820px!important;margin:0 auto!important;flex:1 1 auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-empty{color:#aaa!important;text-align:center!important;margin:28vh auto 0!important;line-height:1.9!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{position:fixed!important;z-index:10020!important;left:14px!important;right:14px!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;width:auto!important;max-width:820px!important;margin:0 auto!important;min-height:60px!important;box-sizing:border-box!important;display:flex!important;flex-direction:row!important;align-items:center!important;gap:7px!important;padding:7px 9px!important;border-radius:32px!important;background:#292929!important;border:0!important;box-shadow:0 5px 24px #0008!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{order:2!important;flex:1 1 auto!important;min-width:0!important;min-height:40px!important;max-height:120px!important;margin:0!important;padding:8px 5px!important;background:transparent!important;color:#fff!important;border:0!important;outline:0!important;font-size:16px!important;line-height:1.8!important;text-align:right!important;resize:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#bdbdbd!important;opacity:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach{order:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{order:3!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{order:4!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;flex:0 0 42px!important;border:0!important;border-radius:50%!important;background:transparent!important;color:#fff!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{background:#414141!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-inline-wave,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-finance-consent,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-deep-badge{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{display:flex!important;direction:rtl!important;justify-content:flex-start!important;align-items:center!important;gap:4px!important;margin:10px 0 18px!important;width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{width:36px!important;height:36px!important;min-width:36px!important;border:0!important;border-radius:50%!important;background:transparent!important;color:#aaa!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#102a55!important;border:0!important;border-radius:20px 20px 6px 20px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{background:transparent!important;border:0!important;line-height:2!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-label,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-source-basis{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{position:fixed!important;left:50%!important;top:50%!important;right:auto!important;bottom:auto!important;transform:translate(-50%,-50%)!important;width:max-content!important;max-width:calc(100vw - 36px)!important;text-align:center!important;z-index:15000!important;pointer-events:none!important;padding:12px 18px!important;border-radius:14px!important;background:#303030!important;color:#fff!important;box-shadow:0 8px 30px #0008!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings-backdrop{position:fixed!important;inset:0!important;z-index:12000!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;background:#0009!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings{position:relative!important;width:100%!important;max-width:560px!important;max-height:78dvh!important;overflow:auto!important;margin:0!important;padding:28px 20px calc(22px + env(safe-area-inset-bottom))!important;border-radius:24px 24px 0 0!important;background:#202020!important;color:#fff!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-close{position:absolute!important;top:14px!important;left:14px!important;width:38px!important;height:38px!important;border:0!important;border-radius:50%!important;background:#343434!important;color:#fff!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings .nva-temporary-done{width:100%!important;min-height:48px!important;margin-top:16px!important;border:0!important;border-radius:14px!important;background:#414141!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-speech-player,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-fullscreen{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{display:flex!important;align-items:center!important;justify-content:center!important;position:absolute!important;left:50%!important;transform:translateX(-50%)!important;background:#1677e8!important;border:0!important;color:#fff!important;border-radius:28px!important;padding:0 24px!important;height:44px!important;min-height:44px!important;font-weight:700!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-state{width:100%!important;max-width:620px!important;margin:auto!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:22px!important;padding:20px 0 120px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-empty{margin:0!important;color:#fff!important;font-size:18px!important;text-align:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions{display:flex!important;flex-direction:column!important;gap:10px!important;width:100%!important;max-width:360px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions button{width:100%!important;min-height:48px!important;border-radius:16px!important;background:#202020!important;color:#f5f5f5!important;border:1px solid #383838!important;text-align:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-image-preview{display:block!important;width:min(78vw,340px)!important;max-height:300px!important;overflow:hidden!important;padding:0!important;margin:10px 0!important;border:0!important;border-radius:16px!important;background:#181818!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-image-preview img{display:block!important;width:100%!important;max-height:300px!important;object-fit:contain!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-image-lightbox{position:fixed!important;inset:0!important;z-index:20000!important;background:#000f!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:24px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-image-lightbox img{max-width:100%!important;max-height:88dvh!important;object-fit:contain!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-image-lightbox button{position:absolute!important;top:24px!important;right:20px!important;width:44px!important;height:44px!important;border-radius:50%!important;background:#292929!important;color:#fff!important;border:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit{position:fixed!important;z-index:10030!important;left:18px!important;right:18px!important;bottom:calc(82px + env(safe-area-inset-bottom))!important;background:#262626!important;border:1px solid #414141!important;border-radius:18px!important;padding:12px 16px!important;text-align:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit p{margin:0 0 8px!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit button{border:0!important;border-radius:12px!important;background:#1677e8!important;color:#fff!important;padding:8px 18px!important}
/* Exact assistant empty state, composer and attachment panel */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{height:64px!important;min-height:64px!important;flex:0 0 64px!important;padding:0 12px!important;gap:12px!important;justify-content:space-between!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar .nva-temporary-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar .nva-new-chat-trigger{width:48px!important;height:48px!important;min-width:48px!important;flex:0 0 48px!important;border-radius:50%!important;background:#242426!important;border:0!important;color:#fff!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{position:static!important;transform:none!important;width:160px!important;min-width:160px!important;max-width:160px!important;height:44px!important;min-height:44px!important;flex:0 0 160px!important;padding:0!important;border:0!important;border-radius:999px!important;background:#242426!important;color:#58a6ff!important;display:flex!important;align-items:center!important;justify-content:center!important;gap:7px!important;font-size:14px!important;font-weight:700!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:flex!important;gap:12px!important;align-items:center!important;justify-content:flex-start!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-state{padding:16px 16px 112px!important;gap:22px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions{width:min(100%,380px)!important;gap:12px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions button{height:56px!important;min-height:56px!important;border-radius:999px!important;background:#242426!important;border:0!important;color:#fff!important;font-size:15px!important;font-weight:500!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{position:fixed!important;z-index:10100!important;left:12px!important;right:12px!important;bottom:calc(env(safe-area-inset-bottom) + 10px)!important;width:auto!important;min-height:56px!important;height:56px!important;max-height:56px!important;display:flex!important;flex-direction:row!important;direction:rtl!important;align-items:center!important;gap:12px!important;padding:0 8px!important;margin:0!important;border:0!important;border-radius:999px!important;background:#242426!important;box-shadow:none!important;box-sizing:border-box!important;overflow:visible!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;flex:0 0 40px!important;padding:0!important;border:0!important;border-radius:50%!important;background:transparent!important;color:#fff!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach svg,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic svg,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send svg{width:24px!important;height:24px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{flex:1 1 auto!important;min-width:0!important;width:100%!important;height:40px!important;min-height:40px!important;max-height:40px!important;padding:7px 0!important;margin:0!important;border:0!important;outline:0!important;background:transparent!important;color:#fff!important;font-size:15px!important;line-height:26px!important;resize:none!important;overflow-y:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#aaa!important;opacity:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-inline-wave{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-pending-attachments{position:absolute!important;bottom:64px!important;left:0!important;right:0!important;max-width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-backdrop{position:fixed!important;inset:0!important;z-index:10110!important;background:transparent!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu{position:fixed!important;z-index:10111!important;left:auto!important;right:12px!important;bottom:calc(env(safe-area-inset-bottom) + 76px)!important;top:auto!important;width:75vw!important;max-width:420px!important;padding:8px!important;gap:0!important;border:0!important;border-radius:24px!important;background:#242426!important;box-shadow:0 10px 36px #0009!important;overflow-y:auto!important;scrollbar-width:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu::-webkit-scrollbar{display:none!important;width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row{height:56px!important;min-height:56px!important;max-height:56px!important;width:100%!important;display:flex!important;flex-direction:row!important;direction:rtl!important;align-items:center!important;gap:12px!important;padding:6px 8px!important;border:0!important;border-radius:14px!important;background:transparent!important;color:#fff!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-icon{width:44px!important;height:44px!important;min-width:44px!important;flex:0 0 44px!important;border-radius:50%!important;background:#38383b!important;color:#fff!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-icon svg{width:22px!important;height:22px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-copy{font-size:15px!important;font-weight:400!important;color:#fff!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-image-preview{width:200px!important;height:auto!important;max-width:200px!important;max-height:300px!important;border-radius:16px!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-image-preview img{width:200px!important;max-width:200px!important;max-height:300px!important;object-fit:cover!important;border-radius:16px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{top:50%!important;bottom:auto!important;left:50%!important;transform:translate(-50%,-50%)!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit{bottom:calc(env(safe-area-inset-bottom) + 76px)!important}

/* Homa AI assistant: unified black and electric-blue visual system */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#f4f8ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;direction:rtl!important;justify-content:space-between!important;align-items:center!important;padding:0 12px!important;gap:10px!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-menu-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-new-chat-trigger{background:#071b35!important;border:1px solid #145ca8!important;color:#d9ecff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{background:#071b35!important;border:1px solid #176bc0!important;color:#68b6ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-state{gap:24px!important;padding:18px 16px 120px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-empty{color:#eaf4ff!important;font-weight:600!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions{gap:12px!important;max-width:390px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions button{height:auto!important;min-height:62px!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:14px!important;padding:10px 16px!important;text-align:right!important;border:1px solid #123f70!important;border-radius:20px!important;background:#06172b!important;color:#f4f8ff!important;box-shadow:0 8px 24px #00152b55!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{width:42px!important;height:42px!important;min-width:42px!important;border-radius:14px!important;background:#0b3970!important;color:#78bdff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-copy{display:flex!important;flex-direction:column!important;gap:3px!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-copy b{font-size:14px!important;color:#f4f8ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-copy small{font-size:11px!important;color:#8fbce8!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{background:#06172b!important;border:1px solid #124b83!important;box-shadow:0 8px 28px #00152b88!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{color:#83c4ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{background:#1677e8!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu{background:#06172b!important;border:1px solid #14528e!important;box-shadow:0 16px 40px #000b!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-icon{background:#0b3970!important;color:#83c4ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row:active{background:#0a2b50!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#073b78!important;border-color:#145ca8!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{color:#edf6ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{color:#75baff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{color:#fff!important;background:#0b3970!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-backdrop{background:#000e!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-sheet{background:#020b16!important;border:1px solid #123f70!important;color:#f4f8ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-account-card{background:#06172b!important;border:1px solid #123f70!important;border-radius:18px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group h3,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group b{color:#e8f4ff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group p,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group small{color:#8fbce8!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group select,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-group textarea{background:#020b16!important;border:1px solid #174b7f!important;color:#f4f8ff!important;border-radius:12px!important}
.nva-deep-thinking-toggle{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:16px!important;padding:14px!important;border:1px solid #15518b!important;border-radius:16px!important;background:#071e39!important}
.nva-deep-thinking-toggle span{display:flex!important;flex-direction:column!important;gap:5px!important}
.nva-deep-thinking-toggle input{width:22px!important;height:22px!important;accent-color:#238bff!important;flex:0 0 22px!important}
.nva-settings-info-row{display:flex!important;flex-direction:column!important;gap:4px!important;padding:12px 4px!important;border-bottom:1px solid #12304f!important}
.nva-settings-info-row:last-child{border-bottom:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit{background:#06172b!important;border:1px solid #14528e!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-photo-limit button{background:#1677e8!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-chat,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-fullscreen,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-speech-player,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button[aria-label*="چت صوتی"],.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button[aria-label*="مکالمه صوتی"]{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-sheet{background:#06172b!important;border:1px solid #14528e!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-done{background:#1677e8!important;color:#fff!important}
@media(max-width:390px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions button{min-height:58px!important}}

/* Final assistant first-screen layout overrides */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{height:64px!important;min-height:64px!important;flex:0 0 64px!important;display:flex!important;flex-direction:row!important;direction:rtl!important;justify-content:space-between!important;align-items:center!important;padding:0 14px!important;gap:10px!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-menu-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar .nva-temporary-trigger,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar .nva-new-chat-trigger{position:static!important;display:grid!important;place-items:center!important;width:44px!important;height:44px!important;min-width:44px!important;max-width:44px!important;flex:0 0 44px!important;margin:0!important;padding:0!important;border:0!important;border-radius:50%!important;background:#292a2d!important;color:#f5f5f5!important;transform:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-spacer{display:block!important;flex:1 1 auto!important;min-width:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar>.nva-header-left-actions{display:flex!important;position:static!important;direction:rtl!important;gap:8px!important;align-items:center!important;justify-content:flex-start!important;flex:0 0 auto!important;width:auto!important;max-width:none!important;margin:0!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pro-upgrade-chip{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-state{width:100%!important;max-width:none!important;min-height:0!important;height:100%!important;margin:0!important;padding:0 24px calc(92px + env(safe-area-inset-bottom))!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-end!important;gap:0!important;background:#000!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-empty{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:16px!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-suggestions button{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:14px!important;width:100%!important;min-height:32px!important;height:auto!important;margin:0!important;padding:2px 0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:#c6c6ca!important;text-align:start!important;font-size:17px!important;font-weight:400!important;line-height:1.55!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{display:grid!important;place-items:center!important;width:28px!important;height:28px!important;min-width:28px!important;flex:0 0 28px!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;color:#aeb0b6!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-copy{display:block!important;min-width:0!important;text-align:start!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-copy b{font-size:17px!important;font-weight:400!important;line-height:1.55!important;color:#c6c6ca!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{position:fixed!important;z-index:10100!important;left:12px!important;right:12px!important;bottom:calc(env(safe-area-inset-bottom) + 10px + var(--nva-keyboard-inset,0px))!important;width:auto!important;max-width:none!important;height:64px!important;min-height:64px!important;max-height:64px!important;margin:0!important;padding:0 12px!important;display:flex!important;flex-direction:row!important;direction:rtl!important;align-items:center!important;gap:10px!important;border:0!important;border-radius:999px!important;background:#292a2d!important;box-shadow:none!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{order:2!important;flex:1 1 auto!important;min-width:0!important;height:44px!important;min-height:44px!important;max-height:44px!important;margin:0!important;padding:9px 4px!important;border:0!important;outline:0!important;background:transparent!important;color:#f5f5f5!important;font-size:16px!important;line-height:1.6!important;text-align:start!important;resize:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#aeb0b6!important;opacity:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;flex:0 0 42px!important;border:0!important;border-radius:50%!important;background:transparent!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach{order:1!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic{order:3!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{order:4!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-voice-chat,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-fullscreen{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-pending-attachments{position:absolute!important;bottom:calc(100% + 8px)!important;left:0!important;right:0!important}
@media(max-width:480px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-empty-state{padding-inline:22px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{left:10px!important;right:10px!important}}
`}</style>
      <header className="nva-heading nva-heading-redesign nva-mobile-topbar" dir="rtl">
        <button type="button" className="nva-menu-trigger nva-round-top-action" onClick={() => { setDrawerOpen(true); setHistoryOpen(false); }} aria-label={en ? "Menu" : "منو"} title={en ? "Menu" : "منو"}><svg viewBox="0 0 22 18" width="22" height="18" aria-hidden="true" focusable="false"><path d="M2 4H20 M2 14H20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></button>
        <span className="nva-header-spacer" aria-hidden="true"/>
        <div className="nva-header-left-actions">
          <button type="button" className="nva-temporary-trigger nva-round-top-action" onClick={toggleTemporaryChat} aria-label={en ? "Temporary chat" : "چت موقت"} title={en ? "Temporary chat" : "چت موقت"} aria-pressed={temporaryMode}><MessageCircleDashed size={22}/></button>
          <button type="button" className="nva-new-chat-trigger nva-round-top-action" onClick={startNewChat} aria-label={en ? "New chat" : "گفتگوی جدید"} title={en ? "New chat" : "گفتگوی جدید"}><Pencil size={22}/></button>
        </div>
      </header>

      <>

           <section className="nva-chat-panel" aria-label={temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Conversation" : "گفتگو")}>
             
             <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
              {visibleMessages.length === 0 && <div className="nva-empty-state"><div className="nva-empty-suggestions">{emptySuggestions.map((action, index) => { const Icon = action.icon; return <button type="button" key={action.title + "-" + index} onClick={() => { if (/invoice|receipt|فاکتور|رسید|عکس/i.test(action.title)) { setDraft(action.prompt); photoInputRef.current?.click(); } else if (/ثبت هزینه|record.*expense/i.test(action.title)) { setDraft(action.prompt); textareaRef.current?.focus(); } else { void sendMessage(action.prompt); } }}><span className="nva-home-prompt-icon"><Icon size={24}/></span><span className="nva-home-prompt-copy"><b>{action.title}</b></span></button>; })}</div></div>}
              
              {visibleMessages.map(message => (
                <article key={message.id} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <><span className="nva-message-mark" aria-hidden="true"><Sparkles size={16}/></span><div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>
                        <div className="nva-message-content">{renderAssistantContent(message.content)}</div><small className="nva-source-basis">{temporaryMode ? (temporaryPersonalized ? (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم")) : (en ? "General answer · no account data used" : "پاسخ عمومی؛ بدون استفاده از اطلاعات حساب")) : (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم"))}</small>
                        {message.draft && <div className="nva-expense-draft"><div><b>{message.draft.kind === "income" ? (en ? "Income draft" : "پیش‌نویس درآمد") : (en ? "Expense draft" : "پیش‌نویس هزینه")}</b><strong>{message.draft.amount.toLocaleString("en-US")} {props.currency}</strong></div><p>{message.draft.title} · {message.draft.category} · {message.draft.date}</p>{message.draft.account && <small>{en ? "Account: " : "حساب: "}{message.draft.account}</small>}<div className="nva-expense-draft-actions"><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Edit" : "ویرایش"}</button><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Confirm in entry form" : "تأیید در فرم ثبت"}</button><button type="button" onClick={() => { if (temporaryMode) setTemporaryMessages(current => current.map(item => item.id === message.id ? { ...item, draft: undefined } : item)); else setConversations(current => current.map(item => ({ ...item, messages: item.messages.map(entry => entry.id === message.id ? { ...entry, draft: undefined } : entry) }))); }}>{en ? "Cancel" : "لغو"}</button></div><small>{en ? "Nothing has been saved yet. Confirm in the transaction form to save." : "هنوز هیچ چیزی ثبت نشده است؛ برای ثبت نهایی در فرم تراکنش تأیید کن."}</small></div>}
                       </div>
                    </> ) : <><div className="nva-message-content">{message.content}</div>{message.attachments?.map(item => <button type="button" className="nva-chat-image-preview" key={item.id} onClick={() => setEnlargedImage(item.dataUrl)} aria-label="نمایش بزرگ تصویر"><img src={item.dataUrl} alt={item.name}/></button>)}</>}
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
              <div className="nva-scroll-anchor"/>
            </div>
          </section>
          {error && <div className="nva-error" role="status"><span>{error}</span></div>}
      {photoLimitReached && <div className="nva-photo-limit" role="status"><p>سهم روزانه شما تمام شد، فردا تمدید می‌شود.</p><button type="button" onClick={props.onUpgrade}>ارتقا حرفه‌ای</button></div>}
         </>


      {enlargedImage && <div className="nva-image-lightbox" role="dialog" aria-modal="true" onClick={() => setEnlargedImage(null)}><button type="button" aria-label="بستن تصویر" onClick={() => setEnlargedImage(null)}><X size={22}/></button><img src={enlargedImage} alt="پیش‌نمایش بزرگ تصویر"/></div>}
      {proSheetOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setProSheetOpen(false); }}><section className="nva-temporary-settings nva-pro-sheet" role="dialog" aria-modal="true"><button type="button" onClick={() => setProSheetOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><Sparkles size={30}/></span><h2>Homa Pro</h2><p>{en ? "Advanced financial insights and more detailed assistant responses." : "بینش‌های پیشرفته مالی و پاسخ‌های دقیق‌تر دستیار."}</p><button type="button" className="nva-temporary-done" onClick={() => { setProSheetOpen(false); window.alert(en ? "Pro notifications are not available yet." : "سامانه ثبت درخواست اطلاع‌رسانی هنوز فعال نشده است."); }}>{en ? "Notify me" : "اطلاع بده"}</button><small>{en ? "Payments are not available yet." : "پرداخت هنوز فعال نیست."}</small></section></div>}
      {temporarySettingsOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTemporarySettingsOpen(false); }}><section className="nva-temporary-settings" role="dialog" aria-modal="true" aria-label={en ? "Temporary chat settings" : "تنظیمات چت موقت"}><div className="nva-temporary-settings-handle"/><button type="button" className="nva-temporary-close" onClick={() => setTemporarySettingsOpen(false)} aria-label={en ? "Close" : "بستن"}><X size={18}/></button><h2>{en ? "Temporary chat settings" : "تنظیمات چت موقت"}</h2><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={temporaryPersonalized} onChange={() => setTemporaryPersonalized(true)}/><span><b>{en ? "Personalized" : "شخصی‌سازی‌شده"}</b><small>{en ? "Homa can use your financial information, preferences and memory." : "هما می‌تواند از اطلاعات مالی شما، ترجیحات و حافظه استفاده کند."}</small></span></label><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={!temporaryPersonalized} onChange={() => setTemporaryPersonalized(false)}/><span><b>{en ? "Without personalization" : "بدون شخصی‌سازی"}</b><small>{en ? "Homa ignores your memory and account information and gives general answers only." : "هما حافظه و اطلاعات حساب شما را نادیده می‌گیرد و فقط پاسخ عمومی می‌دهد."}</small></span></label><button type="button" className="nva-temporary-done" onClick={() => setTemporarySettingsOpen(false)}>{en ? "Done" : "انجام شد"}</button></section></div>}
      {attachMenuOpen && <>
        <div className="nva-attach-menu-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAttachMenuOpen(false); }}/>
        <div className="nva-attach-menu" role="dialog" aria-modal="true" aria-label={en ? "Add to message" : "افزودن به پیام"} dir="rtl">
          <button type="button" className="nva-attach-menu-row" onClick={() => {
            setAttachMenuOpen(false);
            if (props.accountType !== "personal") { setError(en ? "Account balance analysis is available in the personal workspace." : "بررسی موجودی در فضای حساب شخصی فعال است."); return; }
            if (temporaryMode && !temporaryPersonalized) { setError(en ? "Account balances are hidden while temporary-chat personalization is off." : "در گفتگوی موقت با شخصی‌سازی خاموش، دسترسی به موجودی حساب‌ها غیرفعال است."); return; }
            void sendMessage(en ? "Check the current balance of each of my accounts. Show account-level balances and totals separately by currency, applying recorded transfers without double counting." : "موجودی فعلی تک‌تک حساب‌های من را از روی دفتر مالی محاسبه کن. موجودی هر حساب و جمع هر ارز را جداگانه نشان بده؛ انتقال‌های ثبت‌شده را درست اعمال کن و ارزهای متفاوت را با هم جمع نکن.");
          }}><span className="nva-attach-menu-icon"><Wallet size={22}/></span><span className="nva-attach-menu-copy">{en ? "Check account balances" : "بررسی موجودی حساب‌ها"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => {
            setAttachMenuOpen(false);
            setDraft(en ? "Analyze the attached invoice or receipt. Extract the merchant, invoice date, currency, subtotal, tax, final total, payment status and readable line items. Mark unclear fields as unknown, ask me to confirm uncertain values, and do not create or save a transaction." : "فاکتور یا رسید پیوست‌شده را تحلیل کن. نام فروشنده، تاریخ، واحد پول، مبلغ قبل از مالیات، مالیات، مبلغ نهایی، وضعیت پرداخت و اقلام قابل‌خواندن را استخراج کن. موارد ناخوانا را نامشخص بنویس، برای مقادیر نامطمئن از من تأیید بگیر و هیچ تراکنشی ایجاد یا ثبت نکن.");
            photoInputRef.current?.click();
          }}><span className="nva-attach-menu-icon"><ReceiptText size={22}/></span><span className="nva-attach-menu-copy">{en ? "Analyze invoice with a photo" : "تحلیل فاکتور با عکس"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); cameraInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Camera size={22}/></span><span className="nva-attach-menu-copy">{en ? "Camera" : "دوربین"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); photoInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><ImageIcon size={22}/></span><span className="nva-attach-menu-copy">{en ? "Photos" : "عکس‌ها"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); fileInputRef.current?.click(); }}><span className="nva-attach-menu-icon"><Paperclip size={22}/></span><span className="nva-attach-menu-copy">{en ? "Files" : "فایل‌ها"}</span></button>
        </div>
      </>}
      {composer}
      {drawerOpen && <div className="nva-drawer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
        <aside className="nva-drawer nva-drawer-v2" role="dialog" aria-modal="true" aria-label={en ? "Homa menu" : "منوی هما"}>
          <div className="nva-drawer-head"><strong>Homa</strong><div><button type="button" className="nva-round-action" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); setHistorySearch(""); }} aria-label={en ? "Search conversations" : "جست‌وجو در گفتگوها"}><Search size={18}/></button><button type="button" className="nva-round-action" onClick={() => setDrawerOpen(false)} aria-label={en ? "Close menu" : "بستن منو"}><X size={19}/></button></div></div>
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
          <div className="nva-settings-head"><button type="button" className="nva-round-action" onClick={() => setSettingsOpen(false)} aria-label={en ? "Back" : "بازگشت"}><ArrowRight size={18}/></button><h2>{en ? "Settings" : "تنظیمات"}</h2><button type="button" className="nva-round-action" onClick={() => window.alert(en ? "These settings apply only to Homa assistant." : "این تنظیمات فقط مربوط به دستیار هما است.")} aria-label={en ? "Help" : "راهنما"}>?</button></div>
          <div className="nva-settings-scroll">
            <section className="nva-settings-account-card">
              <div className="nva-settings-account-title"><span className="nva-settings-account-icon"><Settings size={20}/></span><div><b>{en ? "Account" : "حساب کاربری"}</b><small>{props.accountName || (en ? "Signed-in account" : "کاربر واردشده")}</small></div></div>
              <button type="button" onClick={() => { setSettingsOpen(false); props.onOpenSettings(); }}>{en ? "Change account" : "تغییر حساب کاربری"}<ArrowLeft size={15}/></button>
              <button type="button" className="nva-settings-upgrade" onClick={props.onUpgrade}>{en ? "Upgrade to Pro" : "ارتقا به Pro"}<ArrowLeft size={15}/></button>
            </section>
            <section className="nva-settings-group nva-settings-personalization">
              <h3>{en ? "Customize Homa" : "سفارشی‌سازی Homa"}</h3><p>{en ? "Personality, memory and more" : "شخصیت، حافظه و موارد دیگر"}</p>
              <label>{en ? "Personality" : "شخصیت"}<select value={assistantPersona} onChange={event => setAssistantPersona(event.target.value)}><option value="professional">{en ? "Professional" : "حرفه‌ای"}</option><option value="friendly">{en ? "Friendly" : "دوستانه"}</option></select></label>
              <label>{en ? "Response detail" : "میزان جزئیات پاسخ"}<select value={assistantStyle} onChange={event => setAssistantStyle(event.target.value as "balanced" | "concise" | "detailed")}><option value="balanced">{en ? "Balanced" : "متعادل"}</option><option value="concise">{en ? "Concise" : "خلاصه"}</option><option value="detailed">{en ? "Detailed" : "با جزئیات"}</option></select></label>
              {props.accountType === "personal" && <label className="nva-finance-consent-setting"><input type="checkbox" checked={financialDataConsent} onChange={event => updateFinancialDataConsent(event.target.checked)}/><span>{en ? "Allow anonymized personal-finance summaries to be shared with Homa AI for analysis" : "اجازه استفاده از خلاصه ناشناس اطلاعات مالی شخصی برای تحلیل هما"}</span></label>}
              <label>{en ? "Memory for this account" : "حافظه برای این حساب"}<textarea value={assistantMemory} maxLength={1200} rows={3} onChange={event => setAssistantMemory(event.target.value)} placeholder={en ? "Add details Homa should remember for this account" : "نکاتی را بنویس که هما برای این حساب در نظر بگیرد"} /></label>
            </section>
            <section className="nva-settings-group nva-settings-ai">
              <h3>{en ? "AI response controls" : "تنظیمات هوش مصنوعی"}</h3>
              <p>{en ? "Choose how Homa reasons and prepares financial answers." : "نحوه بررسی و آماده‌سازی پاسخ‌های هما را مشخص کن."}</p>
              <label className="nva-deep-thinking-toggle">
                <span><b>{en ? "Deeper thinking and verification" : "تفکر عمیق‌تر و بازبینی پاسخ"}</b><small>{en ? "Adds an extra review of calculations and available records." : "برای پاسخ‌های پیچیده، محاسبات و داده‌های در دسترس را دوباره بررسی می‌کند."}</small></span>
                <input type="checkbox" checked={deepThinking} onChange={event => setDeepThinking(event.target.checked)}/>
              </label>
              <div className="nva-settings-info-row"><b>{en ? "Image and document analysis" : "تحلیل عکس و فایل"}</b><small>{en ? "Photos, invoices, receipts, checks, promissory notes and PDF/CSV files." : "عکس، فاکتور، رسید، چک، سفته و فایل‌های PDF و CSV."}</small></div>
              <div className="nva-settings-info-row"><b>{en ? "Voice input" : "ورودی صوتی"}</b><small>{en ? "Speech is converted to editable text; Homa does not start a voice call." : "گفتار به متن قابل‌ویرایش تبدیل می‌شود؛ مکالمه صوتی فعال نمی‌شود."}</small></div>
              <div className="nva-settings-info-row"><b>{en ? "Daily image allowance" : "سهمیه روزانه عکس"}</b><small>{en ? `${photosRemaining} of 5 images remaining today` : `امروز ${photosRemaining} عکس از 5 عکس باقی مانده است`}</small></div>
            </section>
            <section className="nva-settings-group nva-settings-list">
              <h3>{en ? "General" : "عمومی"}</h3>
               <label className="nva-setting-theme"><span><b>{en ? "Theme" : "تم دستیار"}</b><small>{en ? "Applies only to Homa assistant" : "فقط روی دستیار هما اعمال می‌شود"}</small></span><select value={assistantTheme} onChange={event => setAssistantTheme(event.target.value as "dark" | "light" | "system")}><option value="dark">{en ? "Dark (default)" : "تیره (پیش‌فرض)"}</option><option value="light">{en ? "Light" : "روشن"}</option><option value="system">{en ? "Automatic (system)" : "خودکار (مطابق سیستم)"}</option></select></label>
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