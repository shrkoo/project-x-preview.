import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const parent = await readFile(new URL("./NovyraLuxuryApp.tsx", import.meta.url), "utf8");
const financeEngine = await readFile(new URL("../lib/personal-finance-engine.ts", import.meta.url), "utf8");

test("temporary chat always opens its intro and messages are kept in component state only", () => {
  assert.match(component, /setTemporaryIntroOpen\(true\)/);
  assert.match(component, /temporaryMessages/);
  assert.match(component, /setTemporaryMessages\(current => \[\.\.\.current/);
  assert.doesNotMatch(component, /localStorage\.setItem\([^\n]*temporaryMessages/);
});

test("temporary no-personalization mode omits account data, memory and custom instructions", () => {
  assert.match(component, /temporaryPersonalized && financialDataConsent/);
  assert.match(component, /temporaryPersonalized && assistantMemory\.trim\(\)/);
  assert.match(component, /بدون شخصی‌سازی/);
});

test("temporary chat has explicit personalization choices and a done action", () => {
  assert.match(component, /name="temporary-personalization"/);
  assert.match(component, /checked=\{temporaryPersonalized\}/);
  assert.match(component, /checked=\{!temporaryPersonalized\}/);
  assert.match(component, /setTemporarySettingsOpen\(false\)/);
});

test("microphone is inline and uses Persian continuous interim recognition", () => {
  assert.match(component, /recognition\.lang = "fa-IR"/);
  assert.match(component, /recognition\.interimResults = true/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /setDraft\(toLatinDigits\(\(finalTranscriptRef\.current\+interim\)/);
  assert.match(component, /className=\{isRecording \? "nva-mic is-recording" : "nva-mic"\}/);
  assert.match(component, /nva-inline-wave/);
  assert.match(component, /setVoiceSourcePending\(true\)/);
  assert.doesNotMatch(component, /nva-mic-overlay|nva-voice-fullscreen|nva-voice-chat/);
});

test("voice playback and full voice conversation controls are removed", () => {
  assert.doesNotMatch(component, /data-assistant-action="speak"/);
  assert.doesNotMatch(component, /پخش صوتی پاسخ|گفتگوی صوتی/);
  assert.doesNotMatch(component, /speech\.speak\(/);
});

test("receipt image and PDF OCR remain available", () => {
  assert.match(component, /tesseract\.recognize\(file, "fas\+eng"\)/);
  assert.match(component, /pdfjs\.getDocument/);
  assert.match(component, /extractReceiptText\(file, mime\)/);
  assert.match(component, /nva-receipt-table/);
  assert.match(component, /missingFields/);
  assert.match(component, /سطرهای خوانده‌شده/);
  assert.match(component, /nva-ocr-preview/);
});

test("suggestions are generated from recorded expenses and upcoming commitments", () => {
  assert.match(component, /uncategorizedItems/);
  assert.match(component, /upcomingCommitments/);
  assert.match(component, /topCategory/);
  assert.match(component, /dynamicSuggestions\.map/);
  assert.match(parent, /commitments=\{commitments\.map/);
});

test("deep thinking changes the model prompt and shows progress", () => {
  assert.match(component, /deepThinking \? prompt \+/);
  assert.match(component, /در حال بررسی اعداد/);
  assert.match(component, /در حال مقایسه درآمد و هزینه/);
  assert.match(component, /nva-deep-inline/);
  assert.equal((component.match(/تحلیل عمیق فعال است/g) || []).length, 2);
  assert.match(component, /پاسخ را کوتاه و مستقیم بده/);
  assert.equal((component.match(/assistantStyle: deepThinking \? "detailed" : "concise"/g) || []).length, 2);
});

test("assistant branding uses Homa and Pro terminology", () => {
  assert.doesNotMatch(component, /ChatGPT|Homa AI Plus|افزونه/);
  assert.match(component, /ارتقا به Pro/);
});

test("personal transaction drafts require user confirmation", () => {
  assert.match(component, /پیش‌نویس هزینه/);
  assert.match(component, /تأیید در فرم ثبت/);
  assert.match(component, /هنوز هیچ چیزی ثبت نشده است/);
});


test("personal finance supports checks and promissory notes with due dates and counterparties", () => {
  assert.match(financeEngine, /kind\?: "bill" \| "installment" \| "debt" \| "receivable" \| "subscription" \| "check" \| "promissory_note"/);
  assert.match(parent, /<option value="check">چک<\/option>/);
  assert.match(parent, /<option value="promissory_note">سفته<\/option>/);
  assert.match(parent, /instrumentNumber/);
  assert.match(parent, /counterparty/);
  assert.match(parent, /direction/);
});

test("receipt OCR surfaces engine confidence instead of presenting extraction as certain", () => {
  assert.match(component, /confidence\?: number/);
  assert.match(component, /ocrConfidence/);
  assert.match(component, /اطمینان خواندن متن/);
  assert.match(component, /item\.ocrConfidence < 65/);
});


test("empty assistant first screen uses the scoped reference layout and localized refreshable accounting prompts", () => {
  assert.match(component, /as-assistant-screen/);
  assert.match(component, /as-header/);
  assert.match(component, /as-suggestions/);
  assert.match(component, /as-composer/);
  assert.match(component, /chooseAssistantSuggestions/);
  assert.match(component, /window\.addEventListener\("focus", refresh\)/);
  assert.match(component, /getAssistantSuggestionText\(language, ?id\)/);
  assert.doesNotMatch(component, /<p className="nva-home-welcome">/);
  assert.doesNotMatch(component, /Phone|phone|nva-phone/);
  assert.match(component, /dir=\{props\.direction\} lang=\{language\}/);
});

