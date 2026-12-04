"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, ArrowDownLeft, ArrowUpRight, BookOpen, ChartNoAxesCombined, ClipboardList, Copy, Check, FileText,
  History, MessageCircle, MessageCircleDashed, Plus, ReceiptText, Search, Send, ShieldCheck, Sparkles, Camera, Image as ImageIcon, ThumbsUp, ThumbsDown, Share2,
  TrendingDown, Wallet, X, Pencil, Trash2, Paperclip, Mic, Volume2,
  Menu, Settings, FolderPlus, Folder, SlidersHorizontal, Download, Radio, Gauge, Square, Home, Pause, Play, MoreHorizontal
} from "lucide-react";
import { apiRequest, financeRequest, financeStreamRequest } from "../lib/api";
import { buildAssistantFinanceContext, type AssistantAccount, type AssistantTransaction } from "../lib/assistant-context";
import { analyzePersonalFinance, buildAnonymousModelContext, type PersonalAccountRecord, type PersonalTransactionRecord, type PersonalTransferRecord, type PersonalCommitmentRecord } from "../lib/personal-finance-engine";
import { toLatinDigits } from "../lib/assistant-offline";
import { loadAssistantAttachments, saveAssistantAttachments, deleteAssistantAttachments } from "../lib/assistant-attachments";
import { profilePreferences, readRegionalPreferences } from "../lib/regional-preferences";
import { selectAssistantSuggestions } from "../lib/assistant-suggestions";

type ExpenseDraft = { kind: "income" | "expense"; title: string; amount: number; date: string; category: string; account?: string; note?: string; source?: "manual" | "voice" | "photo" };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: number; draft?: ExpenseDraft; financeContextUsed?: boolean; responseMs?: number; ttftMs?: number; attachmentPreparationMs?: number; serverAttachmentMs?: number; serverModelMs?: number; model?: string; reasoningEffort?: string; attachmentKind?: string; documentLanguage?: string };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[]; projectId?: string | null };
type PendingAttachment = { id: string; name: string; mime: string; size: number; dataUrl: string; text?: string; preparationMs?: number };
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
type Action = { id: string; category: string; title: string; description: string; prompt: string; icon: typeof Sparkles; route?: "reports" };
const faActions: Action[] = [
  { id:"register-expense",category:"entry",title:"ثبت هزینه",description:"پیش‌نویس هزینه را برای بررسی آماده کن",prompt:"برای ثبت یک هزینه، عنوان، مبلغ، تاریخ، دسته و حساب را از من بپرس. اگر اطلاعات کافی بود فقط پیش‌نویس قابل‌بررسی بساز و بدون تأیید من چیزی ثبت نکن.",icon:ClipboardList },
  { id:"register-income",category:"entry",title:"ثبت درآمد",description:"پیش‌نویس درآمد را برای بررسی آماده کن",prompt:"برای ثبت یک درآمد شخصی، عنوان، مبلغ، تاریخ، دسته و حساب را از من بپرس. اگر اطلاعات کافی بود فقط پیش‌نویس قابل‌بررسی بساز و بدون تأیید من چیزی ثبت نکن.",icon:Wallet },
  { id:"read-receipt",category:"documents",title:"خواندن رسید",description:"مبلغ، تاریخ و شرح رسید را استخراج کن",prompt:"رسید را پیوست کن و اطلاعات قابل‌خواندن آن را استخراج کن: شرح، مبلغ نهایی، تاریخ و دسته. اطلاعات نامشخص را حدس نزن و پیش از ثبت، از من تأیید بگیر.",icon:ReceiptText },
  { id:"analyze-invoice",category:"documents",title:"تحلیل فاکتور",description:"اقلام و مبلغ فاکتور را بررسی کن",prompt:"فاکتور را پیوست می‌کنم. اقلام، تعداد، مبلغ هر ردیف، جمع کل، مالیات درج‌شده و سررسید را استخراج و کنترل کن. فقط اطلاعات قابل‌مشاهده را گزارش کن و اختلاف محاسباتی را مشخص کن.",icon:FileText },
  { id:"net-result",category:"analysis",title:"محاسبه سود خالص",description:"درآمد و هزینه دوره را مقایسه کن",prompt:"بر اساس تراکنش‌های موجود، درآمد منهای هزینه را برای دوره قابل‌پوشش محاسبه کن. انتقال‌ها را کنار بگذار، ارزها را با هم جمع نکن و این عدد را با موجودی بانکی اشتباه نگیر.",icon:ChartNoAxesCombined },
  { id:"compare-months",category:"comparison",title:"مقایسه دو ماه",description:"تغییر درآمد و هزینه را پیدا کن",prompt:"این ماه را با ماه قبل از نظر درآمد، هزینه و خالص جریان مالی مقایسه کن. درصد تغییر، دسته‌های دارای بیشترین تغییر و محدودیت پوشش داده‌ها را روشن بنویس.",icon:ChartNoAxesCombined },
  { id:"largest-expense",category:"spending",title:"بیشترین خرج",description:"بزرگ‌ترین هزینه‌ها را پیدا کن",prompt:"بزرگ‌ترین هزینه‌های ثبت‌شده در دوره موجود را مرتب کن و مبلغ، تاریخ و دسته هرکدام را نشان بده. انتقال‌ها را هزینه حساب نکن و اگر داده ناقص است بگو.",icon:TrendingDown },
  { id:"budget-review",category:"planning",title:"بررسی بودجه",description:"هزینه‌ها را با بودجه مقایسه کن",prompt:"بودجه کلی و بودجه دسته‌ها را با هزینه ثبت‌شده مقایسه کن. مقدار مصرف‌شده، باقی‌مانده و دسته‌های نزدیک به سقف را فقط بر اساس داده‌های موجود توضیح بده.",icon:Gauge },
  { id:"due-payments",category:"due-dates",title:"سررسید پرداخت‌ها",description:"پرداخت‌های نزدیک و عقب‌افتاده را ببین",prompt:"تعهدها و پرداخت‌های ثبت‌شده را بر اساس سررسید مرتب کن. موارد نزدیک، عقب‌افتاده و پرداخت‌شده را جدا کن؛ تعهد را با هزینه پرداخت‌شده اشتباه نگیر.",icon:History },
  { id:"installments",category:"installments",title:"بررسی قسط‌ها",description:"اقساط و تاریخ پرداخت را مرور کن",prompt:"تعهدهای ثبت‌شده از نوع قسط را مرور کن. مبلغ، سررسید و وضعیت هر قسط را گزارش کن و اگر تعداد اقساط یا مانده کل در داده‌ها نیست، آن را حدس نزن.",icon:ClipboardList },
  { id:"receivables",category:"receivables",title:"طلب‌ها و دریافتنی‌ها",description:"مبالغی را که باید دریافت شوند بررسی کن",prompt:"دریافتنی‌ها و طلب‌های ثبت‌شده را فهرست کن؛ مبلغ، سررسید و وضعیت هر مورد را نشان بده. موارد وصول‌شده را از باز جدا کن و جمع را فقط در یک ارز محاسبه کن.",icon:ArrowDownLeft },
  { id:"debts",category:"debts",title:"بررسی بدهی‌ها",description:"بدهی‌های باز و سررسیدشان را ببین",prompt:"بدهی‌های ثبت‌شده را بر اساس مبلغ و سررسید مرتب کن. مجموع بدهی باز را به تفکیک ارز محاسبه کن و نرخ بهره یا قسط ناموجود را حدس نزن.",icon:ArrowUpRight },
  { id:"tax-estimate",category:"tax",title:"برآورد اولیه مالیات",description:"یک برآورد با فرض‌های شفاف تهیه کن",prompt:"برای یک برآورد اولیه مالیات، ابتدا کشور/حوزه مالیاتی، نوع فعالیت و دوره را از من بپرس. فقط از قوانین عمومی شناخته‌شده و داده‌های ارائه‌شده استفاده کن، فرض‌ها و بازه عدم‌قطعیت را بنویس و نتیجه را مشاوره یا محاسبه رسمی معرفی نکن.",icon:ShieldCheck },
  { id:"export-report",category:"reports",title:"خروجی گزارش CSV",description:"گزارش مالی را در بخش گزارش‌ها خروجی بگیر",prompt:"",icon:Download,route:"reports" },
  { id:"savings-goal",category:"savings",title:"هدف پس‌انداز",description:"پیشرفت هدف و مسیر رسیدن را بررسی کن",prompt:"هدف پس‌انداز ثبت‌شده را با مبلغ ذخیره‌شده و مهلت آن بررسی کن. فاصله تا هدف و چند سناریوی پس‌انداز دوره‌ای را محاسبه کن؛ اگر هدف یا مهلت ثبت نشده، ابتدا آن را از من بپرس.",icon:Sparkles }
];
const enActions: Action[] = [
  { id:"register-expense",category:"entry",title:"Record an expense",description:"Prepare an expense draft for review",prompt:"Ask me for the title, amount, date, category and account for an expense. If all required details are available, prepare a reviewable draft only. Never save it without my confirmation.",icon:ClipboardList },
  { id:"register-income",category:"entry",title:"Record income",description:"Prepare an income draft for review",prompt:"Ask me for the title, amount, date, category and account for personal income. If all required details are available, prepare a reviewable draft only. Never save it without my confirmation.",icon:Wallet },
  { id:"read-receipt",category:"documents",title:"Read a receipt",description:"Extract its amount, date and description",prompt:"I will attach a receipt. Extract its visible description, final amount, date and category. Never guess missing details; ask me to confirm before saving.",icon:ReceiptText },
  { id:"analyze-invoice",category:"documents",title:"Analyze an invoice",description:"Review line items and totals",prompt:"I will attach an invoice. Extract its line items, quantities, unit amounts, total, stated tax and due date. Report only visible information and flag arithmetic differences.",icon:FileText },
  { id:"net-result",category:"analysis",title:"Calculate net result",description:"Compare income and expenses",prompt:"Calculate income minus expenses for the period covered by the available records. Exclude transfers, do not add different currencies, and do not describe this as a bank balance.",icon:ChartNoAxesCombined },
  { id:"compare-months",category:"comparison",title:"Compare two months",description:"Find changes in income and spending",prompt:"Compare this month with the previous month for income, expenses and net cash flow. Show percentage changes, categories with the largest changes and data-coverage limits.",icon:ChartNoAxesCombined },
  { id:"largest-expense",category:"spending",title:"Largest expenses",description:"Find the biggest recorded spending",prompt:"Rank the largest recorded expenses in the available period with amount, date and category. Exclude transfers and disclose incomplete data.",icon:TrendingDown },
  { id:"budget-review",category:"planning",title:"Review my budget",description:"Compare spending with budget limits",prompt:"Compare the overall and category budgets with recorded spending. Explain used amounts, remaining budget and categories nearing their limits using only available data.",icon:Gauge },
  { id:"due-payments",category:"due-dates",title:"Upcoming due dates",description:"Review upcoming and overdue payments",prompt:"Sort recorded commitments and payments by due date. Separate upcoming, overdue and paid items; do not confuse a commitment with a completed expense.",icon:History },
  { id:"installments",category:"installments",title:"Review installments",description:"Check recorded installments and due dates",prompt:"Review recorded commitments of type installment. Report amount, due date and status. Never guess missing installment counts or outstanding totals.",icon:ClipboardList },
  { id:"receivables",category:"receivables",title:"Receivables",description:"Review money expected to be received",prompt:"List recorded receivables with amount, due date and status. Separate collected items from open ones and total only within the same currency.",icon:ArrowDownLeft },
  { id:"debts",category:"debts",title:"Review debts",description:"Review open debts and due dates",prompt:"Sort recorded debts by amount and due date. Calculate open debt by currency and never invent missing interest rates or installments.",icon:ArrowUpRight },
  { id:"tax-estimate",category:"tax",title:"Initial tax estimate",description:"Prepare a transparent estimate with assumptions",prompt:"First ask for my tax jurisdiction, activity type and period. Use only general known tax rules and supplied data, state assumptions and uncertainty, and never present the result as an official calculation or tax advice.",icon:ShieldCheck },
  { id:"export-report",category:"reports",title:"Export CSV report",description:"Open the reports section to export a report",prompt:"",icon:Download,route:"reports" },
  { id:"savings-goal",category:"savings",title:"Savings goal",description:"Review progress and a path to the target",prompt:"Review the saved goal, amount saved and deadline. Calculate the remaining gap and periodic saving scenarios; if no goal or deadline is recorded, ask me for it.",icon:Sparkles }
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



function renderInlineMarkdown(value: string) {
  return value.split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|_[^_]+_|~~[^~]+~~|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("__") && part.endsWith("__")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("_") && part.endsWith("_")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={index}>{part.slice(2, -2)}</del>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    return <span key={index}>{part.replace(/\*\*/g, "").replace(/\*/g, "").replace(/__/g, "").replace(/_/g, "").replace(/~~/g, "")}</span>;
  });
}

function renderAssistantMarkdown(value: string) {
  const lines = String(value || "").replace(/\r/g, "").split("\n");
  const blocks: any[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushParagraph = () => { if (paragraph.length) { blocks.push(<p key={"p" + blocks.length}>{paragraph.map((line, index) => <span key={index}>{index > 0 && <br/>}{renderInlineMarkdown(line)}</span>)}</p>); paragraph = []; } };
  const flushList = () => { if (list) { const ListTag = list.ordered ? "ol" : "ul"; blocks.push(<ListTag key={"l" + blocks.length}>{list.items.map((item, index) => <li key={index}>{renderInlineMarkdown(item)}</li>)}</ListTag>); list = null; } };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (trimmed.startsWith("```")) {
      flushParagraph(); flushList();
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) { codeLines.push(lines[index]); index += 1; }
      blocks.push(<pre key={"c" + blocks.length}><code>{codeLines.join("\n")}</code></pre>);
      continue;
    }
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      flushParagraph(); flushList();
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().startsWith("|") && lines[index].trim().endsWith("|")) {
        rows.push(lines[index].trim().slice(1, -1).split("|").map(cell => cell.trim()));
        index += 1;
      }
      index -= 1;
      const isSeparator = (row: string[]) => row.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")));
      const hasHeader = rows.length > 1 && isSeparator(rows[1]);
      const header = hasHeader ? rows[0] : [];
      const bodyRows = hasHeader ? rows.slice(2) : rows;
      blocks.push(<div className="nva-markdown-table-wrap" key={"t" + blocks.length}><table>{hasHeader && <thead><tr>{header.map((cell, i) => <th key={i}>{renderInlineMarkdown(cell)}</th>)}</tr></thead>}<tbody>{bodyRows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{renderInlineMarkdown(cell)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (!trimmed) { flushParagraph(); flushList(); continue; }
    if (/^(---+|\*\*\*+|___+)$/.test(trimmed)) { flushParagraph(); flushList(); blocks.push(<hr key={"r" + blocks.length}/>); continue; }
    if (heading) { flushParagraph(); flushList(); blocks.push(<h4 key={"h" + blocks.length}>{renderInlineMarkdown(heading[1])}</h4>); continue; }
    if (trimmed.startsWith(">")) { flushParagraph(); flushList(); blocks.push(<blockquote key={"q" + blocks.length}>{renderInlineMarkdown(trimmed.replace(/^>\s?/, ""))}</blockquote>); continue; }
    if (bullet || ordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      if (list && list.ordered !== isOrdered) flushList();
      if (!list) list = { ordered: isOrdered, items: [] };
      list.items.push((bullet || ordered)![1]);
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph(); flushList();
  return <div className="nva-markdown">{blocks}</div>;
}


function detectAssistantTextLanguage(value: string) {
  const text=String(value||"").slice(0,4000);
  if(/[ڕڵێۆە]/u.test(text)) return "ckb";
  if(/[\u3040-\u30ff]/u.test(text)) return "ja";
  if(/[\u4e00-\u9fff]/u.test(text)) return "zh";
  if(/[\uac00-\ud7af]/u.test(text)) return "ko";
  if(/[\u0900-\u097f]/u.test(text)) return "hi";
  const arabic=(text.match(/[\u0600-\u06FF]/g)||[]).length;
  const latin=(text.match(/[A-Za-z]/g)||[]).length;
  if(arabic>latin) return /[پچژگکی]/u.test(text)?"fa":"ar";
  if(/[ğüşöçıİĞÜŞÖÇ]/u.test(text)) return "tr";
  if(/[А-Яа-яЁё]/u.test(text)) return "ru";
  if(/[äöüß]/iu.test(text)) return "de";
  if(/[ñ¿¡]/iu.test(text)) return "es";
  if(/[àâçéèêëîïôûùüÿœ]/iu.test(text)) return "fr";
  if(/[ãõ]/iu.test(text)) return "pt";
  if(/[àèìíòù]/iu.test(text)) return "it";
  return latin?"en":"";
}

function normalizeAssistantLanguage(value: string) {
  const raw = String(value || "").trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  const aliases: Record<string, string> = {
    english: "en", persian: "fa", farsi: "fa", arabic: "ar",
    kurdish: "ckb", sorani: "ckb", turkish: "tr", russian: "ru",
    german: "de", french: "fr", spanish: "es", portuguese: "pt",
    italian: "it", chinese: "zh", japanese: "ja", korean: "ko", hindi: "hi"
  };
  if (aliases[raw]) return aliases[raw];
  return /^(fa|en|ckb|ku|ar|tr|ru|de|fr|es|pt|it|zh|ja|ko|hi)$/.test(raw) ? (raw === "ku" ? "ckb" : raw) : "";
}
function assistantSpeechLocale(code: string) {
  const locales: Record<string,string> = {fa:"fa-IR",en:"en-US",ar:"ar-SA",ckb:"ckb-IQ",tr:"tr-TR",ru:"ru-RU",de:"de-DE",fr:"fr-FR",es:"es-ES",pt:"pt-PT",it:"it-IT",zh:"zh-CN",ja:"ja-JP",ko:"ko-KR",hi:"hi-IN"};
  return locales[code] || code || "fa-IR";
}

function documentLanguageLabel(code: string, en: boolean) {
  const labels: Record<string, [string, string]> = {
    fa: ["فارسی", "Persian"], en: ["انگلیسی", "English"], ar: ["عربی", "Arabic"], ckb: ["کردی سورانی", "Sorani Kurdish"],
    tr: ["ترکی", "Turkish"], ru: ["روسی", "Russian"], de: ["آلمانی", "German"], fr: ["فرانسوی", "French"],
    es: ["اسپانیایی", "Spanish"], pt: ["پرتغالی", "Portuguese"], it: ["ایتالیایی", "Italian"],
    zh: ["چینی", "Chinese"], ja: ["ژاپنی", "Japanese"], ko: ["کره‌ای", "Korean"], hi: ["هندی", "Hindi"]
  };
  return labels[code]?.[en ? 1 : 0] || code.toUpperCase();
}

function attachmentActions(kind: string | undefined, en: boolean) {
  if (kind === "invoice") return [
    { label: en ? "Record expense" : "ثبت هزینه", prompt: en ? "Extract the invoice details and prepare an expense draft for review. Do not save anything." : "اطلاعات فاکتور را استخراج کن و پیش‌نویس هزینه را برای بررسی آماده کن؛ هیچ چیزی را ثبت نکن." },
    { label: en ? "Check totals" : "بررسی جمع", prompt: en ? "Recalculate the invoice line items, subtotal, tax and final total. Show the arithmetic and discrepancies." : "اقلام فاکتور، جمع جزء، مالیات و مبلغ نهایی را دوباره محاسبه کن و مغایرت‌ها را نشان بده." },
    { label: en ? "Summarize" : "خلاصه", prompt: en ? "Give a concise summary of the invoice, parties, amounts and dates." : "خلاصه کوتاهی از فاکتور، طرفین، مبلغ‌ها و تاریخ‌ها ارائه کن." },
    { label: en ? "Translate" : "ترجمه", prompt: en ? "Translate the invoice text into my message language while preserving amounts and dates." : "متن فاکتور را به زبان پیام من ترجمه کن و مبلغ‌ها و تاریخ‌ها را دقیق نگه دار." }
  ];
  if (kind === "cheque") return [
    { label: en ? "Extract details" : "استخراج اطلاعات", prompt: en ? "Extract the visible cheque or promissory-note fields. Mark unreadable fields; do not claim authenticity or legal validity." : "اطلاعات قابل‌مشاهده چک یا سفته را استخراج کن؛ موارد ناخوانا را مشخص کن و درباره اصالت یا اعتبار حقوقی ادعایی نکن." },
    { label: en ? "Due-date reminder" : "یادآور سررسید", prompt: en ? "Extract the visible due date and amount and suggest a reminder. Do not create it until I confirm." : "تاریخ و مبلغ سررسید قابل‌مشاهده را استخراج و پیشنهاد یادآور بده؛ بدون تأیید من یادآور ثبت نکن." }
  ];
  return [];
}

const makeId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);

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
  const en = props.language !== "fa";
  const speechLocale = getAssistantSpeechLocale(props.language);
  const actions = (en ? enActions : faActions).map(action => {
    if (action.id === "net-result") return { ...action, title: props.accountType === "business" ? (en ? "Net profit" : "سود خالص") : (en ? "Net income and spending" : "خالص درآمد و هزینه") };
    if (props.accountType === "business" && action.id === "register-income") return { ...action, title: en ? "Review recorded income" : "بررسی درآمدهای ثبت‌شده", description: en ? "Analyze existing income records" : "درآمدهای ثبت‌شده را تحلیل کن", prompt: en ? "Analyze the recorded income for the available period. Do not create an income draft in this business workspace." : "درآمدهای ثبت‌شده در دوره موجود را تحلیل کن. در این فضای کاری تجاری پیش‌نویس درآمد نساز." };
    return action;
  });
  const copy = en ? {
    title: "Homa AI assistant", subtitle: "A clearer view of your money, one question at a time.",
    welcome: "Good to see you", summary: "Today’s smart summary", summaryEmpty: "I don’t have enough recorded information to prepare a reliable summary yet.",
    actions: "What can I help with?", accounting: "Accounting guide", questions: "Quick questions",
    recent: "Recent conversations", all: "View all", newChat: "New chat", input: "Ask Homa AI", send: "Send",
    retry: "Try again", noHistory: "No conversations yet",
    history: "Conversation history", search: "Search conversations", today: "Today", yesterday: "Yesterday", week: "This week", older: "Older",
    rename: "Rename", delete: "Delete", confirmDelete: "Delete this conversation?", cancel: "Cancel", save: "Save",
    result: "Response", method: "Basis", source: "Data source", next: "Next step",
    methodText: "Text response based on the supplied workspace context; model calculations are not a verified ledger calculation.",
    sourceText: "Recorded transactions and account balances supplied by Homa AI.",
    nextText: "Verify important amounts in the app’s reports before acting.",
    copy: "Copy", copied: "Copied", regenerate: "Regenerate", offline: "You appear to be offline. Check your connection and retry.",
    unavailable: "The assistant is temporarily unavailable. Please try again.", voiceUnavailable: "Voice input is unavailable on this device. Try again or type your message.", timeout: "The request timed out. Please try again.",
    connectionUnknown: "Connection not checked", connectionReady: "Assistant responded", connectionError: "Connection unavailable",
    privacy: "History is stored locally and the latest 30 conversations sync to this account. Attachments are not saved in conversation history.",
    noMessages: "Start a conversation by asking Homa a question."
  } : {
    title: "دستیار هوشمند هما", subtitle: "درک روشن‌تر از وضعیت مالی، با هر پرسش.",
    welcome: "خوش آمدی", summary: "خلاصه هوشمند امروز", summaryEmpty: "اطلاعات کافی برای تهیه یک خلاصه قابل‌اعتماد ندارم.",
    actions: "چه کمکی از من برمی‌آید؟", accounting: "راهنمای حسابداری", questions: "سؤال‌های سریع",
    recent: "گفتگوهای اخیر", all: "مشاهده همه", newChat: "گفتگوی جدید", input: "از هما AI بپرس", send: "ارسال",
    noHistory: "هنوز گفتگویی ثبت نشده است",
    history: "تاریخچه گفتگوها", search: "جست‌وجوی گفتگوها", today: "امروز", yesterday: "دیروز", week: "این هفته", older: "قدیمی‌تر",
    rename: "تغییر نام", delete: "حذف", confirmDelete: "این گفتگو حذف شود؟", cancel: "انصراف", save: "ذخیره",
    result: "پاسخ", method: "روش و مبنا", source: "منبع داده", next: "قدم بعدی",
    methodText: "پاسخ متنی بر اساس زمینه اطلاعات ارسالی؛ محاسبات مدل، محاسبه تأییدشده دفتر حسابداری نیست.",
    sourceText: "تراکنش‌ها و موجودی حساب‌هایی که هما در اختیار دارد.",
    nextText: "پیش از تصمیم مالی، مبالغ مهم را در گزارش‌های برنامه بررسی کن.",
    copy: "کپی", copied: "کپی شد", regenerate: "تولید دوباره", voiceUnavailable: "ورودی صوتی در این دستگاه در دسترس نیست؛ دوباره تلاش کن یا پیام را بنویس.",
    connectionUnknown: "اتصال بررسی نشده", connectionReady: "پاسخ از دستیار دریافت شد", connectionError: "اتصال در دسترس نیست",
    privacy: "تاریخچه روی دستگاه ذخیره می‌شود و ۳۰ گفتگوی اخیر با این حساب همگام می‌شوند؛ پیوست‌ها جداگانه و به‌صورت محلی برای همین حساب نگهداری می‌شوند.",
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
  const [messageAttachments, setMessageAttachments] = useState<Record<string, PendingAttachment[]>>({});
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [fullscreenImageScale, setFullscreenImageScale] = useState(1);
  const [assistantAttachmentSources, setAssistantAttachmentSources] = useState<Record<string, string>>({});
  const [streamingReply, setStreamingReply] = useState("");
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [deepThinking, setDeepThinking] = useState(false);
  const [attachmentActionBusy, setAttachmentActionBusy] = useState(false);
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
  const [quotaNotice, setQuotaNotice] = useState<"documents" | "deep-thinking" | null>(null);
  const legacyFinancialConsentKey = "homai-finance-ai-consent-v1:" + props.accountId;
  const [financialConsentStatus, setFinancialConsentStatus] = useState<"loading" | "allowed" | "declined" | "unanswered" | "error">("loading");
  const [financialConsentLoadedAccountId, setFinancialConsentLoadedAccountId] = useState("");
  const [financialConsentSaving, setFinancialConsentSaving] = useState(false);
  const [consentReloadKey, setConsentReloadKey] = useState(0);
  const [visibleSuggestions, setVisibleSuggestions] = useState<Action[]>([]);
  const suggestionRotationRef = useRef("");
  const suggestionStorageKey = "homai-assistant-suggestions-v1:" + props.accountId + ":" + props.accountType;
  const financialDataConsent = financialConsentLoadedAccountId === props.accountId && financialConsentStatus === "allowed" && !financialConsentSaving;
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
  const voiceDetectedLanguageRef = useRef("");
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

  const preferredSuggestionIds = useMemo(() => {
    if (props.accountType !== "business" && !financialDataConsent) return [];
    const preferred: string[] = [];
    const transactions = props.items || [];
    const commitments = Array.isArray(props.commitments) ? props.commitments as Array<{kind?: string;status?: string}> : [];
    const open = commitments.filter(item => item.status !== "paid");
    if (open.length) preferred.push("due-payments");
    if (open.some(item => item.kind === "installment")) preferred.push("installments");
    if (open.some(item => item.kind === "receivable")) preferred.push("receivables");
    if (open.some(item => item.kind === "debt")) preferred.push("debts");
    if (props.monthlyBudget || Object.keys(props.categoryBudgets || {}).length) preferred.push("budget-review");
    if (props.savingsGoalTarget && props.savingsGoalTarget > 0) preferred.push("savings-goal");
    if (transactions.length) preferred.push("net-result", "compare-months", "largest-expense");
    if (!transactions.length) preferred.push("register-expense", "register-income", "read-receipt");
    return preferred;
  }, [props.accountType, props.items, props.commitments, props.monthlyBudget, props.categoryBudgets, props.savingsGoalTarget, financialDataConsent]);

  useEffect(() => {
    const entryKey = props.accountId + ":" + props.accountType + ":" + props.language;
    if (!props.accountId || (props.accountType === "personal" && (financialConsentLoadedAccountId !== props.accountId || financialConsentStatus === "unanswered" || financialConsentSaving)) || suggestionRotationRef.current === entryKey) return;
    suggestionRotationRef.current = entryKey;
    let previous: string[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(suggestionStorageKey) || "[]");
      if (Array.isArray(parsed)) previous = parsed.filter((item): item is string => typeof item === "string").slice(0, 3);
    } catch {}
    const selected = selectAssistantSuggestions(actions, previous, preferredSuggestionIds);
    setVisibleSuggestions(selected);
    try { localStorage.setItem(suggestionStorageKey, JSON.stringify(selected.map(item => item.id))); } catch {}
  }, [props.accountId, props.accountType, props.language, suggestionStorageKey, actions, preferredSuggestionIds, financialConsentLoadedAccountId, financialConsentStatus, financialConsentSaving]);

  useEffect(() => {
    let active = true;
    setMessageAttachments({}); setAssistantAttachmentSources({}); setStreamingReply(""); setFullscreenImage(null); setFullscreenImageScale(1);
    void loadAssistantAttachments(props.accountId).then(saved => { if (active) setMessageAttachments(saved as Record<string, PendingAttachment[]>); }).catch(() => undefined);
    return () => { active = false; };
  }, [props.accountId]);

  const activeConversation = conversations.find(item => item.id === activeId) || null;
  const messages = activeConversation?.messages || [];
  const visibleMessages = temporaryMode ? temporaryMessages : messages;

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
    let active = true;
    const controller = new AbortController();
    setFinancialConsentLoadedAccountId("");
    setFinancialConsentStatus("loading");
    void apiRequest<{ allowed: boolean | null }>("/ai/privacy-consent", { signal: controller.signal })
      .then(async result => {
        if (!active) return;
        if (result.allowed === null) {
          let legacy: string | null = null;
          try { legacy = localStorage.getItem(legacyFinancialConsentKey); } catch {}
          if (legacy === "0" || legacy === "1") {
            const migrated = await apiRequest<{ allowed: boolean }>("/ai/privacy-consent", {
              method: "PUT",
              body: JSON.stringify({ allowed: legacy === "1" }),
              signal: controller.signal
            });
            if (!active) return;
            try { localStorage.removeItem(legacyFinancialConsentKey); } catch {}
            setFinancialConsentStatus(migrated.allowed ? "allowed" : "declined");
          } else {
            setFinancialConsentStatus("unanswered");
          }
        } else {
          setFinancialConsentStatus(result.allowed ? "allowed" : "declined");
        }
        setFinancialConsentLoadedAccountId(props.accountId);
      })
      .catch(() => {
        if (!active) return;
        setFinancialConsentStatus("error");
        setFinancialConsentLoadedAccountId(props.accountId);
      });
    return () => { active = false; controller.abort(); };
  }, [props.accountId, legacyFinancialConsentKey, consentReloadKey]);

  async function updateFinancialDataConsent(allowed: boolean) {
    if (financialConsentLoadedAccountId !== props.accountId || financialConsentSaving) return;
    setFinancialConsentSaving(true);
    try {
      const saved = await apiRequest<{ allowed: boolean }>("/ai/privacy-consent", {
        method: "PUT",
        body: JSON.stringify({ allowed })
      });
      setFinancialConsentStatus(saved.allowed ? "allowed" : "declined");
      setFinancialConsentLoadedAccountId(props.accountId);
      setError("");
    } catch {
      setError(en ? "Privacy choice could not be saved. Please retry." : "ذخیره انتخاب حریم خصوصی ناموفق بود؛ دوباره تلاش کن.");
    } finally {
      setFinancialConsentSaving(false);
    }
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
    if (voiceMode) return;
    if (analyserFrameRef.current !== null) cancelAnimationFrame(analyserFrameRef.current);
    analyserFrameRef.current = null;
    analyserStreamRef.current?.getTracks().forEach(track => track.stop());
    analyserStreamRef.current = null;
    void analyserContextRef.current?.close();
    analyserContextRef.current = null;
    setAudioLevel(0);
  }, [voiceMode]);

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
  function isFinanceRelatedPrompt(value: string) {
    return /(?:finance|financial|money|income|expense|spending|budget|saving|savings|debt|balance|account|cash|payment|loan|installment|credit|ledger|transaction|chart|graph|report|cashflow|summary|overview|مالی|پول|دخل|خرج|درآمد|هزینه|بودجه|پس.?انداز|بدهی|طلب|مانده|موجودی|حساب|قسط|وام|تراکنش|نمودار|گزارش|دارایی|پارە|قەرز|خەرجی|رصيد|ميزانية|ديون|مخطط)/i.test(String(value || "")) || /(?:my\\s+(?:checks?|cheques?|promissory\\s+notes?)|چک(?:های)?\\s*من|سفته(?:های)?\\s*من)/i.test(String(value || ""));
  }

  function getFinancialContext() {
    if (props.accountType === "personal") {
      if (!financialDataConsent) return "";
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
          id: "transaction-" + index,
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
        return [{ id:"transfer-" + index, kind:"transfer", amount:Number(item.amount), date:String(item.date).slice(0,10), fromAccountId:item.fromAccountId, toAccountId:item.toAccountId, currency:String(item.currency || from?.currency || props.currency) }];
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
    try { localStorage.setItem(preferencesKey, JSON.stringify({ style: assistantStyle, persona: assistantPersona, memory: assistantMemory })); }
    catch { /* Preferences remain available for this session. */ }
  }, [assistantStyle, assistantPersona, assistantMemory, preferencesKey, assistantStorageReadyKey]);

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
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setMessageAttachments({}); setAssistantAttachmentSources({}); setStreamingReply("");
    setActiveId(null); setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false); setAttachments([]);
  }

  function toggleTemporaryChat() {
    abortRef.current?.abort();
    if (temporaryMode) {
      setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false); setMessageAttachments({}); setAssistantAttachmentSources({}); setStreamingReply("");
      setDraft(""); setError(""); setSending(false); setAttachments([]); setActiveId(null);
      return;
    }
    setActiveId(null); setTemporaryMessages([]); setTemporaryPersonalized(true); setTemporaryMode(true);
    setTemporaryIntroOpen(true);
    setDraft(""); setError(""); setRetryPrompt(""); setSending(false); setAttachments([]); setHistoryOpen(false); setDrawerOpen(false); setSettingsOpen(false); setAttachMenuOpen(false);
  }

  async function sendTemporaryMessage(raw: string, retry = false, sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if ((!content && !sendAttachments.length) || sending) return;
    if (sendAttachments.length && !financialDataConsent) {
      setError(en ? "Allow anonymized finance data sharing before sending financial files." : "برای ارسال رسید یا فایل مالی، ابتدا اجازه اشتراک خلاصه ناشناس مالی را فعال کن.");
      return;
    }
    const prompt = content;
    const responseLanguage = voiceDetectedLanguageRef.current || "";
    voiceDetectedLanguageRef.current = "";
    const lastMessage = temporaryMessages[temporaryMessages.length - 1];
    const userMessage: ChatMessage = { id: makeId(), role: "user", content: prompt, createdAt: Date.now() };
    const effectiveUserMessage = retry && lastMessage?.role === "user" ? lastMessage : userMessage;
    if (sendAttachments.length) setMessageAttachments(current => ({ ...current, [effectiveUserMessage.id]: sendAttachments }));
    const next = retry && lastMessage?.role === "user" ? temporaryMessages : [...temporaryMessages, userMessage].slice(-40);
    setTemporaryMessages(next); setDraft(""); setAttachments([]); setError(""); setRetryPrompt(prompt); retryAttachmentsRef.current = sendAttachments; setSending(true); setTypingVisible(true);
    manualAbortRef.current = false;
    const requestController = new AbortController(); abortRef.current = requestController;
    const timeout = window.setTimeout(() => requestController.abort(), 60000);
    let reply = "";
    let usage: number | null = null;
    let resultMeta: { attachmentKind?: string; documentLanguage?: string; model?: string; reasoningEffort?: string } = {};
    try {
      const result = await financeStreamRequest<{ reply?: string; usageCount?: number; attachmentKind?: string; documentLanguage?: string; model?: string; reasoningEffort?: string }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: next.slice(-12).map(message => ({ role: message.role, content: message.content || (message.role === "user" && sendAttachments.length ? "\u200b" : "") })),
          ...(temporaryPersonalized ? { assistantStyle, assistantPersona, assistantMemory } : {}),
          ...(temporaryPersonalized && financialDataConsent && isFinanceRelatedPrompt(prompt) ? { financialContext: getFinancialContext() } : {}),
          temporaryPersonalized,
          ...(sendAttachments.length ? { attachments: sendAttachments.map(({ name, mime, dataUrl, text }) => ({ name, mime, dataUrl, text })) } : {}),
          temporary: true,
          responseLanguage,
          attachmentOnly: !content && sendAttachments.length > 0
        }),
        signal: requestController.signal
      } as RequestInit, chunk => { setTypingVisible(false); setStreamingReply(current => current + chunk); });
      reply = stripAssistantEmoji(toLatinDigits(String(result.reply || "").trim()));
      usage = typeof result.usageCount === "number" ? result.usageCount : null;
      resultMeta = result;
    } catch (cause) {
      if (manualAbortRef.current) { setTypingVisible(false); setSending(false); setStreamingReply(""); voiceTurnRef.current = false; return; }
      const code = String((cause as { code?: string } | null)?.code || "");
      if (code === "DAILY_DOCUMENT_LIMIT" || code === "DAILY_DEEP_THINKING_LIMIT") {
        setQuotaNotice(code === "DAILY_DOCUMENT_LIMIT" ? "documents" : "deep-thinking");
        setTypingVisible(false); setSending(false); setStreamingReply(""); setError("");
        return;
      }
      setTypingVisible(false); setSending(false); setStreamingReply("");
      setError(requestController.signal.aborted ? (en ? "The request timed out. Please retry." : "زمان پاسخ‌گویی به پایان رسید. دوباره تلاش کن.") : (en ? "Homa could not complete the request. Please retry." : "هما نتوانست پاسخ را دریافت کند. دوباره تلاش کن."));
      return;
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === requestController) abortRef.current = null;
    }
    if (!reply) { setSending(false); setTypingVisible(false); setStreamingReply(""); setError(en ? "No response was received. Please retry." : "پاسخی از هما دریافت نشد. دوباره تلاش کن."); return; }
    setConnection("ready"); setUsageCount(usage); setTypingVisible(false); setStreamingReply("");
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: reply, createdAt: Date.now(), financeContextUsed: temporaryPersonalized && financialDataConsent && isFinanceRelatedPrompt(prompt), ...(resultMeta.attachmentKind ? { attachmentKind: resultMeta.attachmentKind } : {}), ...(resultMeta.documentLanguage ? { documentLanguage: resultMeta.documentLanguage } : {}), ...(resultMeta.model ? { model: resultMeta.model } : {}), ...(resultMeta.reasoningEffort ? { reasoningEffort: resultMeta.reasoningEffort } : {}) };
    setTemporaryMessages(current => [...current, assistantMessage].slice(-40));
    const sourceId = sendAttachments.length ? effectiveUserMessage.id : "";
    if (sourceId) setAssistantAttachmentSources(current => ({ ...current, [assistantMessage.id]: sourceId }));
    if (voiceTurnRef.current) speakText(reply, assistantMessage.id);
    manualAbortRef.current = false; voiceDetectedLanguageRef.current = ""; setSending(false); setTypingVisible(false); setStreamingReply("");
  }
  async function sendMessage(raw: string, retry = false, baseOverride?: ChatMessage[], sendAttachments: PendingAttachment[] = []) {
    const content = stripAssistantEmoji(toLatinDigits(raw.trim())).slice(0, 4000);
    if (temporaryMode) { if (content || sendAttachments.length) await sendTemporaryMessage(content, retry, sendAttachments); return; }
    if (sendAttachments.length && !financialDataConsent) {
      setError(en ? "Allow finance-data sharing before sending financial files. Text chat remains available." : "برای ارسال رسید یا فایل مالی، ابتدا اجازه اشتراک اطلاعات مالی را فعال کن؛ چت متنی همچنان فعال است.");
      return;
    }
    if ((!content && !sendAttachments.length) || sending) return;
    const userPrompt = content;
    const responseLanguage = voiceDetectedLanguageRef.current || "";
    voiceDetectedLanguageRef.current = "";
    const displayContent = userPrompt;
    const now = Date.now();
    let conversationId = activeId;
    const conversationMessages = baseOverride || messages;
    if (!conversationId) {
      conversationId = makeId();
      const created: Conversation = { id: conversationId, title: (userPrompt || sendAttachments[0]?.name || (en ? "Attachment" : "پیوست" )).slice(0, 56), updatedAt: now, messages: [], projectId: projectFilter };
      setConversations(current => [created, ...current].slice(0, 100));
      setActiveId(conversationId);
    }
    const userMessage: ChatMessage = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages[conversationMessages.length - 1]
      : { id: makeId(), role: "user", content: displayContent, createdAt: now };
    const next = retry && conversationMessages.length && conversationMessages[conversationMessages.length - 1].role === "user"
      ? conversationMessages : [...conversationMessages, userMessage].slice(-40);
    if (sendAttachments.length) { setMessageAttachments(current => ({ ...current, [userMessage.id]: sendAttachments })); void saveAssistantAttachments(props.accountId, userMessage.id, sendAttachments).catch(() => setError(en ? "The attached image could not be saved on this device." : "ذخیره تصویر پیوست روی این دستگاه ممکن نشد.")); }
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, title: item.title || (userPrompt || sendAttachments[0]?.name || (en ? "Attachment" : "پیوست")).slice(0, 56), messages: next, updatedAt: now } : item));
    setDraft(""); setAttachments([]); setError(""); setRetryPrompt(userPrompt); setSending(true); setTypingVisible(true);
    retryAttachmentsRef.current = sendAttachments;
    manualAbortRef.current = false;
    const requestController = new AbortController();
    abortRef.current = requestController;
    const requestStartedAt = performance.now();
    let ttftMs: number | undefined;
    const timeout = window.setTimeout(() => requestController.abort(), deepThinking ? 180000 : 60000);
    let reply = "";
    let safeDraft: ExpenseDraft | undefined;
    let usage: number | null = null;
    let modelName: string | undefined;
    let reasoningEffort: string | undefined;
    let attachmentKind: string | undefined;
    let documentLanguage: string | undefined;
    const attachmentPreparationMs = sendAttachments.reduce((sum, item) => sum + (Number(item.preparationMs) || 0), 0);
    let serverAttachmentMs: number | undefined;
    try {
      const inputSource = sendAttachments.some(item => item.mime.startsWith("image/") || item.mime === "application/pdf") ? "photo" : voiceTurnRef.current ? "voice" : "manual";
      {
        const safeMessages = !financialDataConsent
          ? [{ role: "user", content: userPrompt }]
          : next.slice(-12).map(message => ({ role: message.role, content: message.content || (message.role === "user" && sendAttachments.length ? "\u200b" : "") }));
        const result = await financeStreamRequest<{ reply?: string; usageCount?: number; draft?: ExpenseDraft | null; model?: string; reasoningEffort?: string; documentUsageCount?: number; deepUsageCount?: number; attachmentKind?: string; documentLanguage?: string; timings?: { attachmentProcessingMs?: number; modelResponseMs?: number } }>("/ai/chat", {
          method: "POST",
          body: JSON.stringify({
            ...(sendAttachments.length ? { attachments: sendAttachments.map(({ name, mime, dataUrl, text }) => ({ name, mime, dataUrl, text })) } : {}),
            messages: safeMessages,
            financialContext: !financialDataConsent || !isFinanceRelatedPrompt(content) ? "" : getFinancialContext(),
            inputSource,
            assistantStyle,
            deepThinking,
            responseLanguage,
            attachmentOnly: !content && sendAttachments.length > 0
          }),
          signal: requestController.signal
        } as RequestInit, chunk => { setTypingVisible(false); setStreamingReply(current => current + chunk); if (ttftMs === undefined) ttftMs = Math.max(0, Math.round(performance.now() - requestStartedAt)); });
        reply = stripAssistantEmoji(toLatinDigits(String(result.reply || "").trim()));
        safeDraft = normalizeTransactionDraft(result.draft);
        usage = typeof result.usageCount === "number" ? result.usageCount : null;
        modelName = typeof result.model === "string" ? result.model : undefined;
        reasoningEffort = typeof result.reasoningEffort === "string" ? result.reasoningEffort : undefined;
        attachmentKind = typeof result.attachmentKind === "string" ? result.attachmentKind : undefined;
        documentLanguage = typeof result.documentLanguage === "string" ? result.documentLanguage : undefined;
        serverAttachmentMs = typeof result.timings?.attachmentProcessingMs === "number" ? result.timings.attachmentProcessingMs : Number((result as any).attachmentMs) || undefined;
        var serverModelMs = typeof result.timings?.modelResponseMs === "number" ? result.timings.modelResponseMs : undefined;
      }
    } catch (cause) {
      if (manualAbortRef.current) { setTypingVisible(false); setSending(false); setStreamingReply(""); setError(""); return; }
      const status = Number((cause as { status?: number } | null)?.status || 0);
      const code = String((cause as { code?: string } | null)?.code || "");
      if (code === "DAILY_DOCUMENT_LIMIT" || code === "DAILY_DEEP_THINKING_LIMIT") {
        setQuotaNotice(code === "DAILY_DOCUMENT_LIMIT" ? "documents" : "deep-thinking");
        setTypingVisible(false); setSending(false); setStreamingReply(""); setError("");
        return;
      }
      if (status === 429 || status === 403) {
        setTypingVisible(false); setSending(false);
        setError(cause instanceof Error ? cause.message : (en ? "The request is not available." : "این درخواست در حال حاضر مجاز نیست."));
        return;
      }
      if (deepThinking) {
        setTypingVisible(false); setSending(false);
        setError(en ? "The advanced reasoning model did not respond. No deep-analysis answer was generated; please retry." : "مدل استدلالی پیشرفته پاسخ نداد؛ پاسخ تفکر عمیق تولید نشد. دوباره تلاش کن.");
        return;
      }
      setTypingVisible(false); setSending(false); setStreamingReply("");
      setError(requestController.signal.aborted ? (en ? "The request timed out. Please retry." : "زمان پاسخ‌گویی به پایان رسید. دوباره تلاش کن.") : (en ? "Homa could not complete the request. Please retry." : "هما نتوانست پاسخ را دریافت کند. دوباره تلاش کن."));
      return;
    } finally {
      window.clearTimeout(timeout);
      if (abortRef.current === requestController) abortRef.current = null;
    }
    reply = stripAssistantEmoji(toLatinDigits(String(reply || "").trim()));
    if (!reply) { setSending(false); setTypingVisible(false); setStreamingReply(""); setError(en ? "No response was received. Please retry." : "پاسخی از هما دریافت نشد. دوباره تلاش کن."); return; }
    setConnection("ready"); setUsageCount(usage); setAttachments([]); retryAttachmentsRef.current = []; setRetryPrompt(""); setTypingVisible(false); setStreamingReply("");
    const assistantMessage: ChatMessage = { id: makeId(), role: "assistant", content: reply, createdAt: Date.now(), financeContextUsed: financialDataConsent && isFinanceRelatedPrompt(content), responseMs: Math.max(0, Math.round(performance.now() - requestStartedAt)), ...(ttftMs !== undefined ? { ttftMs } : {}), ...(attachmentPreparationMs ? { attachmentPreparationMs } : {}), ...(serverAttachmentMs !== undefined ? { serverAttachmentMs } : {}), ...(serverModelMs !== undefined ? { serverModelMs } : {}), ...(modelName ? { model: modelName } : {}), ...(reasoningEffort ? { reasoningEffort } : {}), ...(attachmentKind ? { attachmentKind } : {}), ...(documentLanguage ? { documentLanguage } : {}), ...(safeDraft ? { draft: safeDraft } : {}) };
    setConversations(current => current.map(item => item.id === conversationId
      ? { ...item, messages: [...item.messages.filter(message => message.id !== assistantMessage.id), assistantMessage].slice(-40), updatedAt: Date.now() } : item));
    if (sendAttachments.length) setAssistantAttachmentSources(current => ({ ...current, [assistantMessage.id]: userMessage.id }));
    if (voiceTurnRef.current) speakText(reply, assistantMessage.id);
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

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void sendMessage(draft, false, undefined, attachments); }

  function selectConversation(id: string) {
    abortRef.current?.abort();
    setTemporaryMode(false); setTemporaryMessages([]); setTemporarySettingsOpen(false);
    setActiveId(id); setHistoryOpen(false); setError(""); setDraft("");
  }

  function deleteConversation(id: string) {
    if (!window.confirm(copy.confirmDelete)) return;
    const target = conversations.find(item => item.id === id);
    target?.messages.filter(message => message.role === "user").forEach(message => { void deleteAssistantAttachments(props.accountId, message.id).catch(() => undefined); });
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
    const picked = Array.from(fileList).slice(0, Math.max(0, 5 - attachments.length));
    const next: PendingAttachment[] = [];
    const currentImageCount = attachments.filter(item => item.mime.startsWith("image/")).length;
    for (const file of picked) {
      const filePreparationStartedAt = performance.now();
      let mime = file.type || (file.name.toLowerCase().endsWith(".csv") ? "text/csv" : file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
      if (mime.startsWith("image/") && currentImageCount + next.filter(item => item.mime.startsWith("image/")).length >= 3) { setError(en ? "Attach up to three images per message." : "در هر پیام حداکثر سه تصویر پیوست کن."); continue; }
      if (!allowed.includes(mime)) { setError(en ? "Choose a JPG, PNG, WebP image, CSV or PDF." : "فقط تصویر JPG، PNG، WebP یا فایل CSV و PDF انتخاب کن."); continue; }
      if (file.size > 8 * 1024 * 1024) { setError(en ? "Each attachment must be 8 MB or smaller." : "حجم هر پیوست باید حداکثر ۸ مگابایت باشد."); continue; }
      try {
        if (mime === "text/csv" || mime === "application/vnd.ms-excel") {
          const text = (await file.text()).slice(0, 18000);
          if (!text.trim()) throw new Error("empty_csv");
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime: "text/plain", size: file.size, dataUrl: "", text, preparationMs: Math.round(performance.now() - filePreparationStartedAt) });
        } else {
          let dataUrl = await readDataUrl(file);
          if (mime.startsWith("image/") && typeof createImageBitmap === "function") {
            try {
              const bitmap = await createImageBitmap(file);
              try {
                const scale = Math.min(1, 2800 / Math.max(bitmap.width, bitmap.height));
                if (file.size > 2_500_000 || scale < 1) {
                  const canvas = document.createElement("canvas");
                  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
                  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
                  const context = canvas.getContext("2d", { alpha: false });
                  if (context) {
                    context.fillStyle = "#fff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                    const compressed = canvas.toDataURL("image/webp", 0.96);
                    if (compressed.length < dataUrl.length) { dataUrl = compressed; mime = "image/webp"; }
                  }
                }
              } finally { bitmap.close(); }
            } catch { /* Keep the original image when safe compression is unavailable. */ }
          }
          next.push({ id: makeId(), name: file.name.slice(0, 120), mime, size: Math.round(dataUrl.length * 0.75), dataUrl, preparationMs: Math.round(performance.now() - filePreparationStartedAt) });
        }
      } catch (cause) {
        setError(cause instanceof Error && cause.message === "pdf_text_unavailable"
          ? (en ? "This PDF has no readable text layer. Upload clear page images instead." : "این PDF لایه متن قابل‌خواندن ندارد؛ تصویر واضح صفحه‌ها را ارسال کن.")
          : (en ? "The selected file could not be read." : "خواندن فایل انتخاب‌شده ممکن نشد."));
      }
    }
    setAttachments(current => [...current, ...next].slice(0, 5));
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  function stopVoiceAnalyser() {
    if (analyserFrameRef.current !== null) cancelAnimationFrame(analyserFrameRef.current);
    analyserFrameRef.current = null;
    analyserStreamRef.current = null;
    void analyserContextRef.current?.close();
    analyserContextRef.current = null;
    setAudioLevel(0);
  }

  function connectVoiceAnalyser(stream: MediaStream) {
    if (!voiceMode) return;
    const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context: AudioContext = new AudioContextConstructor();
    void context.resume().catch(() => undefined);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(stream).connect(analyser);
    analyserStreamRef.current = stream;
    analyserContextRef.current = context;
    const data = new Uint8Array(analyser.frequencyBinCount);
    let hasSpeech = false;
    const tick = () => {
      if (!isRecordingRef.current || mediaStreamRef.current !== stream) return;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const value of data) { const sample = (value - 128) / 128; sum += sample * sample; }
      const level = Math.min(1, Math.sqrt(sum / data.length) * 4);
      setAudioLevel(level);
      if (voiceTurnRef.current && !voiceMicMutedRef.current) {
        if (level > 0.025) {
          hasSpeech = true;
          if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
          voiceSilenceTimerRef.current = null;
        } else if (hasSpeech && !voiceSilenceTimerRef.current) {
          voiceSilenceTimerRef.current = window.setTimeout(() => {
            voiceSilenceTimerRef.current = null;
            if (voiceTurnRef.current && isRecordingRef.current && !voiceMicMutedRef.current) stopDictation(false);
          }, 1200);
        }
      }
      analyserFrameRef.current = requestAnimationFrame(tick);
    };
    tick();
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
      if (voiceMode) connectVoiceAnalyser(stream);
      recordedChunksRef.current = [];
      isRecordingRef.current = true;
      setIsRecording(true);
      setError("");
      recorder.ondataavailable = event => { if (event.data?.size) recordedChunksRef.current.push(event.data); };
      recorder.onerror = () => {
        isRecordingRef.current = false;
        setIsRecording(false);
        stream?.getTracks().forEach(track => track.stop());
        if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
        voiceSilenceTimerRef.current = null;
        stopVoiceAnalyser();
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setError(en ? "Audio recording failed. Try the microphone again." : "ضبط صدا ناموفق بود؛ دوباره میکروفون را امتحان کن.");
      };
      recorder.onstop = () => {
        stream?.getTracks().forEach(track => track.stop());
        if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
        voiceSilenceTimerRef.current = null;
        stopVoiceAnalyser();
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
            const result = await financeRequest<{ text?: string; language?: string }>("/ai/stt", {
              method: "POST",
              body: JSON.stringify({ dataUrl: reader.result, mime: blob.type.split(";")[0] || "audio/webm" })
            });
            const transcript = String(result.text || "").trim();
            if (!transcript) throw new Error("empty_transcript");
            voiceDetectedLanguageRef.current = normalizeAssistantLanguage(result.language || "") || detectAssistantTextLanguage(transcript);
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
    } catch (cause) {
      stream?.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      isRecordingRef.current = false;
      setIsRecording(false);
      const errorName = String((cause as { name?: string } | null)?.name || "");
      const denied = errorName === "NotAllowedError" || errorName === "PermissionDeniedError" || errorName === "SecurityError";
      setError(denied
        ? (en ? "Microphone access is blocked. Allow it in this site's browser permissions, then tap the microphone again. In an embedded browser, open this page in Chrome if permission controls are unavailable." : "دسترسی میکروفون مسدود است. از مجوزهای سایت در مرورگر، میکروفون را فعال کن و دوباره دکمه میکروفون را بزن. اگر مرورگر داخلی تنظیمات مجوز ندارد، صفحه را در Chrome باز کن.")
        : (en ? "The microphone could not start. Check the device and try again." : "میکروفون شروع نشد. اتصال و تنظیمات دستگاه را بررسی و دوباره تلاش کن."));
    }
  }

  function stopDictation(manual = true) {
    if (manual && voiceMode) { voiceMicMutedRef.current = true; setVoiceMicMuted(true); }
    if (voiceSilenceTimerRef.current) window.clearTimeout(voiceSilenceTimerRef.current);
    voiceSilenceTimerRef.current = null;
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
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(copy.voiceUnavailable);
      return;
    }
    // Permission is requested only after the user taps the microphone.
    // All supported speech transcription goes through the authenticated Groq STT route.
    void startMediaRecorderDictation();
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

  async function playServerSpeech(text: string, messageId: string, language = props.language) {
    const session = speechSessionRef.current + 1;
    speechSessionRef.current = session;
    try {
      const result = await financeRequest<{ audio?: string; contentType?: string }>("/ai/tts", {
        method: "POST",
        body: JSON.stringify({ text, language })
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
        utterance.lang = assistantSpeechLocale(language);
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
    const speechLanguage = detectAssistantTextLanguage(text) || props.language || "fa";
    const speechLocaleForReply = assistantSpeechLocale(speechLanguage);
    if (speakingMessageId === messageId) { stopSpeaking(); return; }
    stopSpeaking();
    const speech = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (!speech || typeof SpeechSynthesisUtterance === "undefined") {
      void playServerSpeech(text, messageId, speechLanguage);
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
      const languageBase = speechLocaleForReply.toLowerCase().split("-")[0];
      const voice = voices.find(item => item.lang?.toLowerCase() === speechLocaleForReply.toLowerCase())
        || voices.find(item => item.lang?.toLowerCase().split("-")[0] === languageBase);
      if (!voice) { setSpeakingMessageId(null); void playServerSpeech(text, messageId, speechLanguage); return; }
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
          void playServerSpeech(text, messageId, speechLanguage);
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
        void playServerSpeech(text, messageId, speechLanguage);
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
    setMicrophoneAvailable(Boolean(navigator.mediaDevices && typeof MediaRecorder !== "undefined"));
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
        placeholder={isRecording ? "در حال شنیدن... دوباره بزن تا تمام شود" : (temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Ask Homa" : "از هما بپرس"))} rows={1} maxLength={4000} disabled={sending} />
      <button type="button" onClick={() => void startDictation()} disabled={sending} aria-label={isRecording ? "توقف میکروفون" : "میکروفون"} title={isRecording ? "توقف میکروفون" : "میکروفون"} className={isRecording ? "nva-mic is-recording" : "nva-mic"}><Mic size={18}/></button>
      {sending ? (
        <button type="button" className="nva-stop" onClick={stopResponse} aria-label={en ? "Stop response" : "توقف پاسخ"} title={en ? "Stop response" : "توقف پاسخ"}><Square size={16} fill="currentColor"/></button>
      ) : draft.trim() || attachments.length ? (
        <button type="submit" className="nva-send" aria-label={copy.send} title={copy.send}><Send size={18}/></button>
      ) : null}
      {deepThinking && <span className="nva-deep-badge"><Sparkles size={11}/>{en ? "Deeper analysis" : "تحلیل عمیق"}</span>}
      {attachments.length > 0 && <div className="nva-pending-attachments" aria-label={en ? "Attachments" : "پیوست‌ها"}>{attachments.map(item => item.mime.startsWith("image/") ? (
        <span className="nva-attachment-preview" key={item.id}><img src={item.dataUrl} alt={en ? "Attached image" : "تصویر پیوست‌شده"}/><button type="button" onClick={() => setAttachments(current => current.filter(file => file.id !== item.id))} aria-label={en ? "Remove attachment" : "حذف پیوست"}><X size={14}/></button></span>
      ) : (
        <span className="nva-attachment-pdf" key={item.id}><FileText size={17}/><span>{item.mime === "application/pdf" ? (item.name.replace(/\.pdf$/i,"").slice(0,18) || "PDF") : item.name.slice(0,18)}</span><button type="button" onClick={() => setAttachments(current => current.filter(file => file.id !== item.id))} aria-label={en ? "Remove attachment" : "حذف پیوست"}><X size={14}/></button></span>
      ))}</div>}
    </form>
  );

  return (
    <section className={"nva-page nva-fullscreen nva-redesign-v3 assistant-theme-" + assistantTheme + (activeId || temporaryMode ? " is-chatting" : "") + (draft.trim() ? " has-draft" : "") + (attachments.length ? " has-attachments" : "")} dir={props.direction} lang={props.language}>
      <style>{`
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{position:fixed!important;inset:0!important;width:100%!important;height:100dvh!important;min-height:100dvh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;background:#000!important;color:#f5f5f5!important;padding:calc(env(safe-area-inset-top) + 10px) 0 calc(env(safe-area-inset-bottom) + 8px)!important;box-sizing:border-box!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:48px!important;height:48px!important;min-width:48px!important;border-radius:50%!important;background:#242426!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:48px!important;height:48px!important;min-width:48px!important;border-radius:50%!important;background:#242426!important;border:1px solid #39393b!important;color:#f5f5f5!important;display:grid!important;place-items:center!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3{background:#000!important;color:#fff!important;font-family:"Vazirmatn",sans-serif!important;font-size:17px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer textarea{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-temporary-trigger{background:#242426!important;border-color:#39393b!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-redesign-welcome{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{flex:1 1 auto!important;min-height:0!important;background:#000!important;padding:12px 18px 92px!important;overflow:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-answer-card, .nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{background:#1e1f22!important;color:#f5f5f5!important;border:1px solid #333!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 button{cursor:pointer!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-drawer{background:#17181b!important}
.nva-temporary-checked-icon{position:relative;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px}.nva-temporary-checked-icon svg:last-child{position:absolute;right:-2px;bottom:-2px;width:14px;height:14px;padding:2px;border-radius:50%;background:#22c55e;color:#06130a;stroke-width:3}
.nva-speech-player{position:fixed;z-index:10120;top:calc(env(safe-area-inset-top) + 8px);left:12px;right:12px;height:54px;display:flex;align-items:center;gap:12px;padding:0 12px;border:1px solid #303030;border-radius:16px;background:#202020;color:#fff;box-shadow:0 8px 28px #0009;direction:ltr}
.nva-speech-close{width:30px;height:30px;display:grid;place-items:center;border:0;background:transparent;color:#fff}
.nva-speech-track{height:3px;flex:1;min-width:30px;background:#666;border-radius:4px;overflow:hidden}.nva-speech-track span{display:block;height:100%;background:#aaa;transition:width .2s linear}
.nva-speech-player time{font:12px/1.2 Arial,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.nva-speech-toggle{width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;background:#fff;color:#111}
.nva-voice-fullscreen{position:fixed;inset:0;z-index:10080;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#f2f2f7;gap:22px;padding:24px env(safe-area-inset-right) calc(24px + env(safe-area-inset-bottom)) env(safe-area-inset-left)}
.nva-voice-header{position:absolute;top:calc(env(safe-area-inset-top) + 14px);left:18px;right:18px;display:flex;justify-content:space-between}
.nva-voice-header button{width:46px;height:46px;border:0;border-radius:50%;background:#2F2F2F;color:#fff;display:grid;place-items:center}
.nva-voice-menu{position:absolute;z-index:2;top:76px;right:18px;display:grid;gap:8px;padding:10px;border-radius:14px;background:#2F2F2F}.nva-voice-menu button{border:0;background:transparent;color:#fff;padding:10px 16px;text-align:right}
.nva-voice-orb-wrap{width:280px;height:280px;display:grid;place-items:center}
.nva-voice-orb{width:280px;height:280px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff 0%,#d9e9ff 22%,#2F7BFF 66%,#1649ad 100%);box-shadow:0 0 85px #2F7BFF55;animation:nva-orb-breathe 3s ease-in-out infinite;transition:transform .12s linear}
@keyframes nva-orb-breathe{0%, 100%{filter:brightness(.92)}50%{filter:brightness(1.12)}}
.nva-voice-caption{text-align:center;max-width:88%;min-height:86px}.nva-voice-timer{display:block;margin-bottom:8px;color:#aaa;font:13px Arial,sans-serif;font-variant-numeric:tabular-nums}.nva-voice-caption h2{font-size:22px;margin:0 0 8px}.nva-voice-caption p{color:#aaa;font-size:14px;line-height:1.7;max-height:54px;overflow:auto}
.nva-voice-controls{position:absolute;left:18px;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px}
.nva-voice-close, .nva-voice-mic{width:48px;height:48px;flex:0 0 48px;border:0;border-radius:50%;display:grid;place-items:center;background:#fff;color:#111}
.nva-voice-mic{background:#2F2F2F;color:#fff}.nva-voice-mic.active{background:#b42318}.nva-voice-mic.muted{background:#555;color:#aaa}
.nva-voice-text{height:48px;flex:1;min-width:0;border:1px solid #3a3a3a;border-radius:26px;background:#222;display:flex;align-items:center;padding:0 8px 0 14px}
.nva-voice-text input{min-width:0;flex:1;background:transparent;border:0;outline:0;color:#fff;font:14px Vazirmatn,sans-serif;text-align:right}
.nva-voice-text button{width:34px;height:34px;border:0;border-radius:50%;background:#2F7BFF;color:#fff;display:grid;place-items:center}
.nva-voice-text button:disabled{opacity:.35}
.nva-voice-end{position:absolute;top:calc(16px + env(safe-area-inset-top));right:18px;display:flex;gap:8px;align-items:center;border:1px solid #444;background:#242426;color:#fff;border-radius:24px;padding:12px 18px}
.nva-voice-orb{width:132px;height:132px;border-radius:50%;display:grid;place-items:center;color:#8cc8ff;background:radial-gradient(circle,#234f79,#101a29 72%);box-shadow:0 0 60px #24629a55}
.nva-voice-fullscreen h2{font-size:24px;font-weight:600}.nva-voice-fullscreen p{color:#999}
@media(max-width:390px){}
@media(max-width:380px){}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;direction:ltr!important;gap:7px!important;margin:12px 0 0!important;padding:0!important;flex-wrap:wrap!important;width:100%!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;border:0!important;border-radius:10px!important;background:transparent!important;color:#a6a6aa!important;display:grid!important;place-items:center!important;box-shadow:none!important;transition:background .16s ease,color .16s ease!important}
.nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button:active, .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{background:#24262b!important;color:#4DA3FF!important}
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
@media(max-width:380px){}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant{position:relative!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark{position:absolute!important;left:0!important;top:2px!important;width:30px!important;height:30px!important;border-radius:10px!important;background:#eff6ff!important;color:#3b82f6!important;display:grid!important;place-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-answer-card{padding-left:42px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-answer-card{padding-left:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-mark{display:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-round-top-action{width:46px!important;height:46px!important;min-width:46px!important;flex-basis:46px!important;border-radius:50%!important;background:#2F2F2F!important;border:0!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-content{font-family:"Vazirmatn",sans-serif!important;font-size:17px!important;line-height:2!important;color:#fff!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user{align-self:stretch!important;max-width:100%!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-user .nva-message-content{width:fit-content!important;max-width:88%!important;margin-left:auto!important;margin-right:0!important;padding:11px 17px!important;border:0!important;border-radius:22px!important;background:#1E40AF!important;color:#fff!important;font-size:17px!important;line-height:2!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message.from-assistant .nva-message-content{font-size:17px!important;line-height:2!important;color:#fff!important;border:0!important;background:transparent!important;padding:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions{position:relative!important;direction:ltr!important;justify-content:flex-end!important;gap:8px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button[aria-pressed="true"], .nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-actions button.is-selected{color:#4DA3FF!important;background:transparent!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-indicator{display:flex!important;align-items:center!important;gap:12px!important;min-height:40px!important;margin:12px 0!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-logo{display:grid!important;place-items:center!important;width:30px!important;height:30px!important;border-radius:50%!important;color:#4DA3FF!important;background:#142236!important;animation:nva-heartbeat 1.15s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots{display:flex!important;gap:5px!important;align-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i{width:5px!important;height:5px!important;border-radius:50%!important;background:#85858b!important;animation:nva-dot 1s ease-in-out infinite!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(2){animation-delay:.15s!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-typing-dots i:nth-child(3){animation-delay:.3s!important}
@keyframes nva-heartbeat{0%, 100%{transform:scale(1)}15%{transform:scale(1.13)}30%{transform:scale(1)}45%{transform:scale(1.08)}}
@keyframes nva-dot{0%, 80%, 100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}\n@keyframes nva-mic-pulse{0%{box-shadow:0 0 0 0 #dc262688!important;transform:scale(1)}70%{box-shadow:0 0 0 10px #dc262600!important;transform:scale(1.05)}100%{box-shadow:0 0 0 0 #dc262600!important;transform:scale(1)}}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error{position:fixed!important;z-index:1500!important;bottom:90px!important;left:50%!important;transform:translateX(-50%)!important;width:max-content!important;max-width:calc(100% - 32px)!important;padding:7px 12px!important;border-radius:10px!important;background:#292929!important;color:#fff!important;font-size:12px!important;line-height:1.6!important;box-shadow:0 4px 16px #0008!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-copy-toast{position:absolute!important;left:0!important;top:50%!important;transform:translateY(-50%)!important;font-size:11px!important;color:#4DA3FF!important;white-space:nowrap!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-backdrop{position:fixed!important;inset:0!important;z-index:10070!important;background:rgba(0,0,0,.44)!important;backdrop-filter:blur(8px)!important;-webkit-backdrop-filter:blur(8px)!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu{position:fixed!important;z-index:10071!important;right:12px!important;left:auto!important;bottom:calc(env(safe-area-inset-bottom) + 96px)!important;width:min(300px,calc(100vw - 24px))!important;box-sizing:border-box!important;padding:10px!important;border:1px solid #414144!important;border-radius:28px!important;background:#29292B!important;color:#f5f5f5!important;box-shadow:0 18px 54px #0009!important;display:flex!important;flex-direction:column!important;gap:2px!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row{width:100%!important;min-height:62px!important;box-sizing:border-box!important;display:flex!important;flex-direction:row!important;align-items:center!important;gap:13px!important;padding:7px 9px!important;border:0!important;border-radius:18px!important;background:transparent!important;color:#f5f5f5!important;text-align:right!important;direction:rtl!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row:active,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-row:hover{background:#39393c!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-icon{width:48px!important;height:48px!important;min-width:48px!important;flex:0 0 48px!important;border-radius:50%!important;display:grid!important;place-items:center!important;background:#3b3b3e!important;color:#f5f5f5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-copy{min-width:0!important;flex:1 1 auto!important;display:flex!important;flex-direction:column!important;gap:3px!important;color:#f5f5f5!important;font-size:15px!important;line-height:1.5!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-copy b{font-size:15px!important;font-weight:600!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu-copy small{font-size:11px!important;line-height:1.45!important;color:#a7a7ad!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-deep-switch{width:38px!important;height:22px!important;flex:0 0 38px!important;border-radius:20px!important;background:#555!important;padding:2px!important;display:flex!important;align-items:center!important;box-sizing:border-box!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-deep-switch i{width:18px!important;height:18px!important;border-radius:50%!important;background:#eee!important;display:block!important;transition:transform .18s ease!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-deep-toggle.is-active .nva-deep-switch{background:#2563eb!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-deep-toggle.is-active .nva-deep-switch i{transform:translateX(-16px)!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-pending-attachments{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:8px!important;width:100%!important;box-sizing:border-box!important;padding:10px 2px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attachment-preview{max-width:100%!important;display:flex!important;align-items:center!important;gap:7px!important;padding:6px 8px!important;border-radius:14px!important;background:#252528!important;border:1px solid #414144!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attachment-preview img{width:54px!important;height:54px!important;object-fit:cover!important;border-radius:9px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attachment-action{border:1px solid #444!important;border-radius:18px!important;background:#242426!important;color:#eee!important;padding:7px 11px!important;font-size:12px!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-response-meta{display:block!important;margin-top:7px!important;color:#8e8e95!important;font-size:10px!important;line-height:1.5!important;direction:ltr!important;text-align:right!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-error-retry{margin-inline-start:10px!important;border:1px solid #555!important;border-radius:9px!important;padding:4px 9px!important;background:#39393c!important;color:#fff!important;font-size:11px!important}
@media(max-width:380px){.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-attach-menu{right:10px!important;width:min(300px,calc(100vw - 20px))!important;bottom:calc(env(safe-area-inset-bottom) + 96px)!important}}

.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-heading{position:relative!important;z-index:30!important;flex:0 0 auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-panel{display:flex!important;flex-direction:column!important;min-height:0!important;overflow:hidden!important;padding:8px 0 0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-messages{flex:1 1 auto!important;min-height:0!important;width:100%!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;scroll-padding-top:24px!important;padding:22px 18px 24px!important;scrollbar-width:none!important;-ms-overflow-style:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-chat-messages::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-image-open{display:block!important;max-width:min(76vw,300px)!important;padding:0!important;border:0!important;border-radius:14px!important;background:transparent!important;overflow:hidden!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-message-image-open img{display:block!important;width:100%!important;max-height:320px!important;object-fit:contain!important;border-radius:14px!important;cursor:zoom-in!important}
.nva-image-lightbox{position:fixed!important;inset:0!important;z-index:20000!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:14px!important;padding:calc(env(safe-area-inset-top) + 60px) 12px calc(env(safe-area-inset-bottom) + 18px)!important;box-sizing:border-box!important;background:rgba(0,0,0,.97)!important;color:#fff!important}
.nva-image-lightbox-close{position:absolute!important;top:calc(env(safe-area-inset-top) + 12px)!important;right:14px!important;width:44px!important;height:44px!important;border:0!important;border-radius:50%!important;background:#29292d!important;color:#fff!important;display:grid!important;place-items:center!important}
.nva-image-lightbox-tools{position:absolute!important;top:calc(env(safe-area-inset-top) + 14px)!important;left:14px!important;display:flex!important;align-items:center!important;gap:8px!important}
.nva-image-lightbox-tools button{width:38px!important;height:38px!important;border:1px solid #555!important;border-radius:50%!important;background:#29292d!important;color:#fff!important;font-size:22px!important}
.nva-image-lightbox-tools span{min-width:42px!important;text-align:center!important;font:12px Arial,sans-serif!important}
.nva-image-lightbox-stage{width:100%!important;height:100%!important;min-height:0!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:auto!important;touch-action:pan-x pan-y pinch-zoom!important}
.nva-image-lightbox-stage img{display:block!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important;transform-origin:center center!important;transition:transform .16s ease!important;user-select:none!important;-webkit-user-drag:none!important}

/* ChatGPT-like Homa composer: 48px capsule with no decorative divider. */
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-heading{border:0!important;border-bottom:0!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section{box-sizing:border-box!important;min-height:48px!important;height:48px!important;max-height:48px!important;border:1px solid #363638!important;border-radius:999px!important;box-shadow:none!important;outline:0!important;padding:4px 8px!important;gap:7px!important;align-items:center!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section::before,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section::after{display:none!important;content:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section textarea{box-sizing:border-box!important;flex:1 1 auto!important;min-width:0!important;height:32px!important;min-height:32px!important;max-height:32px!important;padding:4px 2px!important;line-height:24px!important;resize:none!important;overflow-y:auto!important;border:0!important;outline:0!important;box-shadow:none!important;background:transparent!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-attach,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-mic,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-send,.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3 .nva-composer-section .nva-stop{flex:0 0 36px!important;width:36px!important;min-width:36px!important;height:36px!important;min-height:36px!important;border:0!important;box-shadow:none!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3.has-attachments .nva-composer-section{height:auto!important;max-height:160px!important;min-height:48px!important;border-radius:24px!important;flex-wrap:wrap!important;overflow-y:auto!important}
.nv-finance.nv-assistant-active .nva-page.nva-fullscreen.nva-redesign-v3.has-attachments .nva-composer-section .nva-pending-attachments{flex:1 0 100%!important;order:5!important;max-width:100%!important}
.nva-quota-sheet{gap:12px!important}
.nva-quota-sheet .nva-quota-later{width:100%!important;min-height:44px!important;border:1px solid #454548!important;border-radius:14px!important;background:#242426!important;color:#f5f5f5!important}
`}</style>
      <header className="nva-heading nva-heading-redesign nva-mobile-topbar" dir="rtl">
        <button type="button" className="nva-menu-trigger nva-round-top-action" onClick={() => setDrawerOpen(true)} aria-label={en ? "Menu" : "منو"} title={en ? "Menu" : "منو"}><Menu size={20}/></button>
        <button type="button" className="nva-plus-trigger" onClick={props.onUpgrade}><Sparkles size={16}/><span>{en ? "Upgrade to Plus" : "ارتقا به Plus"}</span></button>
        <span className="nva-header-spacer" aria-hidden="true"/>
        <button type="button" className="nva-temporary-trigger nva-round-top-action" onClick={toggleTemporaryChat} aria-label={en ? "Temporary chat" : "چت موقت"} title={en ? "Temporary chat" : "چت موقت"}><MessageCircleDashed size={20}/></button>
      </header>

      {!activeId && !temporaryMode ? (
        <section className="nva-home-prompts nva-accounting-suggestions" aria-label={en ? "Accounting suggestions" : "پیشنهادهای حسابداری"}>
          {visibleSuggestions.map(action => {
            const Icon = action.icon;
            return <button key={action.id} type="button" onClick={() => action.route === "reports" ? props.onOpenReports() : void sendMessage(action.prompt || action.title)} disabled={sending}>
              <span className="nva-home-prompt-icon"><Icon size={21}/></span>
              <span>{action.title}</span>
            </button>;
          })}
        </section>
      ) : (
        <>
           <section className="nva-chat-panel" aria-label={temporaryMode ? (en ? "Temporary chat" : "چت موقت") : (en ? "Conversation" : "گفتگو")}>
             {temporaryMode && <div className="nva-temporary-banner"><span className="nva-temporary-checked-icon"><MessageCircleDashed size={28}/><Check size={13}/></span><b>{en ? "Temporary chat" : "چت موقت"}</b><span>{en ? "This conversation is not saved to history." : "این گفتگو در تاریخچه ذخیره نمی‌شود"}</span><button type="button" onClick={() => setTemporarySettingsOpen(true)}>{temporaryPersonalized ? (en ? "Personalized ▾" : "شخصی‌سازی‌شده ▾") : (en ? "Not personalized ▾" : "بدون شخصی‌سازی ▾")}</button></div>}
             <div className="nva-chat-messages" ref={scrollRef} role="log" aria-live="polite">
              {visibleMessages.length === 0 && <p className="nva-chat-empty">{temporaryMode ? (en ? "Start a temporary conversation." : "گفتگوی موقت را شروع کن.") : copy.noMessages}</p>}
              {visibleMessages.map(message => (
                <article key={message.id} className={"nva-message " + (message.role === "user" ? "from-user" : "from-assistant")}>
                  <div className="nva-message-body">
                    {message.role === "assistant" ? (
                      <><span className="nva-message-mark" aria-hidden="true"><Sparkles size={16}/></span><div className="nva-answer-card">
                        <b className="nva-answer-label">{copy.result}</b>
                        <div className="nva-message-content">{renderAssistantMarkdown(message.content)}</div>{message.documentLanguage && <small className="nva-document-language">{en ? "Document language: " : "زبان سند: "}{documentLanguageLabel(message.documentLanguage, en)}</small>}<small className="nva-source-basis">{message.financeContextUsed ? (financeSummary.transactionCount ? (en ? `Based on ${financeSummary.transactionCount} transactions` : `بر اساس ${financeSummary.transactionCount} تراکنش`) : (en ? "Not enough data" : "داده‌ی کافی ندارم")) : (en ? "General answer · no account data used" : "پاسخ عمومی؛ بدون استفاده از اطلاعات حساب")}</small><small className="nva-brand-footer">هما | هوشمندی در تصمیم مالی</small>
                        {(() => { const sourceId = assistantAttachmentSources[message.id]; const linkedFiles = sourceId ? (messageAttachments[sourceId] || []) : []; const actions = attachmentActions(message.attachmentKind, en); return actions.length && linkedFiles.length ? <div className="nva-attachment-suggestions">{actions.map(action => <button key={action.label} type="button" disabled={sending || attachmentActionBusy} onClick={() => { setAttachmentActionBusy(true); void sendMessage(action.prompt, false, undefined, linkedFiles).finally(() => setAttachmentActionBusy(false)); }}>{action.label}</button>)}</div> : null; })()}{message.draft && <div className="nva-expense-draft"><div><b>{message.draft.kind === "income" ? (en ? "Income draft" : "پیش‌نویس درآمد") : (en ? "Expense draft" : "پیش‌نویس هزینه")}</b><strong>{message.draft.amount.toLocaleString("en-US")} {props.currency}</strong></div><p>{message.draft.title} · {message.draft.category} · {message.draft.date}</p>{message.draft.account && <small>{en ? "Account: " : "حساب: "}{message.draft.account}</small>}<div className="nva-expense-draft-actions"><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Edit" : "ویرایش"}</button><button type="button" onClick={() => props.onAddTransaction(message.draft)}>{en ? "Confirm in entry form" : "تأیید در فرم ثبت"}</button><button type="button" onClick={() => { if (temporaryMode) setTemporaryMessages(current => current.map(item => item.id === message.id ? { ...item, draft: undefined } : item)); else setConversations(current => current.map(item => ({ ...item, messages: item.messages.map(entry => entry.id === message.id ? { ...entry, draft: undefined } : entry) }))); }}>{en ? "Cancel" : "لغو"}</button></div><small>{en ? "Nothing has been saved yet. Confirm in the transaction form to save." : "هنوز هیچ چیزی ثبت نشده است؛ برای ثبت نهایی در فرم تراکنش تأیید کن."}</small></div>}
                       </div>
                    </> ) : <><div className="nva-message-content">{message.content}</div>{(messageAttachments[message.id] || []).length > 0 && <div className="nva-message-attachments">{(messageAttachments[message.id] || []).map(file => file.mime.startsWith("image/") ? <button type="button" className="nva-message-image-open" key={file.id} onClick={() => { setFullscreenImage(file.dataUrl); setFullscreenImageScale(1); }} aria-label={en ? "Open image" : "باز کردن تصویر"}><img src={file.dataUrl} alt={en ? "Sent image" : "تصویر ارسال‌شده"}/></button> : <span className="nva-message-pdf" key={file.id}><FileText size={16}/>{file.mime === "application/pdf" ? (file.name.replace(/\.pdf$/i,"").slice(0,18) || "PDF") : file.name.slice(0,18)}</span>)}</div>}</>}
                    {message.role === "assistant" && <div className="nva-message-actions" role="group" aria-label="عملیات پاسخ">
                       <button type="button" data-assistant-action="share" data-message-id={message.id} aria-label="اشتراک‌گذاری پاسخ" title="اشتراک‌گذاری"><Share2 size={18}/></button>
                       <button type="button" data-assistant-action="speak" data-message-id={message.id} className={speakingMessageId === message.id ? "is-selected" : ""} aria-label={speakingMessageId === message.id ? "توقف خواندن" : "پخش صوتی پاسخ"} aria-pressed={speakingMessageId === message.id} title="پخش صوتی">{speakingMessageId === message.id ? <Square size={18}/> : <Volume2 size={18}/>}</button>
                       <button type="button" data-assistant-action="dislike" data-message-id={message.id} className={messageFeedback[message.id] === "dislike" ? "is-selected" : ""} aria-label="نپسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "dislike"} title="نپسندیدن"><ThumbsDown size={18}/></button>
                       <button type="button" data-assistant-action="like" data-message-id={message.id} className={messageFeedback[message.id] === "like" ? "is-selected" : ""} aria-label="پسندیدن پاسخ" aria-pressed={messageFeedback[message.id] === "like"} title="پسندیدن"><ThumbsUp size={18}/></button>
                       <button type="button" data-assistant-action="copy" data-message-id={message.id} aria-label="کپی پاسخ" title="کپی">{lastCopied === message.id ? <Check size={18}/> : <Copy size={18}/>}</button>
                       
                     </div>}
                  </div>
                </article>
              ))}

              {streamingReply && <article className="nva-message from-assistant is-streaming"><div className="nva-message-body"><div className="nva-answer-card"><div className="nva-message-content">{renderAssistantMarkdown(streamingReply)}</div></div></div></article>}{typingVisible && !streamingReply && <div className="nva-typing-indicator" role="status" aria-label="در حال نوشتن"><span className="nva-typing-logo"><Sparkles size={17}/></span><span className="nva-typing-dots"><i/><i/><i/></span></div>}
              <div className="nva-scroll-anchor"/>
            </div>
          </section>
          {error && <div className="nva-error" role="status"><span>{error}</span>{(retryPrompt || retryAttachmentsRef.current.length > 0) && <button type="button" className="nva-error-retry" onClick={() => temporaryMode ? void sendTemporaryMessage(retryPrompt, true, retryAttachmentsRef.current) : void sendMessage(retryPrompt, true, undefined, retryAttachmentsRef.current)} disabled={sending}>{en ? "Retry" : "تلاش دوباره"}</button>}</div>}
         </>
      )}

      {speakingMessageId && <div className="nva-speech-player" role="region" aria-label={en ? "Audio playback" : "پخش صوتی"} dir="ltr">
        <button type="button" className="nva-speech-close" onClick={stopSpeaking} aria-label={en ? "Close audio" : "بستن پخش"}><X size={18}/></button>
        <div className="nva-speech-track"><span style={{ width: playbackDuration ? Math.min(100, playbackElapsed / playbackDuration * 100) + "%" : "0%" }}/></div>
        <time>{("0" + Math.floor(playbackElapsed / 60)).slice(-2)}:{("0" + Math.floor(playbackElapsed % 60)).slice(-2)}</time>
        <button type="button" className="nva-speech-toggle" onClick={() => speechPaused ? resumeSpeech() : pauseSpeech()} aria-label={speechPaused ? "Play" : "Pause"}>{speechPaused ? <Play size={17} fill="currentColor"/> : <Pause size={17} fill="currentColor"/>}</button>
      </div>}
      {voiceMode && <div className="nva-voice-fullscreen" role="dialog" aria-modal="true" aria-label={en ? "Voice conversation" : "گفتگوی صوتی"}>
        <header className="nva-voice-header">
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label={en ? "Voice settings" : "تنظیمات صدا"}><Settings size={21}/></button>
          <button type="button" onClick={() => setVoiceMenuOpen(value => !value)} aria-label={en ? "Voice menu" : "منوی صدا"}><MoreHorizontal size={22}/></button>
        </header>
        {voiceMenuOpen && <div className="nva-voice-menu"><button type="button" onClick={endVoiceMode}>{en ? "End conversation" : "پایان مکالمه"}</button><button type="button" onClick={() => { setVoiceMenuOpen(false); setSettingsOpen(true); }}>{en ? "Settings" : "تنظیمات"}</button></div>}
        <div className="nva-voice-orb-wrap"><div className="nva-voice-orb" style={{ transform: "scale(" + (1 + audioLevel * 0.24) + ")" }}/></div>
        <div className="nva-voice-caption"><time className="nva-voice-timer" dir="ltr">{("0" + Math.floor(voiceElapsed / 60)).slice(-2)}:{("0" + (voiceElapsed % 60)).slice(-2)}</time><h2>{sending ? (en ? "Thinking" : "در حال فکر کردن") : speakingMessageId ? (en ? "Speaking" : "در حال پاسخ") : isRecording ? (en ? "Listening" : "در حال شنیدن") : (en ? "Ready" : "آماده")}</h2><p>{draft || (en ? "Speak naturally. Homa will reply aloud." : "طبیعی صحبت کن؛ هما با صدا پاسخ می‌دهد.")}</p></div>
        <div className="nva-voice-controls">
          <button type="button" className="nva-voice-close" onClick={endVoiceMode} aria-label={en ? "End voice conversation" : "پایان مکالمه"}><X size={23}/></button>
          <button type="button" className={"nva-voice-mic" + (isRecording ? " active" : voiceMicMuted ? " muted" : "")} onClick={() => { if (isRecordingRef.current) stopDictation(); else void startDictation(); }} aria-label={isRecording ? (en ? "Mute microphone" : "بی‌صدا کردن میکروفون") : (en ? "Enable microphone" : "فعال‌کردن میکروفون")}><Mic size={21}/></button>
          <form className="nva-voice-text" onSubmit={event => { event.preventDefault(); const text = draft.trim(); if (text && !sending) { stopDictation(false); void sendMessage(text); setDraft(""); } }}><input value={draft} onChange={event => setDraft(event.target.value)} placeholder={en ? "Type a message" : "پیام بنویس"} aria-label={en ? "Type a message" : "پیام بنویس"}/><button type="submit" disabled={!draft.trim() || sending}><Send size={18}/></button></form>
        </div>
      </div>}
      {temporaryIntroOpen && <div className="nva-temporary-settings-backdrop" role="presentation"><section className="nva-temporary-settings nva-temporary-intro" role="dialog" aria-modal="true"><button type="button" onClick={() => { setTemporaryIntroOpen(false); toggleTemporaryChat(); }} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><MessageCircleDashed size={30}/></span><h2>{en ? "Temporary chat" : "چت موقت"}</h2><p>{en ? "This chat will not appear in history. Choose whether Homa may use memory, files and custom instructions to personalize replies." : "این چت در تاریخچه نمایش داده نمی‌شود. می‌توانید انتخاب کنید هما برای شخصی‌سازی پاسخ‌ها از حافظه، فایل‌ها و دستورالعمل‌های سفارشی استفاده کند یا نه."}</p><button type="button" className="nva-temporary-done" onClick={() => setTemporaryIntroOpen(false)}>{en ? "Continue" : "ادامه"}</button></section></div>}
      {proSheetOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setProSheetOpen(false); }}><section className="nva-temporary-settings nva-pro-sheet" role="dialog" aria-modal="true"><button type="button" onClick={() => setProSheetOpen(false)} aria-label="Close"><X size={18}/></button><span className="nva-temporary-intro-icon"><Sparkles size={30}/></span><h2>Homa AI Plus</h2><p>{en ? "Advanced financial insights and more detailed assistant responses." : "بینش‌های پیشرفته مالی و پاسخ‌های دقیق‌تر دستیار."}</p><button type="button" className="nva-temporary-done" onClick={() => { setProSheetOpen(false); window.alert(en ? "Pro notifications are not available yet." : "سامانه ثبت درخواست اطلاع‌رسانی هنوز فعال نشده است."); }}>{en ? "Notify me" : "اطلاع بده"}</button><small>{en ? "Payments are not available yet." : "پرداخت هنوز فعال نیست."}</small></section></div>}
      {temporarySettingsOpen && <div className="nva-temporary-settings-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setTemporarySettingsOpen(false); }}><section className="nva-temporary-settings" role="dialog" aria-modal="true" aria-label={en ? "Temporary chat settings" : "تنظیمات چت موقت"}><div className="nva-temporary-settings-handle"/><h2>{en ? "Temporary chat settings" : "تنظیمات چت موقت"}</h2><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={temporaryPersonalized} onChange={() => setTemporaryPersonalized(true)}/><span><b>{en ? "Personalized" : "شخصی‌سازی‌شده"}</b><small>{en ? "Homa can use your financial information, preferences and memory." : "هما می‌تواند از اطلاعات مالی شما، ترجیحات و حافظه استفاده کند."}</small></span></label><label className="nva-temporary-choice"><input type="radio" name="temporary-personalization" checked={!temporaryPersonalized} onChange={() => setTemporaryPersonalized(false)}/><span><b>{en ? "Without personalization" : "بدون شخصی‌سازی"}</b><small>{en ? "Homa ignores your memory and account information and gives general answers only." : "هما حافظه و اطلاعات حساب شما را نادیده می‌گیرد و فقط پاسخ عمومی می‌دهد."}</small></span></label><button type="button" className="nva-temporary-done" onClick={() => setTemporarySettingsOpen(false)}>{en ? "Done" : "انجام شد"}</button></section></div>}
      {quotaNotice && <div className="nva-temporary-settings-backdrop" role="presentation"><section className="nva-temporary-settings nva-quota-sheet" role="dialog" aria-modal="true" aria-label={en ? "Daily free limit reached" : "پایان سهمیه روزانه"}><button type="button" onClick={() => setQuotaNotice(null)} aria-label={en ? "Close" : "بستن"}><X size={18}/></button><h2>{en ? "Keep your books moving" : "حساب‌وکتابت را متوقف نکن"}</h2><p>{quotaNotice === "documents" ? (en ? "Your five daily photo and file uploads have been used. Your free allowance renews at midnight Tehran time." : "سهمیه پنج عکس و فایل امروزت تمام شده است. سهمیه رایگان ساعت ۰۰:۰۰ به وقت تهران تمدید می‌شود.") : (en ? "Your three daily deeper-thinking requests have been used. Your free allowance renews at midnight Tehran time." : "سهمیه سه درخواست تفکر عمیق امروزت تمام شده است. سهمیه رایگان ساعت ۰۰:۰۰ به وقت تهران تمدید می‌شود.")}</p><button type="button" className="nva-temporary-done" onClick={() => { setQuotaNotice(null); props.onUpgrade(); }}>{en ? "Upgrade to Plus" : "ارتقا به Plus"}</button><button type="button" className="nva-quota-later" onClick={() => setQuotaNotice(null)}>{en ? "I’ll continue tomorrow" : "فردا ادامه می‌دهم"}</button></section></div>}
      {fullscreenImage && <div className="nva-image-lightbox" role="dialog" aria-modal="true" aria-label={en ? "Image preview" : "نمایش تصویر"} onMouseDown={event => { if (event.target === event.currentTarget) setFullscreenImage(null); }}><button type="button" className="nva-image-lightbox-close" onClick={() => setFullscreenImage(null)} aria-label={en ? "Close image" : "بستن تصویر"}><X size={22}/></button><div className="nva-image-lightbox-tools"><button type="button" onClick={() => setFullscreenImageScale(value => Math.max(1, value - 0.25))} aria-label={en ? "Zoom out" : "کوچک‌نمایی"}>−</button><span>{Math.round(fullscreenImageScale * 100)}%</span><button type="button" onClick={() => setFullscreenImageScale(value => Math.min(4, value + 0.25))} aria-label={en ? "Zoom in" : "بزرگ‌نمایی"}>+</button></div><div className="nva-image-lightbox-stage"><img src={fullscreenImage} alt={en ? "Full-screen attachment" : "تصویر پیوست تمام‌صفحه"} style={{ transform: `scale(${fullscreenImageScale})` }} onDoubleClick={() => setFullscreenImageScale(value => value === 1 ? 2 : 1)}/></div></div>}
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
      {financialConsentLoadedAccountId === props.accountId && financialConsentStatus === "unanswered" && !temporaryMode && <div className="nva-consent-backdrop" role="presentation"><section className="nva-consent-sheet" role="dialog" aria-modal="true" aria-labelledby="nva-consent-title"><div className="nva-consent-handle"/><h2 id="nva-consent-title">{en ? "Your financial privacy" : "حریم خصوصی اطلاعات مالی"}</h2><p>{en ? "Allow Homa to send an anonymized summary of this account’s financial data to the AI for analysis? This is optional and off by default." : "اجازه می‌دهی هما برای تحلیل، خلاصه ناشناس اطلاعات مالی همین حساب را به سرویس هوش مصنوعی بفرستد؟ این انتخاب اختیاری است و هر زمان از تنظیمات قابل تغییر است."}</p><div className="nva-consent-actions"><button type="button" className="nva-consent-decline" disabled={financialConsentSaving} onClick={() => void updateFinancialDataConsent(false)}>{en ? "Not now" : "فعلاً نه"}</button><button type="button" className="nva-consent-accept" disabled={financialConsentSaving} onClick={() => void updateFinancialDataConsent(true)}>{en ? "Allow" : "اجازه می‌دهم"}</button></div></section></div>}
      {drawerOpen && <div className="nva-drawer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDrawerOpen(false); }}>
        <aside className="nva-drawer nva-drawer-v2" role="dialog" aria-modal="true" aria-label={en ? "Homa AI menu" : "منوی هما AI"}>
          <div className="nva-drawer-head"><strong>Homa AI</strong><div><button type="button" className="nva-round-action" onClick={() => { setDrawerOpen(false); setHistoryOpen(true); setHistorySearch(""); }} aria-label={en ? "Search conversations" : "جست‌وجو در گفتگوها"}><Search size={18}/></button><button type="button" className="nva-round-action" onClick={() => setDrawerOpen(false)} aria-label={en ? "Close menu" : "بستن منو"}><X size={19}/></button></div></div>
          <button type="button" className="nva-drawer-return" onClick={returnToApp}><Home size={16}/><span>{en ? "Back to app" : "بازگشت به برنامه"}</span></button>
          <div className="nva-drawer-links">
            <button type="button" onClick={() => { startNewChat(); setDrawerOpen(false); }}><MessageCircle size={18}/><span>{en ? "New chat" : "گفتگوی جدید"}</span></button>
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
              <div className="nva-settings-row nva-consent-setting"><div><b>{en ? "Share anonymized finance summary" : "ارسال خلاصه ناشناس مالی"}</b><small>{financialConsentStatus === "error" ? (en ? "Consent status could not be loaded. Sharing stays off until the server is reached." : "وضعیت رضایت از سرور دریافت نشد؛ ارسال اطلاعات مالی خاموش می‌ماند.") : (en ? "Allow Homa to use an anonymized summary for financial analysis. Off by default." : "اجازه استفاده از خلاصه ناشناس برای تحلیل مالی؛ به‌صورت پیش‌فرض خاموش است.")}</small></div>{financialConsentStatus === "error" ? <button type="button" onClick={() => setConsentReloadKey(value => value + 1)}>{en ? "Retry" : "تلاش دوباره"}</button> : <button type="button" role="switch" aria-checked={financialDataConsent} disabled={financialConsentLoadedAccountId !== props.accountId || financialConsentStatus === "loading" || financialConsentSaving} className={"nva-consent-switch" + (financialDataConsent ? " is-on" : "")} onClick={() => void updateFinancialDataConsent(!financialDataConsent)}><span/></button>}</div>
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
