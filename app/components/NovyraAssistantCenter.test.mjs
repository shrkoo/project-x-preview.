import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");

test("speech playback is click delegated, cancels first, waits for voices and queues short Persian chunks", () => {
  assert.match(component, /document\.addEventListener\("click", handleAction\)/);
  assert.match(component, /speech\.cancel\(\)/);
  assert.match(component, /getVoices\(\)/);
  assert.match(component, /voiceschanged/);
  assert.match(component, /fa-ir/);
  assert.match(component, /fa-IR/);
  assert.match(component, /remaining\.length >= 180/);
  assert.match(component, /speech\.speak\(utterance\)/);
  assert.match(component, /speakChunk\(index \+ 1, usePreferredVoice\)/);
});

test("microphone opens the fullscreen blue listening overlay and supports continuous Persian recognition", () => {
  assert.match(component, /SpeechRecognition/);
  assert.match(component, /webkitSpeechRecognition/);
  assert.match(component, /recognition\.lang = "fa-IR"/);
  assert.match(component, /recognition\.interimResults = true/);
  assert.match(component, /recognition\.continuous = true/);
  assert.match(component, /recognition\.onend/);
  assert.match(component, /recognition\.start\(\)/);
  assert.match(component, /nva-mic-overlay/);
  assert.match(component, /#2F7BFF/);
  assert.match(component, /nva-voice-transcript/);
});

test("slow or failed API calls return to offline accounting without waiting for the 15 second abort", () => {
  assert.match(component, /requestController\.abort\(\), 15000/);
  assert.match(component, /raceWithFastFallback\(requestPromise, 650\)/);
  assert.match(component, /buildOfflineAccountingReply/);
  assert.match(component, /setTypingVisible\(true\)/);
  assert.match(component, /setTimeout\(resolve, 20\)/);
});

test("deep analysis shows progress and asks for structured finance results", () => {
  assert.match(component, /در حال تفکر/);
  assert.match(component, /در حال بررسی اعداد/);
  assert.match(component, /در حال مقایسه درآمد و هزینه/);
  assert.match(component, /در حال تدوین پیشنهاد/);
  assert.match(component, /نقطه سربه‌سر/);
  assert.match(component, /nva-deep-inline/);
});

test("invoice attachments use Persian and English OCR for image and PDF files", () => {
  assert.match(component, /tesseract\.recognize\(file, "fas\+eng"\)/);
  assert.match(component, /pdfjs\.getDocument/);
  assert.match(component, /extractInvoiceText\(file, mime\)/);
  assert.match(component, /nva-ocr-preview/);
});

test("unsupported cloud conversation routes are not called; local history remains available", () => {
  assert.doesNotMatch(component, /apiRequest\(.*\/ai\/conversations/);
  assert.doesNotMatch(component, /apiRequest\(.*\/ai\/projects/);
  assert.match(component, /localStorage\.setItem\(storageKey/);
});

test("the assistant has no fixed number-writing instruction", () => {
  assert.doesNotMatch(component, /Write every number|Latin digits 0-9|تمام اعداد را/);
});
