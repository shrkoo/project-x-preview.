import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");
const worker = await readFile(new URL("../../workers/api/index.js", import.meta.url), "utf8");

test("assistant follows the selected language and direction while preserving the requested dark palette", () => {
  assert.match(component, /const en = props\.language !== "fa"/);
  assert.match(component, /dir=\{props\.direction\} lang=\{props\.language\}/);
  assert.match(component, /background:#0B0F17!important/);
  assert.match(component, /#3B8FDD/);
  assert.match(component, /:active/);
  assert.match(component, /min-height:44px/);
  assert.doesNotMatch(component, /#1E40AF|#4DA3FF|#2F2F2F/);
  assert.match(component, /font-size:17px!important;line-height:2!important/);
});

test("empty assistant header uses a grey 160 by 44 Pro pill between the two round controls", () => {
  assert.match(component, /className="nva-menu-trigger nva-round-top-action"/);
  assert.match(component, /className="nva-pro-upgrade-chip" onClick=\{props\.onUpgrade\}><svg/);
  assert.match(component, /<span>دریافت Pro<\/span>/);
  assert.match(component, /visibleMessages\.length > 0 && <button type="button" className="nva-new-chat-trigger/);
  assert.match(component, /className="nva-temporary-trigger nva-round-top-action"/);
  assert.match(component, /width:160px!important;min-width:160px!important/);
  assert.match(component, /height:44px!important;min-height:44px!important/);
});

test("failed, empty or slow API responses fall back to local accounting calculations", () => {
  assert.match(component, /buildOfflineAccountingReply/);
  assert.match(component, /requestController\.abort\(\), 30000/);
  assert.match(component, /typeAssistantText/);
  assert.doesNotMatch(component, /setError\(copy\.unavailable\)|setError\(copy\.timeout\)/);
});

test("sending immediately shows a typing indicator and progressively reveals the answer", () => {
  assert.match(component, /setTypingVisible\(true\)/);
  assert.match(component, /nva-typing-indicator/);
  assert.match(component, /nva-typing-dots/);
  assert.match(component, /await typeAssistantText\(/);
  assert.match(component, /setSending\(true\)/);
});

test("copy supports Clipboard API and textarea fallback with delegated handling", () => {
  assert.match(component, /navigator\.clipboard\?\.writeText/);
  assert.match(component, /document\.execCommand\("copy"\)/);
  assert.match(component, /document\.addEventListener\("click", handleAction\)/);
  assert.match(component, /Check size=\{18\}/);
  assert.match(component, /2000\)/);
  assert.match(component, /کپی شد/);
});

test("feedback is exclusive and persisted per account; sharing falls back to copying", () => {
  assert.match(component, /homai-assistant-feedback-v1:/);
  assert.match(component, /localStorage\.setItem\(feedbackStorageKey/);
  assert.match(component, /data-assistant-action="like"/);
  assert.match(component, /data-assistant-action="dislike"/);
  assert.match(component, /navigator\.share\(/);
  assert.match(component, /copyText\(message\.content\)/);
});

test("Android speech selects a voice for the active language and queues chunks under 180 characters", () => {
  assert.match(component, /speech\.cancel\(\)/);
  assert.match(component, /getVoices\(\)/);
  assert.match(component, /voiceschanged/);
  assert.match(component, /getAssistantSpeechLocale/);
  assert.match(component, /item\.lang\?\.toLowerCase\(\) === speechLocale\.toLowerCase\(\)/);
  assert.match(component, /utterance\.lang = speechLocale/);
  assert.match(component, /utterance\.rate = 1/);
  assert.match(component, /utterance\.pitch = 1/);
  assert.match(component, /remaining\.length >= 180/);
  assert.match(component, /speech\.speak\(utterance\)/);
  assert.match(component, /playServerSpeech\(text, messageId\)/);
  assert.match(component, /financeRequest<\{ audio\?: string; contentType\?: string \}>\("\/ai\/tts"/);
  assert.match(component, /speakChunk\(index \+ 1, usePreferredVoice\)/);
  assert.doesNotMatch(component, /chunks\.forEach/);
  assert.doesNotMatch(component, /data-assistant-action="speak"/);
});

test("Android microphone uses the selected language and completes voice turns after silence", () => {
  assert.match(component, /SpeechRecognition/);
  assert.match(component, /webkitSpeechRecognition/);
  assert.match(component, /recognition\.lang = speechLocale/);
  assert.doesNotMatch(component, /voiceSilenceTimerRef\.current = window\.setTimeout/);
  assert.doesNotMatch(component, /if \(spoken\) void sendMessage\(spoken\)/);
  assert.match(component, /recognition\.interimResults = true/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.onresult/);
  assert.match(component, /recognition\.onend/);
  assert.match(component, /recognition\.start\(\)/);
  assert.match(component, /recognition\?\.stop\(\)/);
  assert.match(component, /isRecordingRef\.current/);
  assert.match(component, /در حال شنیدن/);
  assert.match(component, /nva-inline-wave/);
  assert.match(component, /audioLevel/);
  assert.match(component, /navigator\.mediaDevices/);
  assert.match(component, /MediaRecorder\.isTypeSupported/);
  assert.match(component, /financeRequest<\{ text\?: string \}>\("\/ai\/stt"/);
  assert.match(component, /تشخیص گفتار/);
});

test("voice capture falls back to multilingual server transcription and cloud speech", () => {
  assert.match(component, /async function startMediaRecorderDictation/);
  assert.match(component, /recognition\.lang = speechLocale/);
  assert.match(component, /voices\.find\(item => item\.default\)/);
  assert.match(component, /\|\| voices\[0\]/);
  assert.match(component, /utterance\.lang = speechLocale/);
  assert.match(worker, /const languageCandidate=String\(body\?\.language\|\|""\)/);
  assert.match(worker, /@cf\/openai\/whisper-large-v3-turbo/);
  assert.match(worker, /xai\/grok-tts/);
  assert.match(worker, /reply in the language of the latest user message/i);
});

test("chat text strips emoji and never plays assistant replies automatically", () => {
  assert.match(component, /stripAssistantEmoji/);
  assert.doesNotMatch(component, /…/);
  assert.doesNotMatch(component, /speakText\(reply, assistantMessage\.id\)/);
});

test("all user and assistant message digits are normalized to Latin", () => {
  assert.match(component, /toLatinDigits\(raw\.trim\(\)\)/);
  assert.match(component, /stripAssistantEmoji\(toLatinDigits\(/);
});

test("assistant mobile layout keeps the composer inside narrow viewports", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const markup = "<style>" + styles + "</style>" +
      '<main class="nv-finance nv-assistant-active" dir="rtl"><section class="nva-page nva-fullscreen">' +
      '<section class="nva-home-prompts"><button>ثبت سند و هزینه</button><button>تحلیل فاکتور</button><button>محاسبه سود</button></section>' +
      '<form class="nva-composer nva-composer-fixed nva-composer-section"><button>+</button><textarea></textarea><button>ارسال</button></form></section></main>';
    await page.setContent(markup);
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.documentElement.style.setProperty("--nva-keyboard-inset", "280px"));
      const metrics = await page.evaluate(() => {
        const composer = document.querySelector(".nva-composer-section").getBoundingClientRect();
        const prompts = [...document.querySelectorAll(".nva-home-prompts button")].map(el => el.getBoundingClientRect());
        return { pageWidth: document.documentElement.scrollWidth, left: composer.left, right: composer.right, prompts };
      });
      assert.ok(metrics.pageWidth <= width, "no horizontal overflow at " + width);
      assert.ok(metrics.left >= 0 && metrics.right <= width, "composer inside viewport at " + width);
      for (const prompt of metrics.prompts) assert.ok(prompt.left >= 0 && prompt.right <= width, "prompt inside viewport at " + width);
    }
  } finally { await browser.close(); }
});


test("fixed number-writing instructions are absent from prompts", () => {
  assert.doesNotMatch(component, /Write every number|Latin digits 0-9/);
});

test("toast is centered, dark and disappears after exactly two seconds", () => {
  assert.match(component, /setTimeout\(\(\) => setError\(""\), 2000\)/);
  assert.match(component, /top:50%!important/);
  assert.match(component, /translate\(-50%,-50%\)/);
});

test("copy success uses a temporary tick and toast", () => {
  assert.match(component, /setLastCopied\(message\.id\); setError\("کپی شد"\)/);
  assert.match(component, /setTimeout\(\(\) => setLastCopied/);
});

test("assistant drafts support personal income and expense while remaining review-only", () => {
  assert.match(component, /function normalizeTransactionDraft/);
  assert.match(component, /\["income", "expense"\]\.includes\(value\.kind\)/);
  assert.match(component, /message\.draft\.kind === "income"/);
  assert.match(component, /Nothing has been saved yet/);
});

test("assistant has no answer playback or telephone conversation controls", () => {
  assert.doesNotMatch(component, /data-assistant-action="speak"/);
  assert.doesNotMatch(component, /setVoiceMode\(true\)/);
  assert.doesNotMatch(component, /className="nva-voice-fullscreen"/);
  assert.match(component, /className="nva-mic"/);
});

test("dictation is available only through the composer microphone", () => {
  assert.match(component, /onClick=\{\(\) => void startDictation\(\)\}/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.interimResults = true/);
  assert.doesNotMatch(component, /className="nva-voice-fullscreen"/);
});

test("personal financial data stays local until explicit consent and is anonymized before AI use", () => {
  assert.match(component, /const hasPersonalizationConsent = temporaryMode \? temporaryPersonalized : financialDataConsent/);
  assert.match(component, /buildAnonymousModelContext/);
  assert.match(component, /financialDataConsent/);
  assert.match(component, /nva-finance-consent/);
  assert.match(component, /Allow anonymized personal-finance summaries/);
  assert.match(component, /inputSource/);
});

test("dictation stays active across pauses and stops only on explicit microphone action", () => {
  assert.match(component, /event\.results\[index\]\.isFinal/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.onend/);
  assert.doesNotMatch(component, /voiceSilenceTimerRef\.current = window\.setTimeout/);
  assert.doesNotMatch(component, /if \(spoken\) void sendMessage\(spoken\)/);
});


test("temporary chat intro and messages are memory-only and never write a conversation record", () => {
  assert.match(component, /setTemporaryMode\(true\); setTemporarySettingsOpen\(true\); setTemporaryIntroOpen\(false\)/);
  assert.match(component, /setTemporaryMessages\(current => \[\.\.\.current, assistantMessage\]\.slice/);
  assert.doesNotMatch(component, /homai-temporary-intro-seen/);
  assert.match(component, /\.\.\.\(temporaryPersonalized \? \{ financialContext: getFinancialContext\(true\) \} : \{\}\)/);
});

test("without personalization the temporary request omits financial context and offline account data", () => {
  assert.match(component, /\.\.\.\(temporaryPersonalized \? \{ financialContext: getFinancialContext\(true\) \} : \{\}\)/);
  assert.match(component, /temporaryPersonalized \? \{ items: props\.items, accounts: props\.accounts, currency: props\.currency/);
});

test("home suggestions react to uncategorized expenses, upcoming instruments, category increases and receipts", () => {
  assert.match(component, /const dynamicSuggestions = useMemo<Action\[\]>/);
  assert.match(component, /uncategorized\.length/);
  assert.match(component, /upcoming\.length/);
  assert.match(component, /if \(rising\)/);
  assert.match(component, /تحلیل فاکتور \(عکس بگیر\)/);
  assert.match(component, /dynamicSuggestions\.map/);
});

test("deeper thinking changes model detail and reports a second deterministic ledger check", () => {
  assert.match(component, /assistantStyle: deepThinking \? "detailed" : assistantStyle/);
  assert.match(component, /function deepVerificationNote\(\)/);
  assert.match(component, /بازبینی دوم/);
  assert.match(component, /مراحل بررسی/);
});

test("receipt attachments disclose that server extraction does not provide an OCR confidence score", () => {
  assert.match(component, /درصد اطمینان OCR از سرویس دریافت نمی‌شود/);
  assert.match(component, /financeRequest<\{ reply\?: string; usageCount\?: number \}>\("\/ai\/chat"/);
});

test("account balance action calculates ledger balances and keeps currencies separate", () => {
  assert.match(component, /function isAccountBalanceRequest/);
  assert.match(component, /analyzePersonalFinance\(/);
  assert.match(component, /kind: "transfer"/);
  assert.match(component, /جمع بر اساس ارز/);
  assert.match(component, /بررسی موجودی حساب‌ها/);
  assert.match(component, /Check account balances/);
  assert.match(component, /financialDataConsent \|\| isAccountBalanceRequest\(userPrompt\)/);
  assert.match(component, /در گفتگوی موقت با شخصی‌سازی خاموش، دسترسی به موجودی حساب‌ها غیرفعال است/);
});

test("invoice photo action uses the existing server vision pipeline and never auto-saves", () => {
  assert.match(component, /تحلیل فاکتور با عکس/);
  assert.match(component, /photoInputRef\.current\?\.click\(\)/);
  assert.match(component, /فاکتور یا رسید پیوست‌شده را تحلیل کن/);
  assert.match(component, /هیچ تراکنشی ایجاد یا ثبت نکن/);
  assert.match(worker, /env\.AI&&typeof env\.AI\.toMarkdown==="function"/);
  assert.match(worker, /image_url:\{url:item\.dataUrl\}/);
});

test("dictation displays a live waveform while recognition is active", () => {
  assert.match(component, /nva-inline-wave/);
  assert.match(component, /audioLevel/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.interimResults = true/);
});


test("temporary personalization choice is isolated from finance summaries and custom instructions", () => {
  assert.match(component, /if \(temporaryMode && !temporaryPersonalized\) return \[\]/);
  assert.match(component, /temporaryPersonalized && assistantMemory\.trim\(\)/);
  assert.match(component, /const hasPersonalizationConsent = temporaryMode \? temporaryPersonalized : financialDataConsent/);
  assert.match(component, /getFinancialContext\(true\)/);
});

test("spoken purchase amounts become review-only transaction drafts", () => {
  assert.match(component, /function buildSpokenTransactionDraft\(prompt: string\)/);
  assert.match(component, /safeDraft = spokenDraft/);
  assert.match(component, /پیش‌نویس تراکنش آماده بررسی است/);
  assert.match(component, /هیچ چیزی بدون تأیید تو ثبت نمی‌شود/);
});

test("receipt replies render extracted pipe tables as accessible HTML tables", () => {
  assert.match(component, /function renderAssistantContent\(value: string\)/);
  assert.match(component, /nva-assistant-result-table/);
  assert.match(component, /<table className="nva-assistant-result-table">/);
});

test("temporary messages use the isolated temporary handler and never enter persistent conversation state", () => {
  assert.match(component, /if \(temporaryMode\) \{ if \(content \|\| sendAttachments\.length\) await sendTemporaryMessage\(content, retry, sendAttachments\); return; \}/);
  assert.match(component, /async function sendTemporaryMessage\(/);
  assert.doesNotMatch(component, /homai-temporary-intro-seen/);
});

test("initial assistant view is an ordinary empty conversation, not home cards or temporary chat", () => {
  assert.doesNotMatch(component, /\{!activeId && !temporaryMode \? \(/);
  assert.match(component, /copy\.noMessages/);
  assert.match(component, /setTemporaryMode\(true\); setTemporarySettingsOpen\(true\)/);
  assert.doesNotMatch(component, /className="nva-temporary-banner"/);
});
test("composer has only add, text, microphone and conditional send controls", () => {
  assert.match(component, /className="nva-attach"/);
  assert.match(component, /placeholder=\{en \? "Ask Homa" : "از هما بپرس"\}/);
  assert.match(component, /className=\{isRecording \? "nva-mic is-recording" : "nva-mic"\}/);
  assert.match(component, /draft\.trim\(\) && <button type="submit" className="nva-send"/);
  assert.doesNotMatch(component, /className="nva-voice-chat"/);
});
test("assistant answers show exactly copy, like, dislike and share actions in the requested order", () => {
  const block = component.slice(component.indexOf('className="nva-message-actions"'), component.indexOf('</div>', component.indexOf('className="nva-message-actions"')));
  assert.ok(block.indexOf('data-assistant-action="copy"') < block.indexOf('data-assistant-action="like"'));
  assert.ok(block.indexOf('data-assistant-action="like"') < block.indexOf('data-assistant-action="dislike"'));
  assert.ok(block.indexOf('data-assistant-action="dislike"') < block.indexOf('data-assistant-action="share"'));
  assert.doesNotMatch(block, /speak|MoreHorizontal/);
});
test("temporary chat settings open as a bottom sheet with a close control", () => {
  assert.match(component, /className="nva-temporary-close"/);
  assert.match(component, /align-items:flex-end!important/);
});


test("empty assistant state shows exactly the three personal suggestions and no voice conversation choices", () => {
  assert.match(component, /برای شروع، پرسشت را برای هما بنویس/);
  assert.match(component, /ثبت هزینه جدید/);
  assert.match(component, /بررسی موجودی حساب‌ها/);
  assert.match(component, /تحلیل فاکتور با عکس/);
  assert.doesNotMatch(component, /نوا-voice-chat|className="nva-voice-chat"/);
});

test("photo uploads are limited to five per local calendar day and show an upgrade action", () => {
  assert.match(component, /homai-assistant-photo-usage-v1:/);
  assert.match(component, /Math\.max\(0, 5 -/);
  assert.match(component, /setPhotoLimitReached\(nextUsage\.count >= 5\)/);
  assert.match(component, /سهم روزانه شما تمام شد، فردا تمدید می‌شود/);
  assert.match(component, /ارتقا حرفه‌ای/);
});

test("sent invoice images render as clickable previews with a full-screen lightbox", () => {
  assert.match(component, /className="nva-chat-image-preview"/);
  assert.match(component, /setEnlargedImage\(item\.dataUrl\)/);
  assert.match(component, /className="nva-image-lightbox"/);
  assert.match(component, /attachments\?: PendingAttachment\[\]/);
  assert.match(component, /چک یا سفته/);
  assert.doesNotMatch(component, /[۰-۹٠-٩]/);
});

test("assistant plus menu contains exactly five requested rows and no deeper-thinking control", () => {
  const menuStart = component.indexOf("{attachMenuOpen && <>");
  const menuEnd = component.indexOf("{composer}", menuStart);
  const menu = component.slice(menuStart, menuEnd);
  assert.equal((menu.match(/className="nva-attach-menu-row"/g) || []).length, 5);
  for (const label of ["بررسی موجودی حساب‌ها", "تحلیل فاکتور با عکس", "دوربین", "عکس‌ها", "فایل‌ها"]) assert.ok(menu.includes(label));
  assert.doesNotMatch(menu, /تفکر عمیق‌تر|Deeper thinking/);
});

test("plus menu is right aligned above the composer with 75 percent width and hidden scrollbar", () => {
  assert.match(component, /right:12px!important;bottom:calc\(env\(safe-area-inset-bottom\) \+ 76px\)!important/);
  assert.match(component, /width:75vw!important/);
  assert.match(component, /border-radius:24px!important/);
  assert.match(component, /scrollbar-width:none!important/);
  assert.match(component, /height:56px!important;min-height:56px!important;max-height:56px!important/);
  assert.match(component, /width:44px!important;height:44px!important;min-width:44px!important/);
});

test("floating composer is 56 pixels high and contains the requested controls", () => {
  assert.match(component, /height:56px!important;max-height:56px!important/);
  assert.match(component, /border-radius:999px!important;background:#242426!important/);
  assert.match(component, /placeholder=\{en \? "Ask Homa" : "از هما بپرس"\}/);
  assert.match(component, /draft\.trim\(\) && <button type="submit" className="nva-send"/);
  assert.match(component, /<Mic size=\{18\}\/\>/);
});

test("chat image previews are exactly 200 pixels wide with 16 pixel corners", () => {
  assert.match(component, /\.nva-chat-image-preview\{width:200px!important/);
  assert.match(component, /max-width:200px!important;max-height:300px!important;border-radius:16px!important/);
});


test("Homa AI settings persist deeper thinking and expose document, image and voice input capabilities", () => {
  assert.match(component, /setDeepThinking\(savedPreferences\.deepThinking === true\)/);
  assert.match(component, /memory: assistantMemory, deepThinking \}/);
  assert.match(component, /تفکر عمیق‌تر و بازبینی پاسخ/);
  assert.match(component, /تحلیل عکس و فایل/);
  assert.match(component, /ورودی صوتی/);
  assert.match(component, /سهمیه روزانه عکس/);
});

test("assistant uses a black and blue visual system and removes voice-call entry points", () => {
  assert.match(component, /unified black and electric-blue visual system/);
  assert.match(component, /background:#06172b!important/);
  assert.match(component, /#1677e8/);
  assert.match(component, /\.nva-voice-chat/);
  assert.match(component, /button\[aria-label\*="چت صوتی"\]/);
});
