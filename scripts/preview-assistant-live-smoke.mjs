import fs from "node:fs";

const base = process.env.PREVIEW_WORKER_URL;
const token = process.env.PREVIEW_TOKEN;
if (!base || !token) throw new Error("PREVIEW_WORKER_URL and PREVIEW_TOKEN are required");

const authHeaders = {
  Authorization: "Bearer " + token,
  "Content-Type": "application/json",
};

async function readSse(response, startedAt) {
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) throw new Error("AI request failed: HTTP " + response.status + " " + (await response.text()).slice(0, 500));
  if (contentType.includes("application/json")) {
    const data = await response.json();
    return {
      reply: typeof data.reply === "string" ? data.reply : "",
      firstChunkMs: null,
      totalMs: Date.now() - startedAt,
      provider: String(data.provider || response.headers.get("x-homa-provider") || ""),
      model: String(data.model || response.headers.get("x-homa-model") || ""),
      reasoning: String(data.reasoningEffort || response.headers.get("x-homa-reasoning-effort") || ""),
      documentLanguage: String(data.documentLanguage || response.headers.get("x-homa-document-language") || ""),
      attachmentKind: String(data.attachmentKind || response.headers.get("x-homa-attachment-kind") || ""),
    };
  }
  if (!contentType.includes("text/event-stream")) throw new Error("Expected SSE or JSON response, received " + contentType);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let firstChunkMs = null;
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      let event;
      try { event = JSON.parse(raw); } catch { continue; }
      const chunk = typeof event?.choices?.[0]?.delta?.content === "string"
        ? event.choices[0].delta.content
        : typeof event?.response === "string" ? event.response : "";
      if (chunk) {
        if (firstChunkMs === null) firstChunkMs = Date.now() - startedAt;
        reply += chunk;
      }
    }
    if (done) break;
  }
  return {
    reply,
    firstChunkMs,
    totalMs: Date.now() - startedAt,
    provider: response.headers.get("x-homa-provider") || "",
    model: response.headers.get("x-homa-model") || "",
    reasoning: response.headers.get("x-homa-reasoning-effort") || "",
    documentLanguage: response.headers.get("x-homa-document-language") || "",
    attachmentKind: response.headers.get("x-homa-attachment-kind") || "",
  };
}

async function sendChat(messages, deepThinking = false, attachments = [], extra = {}) {
  const startedAt = Date.now();
  const response = await fetch(base + "/ai/chat", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({
      messages,
      deepThinking,
      attachments,
      attachmentOnly: attachments.length > 0 && !String(messages.at(-1)?.content || "").trim(),
      ...extra,
    }),
  });
  return readSse(response, startedAt);
}

const voicePath = "/tmp/voice-smoke.wav";
if (fs.existsSync(voicePath)) {
  const voiceDataUrl = "data:audio/wav;base64," + fs.readFileSync(voicePath).toString("base64");
  const voiceResponse = await fetch(base + "/ai/stt", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ dataUrl: voiceDataUrl, mime: "audio/wav" }),
  });
  if (!voiceResponse.ok) throw new Error("Voice transcription returned HTTP " + voiceResponse.status);
  const voice = await voiceResponse.json();
  if (!String(voice.text || "").trim()) throw new Error("Voice transcription returned no text");
  if (voice.provider !== "groq") throw new Error("Speech-to-text did not use Groq: " + String(voice.provider));
  const detectedVoiceLanguage = String(voice.language || "").toLowerCase();
  if (!(detectedVoiceLanguage === "english" || detectedVoiceLanguage === "en" || detectedVoiceLanguage.startsWith("en-"))) {
    throw new Error("Voice language was not detected as English: " + detectedVoiceLanguage);
  }
  console.log("Voice language detection PASS; language=" + detectedVoiceLanguage + "; transcript=" + String(voice.text).slice(0, 100));

  const ttsResponse = await fetch(base + "/ai/tts", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ text: "Hello from Homa.", language: "en" }),
  });
  const tts = await ttsResponse.json();
  if (!ttsResponse.ok && ttsResponse.status === 403 && tts.code === "GROQ_TTS_TERMS_REQUIRED") {
    console.log("Groq TTS BLOCKED pending organization-admin terms acceptance: " + tts.setupUrl);
  } else if (!ttsResponse.ok) {
    throw new Error("Groq speech generation returned HTTP " + ttsResponse.status + ": " + JSON.stringify(tts).slice(0, 300));
  } else {
    if (tts.provider !== "groq" || !tts.audio || !String(tts.contentType || "").startsWith("audio/wav")) throw new Error("Speech generation did not return Groq WAV audio.");
    const wav = Buffer.from(tts.audio, "base64");
    if (wav.length < 100 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") throw new Error("Groq TTS response is not a valid WAV file.");
    console.log("Groq text-to-speech PASS; provider=" + tts.provider + "; bytes=" + wav.length);
  }
}

const conversation = [];
const timings = [];
for (let turn = 1; turn <= 10; turn += 1) {
  const isPersian = turn % 2 === 0;
  const deepThinking = turn === 10;
  const prompt = isPersian
    ? "به فارسی و در یک جمله کامل پاسخ بده: دو به‌علاوه دو چند می‌شود؟"
    : "Answer in English in one complete sentence: what is 2 plus 2?";
  conversation.push({ role: "user", content: prompt });
  const result = await sendChat(conversation.slice(-12), deepThinking);
  if (!result.reply.trim()) throw new Error("Turn " + turn + " returned an empty answer");
  if (result.provider !== "groq") throw new Error("Turn " + turn + " did not use Groq: " + result.provider);
  if (isPersian && !/[\u0600-\u06FF]/.test(result.reply)) throw new Error("Turn " + turn + " did not answer in Persian");
  if (!isPersian && !/[A-Za-z]/.test(result.reply)) throw new Error("Turn " + turn + " did not answer in English");
  if (!result.provider || !result.model) throw new Error("Turn " + turn + " omitted provider/model metadata");
  if (turn === 1 && (result.firstChunkMs === null || result.firstChunkMs > 2000 || result.totalMs > 5000)) {
    throw new Error("Simple text latency target missed: TTFT=" + result.firstChunkMs + "ms; total=" + result.totalMs + "ms");
  }
  if (deepThinking && (!result.model.toLowerCase().includes("120b") || result.reasoning !== "high")) {
    throw new Error("Deep-thinking turn did not use the strong 120B model");
  }
  conversation.push({ role: "assistant", content: result.reply });
  timings.push(result);
  console.log("Sequential turn " + turn + " PASS; provider=" + result.provider + "; model=" + result.model + "; TTFT=" + result.firstChunkMs + "ms; total=" + result.totalMs + "ms");
}

const sortedTotal = timings.map(x => x.totalMs).sort((a, b) => a - b);
const sortedFirst = timings.map(x => x.firstChunkMs ?? x.totalMs).sort((a, b) => a - b);
const percentile = (values, p) => values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))];
console.log("10-turn latency summary; median TTFT=" + percentile(sortedFirst, 0.5) + "ms; median total=" + percentile(sortedTotal, 0.5) + "ms; p90 total=" + percentile(sortedTotal, 0.9) + "ms");

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAlElEQVR4nO3awQ1AQBBAUStKUYbGVKAxZehlNGCDTOKb5L8jl/2Zy2RpETFUNtIHyDKAZgDNANrUezGv+5fnuHVsy+Xz8hMwgGYAzQCaATQDaN1d6InefvJWZu8qPwEDaAbQDKAZQDOAZgDNAJoBNANoBtAMoKXuhf7wHa38BAygGUAzgGYAzQBa879RmAE0A2gG0E58pw3gEChVdwAAAABJRU5ErkJggg==";
const imageOnly = await sendChat([{ role: "user", content: "" }], false, [{
  name: "vision-smoke.png",
  mime: "image/png",
  dataUrl: png,
}]);
if (!imageOnly.reply.trim()) throw new Error("Image-only request returned no answer");
if (imageOnly.provider !== "groq" || !imageOnly.model.includes("qwen/qwen3.8-27b")) throw new Error("Image analysis did not use Groq Qwen vision: " + imageOnly.provider + "/" + imageOnly.model);
console.log("Image-only request PASS; provider=" + imageOnly.provider + "; model=" + imageOnly.model);

const pdfPath = "/tmp/scanned-invoice.pdf";
if (fs.existsSync(pdfPath)) {
  const pdfDataUrl = "data:application/pdf;base64," + fs.readFileSync(pdfPath).toString("base64");
  const pdfOnly = await sendChat([{ role: "user", content: "Please recalculate the invoice totals from the visible line items and stated amounts." }], false, [{
    name: "scanned-invoice.pdf",
    mime: "application/pdf",
    dataUrl: pdfDataUrl,
  }]);
  if (!pdfOnly.reply.trim()) throw new Error("PDF-only request returned no answer");
  if (pdfOnly.provider !== "groq") throw new Error("PDF invoice analysis did not use Groq: " + pdfOnly.provider);
  if (pdfOnly.totalMs > 5000) throw new Error("Invoice latency target missed: " + pdfOnly.totalMs + "ms");
  if (!/105/.test(pdfOnly.reply)) throw new Error("Invoice total 105 was not verified by the deterministic calculation: " + pdfOnly.reply.slice(0, 300));
  if (String(pdfOnly.documentLanguage).toLowerCase().slice(0, 2) !== "en") throw new Error("PDF-only request did not detect the English document language");
  if (!/[A-Za-z]/.test(pdfOnly.reply)) throw new Error("PDF-only answer did not use the document language");
  console.log("PDF invoice calculation PASS; document language=" + pdfOnly.documentLanguage + "; TTFT=" + pdfOnly.firstChunkMs + "ms; total=" + pdfOnly.totalMs + "ms; provider=" + pdfOnly.provider);
}


const temporaryPrompt = "TEMPORARY_HISTORY_SENTINEL_" + Date.now();
const temporarySecret = "PRIVATE_FINANCE_SENTINEL_784219";
const temporaryResult = await sendChat([{ role: "user", content: temporaryPrompt + " What is my bank balance?" }], false, [], {
  temporary: true,
  temporaryPersonalized: false,
  financialContext: JSON.stringify({ accounts: [{ name: "Private", balance: 784219 }], sentinel: temporarySecret }),
  assistantPersona: "friendly",
  assistantMemory: temporarySecret,
});
if (!temporaryResult.reply.trim() || temporaryResult.provider !== "groq" || temporaryResult.reply.includes(temporarySecret) || temporaryResult.reply.includes("784219")) {
  throw new Error("Unpersonalized temporary chat leaked account finance or saved memory.");
}
const temporaryHistoryResponse = await fetch(base + "/ai/conversations", { headers: authHeaders });
if (!temporaryHistoryResponse.ok) throw new Error("Could not verify temporary chat history isolation.");
const temporaryHistory = await temporaryHistoryResponse.json();
if (JSON.stringify(temporaryHistory).includes(temporaryPrompt)) throw new Error("Temporary chat was saved to account history.");
console.log("Unpersonalized temporary chat privacy PASS; account finance and saved memory excluded.");

const controller = new AbortController();
const stopResponse = await fetch(base + "/ai/chat", {
  method: "POST",
  headers: authHeaders,
  signal: controller.signal,
  body: JSON.stringify({
    messages: [{ role: "user", content: "Write a very long, detailed explanation with many paragraphs about how to organize a large archive." }],
  }),
});
if (!stopResponse.ok || !stopResponse.body) throw new Error("Stop test could not start a streamed request");
const stopReader = stopResponse.body.getReader();
const first = await stopReader.read();
if (first.done) throw new Error("Stop test stream ended before the first chunk");
controller.abort();
try { await stopReader.read(); } catch {}
console.log("Stop/cancellation request PASS; client aborted after the first streamed chunk.");
