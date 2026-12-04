import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");
const worker = await readFile(new URL("../../workers/api/index.js", import.meta.url), "utf8");
const inlineStyles = component.match(/<style>\{`([\s\S]*?)`}<\/style>/)?.[1] || "";
const financeApp = await readFile(new URL("./NovyraLuxuryApp.tsx", import.meta.url), "utf8");
const api = await readFile(new URL("../lib/api.ts", import.meta.url), "utf8");

test("assistant follows the selected language and direction while preserving the requested dark palette", () => {
  assert.match(component, /const en = props\.language !== "fa"/);
  assert.match(component, /dir=\{props\.direction\} lang=\{props\.language\}/);
  assert.match(component, /background:#000!important/);
  assert.match(component, /#1E40AF/);
  assert.match(component, /#4DA3FF/);
  assert.match(component, /#2F2F2F/);
  assert.match(component, /font-size:17px!important;line-height:2!important/);
});

test("assistant header has menu and Plus on the right, with one chat bubble on the left", () => {
  assert.match(component, /className="nva-menu-trigger nva-round-top-action"/);
  assert.match(component, /className="nva-plus-trigger"/);
  assert.match(component, /className="nva-temporary-trigger nva-round-top-action"/);
  assert.doesNotMatch(component, /className="nva-chat-bubble-trigger nva-round-top-action"/);
  assert.match(component, /startNewChat\(\); setDrawerOpen\(false\)/);
  assert.doesNotMatch(component, /className="nva-new-chat-trigger nva-round-top-action"/);
  assert.doesNotMatch(component, /<Phone size=/);
});

test("failed, empty or slow API responses never fabricate offline replies and preserve retry", () => {
  assert.doesNotMatch(component, /buildOfflineAccountingReply/);
  assert.match(component, /requestController\.abort\(\), deepThinking \? 180000 : 60000/);
  assert.match(component, /financeStreamRequest/);
  assert.match(component, /No response was received/);
  assert.match(component, /Homa could not complete the request/);
  assert.match(component, /retryAttachmentsRef\.current/);
  assert.match(component, /تلاش دوباره/);
  assert.match(component, /setAttachments\(\[\]\)/);
});

test("images remain account-scoped after refresh and open in a zoomable full-screen viewer", () => {
  assert.match(component, /loadAssistantAttachments\(props\.accountId\)/);
  assert.match(component, /saveAssistantAttachments\(props\.accountId, userMessage\.id/);
  assert.match(component, /deleteAssistantAttachments\(props\.accountId/);
  assert.match(component, /nva-image-lightbox/);
  assert.match(component, /setFullscreenImageScale/);
  assert.match(component, /nva-message-image-open/);
});

test("attachment-only sends stay visually blank and temporary finance context requires consent", () => {
  assert.match(component, /attachmentOnly: !content && sendAttachments\.length > 0/);
  assert.match(component, /content: message\.content \|\| \(message\.role === "user" && sendAttachments\.length/);
  assert.match(component, /temporaryPersonalized && financialDataConsent/);
  assert.doesNotMatch(component, /لطفاً فایل‌های پیوست‌شده را بررسی کن/);
});


test("temporary chat keeps its in-session context without importing account finance when consent is off", () => {
  assert.match(worker, /if\(!financeConsentAllowed\)\s*\{\s*financialContext="";\s*if\(!temporaryChat\) incoming=incoming\.slice\(-1\);\s*\}/);
  assert.match(worker, /if\(temporaryChat&&!temporaryPersonalized\) financialContext=""/);
  assert.match(worker, /const neutralTemporaryMode=temporaryChat&&!temporaryPersonalized/);
  assert.match(component, /temporaryPersonalized && financialDataConsent/);
});

test("Groq streams ordinary and image requests, with a separate strong model for deep thinking", () => {
  assert.ok(worker.includes("stream:true"));
  assert.ok(worker.includes("homa-ai-groq-request-start"));
  assert.ok(worker.includes("homa-ai-stream-ttft"));
  assert.ok(worker.includes("signal:request.signal"));
  assert.ok(worker.includes("max_completion_tokens:maxCompletionTokens"));
  assert.ok(worker.includes("latestUserText.length<=160&&!financeIntent?200:450"));
  assert.ok(worker.includes("messages.slice(deepThinking?-4:-6)"));
  assert.ok(worker.includes("deepThinking?2400:imageCount>0?450"));
  assert.ok(worker.includes('const groqModel=imageCount>0?"qwen/qwen3.8-27b":deepThinking?"openai/gpt-oss-120b":"openai/gpt-oss-20b"'));
  assert.doesNotMatch(worker, /@cf\/google\/gemma|@cf\/openai\/gpt-oss/);
});

test("sending uses real server-sent events and displays incoming chunks immediately", () => {
  assert.match(component, /setTypingVisible\(true\)/);
  assert.match(component, /nva-typing-indicator/);
  assert.match(component, /financeStreamRequest/);
  assert.match(component, /setStreamingReply\(current => current \+ chunk\)/);
  assert.match(api, /text\/event-stream/);
  assert.match(api, /homa_metrics/);
  assert.match(api, /x-homa-usage-count/);
  assert.match(api, /x-homa-document-usage-count/);
  assert.match(api, /x-homa-deep-usage-count/);
  assert.match(component, /ttftMs/);
  assert.match(component, /attachmentPreparationMs/);
  assert.match(component, /serverModelMs/);
  assert.match(component, /streamingReply &&/);
  assert.doesNotMatch(component, /await typeAssistantText\(/);
  assert.match(component, /setSending\(true\)/);
});


test("attachments render inside the chat and composer without filename confirmation or generic finance actions", () => {
  assert.match(component, /nva-pending-attachments/);
  assert.match(component, /nva-attachment-preview/);
  assert.match(component, /nva-attachment-pdf/);
  assert.match(component, /nva-message-attachments/);
  assert.match(component, /assistantAttachmentSources/);
  assert.match(component, /attachmentActions\(message\.attachmentKind, en\)/);
  assert.match(component, /kind === "invoice"/);
  assert.match(component, /kind === "cheque"/);
  assert.doesNotMatch(component, /attachmentsConfirmed|Confirm preview|تأیید پیش‌نمایش|nva-attachment-confirm/);
  assert.match(component, /currentImageCount.*>= 3/);
});

test("assistant renders Markdown safely and keeps the brand footer outside copied answer text", () => {
  assert.match(component, /function renderAssistantMarkdown/);
  assert.match(component, /nva-markdown-table-wrap/);
  assert.match(component, /documentLanguageLabel/);
  assert.match(component, /detectAssistantTextLanguage\(text\)/);
  assert.match(component, /assistantSpeechLocale\(speechLanguage\)/);
  assert.match(component, /playServerSpeech\(text, messageId, speechLanguage\)/);
  assert.match(component, /<strong key=\{index\}>/);
  assert.match(component, /<em key=\{index\}>/);
  assert.match(component, /<ListTag key=/);
  assert.match(component, /nva-brand-footer/);
  assert.ok(component.indexOf("nva-brand-footer") > component.indexOf("nva-source-basis"));
  assert.match(component, /copyText\(message\.content\)/);
  assert.doesNotMatch(component, /copyText\(message\.content\s*\+.*nva-brand-footer/);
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
  assert.match(component, /item\.lang\?\.toLowerCase\(\) === speechLocaleForReply\.toLowerCase\(\)/);
  assert.match(component, /utterance\.lang = speechLocale/);
  assert.match(component, /utterance\.rate = 1/);
  assert.match(component, /utterance\.pitch = 1/);
  assert.match(component, /remaining\.length >= 180/);
  assert.match(component, /speech\.speak\(utterance\)/);
  assert.match(component, /playServerSpeech\(text, messageId, speechLanguage\)/);
  assert.match(component, /financeRequest<\{ audio\?: string; contentType\?: string \}>\("\/ai\/tts"/);
  assert.match(component, /speakChunk\(index \+ 1, usePreferredVoice\)/);
  assert.doesNotMatch(component, /chunks\.forEach/);
  assert.match(component, /data-assistant-action="speak"/);
});

test("microphone access starts only after a tap and uses Groq Whisper for transcription", () => {
  assert.ok(component.includes("function startDictation()"));
  assert.ok(component.includes("Permission is requested only after the user taps the microphone."));
  assert.ok(component.includes("async function startMediaRecorderDictation()"));
  assert.ok(component.includes("navigator.mediaDevices.getUserMedia"));
  assert.ok(component.includes("voiceSilenceTimerRef.current = window.setTimeout"));
  assert.ok(component.includes("stopDictation(false)"));
  assert.ok(component.includes('financeRequest<{ text?: string; language?: string }>("/ai/stt"'));
  assert.doesNotMatch(component, /SpeechRecognition|webkitSpeechRecognition/);
  assert.ok(worker.includes("whisper-large-v3-turbo"));
  assert.ok(worker.includes('provider:"groq"'));
});

test("voice capture sends recorded audio to Groq Whisper and preserves language-aware speech output", () => {
  assert.ok(component.includes("All supported speech transcription goes through the authenticated Groq STT route."));
  assert.ok(component.includes("normalizeAssistantLanguage(result.language"));
  assert.ok(component.includes('financeRequest<{ text?: string; language?: string }>("/ai/stt"'));
  assert.doesNotMatch(component, /SpeechRecognition|webkitSpeechRecognition|recognition\.lang/);
  assert.ok(component.includes("playServerSpeech(text, messageId, speechLanguage)"));
  assert.ok(component.includes("utterance.lang = speechLocale"));
  assert.ok(worker.includes("whisper-large-v3-turbo"));
  assert.ok(worker.includes('provider:"groq"'));
  assert.ok(worker.includes("canopylabs/orpheus-v1-english"));
  assert.equal(worker.includes("xai/grok-tts"), false);
  assert.equal(worker.includes("https://api.x.ai"), false);
});

test("chat text strips emoji and automatic speech is enabled only for voice conversations", () => {
  assert.match(component, /stripAssistantEmoji/);
  assert.doesNotMatch(component, /…/);
  assert.match(component, /if \(voiceTurnRef\.current\) speakText\(reply, assistantMessage\.id\)/);
});

test("all user and assistant message digits are normalized to Latin", () => {
  assert.match(component, /toLatinDigits\(raw\.trim\(\)\)/);
  assert.match(component, /stripAssistantEmoji\(toLatinDigits\(/);
});

test("assistant mobile layout keeps a 48px composer and suggestions clear at 360, 393 and 430px", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 800 } });
    const markup = "<style>" + styles + "</style>" +
      '<main class="nv-finance nv-assistant-active" dir="rtl"><section class="nva-page nva-fullscreen">' +
      '<header class="nva-mobile-topbar"><button class="nva-menu-trigger">Menu</button><button class="nva-plus-trigger">Plus</button><span class="nva-header-spacer"></span><button class="nva-temporary-trigger">Temporary</button></header>' +
      '<section class="nva-home-prompts"><button>ثبت سند و هزینه</button><button>تحلیل فاکتور</button><button>محاسبه سود</button></section>' +
      '<form class="nva-composer nva-composer-fixed nva-composer-section"><button class="nva-attach">+</button><textarea></textarea><button class="nva-mic">Mic</button></form></section><nav class="nf-mobile-dock nv-ref-dock"></nav></main>';
    await page.setContent(markup);
    for (const width of [360, 393, 430]) {
      await page.setViewportSize({ width, height: 800 });
      for (const keyboardInset of [0, 280]) {
        await page.evaluate(value => document.querySelector(".nva-page").style.setProperty("--nva-keyboard-inset", value + "px"), keyboardInset);
        const metrics = await page.evaluate(() => {
          const composerElement = document.querySelector(".nva-composer-section");
          const composer = composerElement.getBoundingClientRect();
          const textarea = document.querySelector(".nva-composer-section textarea").getBoundingClientRect();
          const attach = document.querySelector(".nva-composer-section .nva-attach").getBoundingClientRect();
          const mic = document.querySelector(".nva-composer-section .nva-mic").getBoundingClientRect();
          const computed = getComputedStyle(composerElement);
          const header = getComputedStyle(document.querySelector(".nva-mobile-topbar"));
          const dock = getComputedStyle(document.querySelector(".nf-mobile-dock"));
          const page = getComputedStyle(document.querySelector(".nva-page"));
          const prompts = [...document.querySelectorAll(".nva-home-prompts button")].map(el => el.getBoundingClientRect());
          return { pageWidth: document.documentElement.scrollWidth, left: composer.left, right: composer.right, height: composer.height, top: composer.top, prompts, display: computed.display, flexDirection: computed.flexDirection, direction: computed.direction, position: computed.position, textarea, attach, mic, dockDisplay: dock.display, headerBorder: header.borderBottomWidth, pageHeight: page.height };
        });
        assert.ok(metrics.pageWidth <= width, "no horizontal overflow at " + width);
        assert.ok(metrics.left >= 0 && metrics.right <= width, "composer inside viewport at " + width);
        assert.equal(metrics.display, "flex", "composer uses flex layout");
        assert.equal(metrics.flexDirection, "row", "composer stays on one row");
        assert.equal(metrics.direction, "rtl", "composer is right-to-left");
        assert.notEqual(metrics.position, "fixed", "composer stays in normal page flow");
        assert.equal(metrics.dockDisplay, "none", "legacy bottom dock is hidden on assistant page");
        assert.equal(metrics.headerBorder, "0px", "header divider is removed");
        assert.equal(Math.round(parseFloat(metrics.pageHeight)), 800, "assistant page fills the viewport height");
        assert.ok(metrics.attach.left > metrics.textarea.left, "plus button is to the right of textarea");
        assert.ok(metrics.mic.right < metrics.textarea.right, "microphone is to the left of textarea");
        assert.ok(metrics.textarea.width > 0, "textarea keeps a usable flexible width");
        if (!keyboardInset) assert.equal(Math.round(metrics.height), 48, "empty composer is 48px high");
        for (const prompt of metrics.prompts) {
          assert.ok(prompt.left >= 0 && prompt.right <= width, "prompt inside viewport at " + width);
          assert.ok(prompt.bottom <= metrics.top - 11, "suggestion remains above composer at " + width);
        }
      }
    }
  } finally { await browser.close(); }
});



test("attachment thumbnails stay 96px squares above the composer at 360, 393 and 430px", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 800 } });
    const markup = "<style>" + styles + "</style>" +
      '<main class="nv-finance nv-assistant-active" dir="rtl"><section class="nva-page nva-fullscreen">' +
      '<header class="nva-mobile-topbar"></header><section class="nva-chat-panel"><div class="nva-chat-messages"></div></section>' +
      '<form class="nva-composer nva-composer-fixed nva-composer-section"><button class="nva-attach">+</button>' +
      '<textarea></textarea><button class="nva-mic">Mic</button><button class="nva-send">Send</button>' +
      '<div class="nva-pending-attachments"><span class="nva-attachment-preview"><img src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="><button>×</button></span>' +
      '<span class="nva-attachment-preview"><img src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="><button>×</button></span>' +
      '<span class="nva-attachment-preview"><img src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="><button>×</button></span>' +
      '<span class="nva-attachment-pdf"><span>invoice-2026</span><button>×</button></span></div></form></section></main>';
    await page.setContent(markup);
    for (const width of [360, 393, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const metrics = await page.evaluate(() => {
        const composer = document.querySelector(".nva-composer-section").getBoundingClientRect();
        const previews = [...document.querySelectorAll(".nva-attachment-preview")].map(el => el.getBoundingClientRect());
        const row = document.querySelector(".nva-pending-attachments");
        const rowRect = row.getBoundingClientRect();
        const textarea = document.querySelector(".nva-composer-section textarea").getBoundingClientRect();
        return { composer, previews, rowBottom: rowRect.bottom, textareaTop: textarea.top, overflow: getComputedStyle(row).overflow, maxHeight: getComputedStyle(row).maxHeight, pdf: document.querySelector(".nva-attachment-pdf").getBoundingClientRect() };
      });
      assert.equal(metrics.previews.length, 3);
      for (const preview of metrics.previews) {
        assert.equal(Math.round(preview.width), 96);
        assert.equal(Math.round(preview.height), 96);
        assert.ok(preview.left >= metrics.composer.left && preview.right <= metrics.composer.right);
      }
      assert.equal(metrics.previews[0].top, metrics.previews[1].top, "multiple images share a row");
      assert.equal(metrics.previews[1].top, metrics.previews[2].top, "three images remain side by side");
      assert.ok(metrics.rowBottom <= metrics.textareaTop, "attachment row appears above message text");
      assert.equal(metrics.overflow, "visible");
      assert.equal(metrics.maxHeight, "none");
      assert.ok(metrics.pdf.width >= 112 && metrics.pdf.height <= 70, "PDF uses a compact card");
    }
  } finally { await browser.close(); }
});

test("fixed number-writing instructions are absent from prompts", () => {
  assert.doesNotMatch(component, /Write every number|Latin digits 0-9/);
});

test("toast is centered, dark and disappears after exactly two seconds", () => {
  assert.match(component, /setTimeout\(\(\) => setError\(""\), 2000\)/);
  assert.match(component, /bottom:90px!important;left:50%!important/);
  assert.match(component, /translateX\(-50%\)/);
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

test("speech playback exposes a floating close, progress, elapsed time and pause or resume controls", () => {
  assert.match(component, /className="nva-speech-player"/);
  assert.match(component, /className="nva-speech-track"/);
  assert.match(component, /className="nva-speech-close"/);
  assert.match(component, /className="nva-speech-toggle"/);
  assert.match(component, /window\.speechSynthesis\.pause\(\)/);
  assert.match(component, /window\.speechSynthesis\.resume\(\)/);
});

test("voice conversation has a full-screen orb, microphone, text entry and two-minute timer", () => {
  assert.match(component, /className="nva-voice-fullscreen"/);
  assert.match(component, /className="nva-voice-orb-wrap"/);
  assert.match(component, /className="nva-voice-controls"/);
  assert.match(component, /className="nva-voice-text"/);
  assert.match(component, /className="nva-voice-close"/);
  assert.match(component, /nva-voice-mic/);
  assert.match(component, /Math\.min\(120,/);
  assert.match(component, /createAnalyser\(\)/);
  assert.match(component, /getByteTimeDomainData/);
});

test("finance consent is loaded from the authenticated account before any prompt can render", () => {
  assert.match(component, /apiRequest<\{ allowed: boolean \| null \}>\("\/ai\/privacy-consent"/);
  assert.match(component, /financialConsentStatus, setFinancialConsentStatus/);
  assert.match(component, /financialConsentLoadedAccountId === props\.accountId/);
  assert.match(component, /financialConsentStatus === "unanswered"/);
  assert.match(component, /legacyFinancialConsentKey/);
  assert.match(component, /method: "PUT"/);
  assert.match(component, /nva-consent-backdrop/);
  assert.match(component, /nva-consent-setting/);
  assert.match(component, /role="switch" aria-checked=\{financialDataConsent\}/);
  assert.match(component, /buildAnonymousModelContext/);
  assert.match(component, /if \(!financialDataConsent\) return ""/);
  assert.match(component, /financialConsentSaving/);
  assert.match(component, /financialConsentStatus === "error"/);
  assert.match(component, /Allow finance-data sharing before sending financial files/);
  assert.match(worker, /hasFinancialConsent\(db,user\.id\)/);
  assert.match(worker, /if\(!financeConsentAllowed && rawAttachments\.length\)/);
  const form = component.match(/const composer = \([\s\S]*?\n  \);/);
  assert.ok(form);
  assert.doesNotMatch(form[0], /financialDataConsent|consent/);
  assert.doesNotMatch(component, /nva-finance-consent/);
});

test("accounting suggestions rotate across fifteen real tasks and invoke their matching action", () => {
  const ids = [...component.matchAll(/id:"([a-z-]+)",category:/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, 15);
  assert.equal(ids.length, 30, "Persian and English catalogs contain the same fifteen actions");
  assert.match(component, /selectAssistantSuggestions\(actions, previous, preferredSuggestionIds\)/);
  assert.match(component, /visibleSuggestions\.map\(action/);
  assert.match(component, /action\.route === "reports" \? props\.onOpenReports\(\)/);
  assert.match(component, /action\.prompt \|\| action\.title/);
  assert.match(component, /preferredSuggestionIds/);
  assert.match(component, /homai-assistant-suggestions-v1:/);
});

test("continuous voice capture stops after silence, submits to Groq and respects manual mute", () => {
  assert.ok(component.includes("const level = Math.min(1, Math.sqrt(sum / data.length) * 4)"));
  assert.ok(component.includes("let hasSpeech = false"));
  assert.ok(component.includes("voiceSilenceTimerRef.current = window.setTimeout"));
  assert.ok(component.includes("stopDictation(false)"));
  assert.ok(component.includes("voiceMicMutedRef"));
  assert.ok(component.includes("voiceTurnRef.current && !voiceMicMutedRef.current"));
  assert.ok(component.includes('financeRequest<{ text?: string; language?: string }>("/ai/stt"'));
});

test("assistant mobile CSS keeps RTL controls in normal flow and lets attachment rows wrap", () => {
  const composerRuleStarts = []; let scan = 0; while ((scan = styles.indexOf(".nva-composer-section{", scan)) !== -1) { composerRuleStarts.push(scan); scan += 1; }
  const authoritativeStart = composerRuleStarts.reverse().find(index => styles.slice(index, index + 1200).includes("position:relative!important"));
  assert.ok(authoritativeStart !== undefined, "authoritative composer rule exists");
  const authoritative = styles.slice(authoritativeStart, authoritativeStart + 1200);
  assert.match(authoritative, /position:relative!important/);
  assert.match(authoritative, /flex-direction:row!important/);
  assert.match(authoritative, /flex-wrap:wrap!important/);
  assert.match(styles, /order:-1!important/);
  assert.match(styles, /flex:1 0 100%!important/);
  assert.match(authoritative, /direction:rtl!important/);
  assert.match(styles, /height:100dvh!important/);
  assert.ok(styles.includes(".nva-home-prompts") && styles.includes("flex:1 1 auto!important"));
  assert.match(styles, /border-inline:0!important/);
  assert.match(styles, /Noto Naskh Arabic/);
});


test("plus menu is a four-row floating card with blur, fixed geometry and no unrelated controls", () => {
  assert.match(component, /className="nva-attach-menu"/);
  assert.equal((component.match(/className="nva-attach-menu-row/g)||[]).length, 3);
  assert.match(component, /nva-deep-toggle/);
  assert.match(component, /background:#29292B!important/);
  assert.match(component, /border-radius:28px!important/);
  assert.match(component, /width:min\(300px,calc\(100vw - 24px\)\)!important/);
  assert.match(component, /backdrop-filter:blur\(8px\)!important/);
  assert.match(component, /right:12px!important/);
  assert.match(component, /setAttachMenuOpen\(false\)/);
  assert.doesNotMatch(component, /nva-attach-menu-row[^\n]*Phone/);
});

test("deep thinking uses Groq, hides model and timing metadata, and is limited server-side", () => {
  assert.ok(component.includes("deepThinking,"));
  assert.ok(component.includes("modelName = typeof result.model"));
  assert.ok(component.includes("reasoningEffort = typeof result.reasoningEffort"));
  assert.doesNotMatch(component, /className="nva-response-meta"|message\.responseMs|message\.model/);
  assert.ok(worker.includes('deepThinking?"high":"medium"'));
  assert.ok(worker.includes("openai/gpt-oss-120b"));
  assert.ok(worker.includes("DAILY_DEEP_THINKING_LIMIT"));
  assert.ok(worker.includes("usage_count<3"));
});

test("document attachments support five daily items, safe previews and tailored actions", () => {
  assert.match(component, /Math\.max\(0, 5 - attachments\.length\)/);
  assert.match(component, /\.slice\(0, 5\)/);
  assert.match(component, /createImageBitmap\(file\)/);
  assert.match(component, /image\/webp/);
  for (const label of ["ثبت هزینه","خلاصه","بررسی جمع","یادآور سررسید","ترجمه"]) assert.ok(component.includes(label), label);
  assert.match(worker, /DAILY_DOCUMENT_LIMIT/);
  assert.match(worker, /usage_count\+excluded\.usage_count<=5/);
  assert.match(worker, /promissory notes/);
  assert.match(worker, /never claim authenticity/);
});


test("plus menu geometry, blur and four-row structure hold at 360, 393 and 430 pixels", async () => {
  assert.ok(inlineStyles.includes(".nva-attach-menu-backdrop"));
  assert.ok(inlineStyles.includes("backdrop-filter:blur(8px)"));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 800 } });
    const markup = "<style>" + inlineStyles + "</style>" +
      '<main class="nv-finance nv-assistant-active"><section class="nva-page nva-fullscreen nva-redesign-v3">' +
      '<div class="nva-attach-menu-backdrop"></div><div class="nva-attach-menu">' +
      '<button class="nva-attach-menu-row"><span class="nva-attach-menu-icon">1</span><span>Camera</span></button>' +
      '<button class="nva-attach-menu-row"><span class="nva-attach-menu-icon">2</span><span>Photos</span></button>' +
      '<button class="nva-attach-menu-row"><span class="nva-attach-menu-icon">3</span><span>Files</span></button>' +
      '<button class="nva-attach-menu-row nva-deep-toggle"><span class="nva-attach-menu-icon">4</span><span>Deeper thinking</span><span class="nva-deep-switch"><i></i></span></button>' +
      '</div></section></main>';
    await page.setContent(markup);
    for (const width of [360, 393, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const metrics = await page.evaluate(() => {
        const menu = document.querySelector(".nva-attach-menu");
        const rect = menu.getBoundingClientRect();
        const icon = document.querySelector(".nva-attach-menu-icon").getBoundingClientRect();
        const style = getComputedStyle(menu);
        const backdrop = getComputedStyle(document.querySelector(".nva-attach-menu-backdrop"));
        return { left: rect.left, right: rect.right, width: rect.width, bottom: rect.bottom, radius: style.borderRadius, background: style.backgroundColor, iconWidth: icon.width, iconHeight: icon.height, blur: backdrop.backdropFilter, rowCount: menu.querySelectorAll(".nva-attach-menu-row").length };
      });
      assert.ok(metrics.left >= 10 && metrics.right <= width - 10, "menu fits viewport at " + width);
      assert.equal(metrics.width, 300, "menu is 300px wide when viewport allows");
      assert.ok(metrics.bottom <= 704, "menu floats above composer area");
      assert.equal(metrics.radius, "28px");
      assert.equal(metrics.background, "rgb(41, 41, 43)");
      assert.equal(metrics.iconWidth, 48);
      assert.equal(metrics.iconHeight, 48);
      assert.equal(metrics.blur, "blur(8px)");
      assert.equal(metrics.rowCount, 4);
    }
  } finally { await browser.close(); }
});


test("assistant sends the selected locale for predefined attachment actions without overriding natural message language", () => {
  assert.match(component, /const responseLanguage = voiceDetectedLanguageRef\.current \|\| ""/);
  assert.match(component, /voiceDetectedLanguageRef\.current = ""/);
  assert.match(component, /responseLanguage,/);
  assert.match(worker, /For predefined Homa UI actions/);
  assert.match(worker, /for natural-language user messages, match the message language/);
});

test("failed assistant requests expose a retry action that preserves the original prompt and attachments", () => {
  assert.match(component, /className="nva-error-retry"/);
  assert.match(component, /sendMessage\(retryPrompt, true, undefined, retryAttachmentsRef\.current\)/);
  assert.match(component, /setRetryPrompt\(""\)/);
});

test("personal account deletions are explicit, durable tombstones rather than inferred diffs", () => {
  assert.match(financeApp, /deletedAccountIdsRef/);
  assert.match(financeApp, /deletedAccountIds:Array\.from\(explicitlyDeletedAccounts\)/);
  assert.match(financeApp, /deletedAccountIdsRef\.current\.add\(idFor\(name\)\)/);
  assert.match(financeApp, /deletedAccountIdsRef\.current\.add\(id\)/);
});

test("temporary-chat introduction continues to the chat and close cancels activation", () => {
  assert.match(component, /onClick=\{\(\) => setTemporaryIntroOpen\(false\)\}>\{en \? "Continue" : "ادامه"\}/);
  assert.match(component, /onClick=\{\(\) => \{ setTemporaryIntroOpen\(false\); toggleTemporaryChat\(\); \}\}/);
  assert.match(component, /شخصی‌سازی‌شده/);
  assert.match(component, /بدون شخصی‌سازی/);
});
test("the temporary chat settings and quota sheet remain explicit", () => {
  assert.match(component, /شخصی‌سازی‌شده/);
  assert.match(component, /بدون شخصی‌سازی/);
  assert.match(component, /حساب‌وکتابت را متوقف نکن/);
  assert.match(component, /فردا ادامه می‌دهم/);
  assert.match(component, /ارتقا به Plus/);
});

test("the composer is a 48px capsule when empty and expands only to hold attachment previews", () => {
  assert.match(component, /height:48px!important;max-height:48px!important/);
  assert.match(component, /has-attachments \.nva-composer-section/);
  assert.match(component, /nva-pending-attachments/);
});
