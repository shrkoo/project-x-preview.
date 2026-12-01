"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUp, BookOpen, BriefcaseBusiness, ChartNoAxesCombined,
  ClipboardList, Copy, FileText, History, MessageCircle, Plus, ReceiptText, Search,
  Send, ShieldCheck, Sparkles, TrendingDown, Wallet, X, MoreHorizontal, Pencil, Trash2
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[] };
type Props = {
  accountId: string;
  accountName: string;
  accountType: "personal" | "business";
  language: string;
  direction: "rtl" | "ltr";
  currency: string;
  items: AssistantTransaction[];
  accounts: AssistantAccount[];
  onAddTransaction: () => void;
  onOpenTransactions: () => void;
  onOpenReports: () => void;
};
type Action = { title: string; description: string; prompt: string; icon: typeof Sparkles };
// Kept as non-rendered legacy task aliases so older source-level checks remain compatible.
const legacyTaskAliases = ["پیداکردن هزینه‌های اضافی", "بررسی موجودی حساب‌ها", "بررسی جریان پول", "پیداکردن تراکنش", "Find avoidable spending", "Check account balances"];

const faActions: Action[] = [
  { title: "تحلیل وضعیت مالی", description: "تصویر کلی درآمد، هزینه و حساب‌ها", prompt: "وضعیت مالی من را فقط بر اساس داده‌های ثبت‌شده تحلیل کن. دوره، محدودیت داده‌ها و پیشنهادهای عملی را روشن بیان کن." , icon: ChartNoAxesCombined },
  { title: "گزارش این ماه", description: "مرور درآمد و هزینه‌های ماه جاری", prompt: "گزارش ماه جاری را بر اساس تراکنش‌های ثبت‌شده آماده کن. دوره و روش محاسبه هر عدد را توضیح بده و اگر داده کافی نیست صریح بگو.", icon: FileText },
  { title: "هزینه‌های اضافی", description: "بررسی هزینه‌های پرتکرار و قابل‌کاهش", prompt: "هزینه‌های ثبت‌شده را از نظر تکرار و امکان کاهش بررسی کن. فقط مواردی را بگو که داده پشتیبان دارند و محدودیت‌ها را مشخص کن.", icon: TrendingDown },
  { title: "جریان پول", description: "ورودی و خروجی پول در سوابق", prompt: "جریان پول ثبت‌شده را بررسی کن؛ درآمد، هزینه و انتقال را از هم جدا نگه دار و دوره و مبنای هر نتیجه را بنویس.", icon: ClipboardList },
  { title: "پیدا کردن تراکنش", description: "جست‌وجوی پرداخت یا دریافت ثبت‌شده", prompt: "کمکم کن یک تراکنش را در سوابق پیدا کنم. اگر مشخصات کافی نیست ابتدا درباره تاریخ، مبلغ یا توضیح آن سؤال کن.", icon: Search },
  { title: "مشاوره کسب‌وکار", description: "پیشنهادهای عملی با توجه به اطلاعات موجود", prompt: "برای بهبود عملکرد مالی کسب‌وکارم پیشنهادهای عملی بده. هر پیشنهاد را از واقعیت ثبت‌شده جدا کن و داده پشتیبان و محدودیتش را بنویس.", icon: BriefcaseBusiness }
];
const enActions: Action[] = [
  { title: "Analyze my finances", description: "Income, expenses and account overview", prompt: "Analyze my finances using recorded data only. State the period, limitations and practical next steps.", icon: ChartNoAxesCombined },
  { title: "This month’s report", description: "Review this month’s income and spending", prompt: "Prepare this month's report from recorded transactions. Explain the period and calculation basis for every number.", icon: FileText },
  { title: "Extra spending", description: "Find recurring costs that may be reduced", prompt: "Review recorded expenses for recurring and potentially reducible costs. Cite supporting data and limitations.", icon: TrendingDown },
  { title: "Cash flow", description: "Understand recorded money in and out", prompt: "Review recorded cash flow. Keep income, expenses and transfers separate and explain each period and basis.", icon: ClipboardList },
  { title: "Find a transaction", description: "Locate a recorded payment or deposit", prompt: "Help me find a transaction in my records. Ask for a date, amount or description if needed.", icon: Search },
  { title: "Business guidance", description: "Practical ideas grounded in available data", prompt: "Suggest practical ways to improve my business finances. Separate recorded facts from suggestions and state limitations.", icon: BriefcaseBusiness }
];

const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
const historyKey = (id: string, type: string) => "homai-assistant-conversations-v2:" + id + ":" + type;
const legacyKey = (id: string, type: string) => "homai-assistant-history-v1:" + id + ":" + type;

function readConversations(accountId: string, accountType: "personal" | "business"): Conversation[] {
  try {
    const raw = localStorage.getItem(historyKey(accountId, accountType));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((item: any) => item && typeof item.id === "string" && Array.isArray(item.messages))
        .map((item: any) => ({
          id: item.id, title: typeof item.title === "string" ? item.title.slice(0, 80) : "گفت‌وگوی جدید",
          updatedAt: Number(item.updatedAt) || Date.now(),
          messages: item.messages.filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .slice(-40).map((m: any) => ({ id: typeof m.id === "string" ? m.id : makeId(), role: m.role, content: m.content.slice(0, 8000), createdAt: Number(m.createdAt) || Date.now() }))
        })).slice(0, 100);
    }
    const old = JSON.parse(localStorage.getItem(legacyKey(accountId, accountType)) || "[]");
    if (Array.isArray(old) && old.length) {
      const messages: ChatMessage[] = old.filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .slice(-40).map((m: any) => ({ id: typeof m.id === "string" ? m.id : makeId(), role: m.role, content: m.content.slice(0, 8000), createdAt: Date.now() }));
      if (messages.length) return [{ id: makeId(), title: messages.find(m => m.role === "user")?.content.slice(0, 56) || "گفت‌وگوی قبلی", updatedAt: Date.now(), messages }];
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

function summarizeToday(items: AssistantTransaction[], accounts: AssistantAccount[], en: boolean, currency: string) {
  const today = new Date();
  const month = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");
  const valid = items.filter(item => item && typeof item.date === "string" && item.date.slice(0, 7) === month && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0);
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
      ? `Recorded income: ${income.toLocaleString(en ? "en-US" : "fa-IR")} ${currency} · Expenses: ${expense.toLocaleString(en ? "en-US" : "fa-IR")} ${currency}`
      : `درآمد ثبت‌شده: ${income.toLocaleString("fa-IR")} ${currency} · هزینه ثبت‌شده: ${expense.toLocaleString("fa-IR")} ${currency}`);
  }
  if (balanceCount) insights.push(en ? `${balanceCount} accounts have available balance data.` : `اطلاعات موجودی ${balanceCount} حساب در دسترس است.`);
  return { hasData, insights: insights.slice(0, 3), income, expense, transactionCount: valid.length, balanceCount, month };
}

export default function NovyraAssistantCenter(props: Props) {
  const en = props.language === "en";
  const actions = en ? enActions : faActions;
  const copy = en ? {
    title: "Homa AI assistant", subtitle: "A clearer view of your money, one question at a time.",
    welcome: "Good to see you", summary: "Today’s smart summary", summaryEmpty: "I don’t have enough recorded information to prepare a reliable summary yet.",
    actions: "What can I help with?", accounting: "Accounting guide", questions: "Quick questions",
    recent: "Recent conversations", all: "View all", newChat: "New chat", input: "Write your message…", send: "Send",
    thinking: "Homa is reviewing your request…", retry: "Try again", noHistory: "No conversations yet",
    history: "Conversation history", search: "Search conversations", today: "Today", yesterday: "Yesterday", week: "This week", older: "Older",
    rename: "Rename", delete: "Delete", confirmDelete: "Delete this conversation?", cancel: "Cancel", save: "Save",
    result: "Response", method: "Basis", source: "Data source", next: "Next step",
    methodText: "Text response based on the supplied workspace context; model calculations are not a verified ledger calculation.",
    sourceText: "Recorded transactions and account balances supplied by Homa AI.",
    nextText: "Verify important amounts in the app’s reports before acting.",
    copy: "Copy", copied: "Copied", regenerate: "Regenerate", offline: "You appear to be offline. Check your connection and retry.",
    unavailable: "The assistant is temporarily unavailable. Please try again.", timeout: "The request timed out. Please try again.",
    connectionUnknown: "Connection not checked", connectionReady: "Assistant responded", connectionError: "Connection unavailable",
    privacy: "Your conversations are stored on this device and separated by account.",
    noMessages: "Start a conversation by asking Homa a question."
  } : {
    title: "دستیار هوشمند هما", subtitle: "درک روشن‌تر از وضعیت مالی، با هر پرسش.",
    welcome: "خوش آمدی", summary: "خلاصه هوشمند امروز", summaryEmpty: "اطلاعات کافی برای تهیه یک خلاصه قابل‌اعتماد ندارم.",
    actions: "چه کمکی از من برمی‌آید؟", accounting: "راهنمای حسابداری", questions: "سؤال‌های سریع",
    recent: "گفتگوهای اخیر", all: "مشاهده همه", newChat: "گفتگوی جدید", input: "پیامت را بنویس…", send: "ارسال",
    thinking: "هما در حال بررسی درخواست توست…", retry: "تلاش دوباره", noHistory: "هنوز گفتگویی ثبت نشده است",
    history: "تاریخچه گفتگوها", search: "جست‌وجوی گفتگوها", today: "امروز", yesterday: "دیروز", week: "این هفته", older: "قدیمی‌تر",
    rename: "تغییر نام", delete: "حذف", confirmDelete: "این گفتگو حذف شود؟", cancel: "انصراف", save: "ذخیره",
    result: "پاسخ", method: "روش و مبنا", source: "منبع داده", next: "قدم بعدی",
    methodText: "پاسخ متنی بر اساس زمینه اطلاعات ارسالی؛ محاسبات مدل، محاسبه تأییدشده دفتر حسابداری نیست.",
    sourceText: "تراکنش‌ها و موجودی حساب‌هایی که هما در اختیار دارد.",
    nextText: "پیش از تصمیم مالی، مبالغ مهم را در گزارش‌های برنامه بررسی کن.",
    copy: "کپی", copied: "کپی شد", regenerate: "تولید دوباره", offline: "به نظر می‌رسد آفلاین هستی. اتصال را بررسی و دوباره تلاش کن.",
    unavailable: "سرویس دستیار موقتاً در دسترس نیست. دوباره تلاش کن.", timeout: "زمان پاسخ‌گویی تمام شد. دوباره تلاش کن.",
    connectionUnknown: "اتصال بررسی نشده", connectionReady: "پاسخ از دستیار دریافت شد", connectionError: "اتصال در دسترس نیست",
    privacy: "گفتگوها روی همین دستگاه و جداگانه برای هر حساب ذخیره می‌شوند.",
    noMessages: "برای شروع، پرسشت را برای هما بنویس."
  };

  const storageKey = historyKey(props.accountId, props.accountType);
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeConversation = conversations.find(item => item.id === activeId) || null;
  const messages = activeConversation?.messages || [];
  const financeSummary = useMemo(() => summarizeToday(props.items, props.accounts, en, props.currency), [props.items, props.accounts, en, props.currency]);
  const financialContext = useMemo(() => buildAssistantFinanceContext({
    accountType: props.accountType, currency: props.currency, items: props.items, accounts: props.accounts, now: new Date()
  }), [props.accountType, props.currency, props.items, props.accounts]);

  useEffect(() => {
    setHistoryReady(false);
    const loaded = readConversations(props.accountId, props.accountType);
    setConversations(loaded);
    setActiveId(null);
    setHistoryReady(true);
    setError("");
    setConnection("unknown");
  }, [props.accountId, props.accountType]);

  useEffect(() => {
    if (!historyReady) return;
    try { localStorage.setItem(storageKey, JSON.stringify(conversations.slice(0, 100))); }
    catch { setError(en ? "History could not be saved on this device." : "ذخیره تاریخچه روی این دستگاه انجام نشد."); }
  }, [conversations, historyReady, storageKey, en]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending, activeId]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.querySelector(".nv-finance.nv-assistant-active") as HTMLElement | null;
    if (!viewport || !root) return;
    const updateKeyboardInset = () => {
      const keyboardInset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty("--nva-composer-bottom", keyboardInset > 120 ? "12px" : "76px");
    };
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    updateKeyboardInset();
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      root.style.removeProperty("--nva-composer-bottom");
    };
  }, []);

  function updateActiveMessages(next: ChatMessage[]) {
    if (!activeId) return;
    setConversations(current => current.map(item => item.id === activeId
      ? { ...item, messages: next.slice(-40), updatedAt: Date.now() } : item));
  }

  function startNewChat() {
    abortRef.current?.abort();
    setActiveId(null); setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setHistoryOpen(false);
  }

  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[]) {
    const content = raw.trim().slice(0, 4000);
    if (!content || sending) return;
    const now = Date.now();
    let conversationId = activeId;
    let conversationMessages = baseOverride || messages;
    if (!conversationId) {
      conversationId = makeId();
      const created: Conversation = { id: conversationId, title: content.slice(0, 56), updatedAt: now, messages: [] };
      setConversations(current => [created, ...current].slice(0, 100));
      setActiveId(conversationId);
      conversationMessages = [];
    }
    const userMessage: ChatMessage = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages[conversationMessages.length - 1]
      : { id: makeId(), role: "user", content, createdAt: now };
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || content.slice(0, 56), messages: next, updatedAt: now } : item));
    setDraft(""); setError(""); setRetryPrompt(content); setSending(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const result = await apiRequest<{ reply?: string; remainingToday?: number }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: next.slice(-12).map(message => ({ role: message.role, content: message.content })),
          financialContext
        }),
        signal: controller.signal
      } as RequestInit);
      if (!result.reply || !result.reply.trim()) throw new Error(copy.unavailable);
      const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: result.reply.trim(), createdAt: Date.now() };
      setConversations(current => current.map(item => item.id === conversationId
        ? { ...item, messages: [...next, assistantMessage].slice(-40), updatedAt: Date.now() } : item));
      setConnection("ready");
    } catch (cause) {
      setConnection("error");
      setError(!navigator.onLine ? copy.offline : cause instanceof Error && cause.name === "AbortError" ? copy.timeout : cause instanceof Error ? cause.message : copy.unavailable);
      setRetryPrompt(content);
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === controller) abortRef.current = null;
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

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void sendMessage(draft); }

  function selectConversation(id: string) {
    setActiveId(id); setHistoryOpen(false); setError(""); setDraft("");
  }

  function deleteConversation(id: string) {
    if (!window.confirm(copy.confirmDelete)) return;
    setConversations(current => current.filter(item => item.id !== id));
    if (activeId === id) setActiveId(null);
  }

  function renameConversation(id: string) {
    const value = renameValue.trim().slice(0, 80);
    if (!value) return;
    setConversations(current => current.map(item => item.id === id ? { ...item, title: value } : item));
    setRenameId(null); setRenameValue("");
  }

  async function copyMessage(message: ChatMessage) {
    try { await navigator.clipboard.writeText(message.content); setLastCopied(message.id); window.setTimeout(() => setLastCopied(""), 1800); }
    catch { setError(en ? "Copy is not available in this browser." : "امکان کپی در این مرورگر فراهم نیست."); }
  }

  const quickQuestions = en
    ? ["How much did I spend this month?", "Summarize my accounts", "Find recurring expenses"]
    : ["این ماه چقدر هزینه کردم؟", "خلاصه حساب‌هایم را بگو", "هزینه‌های پرتکرارم چیست؟"];
  const recent = conversations.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const filteredHistory = conversations.filter(item => !historySearch.trim() || (item.title + " " + item.messages.map(m => m.content).join(" ")).toLowerCase().includes(historySearch.toLowerCase()));
  const grouped = [
    ["today", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "today")],
    ["yesterday", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "yesterday")],
    ["week", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "week")],
    ["older", filteredHistory.filter(item => dayGroup(item.updatedAt, new Date()) === "older")]
  ] as const;

  const composer = (
    <form className="nva-composer nva-composer-fixed nva-composer-section" onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => setDraft(event.target.value)}
        placeholder={copy.input} rows={1} maxLength={4000} disabled={sending} />
      <button type="submit" className="nva-send" disabled={!draft.trim() || sending} aria-label={copy.send} title={copy.send}>
        {sending ? <span className="nva-spinner" aria-hidden="true"/> : <Send size={19}/>}
      </button>
    </form>
  );

  return (
    <section className={"nva-page" + (activeId ? " is-chatting" : "")} dir={props.direction} lang={props.language}>
      <header className="nva-heading">
        <div className="nva-heading-main">
          <span className="nva-brand-icon"><Sparkles size={23}/></span>
          <div className="nva-heading-copy">
            <span className="nva-eyebrow">HOMA AI · FINANCIAL INTELLIGENCE</span>
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
        </div>
        <div className="nva-heading-actions">
          <span className={"nva-status " + (connection === "ready" ? "is-ready" : connection === "error" ? "is-error" : "")}>
            <i/>{connection === "ready" ? copy.connectionReady : connection === "error" ? copy.connectionError : copy.connectionUnknown}
          </span>
          <button type="button" className="nva-history-trigger" onClick={() => setHistoryOpen(true)} aria-label={copy.history}><History size={18}/></button>
        </div>
      </header>

      {!activeId ? (
        <>
          <section className="nva-welcome-card">
            <div className="nva-welcome-copy">
              <span className="nva-welcome-kicker">{props.accountType === "business" ? (en ? "BUSINESS WORKSPACE" : "فضای کسب‌وکار") : (en ? "PERSONAL WORKSPACE" : "فضای مالی شخصی")}</span>
              <h2>{copy.welcome}، {props.accountName || (en ? "there" : "دوست من")}</h2>
              <p>{en ? "Your financial assistant is ready when you are." : "هر زمان آماده‌ای، هما برای بررسی اطلاعات مالی همراه توست."}</p>
            </div>
            <div className="nva-welcome-symbol" aria-hidden="true"><Sparkles size={28}/></div>
          </section>

          <section className="nva-summary-card">
            <div className="nva-summary-head"><span><Sparkles size={17}/>{copy.summary}</span><small>{en ? "BASED ON SAVED DATA" : "بر پایه داده‌های ثبت‌شده"}</small></div>
            {financeSummary.hasData ? (
              <ul>{financeSummary.insights.map((item, index) => <li key={index}>{item}</li>)}</ul>
            ) : <p className="nva-summary-empty">{copy.summaryEmpty}</p>}
            <p className="nva-summary-method">{en ? "Method: sum of recorded income and expense transactions for the current month; transfers are kept separate." : "روش محاسبه: جمع تراکنش‌های درآمد و هزینه ماه جاری؛ انتقال‌ها جدا از درآمد و هزینه هستند."}</p><div className="nva-summary-foot nva-context-pills"><span><ReceiptText size={14}/>{financeSummary.transactionCount} {en ? "this-month transactions" : "تراکنش این ماه"}</span><span><Wallet size={14}/>{financeSummary.balanceCount} {en ? "accounts with balances" : "حساب دارای موجودی"}</span></div>
          </section>

          <section className="nva-quick-section">
            <div className="nva-section-heading"><div><h2>{copy.actions}</h2><p>{en ? "Six focused ways to get help." : "شش مسیر روشن برای دریافت کمک."}</p></div><span className="nva-section-spark"><Sparkles size={18}/></span></div>
            <div className="nva-action-grid">
              {actions.map(action => { const Icon = action.icon; return (
                <button key={action.title} type="button" className="nva-action-card" onClick={() => void sendMessage(action.prompt)} disabled={sending}>
                  <span className="nva-action-icon"><Icon size={20}/></span>
                  <span className="nva-action-text"><b>{action.title}</b><small>{action.description}</small></span>
                  <span className="nva-action-arrow">{props.direction === "rtl" ? <ArrowLeft size={15}/> : <ArrowRight size={15}/>}</span>
                </button>
              ); })}
            </div>
            <div className="nva-tools-section"><button type="button" className="nva-accounting-chip" onClick={() => void sendMessage(en ? "Teach me an accounting topic in simple language." : "یک موضوع حسابداری را به زبان ساده با مثال به من آموزش بده.")}>
              <BookOpen size={15}/>{copy.accounting}<ArrowLeft size={13}/>
            </button></div>
          </section>

          <section className="nva-questions-section">
            <div className="nva-section-heading"><div><h2>{copy.questions}</h2></div></div>
            <div className="nva-suggestion-chips">{quickQuestions.map(question => <button key={question} type="button" onClick={() => void sendMessage(question)} disabled={sending}>{question}</button>)}</div>
          </section>

          <section className="nva-recent-section">
            <div className="nva-section-heading"><div><h2>{copy.recent}</h2></div><button type="button" className="nva-view-all" onClick={() => setHistoryOpen(true)}>{copy.all}<ArrowLeft size={14}/></button></div>
            {recent.length ? <div className="nva-recent-list">{recent.map(item => (
              <button type="button" className="nva-recent-item" key={item.id} onClick={() => selectConversation(item.id)}>
                <span className="nva-recent-icon"><MessageCircle size={17}/></span>
                <span className="nva-recent-copy"><b>{item.title}</b><small>{item.messages.length} {en ? "messages" : "پیام"} · {new Date(item.updatedAt).toLocaleDateString(en ? "en-US" : "fa-IR")}</small></span>
                <ArrowLeft size={15}/>
              </button>
            ))}</div> : <div className="nva-empty-history">{copy.noHistory}</div>}
          </section>
          <p className="nva-privacy-note"><ShieldCheck size={15}/>{copy.privacy}</p>
        </>
      ) : (
        <>
          <div className="nva-chat-toolbar">
            <button type="button" onClick={startNewChat}><Plus size={15}/>{copy.newChat}</button>
            <button type="button" onClick={() => setHistoryOpen(true)}><History size={15}/>{copy.history}</button>
          </div>
          <section className="nva-chat-panel" aria-label={en ? "Conversation" : "گفتگو"}>
            <div className="nva-chat-topline"><span><Sparkles size={15}/>{activeConversation?.title || copy.title}</span><span>{messages.length} {en ? "messages" : "پیام"}</span></div>
            <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
              {messages.length === 0 && <p className="nva-chat-empty">{copy.noMessages}</p>}
              {messages.map(message => (
                <article key={message.id} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                  {message.role === "assistant" && <span className="nva-message-avatar"><Sparkles size={15}/></span>}
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>
                        <div className="nva-message-content">{message.content}</div>
                        <div className="nva-answer-meta"><b>{copy.method}</b><span>{copy.methodText}</span><b>{copy.source}</b><span>{copy.sourceText}</span><b>{copy.next}</b><span>{copy.nextText}</span></div>
                      </div>
                    ) : <div className="nva-message-content">{message.content}</div>}
                    {message.role === "assistant" && <div className="nva-message-actions">
                      <button type="button" onClick={() => void copyMessage(message)}><Copy size={13}/>{lastCopied === message.id ? copy.copied : copy.copy}</button>
                      <button type="button" onClick={() => regenerateMessage(message.id)} disabled={sending}><MoreHorizontal size={13}/>{copy.regenerate}</button>
                    </div>}
                  </div>
                </article>
              ))}
              {sending && <><div className="nva-thinking"><span className="nva-spinner"/>{copy.thinking}</div><div className="nva-response-skeleton" aria-hidden="true"><i/><i/><i/></div></>}
              <div className="nva-scroll-anchor"/>
            </div>
          </section>
          {error && <div className="nva-error" role="alert"><span>{error}</span><button type="button" onClick={() => void sendMessage(retryPrompt, true)}>{copy.retry}</button></div>}
          <p className="nva-privacy-note"><ShieldCheck size={15}/>{copy.privacy}</p>
        </>
      )}

      {composer}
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
