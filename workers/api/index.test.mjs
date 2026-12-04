import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const worker = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const previewConfig = readFileSync(new URL("./wrangler.preview.toml", import.meta.url), "utf8");
const assistant = readFileSync(new URL("../../app/components/NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const consentMigration = readFileSync(new URL("./migrations-preview/0010_ai_finance_consents.sql", import.meta.url), "utf8");
const featureQuotaMigration = readFileSync(new URL("./migrations-preview/0011_ai_feature_usage.sql", import.meta.url), "utf8");
const assistantSchemaMigration = readFileSync(new URL("./migrations-preview/0012_ai_assistant_history_and_usage.sql", import.meta.url), "utf8");
const chatStart = worker.indexOf('if(path==="/ai/chat" && request.method==="POST")');
const nextRoute = worker.indexOf("\n   if(path===", chatStart + 1);
const chatEnd = nextRoute > chatStart ? nextRoute : worker.length;
const chat = worker.slice(chatStart, chatEnd);

test("preview Worker exposes workspace, finance collection and transaction APIs", () => {
  assert.ok(chatStart >= 0 && chatEnd > chatStart);
  assert.ok(worker.includes('path==="/workspaces"'));
  assert.ok(worker.includes('path==="/finance/transactions"'));
  assert.match(worker, /financeCollectionDeleteMatch/);
  assert.match(worker, /accounts\|categories\|recurring/);
});

test("Grok can prepare personal income and expense drafts without saving them", () => {
  assert.match(chat, /name:"prepare_transaction_draft"/);
  assert.doesNotMatch(chat, /account:\{type:\["string","null"\]/);
  assert.doesNotMatch(chat, /note:\{type:\["string","null"\]/);
  assert.match(chat, /enum:personalFinanceMode\?\["income","expense"\]:\["expense"\]/);
  assert.match(chat, /draft:\{kind,title,amount,date,category/);
  assert.match(chat, /Nothing was saved/);
  assert.match(chat, /personalInsights/);
  assert.match(chat, /budgetStatus/);
  assert.match(chat, /savingsGoal/);
});

test("client waits for cloud AI and reads the returned usage count", () => {
  assert.match(assistant, /abort\(\), deepThinking \? 180000 : 60000/);
  assert.match(chat, /usageCount:Number\(usage\.request_count/);
});

test("personal ledger API requires every income and expense to reference a real account and preserves its source", () => {
  assert.match(worker, /else if\(!accountId\|\|!accountCurrencyById\.has\(accountId\)\) return null/);
  assert.match(worker, /!\["manual","sms","voice","photo"\]\.includes\(source\)/);
  assert.match(worker, /fromAccountId===toAccountId/);
  assert.match(worker, /accountCurrencyById\.get\(fromAccountId\)!==accountCurrencyById\.get\(toAccountId\)/);
});

test("Groq streams text, deep reasoning and vision and preserves real cancellation", () => {
  assert.match(chat, /homa-ai-groq-request-start/);
  assert.match(chat, /const groqReasoningEffort=.*deepThinking\?"high"/);
  assert.match(chat, /reasoning_effort:groqReasoningEffort/);
  assert.match(chat, /stream:true/);
  assert.match(chat, /request\.signal/);
  assert.match(chat, /homa-ai-client-canceled/);
  assert.match(chat, /qwen\/qwen3\.8-27b/);
  assert.doesNotMatch(chat, /@cf\/google\/gemma/);
  assert.match(previewConfig, /enable_request_signal/);
  assert.match(previewConfig, /request_signal_passthrough/);
  assert.match(previewConfig, /WEBAUTHN_PREVIEW_ORIGIN/);
});

test("Groq routes text, images and deep reasoning through the documented model families", () => {
  assert.match(chat, /const groqModel=imageCount>0\?"qwen\/qwen3\.8-27b":deepThinking\?"openai\/gpt-oss-120b":"openai\/gpt-oss-20b"/);
  assert.match(chat, /stream:true/);
  assert.match(chat, /text\/event-stream/);
  assert.match(chat, /X-Homa-Usage-Count/);
  assert.match(chat, /X-Homa-Document-Usage-Count/);
  assert.match(chat, /X-Homa-Deep-Usage-Count/);
  assert.match(chat, /imageAttachmentCount>3/);
  assert.match(chat, /calculate_invoice_totals/);
  assert.match(chat, /invoiceHasCalculableData/);
  assert.match(chat, /discount|تخفیف/);
  assert.match(chat, /كمية|سعر الوحدة|المجموع الفرعي|خصم|ضريبة|الإجمالي/);
  assert.match(chat, /calculatedTotal=subtotal!==null&&discount!==null&&tax!==null/);
  assert.match(chat, /Server-side calculation completed/);
  assert.match(chat, /No currency conversion was applied/);
  assert.match(chat, /reasoningOutputOptions=groqModel\.startsWith\("openai\/gpt-oss"\)\?\{include_reasoning:false\}/);
  assert.match(chat, /extract the merchant or description, total amount, date, currency/);
  assert.match(chat, /transactionSource/);
  assert.match(chat, /env\.AI&&typeof env\.AI\.toMarkdown==="function"/);
});

test("finance consent is account-scoped and required before personal context reaches AI", () => {
  assert.ok(worker.includes('path==="/ai/privacy-consent" && request.method==="GET"'));
  assert.ok(worker.includes('path==="/ai/privacy-consent" && request.method==="PUT"'));
  assert.ok(worker.includes("ON CONFLICT(user_id) DO UPDATE SET allowed=excluded.allowed"));
  assert.ok(chat.includes("hasFinancialConsent(db,user.id)"));
  assert.ok(chat.includes("if(!financeConsentAllowed && rawAttachments.length)"));
  assert.ok(chat.includes('if(!financeConsentAllowed) { financialContext=""; if(!temporaryChat) incoming=incoming.slice(-1); }'));
  assert.ok(consentMigration.includes("REFERENCES users(id) ON DELETE CASCADE"));
});

test("assistant feature quotas are atomic, reserved after validation and refunded on failed or canceled work", () => {
  assert.match(featureQuotaMigration, /CREATE TABLE IF NOT EXISTS ai_feature_usage/);
  assert.match(worker, /ai_feature_usage\.usage_count\+excluded\.usage_count<=5/);
  assert.match(worker, /ai_feature_usage\.usage_count<3/);
  assert.match(worker, /DAILY_DOCUMENT_LIMIT/);
  assert.match(worker, /DAILY_DEEP_THINKING_LIMIT/);
  assert.match(worker, /ai_feature_usage: \["user_id","usage_day","feature","usage_count","updated_at"\]/);
  const attachmentValidation = chat.indexOf("const attachmentProcessingStartedAt=");
  const documentReservation = chat.indexOf('bind(user.id,day,"documents",rawAttachments.length).first()');
  const deepReservation = chat.indexOf('bind(user.id,day,"deep-thinking").first()');
  assert.ok(attachmentValidation >= 0 && documentReservation > attachmentValidation, "document quota is reserved only after attachment validation and preparation");
  assert.ok(deepReservation > attachmentValidation, "deep-thinking quota is reserved after attachment validation");
  assert.ok(chat.lastIndexOf("try {", documentReservation) > attachmentValidation, "reservation and usage writes are inside the quota-refund error boundary");
  assert.match(chat, /UPDATE ai_feature_usage SET usage_count=MAX\(0,usage_count-\?\)/);
  assert.match(chat, /releaseReservedQuota\(\)\.catch/);
  assert.match(chat, /new ReadableStream\([\s\S]*?async cancel\(reason\)/);
  assert.match(chat, /homa-ai-stream-quota-refund-failed/);
});


test("document language detection handles Persian, Arabic, Kurdish, Turkish, Russian and major scripts", () => {
  const helper = worker.match(/function detectAssistantDocumentLanguage\(value\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(helper, "document language detector exists");
  const detect = runInNewContext(helper + "; detectAssistantDocumentLanguage");
  assert.equal(detect("فاکتور هزینه و مبلغ کل"), "fa");
  assert.equal(detect("فاتورة المبلغ الإجمالي"), "ar");
  assert.equal(detect("ڕەوانەکردنی پارە"), "ckb");
  assert.equal(detect("Fatura ödeme ücreti"), "tr");
  assert.equal(detect("Счёт и сумма"), "ru");
  assert.equal(detect("Invoice total amount"), "en");
  assert.equal(detect("中文发票金额"), "zh");
  assert.equal(detect("請求書の合計"), "ja");
  assert.equal(detect("청구서 합계"), "ko");
  assert.equal(detect("बिल की कुल राशि"), "hi");
});

test("assistant response language is inferred from the latest user turn, not older mixed-language history", () => {
  assert.match(chat, /if\(!responseLanguage&&latestUserText\.trim\(\)\)\s*responseLanguage=detectAssistantDocumentLanguage\(latestUserText\)/);
  assert.match(chat, /do not inherit the language from earlier conversation turns/);
  const helper = worker.match(/function detectAssistantDocumentLanguage\(value\) \{[\s\S]*?\n\}/)?.[0];
  const detect = runInNewContext(helper + "; detectAssistantDocumentLanguage");
  assert.equal(detect("Answer in English in one complete sentence: what is 2 plus 2?"), "en");
  assert.equal(detect("به فارسی و در یک جمله کامل پاسخ بده: دو به‌علاوه دو چند می‌شود؟"), "fa");
});

test("document-only messages detect document language and classify only financial document types", () => {
  assert.match(worker, /detectAssistantDocumentLanguage/);
  assert.match(worker, /classifyAssistantDocument/);
  assert.match(chat, /body\?\.attachmentOnly===true && documentLanguage/);
  assert.match(chat, /attachmentKind,documentLanguage/);
  assert.match(chat, /The user sent only a document/);
  assert.match(worker, /whisper-large-v3-turbo/);
});

test("Groq speech output selects Arabic or English Orpheus and rejects unsupported languages", () => {
  const tts = worker.slice(worker.indexOf('if(path==="/ai/tts"'), worker.indexOf('if(path==="/ai/chat"'));
  assert.match(tts, /canopylabs\/orpheus-arabic-saudi/);
  assert.match(tts, /canopylabs\/orpheus-v1-english/);
  assert.match(tts, /language!=="en"&&language!=="ar"/);
  assert.match(tts, /length>200/);
  assert.ok(tts.includes("https://api.groq.com/openai/v1/audio/speech"));
  assert.equal(tts.includes("api.x.ai"), false);
  assert.equal(tts.includes("env.AI.run"), false);
  assert.equal(tts.includes("XAI_API_KEY"), false);
  assert.match(tts, /GROQ_TTS_TERMS_REQUIRED/);
  assert.match(tts, /requires terms acceptance/);
  assert.match(tts, /setupUrl/);
  assert.match(tts, /gsk_\[A-Za-z0-9_-\]\+/);
});

test("speech transcription auto-detects language and never references chat-only image state", () => {
  const stt = worker.slice(worker.indexOf('if(path==="/ai/stt"'), worker.indexOf('if(path==="/ai/tts"'));
  assert.match(stt, /whisper-large-v3-turbo/);
  assert.match(stt, /response_format","verbose_json"/);
  assert.match(stt, /detectedLanguage=String\(result\?\.language\|\|""\)\.trim\(\)\|\|detectAssistantDocumentLanguage\(textValue\)/);
  assert.match(stt, /provider:"groq"/);
  assert.match(stt, /api\.groq\.com\/openai\/v1\/audio\/transcriptions/);
  assert.doesNotMatch(stt, /workers-ai|api\.x\.ai|grok-voice-transcribe/);
  assert.doesNotMatch(stt, /imageCount/);
});

test("Groq is the only assistant provider and the Gemma fallback is absent", () => {
  assert.match(chat, /const groqKey=env\.GROQ_API_KEY/);
  assert.match(chat, /if\(groqKey\)/);
  assert.doesNotMatch(chat, /useXai|xaiKey|api\.x\.ai|@cf\/google\/gemma/i);
  assert.match(chat, /qwen\/qwen3\.8-27b/);
});

test("deep thinking uses Groq's higher-effort reasoning model", () => {
  assert.match(chat, /const deepThinking=body\?\.deepThinking===true/);
  assert.match(chat, /openai\/gpt-oss-120b/);
  assert.match(chat, /deepThinking\?"high":"low"/);
  assert.match(chat, /model:imageCount>0\?"qwen\/qwen3\.8-27b":deepThinking\?"openai\/gpt-oss-120b":"openai\/gpt-oss-20b"/);
  assert.match(chat, /reasoningEffort:imageCount>0/);
});


test("Preview schema includes daily AI usage and private assistant history tables", () => {
  assert.match(assistantSchemaMigration, /CREATE TABLE IF NOT EXISTS ai_daily_usage/);
  assert.match(assistantSchemaMigration, /CREATE TABLE IF NOT EXISTS ai_conversations/);
  assert.match(assistantSchemaMigration, /CREATE TABLE IF NOT EXISTS ai_projects/);
  assert.match(worker, /"ai_daily_usage","ai_conversations","ai_projects"/);
});

test("account finance context is included only for relevant questions", () => {
  assert.match(chat, /const financeIntent=\/.*chart.*نمودار/);
  assert.match(chat, /if\(!financeIntent\) financialContext=""/);
  assert.match(assistant, /isFinanceRelatedPrompt\(content\)/);
  assert.match(assistant, /isFinanceRelatedPrompt\(prompt\)/);
});

test("unpersonalized temporary chat is isolated from saved memory and account finance context", () => {
  assert.match(chat, /temporaryChat=body\?\.temporary===true/);
  assert.match(chat, /temporaryPersonalized=temporaryChat&&body\?\.temporaryPersonalized===true/);
  assert.match(chat, /if\(temporaryChat&&!temporaryPersonalized\) financialContext=""/);
  assert.match(chat, /assistantMemory=temporaryPersonalized\?String\(body\?\.assistantMemory/);
  assert.match(assistant, /temporaryPersonalized,/);
  assert.match(assistant, /responseLanguage,/);
  assert.match(assistant, /assistantPersona, assistantMemory/);
  assert.match(assistant, /onClick=\{toggleTemporaryChat\}/);
  assert.doesNotMatch(assistant, /className="nva-response-meta"/);
  assert.match(assistant, /هما \| هوشمندی در تصمیم مالی/);
  const temporaryStart = assistant.indexOf("async function sendTemporaryMessage");
  const normalSendStart = assistant.indexOf("async function sendMessage", temporaryStart);
  const temporarySend = assistant.slice(temporaryStart, normalSendStart);
  assert.doesNotMatch(temporarySend, /setConversations\(/);
});

test("assistant normalizes supported response-language hints for generated actions", () => {
  assert.match(chat, /responseLanguageRaw=String\(body\?\.responseLanguage/);
  assert.match(chat, /For predefined Homa UI actions, use interface language/);
  assert.match(chat, /for natural-language user messages, match the message language/);
});

test("without consent, server drops account history and blocks every financial attachment", () => {
  assert.match(chat, /if\(!financeConsentAllowed && rawAttachments\.length\)/);
  assert.match(chat, /if\(!financeConsentAllowed\) \{ financialContext=""; if\(!temporaryChat\) incoming=incoming\.slice\(-1\); \}/);
  assert.match(chat, /incomingAttachments\.length>5/);
});

test("personal ledger accepts explicit account tombstones across stale-snapshot retries", () => {
  assert.match(worker, /Array\.isArray\(body\.deletedAccountIds\)/);
  assert.match(worker, /for\(const value of Array\.isArray\(body\.deletedAccountIds\)\?body\.deletedAccountIds:\[\]\)/);
  assert.match(worker, /deletedAccountIds\.add\(id\)/);
  assert.match(worker, /deletedAccountIds:Array\.from\(deletedAccountIds\)/);
});

test("AI feature usage day is calculated in Asia/Tehran, including midnight rollover", () => {
  const helper = worker.match(/function tehranUsageDay\(now = new Date\(\)\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(helper, "Tehran usage-day helper exists");
  const getDay = runInNewContext(helper + "; tehranUsageDay", { Intl, Date });
  assert.equal(getDay(new Date("2026-12-04T20:29:00.000Z")), "2026-12-04");
  assert.equal(getDay(new Date("2026-12-04T20:31:00.000Z")), "2026-12-05");
  assert.equal((worker.match(/tehranUsageDay\(\)/g) || []).length, 3);
});

test("PDF uploads are capped at five pages and fail closed when page count cannot be verified", () => {
  const helper = worker.match(/function detectPdfPageCount\(bytes\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(helper, "PDF page counter exists");
  const countPages = runInNewContext(helper + "; detectPdfPageCount", { TextDecoder });
  const pdf = value => new TextEncoder().encode("%PDF-1.7\n1 0 obj << /Type /Pages /Count " + value + " >> endobj\n");
  assert.equal(countPages(pdf(5)), 5);
  assert.equal(countPages(pdf(6)), 6);
  assert.equal(countPages(new TextEncoder().encode("%PDF-1.7\nno page tree")), null);
  assert.match(worker, /نسخه رایگان فقط PDF تا پنج صفحه را می‌پذیرد/);
  const pdfRoute = chat.slice(chat.indexOf('if(mime==="application/pdf")'), chat.indexOf('if(mime==="text/plain")'));
  assert.ok(pdfRoute.indexOf("detectPdfPageCount(pdfBytes)") < pdfRoute.indexOf("env.AI.toMarkdown"), "reject oversized PDFs before document conversion");
});

test("server text-to-speech uses only Groq Orpheus and never routes through XAI or Workers AI", () => {
  const start = worker.indexOf('if(path==="/ai/tts" && request.method==="POST")');
  const end = worker.indexOf('if(path==="/ai/chat" && request.method==="POST")', start);
  const route = worker.slice(start, end);
  assert.match(route, /api\.groq\.com\/openai\/v1\/audio\/speech/);
  assert.match(route, /canopylabs\/orpheus-v1-english/);
  assert.match(route, /canopylabs\/orpheus-arabic-saudi/);
  assert.doesNotMatch(route, /xai\.com|env\.AI\.run|xai\/grok-tts|XAI_API_KEY/);
  assert.match(route, /tehranUsageDay\(\)/);
});
