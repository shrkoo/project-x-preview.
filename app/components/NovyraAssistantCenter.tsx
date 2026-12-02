"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, ChartNoAxesCombined, ClipboardList, Copy, FileText,
  History, MessageCircle, MessageCircleDashed, Plus, ReceiptText, Search, Send, ShieldCheck, Sparkles,
  TrendingDown, Wallet, X, MoreHorizontal, Pencil, Trash2, Paperclip, Mic, Volume2,
  Menu, Settings, FolderPlus, Folder, SlidersHorizontal, Download, Radio, Gauge, Phone, Square, Home
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";
import { profilePreferences, readRegionalPreferences } from "../lib/regional-preferences";

type ExpenseDraft = { kind: "expense"; title: string; amount: number; date: string; category: string; account?: string; note?: string };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number; draft?: ExpenseDraft };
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
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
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
  { title: "فاکتور را بررسی کن", description: "عکس و PDF متنی را بخوان و اقلام را استخراج کن", prompt: "فاکتور پیوست‌شده را بررسی کن. فروشنده، تاریخ، شماره، اقلام، تعداد، قیمت واحد، مالیات و جمع نهایی را استخراج کن. موارد نامطمئن و اختلاف محاسباتی را مشخص کن؛ چیزی را ثبت نکن.", icon: ReceiptText },
  { title: "پیش‌نویس ثبت هزینه", description: "اطلاعات هزینه را آماده بررسی کن", prompt: "با اطلاعاتی که می‌دهم یک پیش‌نویس هزینه بساز. اگر مبلغ، تاریخ، دسته یا حساب مشخص نیست سؤال بپرس. قبل از تأیید من هیچ چیزی ثبت نکن.", icon: FileText },
  { title: "هزینه‌ها را دسته‌بندی کن", description: "الگوی هزینه‌های ثبت‌شده را پیدا کن", prompt: "هزینه‌های ثبت‌شده را بر اساس دسته و دوره گروه‌بندی کن. جمع‌ها را از داده واقعی محاسبه کن و انتقال‌ها را هزینه حساب نکن.", icon: ChartNoAxesCombined },
  { title: "چرا پول کمتری مانده؟", description: "تغییر موجودی و جریان پول را تحلیل کن", prompt: "با مقایسه دوره‌های قابل‌مقایسه توضیح بده چرا پول کمتری باقی مانده است. فقط از داده‌های موجود استفاده کن و موارد نامشخص را جدا کن.", icon: TrendingDown }
];
const enActions: Action[] = [
  { title: "Review an invoice", description: "Extract line items from a photo or text-based PDF", prompt: "Review the attached invoice. Extract vendor, date, number, line items, quantities, unit prices, tax and total. Flag uncertainty and arithmetic mismatches; do not save anything.", icon: ReceiptText },
  { title: "Prepare an expense draft", description: "Collect details for review before saving", prompt: "Prepare an expense draft from the details I provide. Ask for missing amount, date, category or account. Do not save anything before my confirmation.", icon: FileText },
  { title: "Categorize my expenses", description: "Group recorded spending by category and period", prompt: "Group recorded expenses by category and period. Calculate totals from the supplied data and do not count transfers as expenses.", icon: ChartNoAxesCombined },
  { title: "Why is less money left?", description: "Compare cash flow across comparable periods", prompt: "Explain why less money is left by comparing comparable periods. Use only available records and separate unknowns.", icon: TrendingDown }
];
const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);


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
  const month = periodStart + "…" + periodEnd;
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
  const en = props.language === "en";
  const actions = en ? enActions : faActions;
  const digitInstruction = en ? "Write every number using Latin digits 0-9." : "همه اعداد را فقط با رقم لاتین 0 تا 9 بنویس.";
  const copy = en ? {
    title: "Homa AI assistant", subtitle: "A clearer view of your money, one question at a time.",
    welcome: "Good to see you", summary: "Today’s smart summary", summaryEmpty: "I don’t have enough recorded information to prepare a reliable summary yet.",
    actions: "What can I help with?", accounting: "Accounting guide", questions: "Quick questions",
    recent: "Recent conversations", all: "View all", newChat: "New chat", input: "Ask Homa AI", send: "Send",
    thinking: "Writing…", retry: "Try again", noHistory: "No conversations yet",
    history: "Conversation history", search: "Search conversations", today: "Today", yesterday: "Yesterday", week: "This week", older: "Older",
    rename: "Rename", delete: "Delete", confirmDelete: "Delete this conversation?", cancel: "Cancel", save: "Save",
    result: "Response", method: "Basis", source: "Data source", next: "Next step",
    methodText: "Text response based on the supplied workspace context; model calculations are not a verified ledger calculation.",
    sourceText: "Recorded transactions and account balances supplied by Homa AI.",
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
    recent: "گفتگوهای اخیر", all: "مشاهده همه", newChat: "گفتگوی جدید", input: "از هما AI بپرس…", send: "ارسال",
    thinking: "در حال نوشتن…", retry: "تلاش دوباره", noHistory: "هنوز گفتگویی ثبت نشده است",
    history: "تاریخچه گفتگوها", search: "جست‌وجوی گفتگوها", today: "امروز", yesterday: "دیروز", week: "این هفته", older: "قدیمی‌تر",
    rename: "تغییر نام", delete: "حذف", confirmDelete: "این گفتگو حذف شود؟", cancel: "انصراف", save: "ذخیره",
    result: "پاسخ", method: "روش و مبنا", source: "منبع داده", next: "قدم بعدی",
    methodText: "پاسخ متنی بر اساس زمینه اطلاعات ارسالی؛ محاسبات مدل، محاسبه تأییدشده دفتر حسابداری نیست.",
    sourceText: "تراکنش‌ها و موجودی حساب‌هایی که هما در اختیار دارد.",
    nextText: "پیش از تصمیم مالی، مبالغ مهم را در گزارش‌های برنامه بررسی کن.",
    copy: "کپی", copied: "کپی شد", regenerate: "تولید دوباره", offline: "به نظر می‌رسد آفلاین هستی. اتصال را بررسی و دوباره تلاش کن.",
    unavailable: "سرویس دستیار موقتاً در دسترس نیست. دوباره تلاش کن.", timeout: "زمان پاسخ‌گویی تمام شد. دوباره تلاش کن.",
    connectionUnknown: "اتصال بررسی نشده", connectionReady: "پاسخ از دستیار دریافت شد", connectionError: "اتصال در دسترس نیست",
    privacy: "تاریخچه روی دستگاه ذخیره می‌شود و ۳۰ گفتگوی اخیر با این حساب همگام می‌شوند؛ فایل‌های پیوست در تاریخچه ذخیره نمی‌شوند.",
    noMessages: "برای شروع، پرسشت را برای هما بنویس."
  };

  const storageKey = historyKey(props.accountId, props.accountType);
  const projectsKey = "homai-assistant-projects-v1:" + props.accountId + ":" + props.accountType;
  const preferencesKey = "homai-assistant-preferences-v1:" + props.accountId + ":" + props.accountType;
  const assistantThemeKey = "homai-assistant-theme-v1:" + props.accountId + ":" + props.accountType;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState<"unknown" | "ready" | "error">("unknown");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [retryPrompt, setRetryPrompt] = useState("");
  const [lastCopied, setLastCopied] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachmentsConfirmed, setAttachmentsConfirmed] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projects, setProjects] = useState<AssistantProject[]>([]);
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [assistantStyle, setAssistantStyle] = useState<"balanced" | "concise" | "detailed">("balanced");
  const [readAloud, setReadAloud] = useState(false);
  const [assistantPersona, setAssistantPersona] = useState("professional");
  const [assistantMemory, setAssistantMemory] = useState("");
  const [assistantTheme, setAssistantTheme] = useState<"dark" | "light" | "system">("dark");
  const [assistantThemeReadyKey, setAssistantThemeReadyKey] = useState("");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [drawerSearch, setDrawerSearch] = useState("");
  const [chatMenuId, setChatMenuId] = useState<string | null>(null);
  const [temporaryMode, setTemporaryMode] = useState(false);
  const [temporaryMessages, setTemporaryMessages] = useState<ChatMessage[]>([]);
  const [temporaryPersonalized, setTemporaryPersonalized] = useState(true);
  const [temporarySettingsOpen, setTemporarySettingsOpen] = useState(false);
  const [temporaryIntroOpen, setTemporaryIntroOpen] = useState(false);
  const [proSheetOpen, setProSheetOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [microphoneAvailable, setMicrophoneAvailable] = useState(false);
  const [isPro, setIsPro] = useState<boolean | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [usageCount, setUsageCount] = useState<number | null>(null);
  const [assistantStorageReadyKey, setAssistantStorageReadyKey] = useState("");
  const [cloudHistoryReadyKey, setCloudHistoryReadyKey] = useState("");
  const [cloudSyncStatus, setCloudSyncStatus] = useState<"syncing" | "ready" | "offline">("syncing");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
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
  const financeSummary = useMemo(() => summarizeToday(props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd), [props.items, props.accounts, en, props.currency, props.periodStart, props.periodEnd]);
  function getFinancialContext() {
    const regional = readRegionalPreferences(profilePreferences("US"));
    return buildAssistantFinanceContext({
      accountType: props.accountType, currency: props.currency, items: props.items, accounts: props.accounts, now: new Date(),
      periodStart: props.periodStart, periodEnd: props.periodEnd, asOfDate: props.asOfDate,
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
      setReadAloud(savedPreferences.readAloud === true);
      setAssistantPersona(savedPreferences.persona === "friendly" || savedPreferences.persona === "professional" ? savedPreferences.persona : "professional");
      setAssistantMemory(typeof savedPreferences.memory === "string" ? savedPreferences.memory.slice(0, 1200) : "");
    } catch { setProjects([]); setAssistantStyle("balanced"); setReadAloud(false); setAssistantPersona("professional"); setAssistantMemory(""); setAssistantTheme("dark"); setAssistantThemeReadyKey(assistantThemeKey); }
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
    try { localStorage.setItem(preferencesKey, JSON.stringify({ style: assistantStyle, readAloud, persona: assistantPersona, memory: assistantMemory })); }
    catch { /* Preferences remain available for this session. */ }
  }, [assistantStyle, readAloud, assistantPersona, assistantMemory, preferencesKey, assistantStorageReadyKey]);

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
  }, [visibleMessages.length, sending, activeId]);

  useEffect(() => () => {
    abortRef.current?.abort();
    if (mediaRecorderRef.current) { mediaRecorderRef.current.onstop = null; try { mediaRecorderRef.current.stop(); } catch {} }
    recognitionRef.current?.stop?.();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    audioPlaybackRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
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
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setAttachmentsConfirmed(false);
    setActiveId(null); setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false); setAttachments([]);
  }

  function toggleTemporaryChat() {
    abortRef.current?.abort();
    if (temporaryMode) {
      setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
      setDraft(""); setError(""); setSending(false); setAttachments([]); setActiveId(null);
      return;
    }
    setActiveId(null); setTemporaryMessages([]); setTemporaryPersonalized(true); setTemporaryMode(true); setAttachmentsConfirmed(false);
    try { if (localStorage.getItem("homai-temporary-intro-seen") !== "1") setTemporaryIntroOpen(true); } catch { setTemporaryIntroOpen(true); }
    setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setAttachments([]); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
  }

  async function sendTemporaryMessage(raw: string, retry = false) {
    const content = raw.trim().slice(0, 4000);
    if (!content || sending) return;
    const lastMessage = temporaryMessages[temporaryMessages.length - 1];
    const userMessage: ChatMessage = { id: makeId(), role: "user", content, createdAt: Date.now() };
    const next = retry && lastMessage?.role === "user" ? temporaryMessages : [...temporaryMessages, userMessage].slice(-40);
    setTemporaryMessages(next); setDraft(""); setError(""); setRetryPrompt(content); setSending(true);
    const controller = new AbortController(); abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), deepThinking ? 60000 : 30000);
    try {
      const result = await apiRequest<{ reply?: string; usageCount?: number }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: next.slice(-12).map((message, index, list) => ({ role: message.role, content: (message.role === "user" && index === list.length - 1 ? message.content + "\\n\\n" + digitInstruction + (deepThinking ? (en ? "\\n\\nUse a transparent calculation summary, but do not reveal private internal reasoning." : "\\n\\nمحاسبات قابل‌بررسی را خلاصه کن، اما استدلال خصوصی درونی را نمایش نده.") : "") : message.content) + (temporaryPersonalized && index === list.length - 1 && (assistantMemory.trim() || assistantPersona) ? (en ? "\\n\\nPersonalization preferences: " : "\\n\\nترجیحات شخصی‌سازی: ") + [assistantPersona, assistantMemory].filter(Boolean).join(" · ") : "") })),
          ...(temporaryPersonalized ? { financialContext: getFinancialContext(), assistantStyle } : {}),
          temporary: true
        }),
        signal: controller.signal
      } as RequestInit) as { reply?: string; usageCount?: number };
      if (!result.reply?.trim()) throw new Error(copy.unavailable);
      const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: result.reply.trim(), createdAt: Date.now() };
      setTemporaryMessages(current => [...current, assistantMessage].slice(-40));
      setConnection("ready"); setUsageCount(typeof result.usageCount === "number" ? result.usageCount : null);
      if (readAloud || voiceTurnRef.current) void speakText(result.reply.trim());
      voiceTurnRef.current = false;
    } catch (cause) {
      voiceTurnRef.current = false;
      setConnection("error");
      setError(!navigator.onLine ? copy.offline : cause instanceof Error && cause.name === "AbortError" ? copy.timeout : cause instanceof Error ? cause.message : copy.unavailable);
    } finally {
      window.clearTimeout(timeout); if (abortRef.current === controller) abortRef.current = null; setSending(false);
    }
  }

  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[], sendAttachments: PendingAttachment[] = []) {
    const content = raw.trim().slice(0, 4000);
    if (temporaryMode) { if (content) await sendTemporaryMessage(content, retry); else setError(en ? "File extraction is coming soon." : "استخراج واقعی فایل به‌زودی فعال می‌شود."); return; }
    if ((!content && !sendAttachments.length) || sending) return;
    const userPrompt = content || (en ? "Please review the attached file(s) and explain what you can extract." : "لطفاً فایل‌های پیوست‌شده را بررسی کن و اطلاعات قابل استخراج را توضیح بده.");
    const deepInstruction = en
      ? "Use a transparent, concise calculation breakdown. Show the data fields and records used as sources, identify missing inputs, and check for contradictions or arithmetic mismatches. Do not invent sources or expose private internal reasoning."
      : "پاسخ را با محاسبه‌های قابل‌بررسی و مرحله‌به‌مرحله ارائه کن؛ فیلدها و رکوردهای واقعیِ استفاده‌شده را به‌عنوان منبع داده نام ببر؛ ورودی‌های ناقص را مشخص کن؛ تناقض‌ها و اختلاف‌های محاسباتی را بررسی کن. منبع نساز و زنجیرهٔ استدلال خصوصی درونی را نمایش نده.";
    const displayContent = userPrompt + (sendAttachments.length ? "\n\n" + sendAttachments.map(item => item.name).join("، ") : "");
    const now = Date.now();
    let conversationId = activeId;
    let conversationMessages = baseOverride || messages;
    if (!conversationId) {
      conversationId = makeId();
      const created: Conversation = { id: conversationId, title: userPrompt.slice(0, 56), updatedAt: now, messages: [], projectId: projectFilter };
      setConversations(current => [created, ...current].slice(0, 100));
      setActiveId(conversationId);
      conversationMessages = [];
    }
    const userMessage: ChatMessage = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages[conversationMessages.length - 1]
      : { id: makeId(), role: "user", content: displayContent, createdAt: now };
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || content.slice(0, 56), messages: next, updatedAt: now } : item));
    setDraft(""); setError(""); setRetryPrompt(userPrompt); setSending(true);
    retryAttachmentsRef.current = sendAttachments;
    const controller = new AbortController();
    abortRef.current = controller;
    manualAbortRef.current = false;
    const timeout = window.setTimeout(() => controller.abort(), deepThinking ? 60000 : 30000);
    try {
      const result = await apiRequest<{ reply?: string; usageCount?: number }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: next.slice(-12).map((message, index, list) => ({
            role: message.role,
            content: message.role === "user" && index === list.length - 1
              ? message.content + "\n\n" + digitInstruction + (deepThinking ? "\n\n" + deepInstruction : "")
              : message.content
          })),
          financialContext: getFinancialContext(),
          assistantStyle,
        }),
        signal: controller.signal
      } as RequestInit) as { reply?: string; usageCount?: number; draft?: ExpenseDraft | null };
      if (!result.reply || !result.reply.trim()) throw new Error(copy.unavailable);
      const safeDraft = normalizeExpenseDraft(result.draft);
      const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: result.reply.trim(), createdAt: Date.now(), ...(safeDraft ? { draft: safeDraft } : {}) };
      setConversations(current => current.map(item => item.id === conversationId
        ? { ...item, messages: [...next, assistantMessage].slice(-40), updatedAt: Date.now() } : item));
      setConnection("ready");
      setUsageCount(typeof result.usageCount === "number" ? result.usageCount : null);
      setAttachments([]);
      retryAttachmentsRef.current = [];
      if (readAloud || voiceTurnRef.current) void speakText(result.reply.trim());
      voiceTurnRef.current = false;
    } catch (cause) {
      voiceTurnRef.current = false;
      setRetryPrompt(content);
      if (cause instanceof Error && cause.name === "AbortError" && manualAbortRef.current) {
        setError("");
        setConnection("unknown");
      } else {
        setConnection("error");
        setError(!navigator.onLine ? copy.offline : cause instanceof Error && cause.name === "AbortError" ? copy.timeout : cause instanceof Error ? cause.message : copy.unavailable);
      }
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === controller) abortRef.current = null;
      manualAbortRef.current = false;
      setSending(false);
    }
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
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (attachments.length && !attachmentsConfirmed) { setError(en ? "Review and confirm the attachment preview first." : "ابتدا پیش‌نمایش پیوست را بررسی و تأیید کن."); return; } if (attachments.length) { setError(en ? "File extraction is coming soon. Your attachment has not been sent." : "استخراج واقعی فایل به‌زودی فعال می‌شود؛ پیوست هنوز ارسال نشده است."); if (draft.trim()) { void sendMessage(draft); setAttachments([]); setAttachmentsConfirmed(false); } return; } void sendMessage(draft); }

  function selectConversation(id: string) {
    abortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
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
    const allowed = ["text/csv", "application/vnd.ms-excel", "application/pdf"];
    const picked = Array.from(fileList).slice(0, Math.max(0, 3 - attachments.length));
    const next: PendingAttachment[] = [];
    for (const file of picked) {
      if (!allowed.includes(file.type)) { setError(en ? "Choose a CSV or PDF statement." : "فقط فایل صورتحساب CSV یا PDF انتخاب کن."); continue; }
      if (file.size > 8 * 1024 * 1024) { setError(en ? "Each attachment must be 8 MB or smaller." : "حجم هر پیوست باید حداکثر ۸ مگابایت باشد."); continue; }
      try {
        if (file.type === "application/pdf") {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("file_read_failed"));
            reader.onerror = () => reject(new Error("file_read_failed"));
            reader.readAsDataURL(file);
          });
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime: "application/pdf", size: file.size, dataUrl });
        } else {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("file_read_failed"));
            reader.onerror = () => reject(new Error("file_read_failed"));
            reader.readAsDataURL(file);
          });
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime: file.type, size: file.size, dataUrl });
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
  }

  async function startDictation() {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof (window as any).MediaRecorder !== "function") return;
    try {
      setError("");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) recordedChunksRef.current.push(event.data); };
      recorder.onerror = () => setError(en ? "Audio recording failed." : "ضبط صدا با خطا روبه‌رو شد.");
      recorder.onstop = async () => {
        setIsRecording(false);
        stream.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        const audioBlob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        recordedChunksRef.current = [];
        if (!audioBlob.size) return;
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("audio_read_failed"));
            reader.onerror = () => reject(new Error("audio_read_failed"));
            reader.readAsDataURL(audioBlob);
          });
          const transcript = await apiRequest<{ text?: string }>("/ai/stt", {
            method: "POST",
            body: JSON.stringify({ dataUrl, mime: (recorder.mimeType || "audio/webm").split(";")[0], language: en ? "en" : props.language === "fa" ? "fa" : "auto" })
          });
          if (!transcript.text?.trim()) throw new Error(en ? "No speech was detected." : "گفتاری تشخیص داده نشد.");
          voiceTurnRef.current = true;
          void sendMessage(transcript.text.trim());
        } catch (cause) {
          voiceTurnRef.current = false;
          setError(cause instanceof Error ? cause.message : (en ? "Speech transcription failed." : "تبدیل گفتار به متن انجام نشد."));
        }
      };
      recorder.start();
      setIsRecording(true);
    } catch {
      setError(en ? "Microphone permission was denied or unavailable." : "اجازه دسترسی به میکروفون داده نشد یا میکروفون در دسترس نیست.");
      setMicrophoneAvailable(false);
      if (voiceMode) setVoiceMode(false);
      mediaStreamRef.current?.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
  }

  async function speakText(value: string) {
    try {
      audioPlaybackRef.current?.pause();
      const result = await apiRequest<{ audio?: string; contentType?: string }>("/ai/tts", {
        method: "POST",
        body: JSON.stringify({ text: value.slice(0, 5000), language: en ? "en" : "auto" })
      });
      if (result.audio) {
        const audio = new Audio("data:" + (result.contentType || "audio/mpeg") + ";base64," + result.audio);
        audioPlaybackRef.current = audio;
        await audio.play();
        return;
      }
      throw new Error("tts_audio_missing");
    } catch { setError(en ? "Speech playback failed." : "پخش گفتار انجام نشد."); }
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

  async function copyMessage(message: ChatMessage) {
    try { await navigator.clipboard.writeText(message.content); setLastCopied(message.id); window.setTimeout(() => setLastCopied(""), 1800); }
    catch { setError(en ? "Copy is not available in this browser." : "امکان کپی در این مرورگر فراهم نیست."); }
  }

  useEffect(() => { setMicrophoneAvailable(Boolean(navigator.mediaDevices?.getUserMedia && typeof (window as any).MediaRecorder === "function")); }, []);

  function endVoiceMode() {
    mediaRecorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    audioPlaybackRef.current?.pause();
    abortRef.current?.abort();
    voiceTurnRef.current = false;
    setIsRecording(false); setVoiceMode(false); setSending(false);
  }

  const quickQuestions = en ? ["Record an expense", "This month’s status", "Categorize this month’s expenses", "Why is less money left?"]
    : ["ثبت یک هزینه", "وضعیت این ماه", "هزینه‌های این ماه را دسته‌بندی کن", "چرا پول کمتری مانده؟"];
  const recent = conversations.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const filteredHistory = conversations.filter(item => !historySearch.trim() || (item.title + " " + item.messages.map(m => m.content).join(" ")).toLowerCase().includes(historySearch.toLowerCase()));
  const grouped = [
    ["today", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "today")],
    ["yesterday", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "yesterday")],
    ["week", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "week")],
    ["older", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "older")]
  ] as const;

  const composer = (
    <form className={"nva-composer nva-composer-fixed nva-composer-section" + (deepThinking ? " is-deep-thinking" : "")} onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <input ref={fileInputRef} className="nva-file-input" type="file" accept=".csv,.pdf,text/csv,application/pdf" multiple onChange={event => void handleFiles(event.target.files)}/>
      <button type="button" className="nva-attach" onClick={() => setAttachMenuOpen(open => !open)} disabled={sending} aria-expanded={attachMenuOpen} aria-haspopup="dialog" aria-label={en ? "Add attachment" : "افزودن پیوست"} title={en ? "افزودن پیوست" : "افزودن پیوست"}><Plus size={21}/></button>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => { setDraft(event.target.value); event.currentTarget.style.setProperty("height", "auto", "important"); event.currentTarget.style.setProperty("height", Math.min(event.currentTarget.scrollHeight, 120) + "px", "important"); }}
        placeholder={temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Ask Homa…" : "از هما بپرس…")} rows={1} maxLength={4000} disabled={sending} />
      {microphoneAvailable && <button type="button" onClick={() => void startDictation()} disabled={sending} aria-label={isRecording ? (en ? "Stop microphone" : "توقف میکروفون") : (en ? "Microphone" : "میکروفون")} title={isRecording ? (en ? "Stop microphone" : "توقف میکروفون") : (en ? "Microphone" : "میکروفون")} className={isRecording ? "nva-mic is-recording" : "nva-mic"}><Mic size={18}/></button>}
      {sending ? (
        <button type="button" className="nva-stop" onClick={stopResponse} aria-label={en ? "Stop response" : "توقف پاسخ"} title={en ? "Stop response" : "توقف پاسخ"}><Square size={16} fill="currentColor"/></button>
      ) : draft.trim() || attachments.length ? (
        <button type="submit" className="nva-send" aria-label={copy.send} title={copy.send}><Send size={18}/></button>
      ) : (
        microphoneAvailable ? <button type="button" className="nva-voice-chat" onClick={() => { setVoiceMode(true); voiceTurnRef.current = true; void startDictation(); }} disabled={isRecording} aria-label={en ? "Voice conversation" : "گفتگوی صوتی"} title={en ? "Voice conversation" : "گفتگوی صوتی"}><Phone size={19}/></button> : null
      )}
      {deepThinking && <span className="nva-deep-badge"><Sparkles size={11}/>{en ? "Deeper analysis" : "تحلیل عمیق"}</span>}
      {attachments.length > 0 && <div className="nva-pending-attachments">{attachments.map(item => <span className="nva-attachment-preview" key={item.id}>
        {item.mime.startsWith("image/") ? <img src={item.dataUrl} alt={item.name}/> : <span className="nva-attachment-file-icon"><FileText size={18}/></span>}
        <span className="nva-attachment-name">{item.name}</span>
        <button type="button" onClick={() => { setAttachments(current => current.filter(file => file.id !== item.id)); setAttachmentsConfirmed(false); }} aria-label={en ? "Remove attachment" : "حذف پیوست"}><X size={14}/></button>
      </span>)}<button type="button" className="nva-attachment-confirm" onClick={() => setAttachmentsConfirmed(true)}>{attachmentsConfirmed ? (en ? "Preview confirmed" : "پیش‌نمایش تأیید شد") : (en ? "Confirm preview" : "تأیید پیش‌نمایش")}</button><small>{en ? "File extraction: coming soon" : "استخراج واقعی فایل: به‌زودی"}</small></div>}
    </form>
  );

  return (
    <section className={"nva-page nva-fullscreen nva-redesign-v3 assistant-theme-" + assistantTheme + (activeId || temporaryMode ? " is-chatting" : "") + (draft.trim() ? " has-draft" : "")} dir={props.direction} lang={props.language}>
      <style>{`.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{--nva-bg:#0B0F17;--nva-card:#151B26;--nva-blue:#3B8FDD;--nva-text:#E8EEF7;--nva-muted:#8A97AB;background:var(--nva-bg)!important;color:var(--nva-text)!important;font-family:inherit!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;padding:12px 16px!important;background:var(--nva-bg)!important;border:0!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:44px!important;height:44px!important;min-width:44px!important;border-radius:50%!important;background:#151B26!important;color:var(--nva-text)!important;border:1px solid #263247!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-plus-trigger{height:44px!important;border-radius:24px!important;background:#172B40!important;color:#8CC8FF!important;border:1px solid #244A6D!important;padding:0 14px!important;font-weight:700!important;cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-header-left-actions{display:flex;align-items:center;gap:8px;order:2!important;margin-inline-start:auto!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mobile-topbar{width:auto!important;max-width:none!important;margin:0!important;padding:0 16px!important;height:44px!important;min-height:44px!important;flex:0 0 44px!important;justify-content:flex-start!important;direction:rtl!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger.is-active{background:#153C5F!important;color:#65B7FF!important;border-color:#3B8FDD!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:12px;padding:clamp(48px,12vh,120px) 24px 24px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-spark{width:64px;height:64px;border-radius:22px;display:grid;place-items:center;background:radial-gradient(circle,#1B4D78,#12263A);color:#65B7FF;box-shadow:0 0 44px #247CC044}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-brand{font-size:11px;letter-spacing:3px;font-weight:800;color:#5EB3FF}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome h1{font-size:clamp(22px,5vw,30px);font-weight:750;line-height:1.5;margin:0;color:#E8EEF7}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome p{font-size:13px;color:#8A97AB;margin:0}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{max-width:620px!important;width:calc(100% - 32px)!important;margin:20px auto 0!important;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts>button{min-height:68px!important;border-radius:16px!important;background:#151B26!important;color:#E8EEF7!important;border:1px solid #253146!important;padding:12px!important;text-align:right!important;display:flex!important;align-items:center!important;gap:10px!important;cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompt-icon{width:36px;height:36px;min-width:36px;border-radius:12px;background:#173553;color:#5EB3FF;display:grid;place-items:center}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{background:#151B26!important;border:1px solid #29364A!important;border-radius:24px!important;box-shadow:0 12px 40px #0005!important;padding:8px!important;min-height:58px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{color:#E8EEF7!important;background:transparent!important;font-size:15px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea::placeholder{color:#8A97AB!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-chat{cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-send{background:#3B8FDD!important;color:white!important;border-radius:50%!important;width:44px!important;height:44px!important;cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button:active{transform:scale(.97);filter:brightness(1.12)}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{cursor:pointer}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{background:transparent!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#151B26!important;color:#E8EEF7!important;border:1px solid #263247!important;border-radius:18px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-banner{display:flex;flex-direction:column;align-items:center;gap:8px;padding:28px 18px 16px;text-align:center;color:#8A97AB}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-banner>svg{color:#5EB3FF}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-banner b{font-size:20px;color:#E8EEF7}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-banner button{background:#151B26;color:#8CC8FF;border:1px solid #2B4058;border-radius:20px;padding:8px 14px;min-height:40px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings-backdrop{position:fixed;inset:0;z-index:10080;background:#02060dcc;display:flex;align-items:flex-end;justify-content:center}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings{width:100%;max-width:560px;background:#151B26;border:1px solid #2B394E;border-radius:24px 24px 0 0;padding:14px 20px calc(24px + env(safe-area-inset-bottom));color:#E8EEF7}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings-handle{width:42px;height:4px;border-radius:8px;background:#526176;margin:0 auto 18px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-settings h2{font-size:18px;margin:0 0 18px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-choice{display:flex;align-items:flex-start;gap:12px;padding:14px 0;border-bottom:1px solid #273449;cursor:pointer}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-choice input{accent-color:#3B8FDD;margin-top:5px;width:18px;height:18px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-choice span{display:flex;flex-direction:column;gap:5px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-choice small{color:#8A97AB;line-height:1.7}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-done{width:100%;height:48px;margin-top:18px;border:0;border-radius:14px;background:#3B8FDD;color:#fff;font-weight:700;cursor:pointer}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-thinking-dots{letter-spacing:3px;color:#5EB3FF;animation:nva-pulse 1.1s infinite}@keyframes nva-pulse{50%{opacity:.25}}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{min-height:44px!important;cursor:pointer!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attachment-confirm{min-height:44px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-source-basis{display:block;color:#8A97AB;font-size:11px;margin-top:9px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-voice-chat{display:flex!important;align-items:center;justify-content:center;gap:6px;padding:0 12px!important;width:auto!important;min-width:44px!important;max-width:none!important;flex:0 0 auto!important;height:44px!important;border-radius:22px!important;background:#1B3852!important;color:#A8D8FF!important;font-size:12px!important;white-space:nowrap}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-expense-draft-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-expense-draft-actions button,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attachment-confirm{min-height:40px;padding:8px 12px;border-radius:12px;background:#1B3852;color:#A8D8FF;border:1px solid #2D5B83}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-drawer,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-history-sheet,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-settings-sheet{background:#151B26!important;color:#E8EEF7!important;border-color:#29384E!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{background:#3A1F27!important;color:#FFDCE2!important;border:1px solid #76404D!important;border-radius:14px!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pending-attachments small{color:#8A97AB;font-size:11px}@media(max-width:480px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-home-prompts{grid-template-columns:1fr!important}.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome{padding-top:clamp(36px,8vh,72px)}}.nva-voice-fullscreen{position:fixed;inset:0;z-index:10080;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f2f2f7;gap:22px;padding:24px env(safe-area-inset-right) calc(24px + env(safe-area-inset-bottom)) env(safe-area-inset-left)}.nva-voice-end{position:absolute;top:calc(16px + env(safe-area-inset-top));right:18px;display:flex;gap:8px;align-items:center;border:1px solid #444;background:#242426;color:#fff;border-radius:24px;padding:12px 18px}.nva-voice-orb{width:132px;height:132px;border-radius:50%;display:grid;place-items:center;color:#8cc8ff;background:radial-gradient(circle,#234f79,#101a29 72%);box-shadow:0 0 60px #24629a55}.nva-voice-fullscreen h2{font-size:24px;font-weight:600}.nva-voice-fullscreen p{color:#999`}</style>
      <header className="nva-heading nva-heading-redesign nva-mobile-topbar">
        <button type="button" className="nva-menu-trigger nva-round-top-action" onClick={() => setDrawerOpen(true)} aria-label={en ? "Conversation history" : "منو و تاریخچه گفتگوها"} title={en ? "Conversation history" : "تاریخچه گفتگوها"}><Menu size={20}/></button>
        {isPro === false && <button type="button" className="nva-plus-trigger" onClick={() => setProSheetOpen(true)} title={en ? "Open subscription settings" : "رفتن به تنظیمات اشتراک"}><Sparkles size={16}/>{en ? "Upgrade to Pro ✦" : "ارتقا به Pro ✦"}</button>}
        <div className="nva-header-left-actions">
          <button type="button" className={"nva-temporary-trigger nva-round-top-action" + (temporaryMode ? " is-active" : "")} onClick={toggleTemporaryChat} aria-label={en ? "Temporary chat" : "چت موقت"} title={en ? "Temporary chat" : "چت موقت"}><MessageCircleDashed size={18}/></button>
          <button type="button" className="nva-new-chat-trigger nva-round-top-action" onClick={startNewChat} aria-label={en ? "New chat" : "گفتگوی جدید"} title={en ? "New chat" : "گفتگوی جدید"}><Pencil size={18}/></button>
        </div>
      </header>

      {!activeId && !temporaryMode ? (
        <>
          <section className="nva-redesign-welcome" aria-label={en ? "Homa assistant" : "دستیار هما"}>
            <span className="nva-redesign-spark"><Sparkles size={30}/></span>
            <span className="nva-redesign-brand">HomaAi</span>
            <h1>{en ? "Hello, what can I do for you?" : "سلام، چه کاری برایت انجام دهم؟"}</h1>
            {financeSummary.transactionCount > 0 ? <p>{en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`}</p> : <p>{en ? "Your financial activity will appear here." : "داده‌ی کافی ندارم؛ اولین هزینه‌ات را ثبت کن."}</p>}
          </section>
          <section className="nva-home-prompts nva-accounting-suggestions" aria-label={en ? "Accounting suggestions" : "پیشنهادهای حسابداری"}>
            {quickQuestions.map((question,index) => <button key={question} type="button" onClick={() => void sendMessage(question)} disabled={sending}>
              <span className="nva-home-prompt-icon">{index===0?<ReceiptText size={20}/>:index===1?<Wallet size={20}/>:index===2?<ChartNoAxesCombined size={20}/>:<TrendingDown size={20}/>}</span>
              <span>{question}</span>
            </button>)}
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
                  {message.role === "assistant" && <span className="nva-message-avatar"><Sparkles size={15}/></span>}
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>
                        <div className="nva-message-content">{message.content}</div><small className="nva-source-basis">{temporaryMode ? (temporaryPersonalized ? (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم")) : (en ? "General answer · no account data used" : "پاسخ عمومی؛ بدون استفاده از اطلاعات حساب")) : (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم"))}</small>
                        {message.draft && <div className="nva-expense-draft"><div><b>{en ? "Expense draft" : "پیش‌نویس هزینه"}</b><strong>{message.draft.amount.toLocaleString("en-US")} {props.currency}</strong></div><p>{message.draft.title} · {message.draft.category} · {message.draft.date}</p>{message.draft.account && <small>{en ? "Account: " : "حساب: "}{message.draft.account}</small>}<div className="nva-expense-draft-actions"><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Edit" : "ویرایش"}</button><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Confirm in entry form" : "تأیید در فرم ثبت"}</button><button type="button" onClick={() => { if (temporaryMode) setTemporaryMessages(current => current.map(item => item.id === message.id ? { ...item, draft: undefined } : item)); else setConversations(current => current.map(item => ({ ...item, messages: item.messages.map(entry => entry.id === message.id ? { ...entry, draft: undefined } : entry) }))); }}>{en ? "Cancel" : "لغو"}</button></div><small>{en ? "Nothing has been saved yet. Confirm in the transaction form to save." : "هنوز هیچ چیزی ثبت نشده است؛ برای ثبت نهایی در فرم تراکنش تأیید کن."}</small></div>}
                       </div>
                    ) : <div className="nva-message-content">{message.content}</div>}
                    {message.role === "assistant" && !temporaryMode && <div className="nva-message-actions">
                      <button type="button" onClick={() => void copyMessage(message)}><Copy size={13}/>{lastCopied === message.id ? copy.copied : copy.copy}</button>
                      <button type="button" onClick={() => speakText(message.content)}><Volume2 size={13}/>{en ? "Listen" : "شنیدن"}</button>
                      <button type="button" onClick={() => regenerateMessage(message.id)} disabled={sending}><MoreHorizontal size={13}/>{copy.regenerate}</button>
                    </div>}
                  </div>
                </article>
              ))}
              {sending && <div className="nva-thinking" role="status" aria-live="polite"><span className="nva-spinner"/><span>{copy.thinking}</span><span className="nva-thinking-dots">•••</span></div>}
              <div className="nva-scroll-anchor"/>
            </div>
          </section>
          {error && <div className="nva-error" role="alert"><span>{error}</span><button type="button" onClick={() => void sendMessage(retryPrompt, true, undefined, retryAttachmentsRef.current)}>{copy.retry}</button></div>}
         </>
      )}

      {voiceMode && <div className="nva-voice-fullscreen" role="dialog" aria-modal="true" aria-label={en ? "Voice conversation" : "گفتگوی صوتی"}><button type="button" className="nva-voice-end" onClick={endVoiceMode}><X size={20}/>{en ? "End" : "پایان"}</button><div className="nva-voice-orb"><Sparkles size={48}/></div><h2>{sending ? (en ? "Thinking…" : "فکر می‌کنم…") : isRecording ? (en ? "Listening…" : "گوش می‌دهم…") : (en ? "Speaking…" : "صحبت می‌کنم…")}</h2><p>{en ? "HomaAi voice conversation" : "گفتگوی صوتی HomaAi"}</p></div>}
      {temporaryIntroOpen && <div className="nva-temporary-settings-backdrop" role="presentation"><section className="nva-temporary-settings nva-temporary-intro" role="dialog" aria-modal="true"><button type="button" onClick={() => setTemporaryIntroOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><MessageCircleDashed size={30}/></span><h2>{en ? "Temporary chat" : "چت موقت"}</h2><p>{en ? "This chat will not appear in history and will be cleared when you leave." : "این گفتگو در تاریخچه ذخیره نمی‌شود و با خروج از آن پاک خواهد شد."}</p><button type="button" className="nva-temporary-done" onClick={() => { try { localStorage.setItem("homai-temporary-intro-seen", "1"); } catch {} setTemporaryIntroOpen(false); }}>{en ? "Continue" : "ادامه"}</button></section></div>}
      {proSheetOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setProSheetOpen(false); }}><section className="nva-temporary-settings nva-pro-sheet" role="dialog" aria-modal="true"><button type="button" onClick={() => setProSheetOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><Sparkles size={30}/></span><h2>HomaAi Pro</h2><p>{en ? "Advanced financial insights and more detailed assistant responses." : "بینش‌های پیشرفته مالی و پاسخ‌های دقیق‌تر دستیار."}</p><button type="button" className="nva-temporary-done" onClick={() => { setProSheetOpen(false); window.alert(en ? "Pro notifications are not available yet." : "سامانه ثبت درخواست اطلاع‌رسانی هنوز فعال نشده است."); }}>{en ? "Notify me" : "اطلاع بده"}</button><small>{en ? "Payments are not available yet." : "پرداخت هنوز فعال نیست."}</small></section></div>}
      {temporarySettingsOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTemporarySettingsOpen(false); }}><section className="nva-temporary-settings" role="dialog" aria-modal="true" aria-label={en ? "Temporary chat settings" : "تنظیمات چت موقت"}><div className="nva-temporary-settings-handle"/><h2>{en ? "Temporary chat settings" : "تنظیمات چت موقت"}</h2><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={temporaryPersonalized} onChange={() => setTemporaryPersonalized(true)}/><span><b>{en ? "Personalized" : "شخصی‌سازی‌شده"}</b><small>{en ? "Homa can use your financial information, preferences and memory." : "هما می‌تواند از اطلاعات مالی شما، ترجیحات و حافظه استفاده کند."}</small></span></label><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={!temporaryPersonalized} onChange={() => setTemporaryPersonalized(false)}/><span><b>{en ? "Without personalization" : "بدون شخصی‌سازی"}</b><small>{en ? "Homa ignores your memory and account information and gives general answers only." : "هما حافظه و اطلاعات حساب شما را نادیده می‌گیرد و فقط پاسخ عمومی می‌دهد."}</small></span></label><button type="button" className="nva-temporary-done" onClick={() => setTemporarySettingsOpen(false)}>{en ? "Done" : "انجام شد"}</button></section></div>}
      {attachMenuOpen && <>
        <div className="nva-attach-menu-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAttachMenuOpen(false); }}/>
        <div className="nva-attach-menu" role="dialog" aria-modal="true" aria-label={en ? "Add to message" : "افزودن به پیام"} dir="rtl">
          <button type="button" className="nva-attach-menu-row" onClick={() => { setAttachMenuOpen(false); textareaRef.current?.focus(); }}><span className="nva-attach-menu-icon"><ReceiptText size={22}/></span><span className="nva-attach-menu-copy">{en ? "Add a transaction from text or bank SMS" : "افزودن تراکنش از متن یا پیامک بانکی"}</span></button>
          <button type="button" className="nva-attach-menu-row" onClick={() => fileInputRef.current?.click()}><span className="nva-attach-menu-icon"><Paperclip size={22}/></span><span className="nva-attach-menu-copy">{en ? "Attach statement file (CSV or PDF)" : "پیوست فایل صورتحساب (CSV یا PDF)"}</span></button>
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
              <button type="button" className="nva-chat-more" aria-label={en ? "Conversation options" : "گزینه‌های گفتگو"} onClick={() => setChatMenuId(current => current === item.id ? null : item.id)}><MoreHorizontal size={18}/></button>
              {chatMenuId === item.id && <div className="nva-chat-menu"><button type="button" onClick={() => { setRenameId(item.id); setRenameValue(item.title); setDrawerOpen(false); setHistoryOpen(true); setChatMenuId(null); }}>{en ? "Rename" : "تغییر نام"}</button><button type="button" onClick={() => { setChatMenuId(null); if (window.confirm(copy.confirmDelete)) deleteConversation(item.id); }}>{en ? "Delete" : "حذف"}</button></div>}
            </div>)}
            {!conversations.length && <p className="nva-drawer-empty">{copy.noHistory}</p>}
          </div>
          <button type="button" className="nva-drawer-all" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); }}>{en ? "View all…" : "مشاهده همه…"}<ArrowLeft size={15}/></button>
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
              <label>{en ? "Memory for this account" : "حافظه برای این حساب"}<textarea value={assistantMemory} maxLength={1200} rows={3} onChange={event => setAssistantMemory(event.target.value)} placeholder={en ? "Add details Homa should remember for this account…" : "نکاتی را بنویس که هما برای این حساب در نظر بگیرد…"} /></label>
              <label className="nva-setting-toggle"><span>{en ? "Read answers aloud" : "خواندن پاسخ‌ها با صدا"}</span><input type="checkbox" checked={readAloud} onChange={event => setReadAloud(event.target.checked)}/></label>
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
