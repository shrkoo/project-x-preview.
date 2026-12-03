import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");

test("assistant is Persian-only, RTL and uses the requested dark palette", () => {
  assert.match(component, /const en = false/);
  assert.match(component, /dir="rtl" lang="fa"/);
  assert.match(component, /background:#000!important/);
  assert.match(component, /#1E40AF/);
  assert.match(component, /#4DA3FF/);
  assert.match(component, /#2F2F2F/);
  assert.match(component, /font-size:17px!important;line-height:2!important/);
});

test("header contains only menu and new-chat pencil controls", () => {
  assert.match(component, /className="nva-menu-trigger nva-round-top-action"/);
  assert.match(component, /className="nva-new-chat-trigger nva-round-top-action"/);
  assert.doesNotMatch(component, /className="nva-plus-trigger"/);
  assert.doesNotMatch(component, /MoreHorizontal|nva-chat-more|chatMenuId/);
});

test("failed, empty or slow API responses fall back to local accounting calculations", () => {
  assert.match(component, /buildOfflineAccountingReply/);
  assert.match(component, /requestController\.abort\(\), 2500/);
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

test("Android speech waits for voices, prefers Persian and queues chunks under 180 characters", () => {
  assert.match(component, /speech\.cancel\(\)/);
  assert.match(component, /getVoices\(\)/);
  assert.match(component, /voiceschanged/);
  assert.match(component, /item\.lang\?\.toLowerCase\(\) === "fa-ir"/);
  assert.match(component, /utterance\.lang = "fa-IR"/);
  assert.match(component, /utterance\.rate = 1/);
  assert.match(component, /utterance\.pitch = 1/);
  assert.match(component, /remaining\.length >= 180/);
  assert.match(component, /speech\.speak\(utterance\)/);
  assert.match(component, /speakChunk\(index \+ 1, usePreferredVoice\)/);
  assert.doesNotMatch(component, /chunks\.forEach/);
  assert.match(component, /data-assistant-action="speak"/);
});

test("Android microphone uses continuous Persian SpeechRecognition with live interim text", () => {
  assert.match(component, /SpeechRecognition/);
  assert.match(component, /webkitSpeechRecognition/);
  assert.match(component, /recognition\.lang = "fa-IR"/);
  assert.match(component, /recognition\.interimResults = true/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.onresult/);
  assert.match(component, /recognition\.onend/);
  assert.match(component, /recognition\.start\(\)/);
  assert.match(component, /recognition\?\.stop\(\)/);
  assert.match(component, /isRecordingRef\.current/);
  assert.match(component, /در حال شنیدن/);
  assert.match(component, /nva-mic-pulse/);
  assert.match(component, /getUserMedia\(\{ audio: true \}\)/);
  assert.match(component, /createAnalyser\(\)/);
  assert.match(component, /result\.isFinal/);
  assert.match(component, /finalTranscriptRef/);
  assert.match(component, /nva-mic-overlay/);
  assert.match(component, /02/);
});

test("chat text strips emoji and automatic speech remains disabled", () => {
  assert.match(component, /stripAssistantEmoji/);
  assert.doesNotMatch(component, /…/);
  assert.doesNotMatch(component, /speakText\(reply\)|readAloud/);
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
  assert.match(component, /bottom:90px!important;left:50%!important/);
  assert.match(component, /translateX\(-50%\)/);
});

test("copy success uses a temporary tick and toast", () => {
  assert.match(component, /setLastCopied\(message\.id\); setError\("کپی شد"\)/);
  assert.match(component, /setTimeout\(\(\) => setLastCopied/);
});

test("microphone overlay exposes discard, confirm, stop and a two-minute countdown", () => {
  assert.match(component, /function confirmDictation\(\)/);
  assert.match(component, /function discardDictation\(\)/);
  assert.match(component, /elapsed >= 120/);
  assert.match(component, /nva-mic-confirm/);
  assert.match(component, /nva-mic-discard/);
  assert.match(component, /nva-mic-stop/);
});

test("assistant toolbar follows copy, like, dislike, speak, share order", () => {
  const copy = component.indexOf('data-assistant-action="copy"');
  const like = component.indexOf('data-assistant-action="like"');
  const dislike = component.indexOf('data-assistant-action="dislike"');
  const speak = component.indexOf('data-assistant-action="speak"');
  const share = component.indexOf('data-assistant-action="share"');
  assert.ok(copy < like && like < dislike && dislike < speak && speak < share);
});

test("backend system prompt forbids echoing the user's question and requires a labeled sample analysis when amounts are absent", async () => {
  const worker = await readFile(new URL("../../workers/api/index.js", import.meta.url), "utf8");
  assert.match(worker, /Never repeat, quote or paraphrase the user's question/);
  assert.match(worker, /clearly labeled hypothetical worked example/);
  assert.match(worker, /balanced debit\/credit journal-entry proposal/);
  assert.match(worker, /ask two focused follow-up questions/);
});

test("microphone overlay CSS remains inside the assistant style template", () => {
  const overlayStyle = component.indexOf(".nva-mic-overlay{");
  const templateEnd = component.indexOf("`}", overlayStyle);
  const styleEnd = component.indexOf("</style>", overlayStyle);
  assert.ok(overlayStyle >= 0 && templateEnd > overlayStyle && styleEnd > templateEnd);
});
