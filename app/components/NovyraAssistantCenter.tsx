"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUp, BookOpen, BriefcaseBusiness, ChartNoAxesCombined,
  CheckCircle2, ClipboardList, FileSearch, FileText, History, Plus, ReceiptText,
  Search, ShieldCheck, Sparkles, TrendingDown, Wallet, X, Zap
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
type Action = { title: string; description: string; prompt: string; icon: typeof Sparkles; tag?: string };

const faActions: Action[] = [
  { title: "تحلیل وضعیت مالی", description: "درآمد، هزینه و مانده‌ها را یکجا بررسی کن", prompt: "وضعیت مالی من را بر اساس تراکنش‌ها و حساب‌های ثبت‌شده تحلیل کن. نکته‌های مهم، محدودیت داده‌ها و سه پیشنهاد عملی را بگو.", icon: ChartNoAxesCombined, tag: "پیشنهاد هما" },
  { title: "پیداکردن هزینه‌های اضافی", description: "هزینه‌های پرتکرار و قابل‌کاهش را پیدا کن", prompt: "هزینه‌های ثبت‌شده من را بررسی کن. دسته‌های پرهزینه، هزینه‌های پرتکرار و موارد قابل‌کاهش را با استناد به داده‌ها مشخص کن.", icon: TrendingDown },
  { title: "بررسی موجودی حساب‌ها", description: "مانده هر حساب و جمع موجودی را توضیح بده", prompt: "حساب‌های موجود در اطلاعات ارسالی و تراکنش‌های مرتبط را بررسی کن. مانده هر حساب و جمع موجودی حساب‌های ارائه‌شده را توضیح بده؛ اگر اطلاعات ناقص است واضح بگو.", icon: Wallet },
  { title: "گزارش این ماه", description: "یک جمع‌بندی روشن از درآمد و هزینه بساز", prompt: "یک خلاصه مدیریتی از وضعیت مالی ماه جاری بر اساس داده‌های موجود تهیه کن: درآمد، هزینه، خالص، دسته‌های مهم و پیشنهادهای بعدی.", icon: FileText },
  { title: "بررسی جریان پول", description: "ورود و خروج پول را ساده توضیح بده", prompt: "جریان نقدی ثبت‌شده من را تحلیل کن و درباره روند، فشار احتمالی هزینه‌ها و مواردی که باید پیگیری کنم توضیح بده. پیش‌بینی را قطعی جلوه نده.", icon: ClipboardList },
  { title: "پیداکردن تراکنش", description: "یک پرداخت یا دریافت را در سوابق پیدا کن", prompt: "به من کمک کن تراکنش موردنظرم را در سوابق پیدا کنم. ابتدا از من نام، مبلغ، تاریخ یا توضیحی که به یاد دارم را بپرس و فقط بر اساس داده‌های ارائه‌شده نتیجه بگیر.", icon: Search },
  { title: "راهنمای حسابداری", description: "موضوعات مالی را بدون اصطلاحات پیچیده بفهم", prompt: "می‌خواهم یک موضوع حسابداری یا مالی را ساده و با مثال یاد بگیرم. به زبان ساده راهنمایی‌ام کن و اگر اطلاعات من برای پاسخ شخصی کافی نیست، آن را مشخص کن.", icon: BookOpen },
  { title: "مشاوره کسب‌وکار", description: "برای بهترشدن عملکرد مالی ایده بگیر", prompt: "با توجه به داده‌های مالی موجود، چند فرصت عملی برای بهبود عملکرد کسب‌وکارم پیشنهاد بده. برای هر پیشنهاد دلیل، داده پشتیبان و محدودیت اطلاعات را مشخص کن.", icon: BriefcaseBusiness }
];
const enActions: Action[] = [
  { title: "Analyze my finances", description: "Review income, expenses and balances", prompt: "Analyze my financial position using recorded transactions and accounts. Explain key findings, data limitations and three practical next steps.", icon: ChartNoAxesCombined, tag: "Homa pick" },
  { title: "Find avoidable spending", description: "Spot recurring and reducible expenses", prompt: "Review my recorded expenses. Identify expensive categories, recurring costs and potential savings with supporting data.", icon: TrendingDown },
  { title: "Check account balances", description: "Understand each balance and the total", prompt: "Review the supplied accounts and related transactions. Explain each supplied account balance and their total, and clearly state if information is incomplete.", icon: Wallet },
  { title: "This month’s report", description: "Get a clear income and expense summary", prompt: "Prepare a management summary for the current month using available data: income, expenses, net, important categories and suggested next steps.", icon: FileText },
  { title: "Review cash flow", description: "Understand money coming in and going out", prompt: "Analyze my recorded cash flow and explain trends, potential expense pressure and items I should follow up. Do not present a forecast as certain.", icon: ClipboardList },
  { title: "Find a transaction", description: "Locate a payment or deposit in my records", prompt: "Help me find a transaction in the supplied records. First ask for a name, amount, date or description I remember, then use only the available data.", icon: Search },
  { title: "Accounting help", description: "Understand finance without jargon", prompt: "Help me understand an accounting or finance topic in simple language with an example. Make clear when my records are insufficient for a personalized answer.", icon: BookOpen },
  { title: "Business guidance", description: "Find practical ways to improve performance", prompt: "Based on the available financial data, suggest practical opportunities to improve my business performance. Explain the reason, supporting data and limitations for each suggestion.", icon: BriefcaseBusiness }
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
    title: "Your financial co-pilot", subtitle: "Less busywork. More control over your money.",
    welcome: "Good to see you", welcomeText: "Tell Homa what you need. Start with a task or ask in your own words.",
    input: "Ask Homa about your money, accounts or business…", send: "Send",
    quick: "What would you like to do?", quickSub: "Choose a task to get a useful answer based on the workspace data available.",
    add: "Add transaction", transactions: "Transactions", reports: "Reports", newChat: "New chat",
    connected: "YOUR WORKSPACE", data: "transactions", accounts: "accounts",
    secure: "Homa uses the available workspace data to answer your request.",
    thinking: "Homa is working on your request…", error: "The assistant could not respond. Please try again.",
    remaining: "requests left today", tools: "Quick actions", chatTitle: "Ask Homa anything",
    history: "Conversation", dataReady: "Connected", personal: "Personal finance", business: "Business finance",
    note: "You stay in control: review important details before making financial changes."
  } : {
    title: "دستیار مالی هوشمند هما", subtitle: "کارهای مالی کمتر، کنترل بیشتر روی پولت.",
    welcome: "خوش آمدی", welcomeText: "فقط بگو چه کاری داری. از یک کار آماده شروع کن یا سؤال خودت را بنویس.",
    input: "از هما درباره پول، حساب‌ها یا کسب‌وکارت بپرس...", send: "ارسال",
    quick: "امروز چه کاری انجام بدهیم؟", quickSub: "یک کار را انتخاب کن تا هما با اطلاعات موجود در برنامه کمکت کند.",
    add: "ثبت تراکنش", transactions: "تراکنش‌ها", reports: "گزارش‌ها", newChat: "گفت‌وگوی جدید",
    connected: "فضای مالی شما", data: "تراکنش", accounts: "حساب",
    secure: "هما برای پاسخ‌گویی از اطلاعات موجود در فضای کاری استفاده می‌کند.",
    thinking: "هما در حال بررسی درخواست توست...", error: "پاسخ‌گویی دستیار انجام نشد. دوباره تلاش کن.",
    remaining: "درخواست باقی‌مانده امروز", tools: "دسترسی سریع", chatTitle: "هر چیزی می‌خواهی بپرس",
    history: "گفت‌وگو", dataReady: "متصل", personal: "مالی شخصی", business: "مالی کسب‌وکار",
    note: "کنترل همیشه دست توست؛ پیش از هر تغییر مالی، جزئیات را بررسی و تأیید کن."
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
    accountType: props.accountType, currency: props.currency, items: props.items, accounts: props.accounts, now: new Date()
  }), [props.accountType, props.currency, props.items, props.accounts]);

  const totals = useMemo(() => props.items.reduce((sum, item) => {
    if (item.kind === "income") sum.income += Number(item.amount) || 0;
    if (item.kind === "expense") sum.expense += Number(item.amount) || 0;
    return sum;
  }, { income: 0, expense: 0 }), [props.items]);

  useEffect(() => {
    setHistoryReady(false);
    setMessages(readMessages(props.accountId, props.accountType));
    setHistoryReady(true);
    setError("");
    setRemainingToday(null);
  }, [props.accountId, props.accountType]);

  useEffect(() => {
    if (!historyReady) return;
    try { localStorage.setItem(storageKey, JSON.stringify(messages.slice(-24))); }
    catch { setError(en ? "Conversation history could not be saved on this device." : "ذخیره تاریخچه گفت‌وگو روی این دستگاه انجام نشد."); }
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
      setMessages(current => [...current, { id: makeId(), role: "assistant", content: result.reply!.trim() }].slice(-24));
      setRemainingToday(typeof result.remainingToday === "number" ? result.remainingToday : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.error);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void sendMessage(draft); }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(draft); }
  }
  function startNewChat() {
    setMessages([]); setDraft(""); setError(""); setRemainingToday(null);
    try { localStorage.removeItem(storageKey); } catch { /* Current view still clears. */ }
  }

  const composer = (
    <form className="nva-composer" onSubmit={submit}>
      <label className="nva-sr-only" htmlFor="nva-message">{en ? "Message Homa" : "پیام به هما"}</label>
      <textarea id="nva-message" ref={textareaRef} value={draft} onChange={event => setDraft(event.target.value)}
        onKeyDown={handleKeyDown} placeholder={copy.input} rows={2} maxLength={4000} disabled={sending}/>
      <div className="nva-composer-bottom">
        <span>{en ? "Enter to send · Shift + Enter for a new line" : "Enter برای ارسال · Shift + Enter برای خط جدید"}</span>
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
            <span className="nva-eyebrow">HOMA AI · FINANCIAL INTELLIGENCE</span>
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
        </div>
        <div className="nva-heading-actions">
          <span className="nva-status"><i/> {copy.dataReady}</span>
          {messages.length > 0 && <button type="button" className="nva-new-chat" onClick={startNewChat}><Plus size={16}/><span>{copy.newChat}</span></button>}
        </div>
      </header>

      {messages.length === 0 ? (
        <>
          <section className="nva-welcome-card">
            <div className="nva-welcome-copy">
              <span className="nva-welcome-kicker">{copy.connected} · {props.accountType === "business" ? copy.business : copy.personal}</span>
              <h2>{copy.welcome}، {props.accountName || (en ? "there" : "دوست من")}</h2>
              <p>{copy.welcomeText}</p>
              <div className="nva-context-pills">
                <span><ReceiptText size={13}/>{props.items.length} {copy.data}</span>
                <span><Wallet size={13}/>{props.accounts.length} {copy.accounts}</span>
              </div>
            </div>
            <div className="nva-welcome-symbol" aria-hidden="true"><Sparkles size={29}/></div>
          </section>

          <section className="nva-composer-section">
            <div className="nva-section-heading">
              <div><h2>{copy.chatTitle}</h2><p>{en ? "Ask naturally. Homa will help you take the next step." : "ساده و خودمانی بپرس؛ هما برای قدم بعدی کمکت می‌کند."}</p></div>
              <span className="nva-section-spark"><Zap size={17}/></span>
            </div>
            {composer}
            <div className="nva-suggestion-chips">
              {(en ? ["How much did I spend this month?", "Summarize my accounts", "Find unusual expenses"] : ["این ماه چقدر خرج کردم؟", "وضعیت حساب‌هایم را بگو", "هزینه‌های غیرعادی را پیدا کن"]).map(chip =>
                <button type="button" key={chip} onClick={() => void sendMessage(chip)} disabled={sending}>{chip}</button>
              )}
            </div>
          </section>

          <section className="nva-quick-section">
            <div className="nva-section-heading">
              <div><h2>{copy.quick}</h2><p>{copy.quickSub}</p></div>
              <span className="nva-section-spark"><Sparkles size={18}/></span>
            </div>
            <div className="nva-action-grid">
              {actions.map((action, index) => {
                const Icon = action.icon;
                return (
                  <button key={action.title} type="button" className={"nva-action-card" + (index === 0 ? " is-featured" : "")} onClick={() => void sendMessage(action.prompt)} disabled={sending}>
                    <span className="nva-action-icon"><Icon size={19}/></span>
                    <span className="nva-action-text"><b>{action.title}</b><small>{action.description}</small></span>
                    <span className="nva-action-arrow">{props.direction === "rtl" ? <ArrowLeft size={15}/> : <ArrowRight size={15}/>}</span>
                    {action.tag && <em>{action.tag}</em>}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="nva-tools-section">
            <div className="nva-section-heading"><div><h2>{copy.tools}</h2><p>{en ? "Go straight to the tools you already use." : "مستقیم به بخش‌های پرکاربرد برنامه برو."}</p></div></div>
            <div className="nva-shortcut-row">
              <button type="button" onClick={props.onAddTransaction}><Plus size={17}/><span>{copy.add}</span></button>
              <button type="button" onClick={props.onOpenTransactions}><ReceiptText size={17}/><span>{copy.transactions}</span></button>
              <button type="button" onClick={props.onOpenReports}><ChartNoAxesCombined size={17}/><span>{copy.reports}</span></button>
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="nva-chat-panel" aria-label={en ? "Conversation" : "گفت‌وگو"}>
            <div className="nva-chat-topline"><span><History size={15}/>{copy.history}</span><span>{props.items.length} {copy.data}</span></div>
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
          {composer}
          {error && <div className="nva-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label={en ? "Dismiss" : "بستن"}><X size={15}/></button></div>}
          <div className="nva-conversation-tools">
            {remainingToday !== null && <span>{copy.remaining}: {remainingToday}</span>}
            <button type="button" onClick={startNewChat}><Plus size={15}/>{copy.newChat}</button>
          </div>
        </>
      )}

      {error && messages.length === 0 && <div className="nva-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label={en ? "Dismiss" : "بستن"}><X size={15}/></button></div>}
      <footer className="nva-privacy-note"><ShieldCheck size={15}/><span>{copy.secure} {copy.note}</span></footer>
    </section>
  );
}
