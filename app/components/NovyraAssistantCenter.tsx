"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUp, BookOpen, ChartNoAxesCombined,
  ClipboardList, FileText, Plus, ReceiptText,
  ShieldCheck, Sparkles, TrendingDown, Wallet, X
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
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

const faActions: Action[] = [
  { title: "تحلیل وضعیت مالی", description: "درآمد، هزینه و مانده را یکجا بررسی کن", prompt: "وضعیت مالی من را بر اساس تراکنش‌ها و حساب‌های ثبت‌شده تحلیل کن. نکته‌های مهم، محدودیت داده‌ها و سه پیشنهاد عملی را بگو.", icon: ChartNoAxesCombined },
  { title: "بررسی هزینه‌ها", description: "افزایش هزینه و مخارج قابل‌کاهش را پیدا کن", prompt: "هزینه‌های ثبت‌شده من را بررسی کن. دسته‌های پرهزینه و تغییرات مهم را مشخص کن و راهکارهای عملی پیشنهاد بده.", icon: TrendingDown },
  { title: "بررسی حساب‌ها", description: "موجودی و گردش حساب‌ها را توضیح بده", prompt: "حساب‌های موجود در اطلاعات ارسالی و تراکنش‌های مرتبط را بررسی کن. جمع موجودی حساب‌های ارائه‌شده و نکته‌های مهم را توضیح بده؛ اگر اطلاعات ناقص است واضح بگو.", icon: Wallet },
  { title: "خلاصه ماهانه", description: "جمع‌بندی روشن و ساده از این ماه", prompt: "یک خلاصه مدیریتی از وضعیت مالی ماه جاری بر اساس داده‌های موجود تهیه کن: درآمد، هزینه، خالص، دسته‌های مهم و پیشنهادهای بعدی.", icon: FileText },
  { title: "جریان نقدی", description: "ورود و خروج پول را بررسی کن", prompt: "جریان نقدی ثبت‌شده من را تحلیل کن و درباره روند، فشار احتمالی هزینه‌ها و مواردی که باید پیگیری کنم توضیح بده. پیش‌بینی را قطعی جلوه نده.", icon: ClipboardList },
  { title: "راهنمای حسابداری", description: "موضوعات مالی را ساده و قابل‌فهم بپرس", prompt: "می‌خواهم یک موضوع حسابداری یا مالی را ساده و با مثال یاد بگیرم. به زبان ساده راهنمایی‌ام کن و اگر اطلاعات من برای پاسخ شخصی کافی نیست، آن را مشخص کن.", icon: BookOpen }
];
const enActions: Action[] = [
  { title: "Analyze my finances", description: "Review income, spending and balances", prompt: "Analyze my financial position using recorded transactions and accounts. Explain key findings, data limitations and three practical next steps.", icon: ChartNoAxesCombined },
  { title: "Review spending", description: "Find rising costs and savings opportunities", prompt: "Review my recorded expenses. Identify the largest categories and meaningful changes, then suggest practical ways to reduce unnecessary costs.", icon: TrendingDown },
  { title: "Check my accounts", description: "Explain balances and account activity", prompt: "Review the accounts and transactions supplied. Explain the total of the supplied account balances and important observations. Clearly state if information is incomplete.", icon: Wallet },
  { title: "Monthly summary", description: "Get a clear summary of this month", prompt: "Prepare a management summary for the current month using available data: income, expenses, net, important categories and suggested next steps.", icon: FileText },
  { title: "Cash-flow review", description: "Understand money coming in and going out", prompt: "Analyze my recorded cash flow and explain trends, potential expense pressure and items I should follow up. Do not present a forecast as certain.", icon: ClipboardList },
  { title: "Accounting help", description: "Ask finance questions in plain language", prompt: "Help me understand an accounting or finance topic in simple language with an example. Make clear when my records are insufficient for a personalized answer.", icon: BookOpen }
];

function makeId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
function readMessages(accountId: string, accountType: "personal" | "business"): ChatMessage[] {
  try {
    const value = JSON.parse(localStorage.getItem("homai-assistant-history-v1:" + accountId + ":" + accountType) || "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item: any) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
      .slice(-24)
      .map((item: any) => ({ id: typeof item.id === "string" ? item.id : makeId(), role: item.role, content: item.content.slice(0, 8000) }));
  } catch {
    return [];
  }
}

export default function NovyraAssistantCenter(props: Props) {
  const en = props.language === "en";
  const actions = en ? enActions : faActions;
  const copy = en ? {
    title: "Your Homa assistant",
    subtitle: "Your finances, made easier.",
    welcome: "Hello",
    welcomeText: "What would you like to take care of today?",
    input: "Ask about your money, accounts or business…",
    send: "Send",
    quick: "Start with a task",
    quickSub: "Choose a task. Homa will use the information available in this workspace.",
    add: "Add transaction",
    transactions: "Transactions",
    reports: "Reports",
    newChat: "New chat",
    connected: "WORKSPACE DATA",
    data: "recorded transactions",
    accounts: "accounts",
    secure: "Only the data needed for your request is sent to the assistant.",
    thinking: "Homa is reviewing your request…",
    error: "The assistant could not respond. Please try again.",
    remaining: "requests left today"
  } : {
    title: "دستیار هوشمند هما",
    subtitle: "مدیریت مالی، ساده‌تر از همیشه.",
    welcome: "سلام",
    welcomeText: "امروز چه کاری را به هما می‌سپاری؟",
    input: "درباره پول، حساب‌ها یا کسب‌وکارت بپرس...",
    send: "ارسال",
    quick: "از کجا شروع کنیم؟",
    quickSub: "یک کار را انتخاب کن تا هما با اطلاعات همین فضای کاری بررسی‌اش کند.",
    add: "ثبت تراکنش",
    transactions: "تراکنش‌ها",
    reports: "گزارش‌ها",
    newChat: "گفت‌وگوی جدید",
    connected: "متصل به اطلاعات فضای کاری",
    data: "تراکنش ثبت‌شده",
    accounts: "حساب",
    secure: "اطلاعات فضای کاری فقط برای پاسخ به درخواست خودت استفاده می‌شود.",
    thinking: "هما در حال بررسی درخواست توست...",
    error: "پاسخ‌گویی دستیار انجام نشد. دوباره تلاش کن.",
    remaining: "درخواست باقی‌مانده امروز"
  };

  const storageKey = "homai-assistant-history-v1:" + props.accountId + ":" + props.accountType;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [remainingToday, setRemainingToday] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const financialContext = useMemo(() => buildAssistantFinanceContext({
    accountType: props.accountType,
    currency: props.currency,
    items: props.items,
    accounts: props.accounts,
    now: new Date()
  }), [props.accountType, props.currency, props.items, props.accounts]);

  useEffect(() => {
    setMessages(readMessages(props.accountId, props.accountType));
    setHistoryReady(true);
    setError("");
    setRemainingToday(null);
  }, [props.accountId, props.accountType]);

  useEffect(() => {
    if (!historyReady) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      setError(en ? "Conversation history could not be saved on this device." : "ذخیره تاریخچه گفت‌وگو روی این دستگاه انجام نشد.");
    }
  }, [messages, historyReady, storageKey, en]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(raw: string) {
    const content = raw.trim().slice(0, 4000);
    if (!content || sending) return;
    const userMessage: ChatMessage = { id: makeId(), role: "user", content };
    const conversation = [...messages, userMessage].slice(-12);
    setMessages(conversation);
    setDraft("");
    setError("");
    setSending(true);
    try {
      const result = await apiRequest<{ reply?: string; remainingToday?: number }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: conversation.map(message => ({ role: message.role, content: message.content })),
          financialContext
        })
      });
      if (!result.reply || !result.reply.trim()) throw new Error(copy.error);
      const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: result.reply!.trim() };
      setMessages(current => [...current, assistantMessage].slice(-24));
      setRemainingToday(typeof result.remainingToday === "number" ? result.remainingToday : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.error);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(draft);
    }
  }
  function startNewChat() {
    setMessages([]);
    setDraft("");
    setError("");
    setRemainingToday(null);
    try { localStorage.removeItem(storageKey); } catch { /* Current view still clears. */ }
  }

  const composer = (
    <form className="nva-composer" onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => setDraft(event.target.value)}
        onKeyDown={handleKeyDown} placeholder={copy.input} rows={2} maxLength={4000} disabled={sending}/>
      <div className="nva-composer-bottom">
        <span>{en ? "Enter to send · Shift + Enter for a new line" : "برای ارسال Enter و برای خط بعد Shift + Enter"}</span>
        <button type="submit" className="nva-send" disabled={!draft.trim() || sending} aria-label={copy.send}>
          {sending ? <span className="nva-spinner" aria-hidden="true"/> : props.direction === "rtl" ? <ArrowLeft size={19}/> : <ArrowUp size={19}/>}
        </button>
      </div>
    </form>
  );

  return (
    <section className="nva-page" dir={props.direction} lang={props.language}>
      <header className="nva-heading">
        <div className="nva-heading-main">
          <span className="nva-brand-icon"><Sparkles size={23}/></span>
          <div className="nva-heading-copy">
            <span className="nva-eyebrow">HOMA AI · FINANCIAL ASSISTANT</span>
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
        </div>
        {messages.length > 0 && <button type="button" className="nva-new-chat" onClick={startNewChat}><Plus size={16}/><span>{copy.newChat}</span></button>}
      </header>

      {messages.length === 0 ? (
        <section className="nva-welcome-card">
          <div className="nva-welcome-copy">
            <span className="nva-welcome-kicker">{copy.connected}</span>
            <h2>{en ? copy.welcome + ", " : copy.welcome + "، "}{props.accountName || (en ? "there" : "دوست من")}</h2>
            <p>{copy.welcomeText}</p>
          </div>
          <div className="nva-welcome-symbol" aria-hidden="true"><Sparkles size={29}/></div>
        </section>
      ) : (
        <section className="nva-chat-panel" aria-label={en ? "Conversation" : "گفت‌وگو"}>
          <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
            {messages.map(message => (
              <article key={message.id} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                {message.role === "assistant" && <span className="nva-message-avatar"><Sparkles size={15}/></span>}
                <div className="nva-message-content">{message.content}</div>
              </article>
            ))}
            {sending && <div className="nva-thinking"><span className="nva-spinner"/> {copy.thinking}</div>}
          </div>
        </section>
      )}

      {composer}

      {error && <div className="nva-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label={en ? "Dismiss" : "بستن"}><X size={15}/></button></div>}

      {messages.length === 0 && (
        <section className="nva-quick-section">
          <div className="nva-section-heading">
            <div><h2>{copy.quick}</h2><p>{copy.quickSub}</p></div>
            <span className="nva-section-spark"><Sparkles size={18}/></span>
          </div>
          <div className="nva-action-grid">
            {actions.map(action => {
              const Icon = action.icon;
              return (
                <button key={action.title} type="button" className="nva-action-card" onClick={() => void sendMessage(action.prompt)} disabled={sending}>
                  <span className="nva-action-icon"><Icon size={19}/></span>
                  <span className="nva-action-text"><b>{action.title}</b><small>{action.description}</small></span>
                  {props.direction === "rtl" ? <ArrowLeft size={15} className="nva-action-arrow"/> : <ArrowRight size={15} className="nva-action-arrow"/>}
                </button>
              );
            })}
          </div>
          <div className="nva-shortcut-row">
            <button type="button" onClick={props.onAddTransaction}><Plus size={16}/>{copy.add}</button>
            <button type="button" onClick={props.onOpenTransactions}><ReceiptText size={16}/>{copy.transactions}</button>
            <button type="button" onClick={props.onOpenReports}><ChartNoAxesCombined size={16}/>{copy.reports}</button>
          </div>
        </section>
      )}

      {messages.length > 0 && <div className="nva-conversation-tools">
        {remainingToday !== null && <span>{copy.remaining}: {remainingToday}</span>}
        <button type="button" onClick={startNewChat}><Plus size={15}/>{copy.newChat}</button>
      </div>}

      <footer className="nva-privacy-note"><ShieldCheck size={15}/><span>{copy.secure} · {props.items.length} {copy.data} · {props.accounts.length} {copy.accounts}</span></footer>
    </section>
  );
}
