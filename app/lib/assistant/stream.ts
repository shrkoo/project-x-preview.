import { API_BASE as PRODUCTION_API_BASE } from "../api";

const PREVIEW_API_BASE = process.env.NEXT_PUBLIC_API_BASE || "https://novyra-preview-api.projectx-novyratam.workers.dev";
function assistantApiBase(): string {
  const hostname = typeof window === "undefined" ? "" : window.location.hostname;
  return hostname.endsWith(".homa-ai.pages.dev") && hostname !== "homa-ai.pages.dev" ? PREVIEW_API_BASE : PRODUCTION_API_BASE;
}
import { cleanAssistantText } from "./format";

export type AssistantStreamResult = {
  reply: string;
  remainingToday?: number;
  remainingDeepToday?: number | null;
  remainingImagesToday?: number | null;
};

export async function streamAssistantChat(
  payload: Record<string, unknown>,
  signal: AbortSignal,
  onText: (partial: string) => void
): Promise<AssistantStreamResult> {
  const token = localStorage.getItem("projectx-token");
  const headers = new Headers({ "Content-Type": "application/json", "Accept": "text/event-stream" });
  if (token) headers.set("Authorization", "Bearer " + token);
  const response = await fetch(assistantApiBase() + "/ai/chat", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal,
    cache: "no-store"
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(String(data?.error || "ارتباط با دستیار برقرار نشد."));
  }
  const contentType = response.headers.get("content-type") || "";
  if (!response.body || !contentType.includes("text/event-stream")) {
    const data = await response.json().catch(() => ({}));
    const reply = cleanAssistantText(String(data?.reply || ""));
    if (!reply) throw new Error("پاسخ معتبری از دستیار دریافت نشد.");
    onText(reply);
    return { reply, remainingToday: data?.remainingToday, remainingDeepToday: data?.remainingDeepToday, remainingImagesToday: data?.remainingImagesToday };
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let remainingToday: number | undefined;
  let remainingDeepToday: number | null | undefined;
  let remainingImagesToday: number | null | undefined;
  const consume = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payloadText = trimmed.slice(5).trim();
    if (!payloadText || payloadText === "[DONE]") return;
    let event: any;
    try { event = JSON.parse(payloadText); } catch { return; }
    if (event.error) throw new Error(String(event.error));
    if (typeof event.delta === "string" && event.delta) {
      reply += event.delta;
      onText(cleanAssistantText(reply));
    }
    if (event.done) {
      if (typeof event.remainingToday === "number") remainingToday = event.remainingToday;
      if (typeof event.remainingDeepToday === "number" || event.remainingDeepToday === null) remainingDeepToday = event.remainingDeepToday;
      if (typeof event.remainingImagesToday === "number" || event.remainingImagesToday === null) remainingImagesToday = event.remainingImagesToday;
    }
  };
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      const lines = buffer.split(/\r?\n/u);
      buffer = lines.pop() || "";
      for (const line of lines) consume(line);
    }
    buffer += decoder.decode();
    if (buffer) consume(buffer);
  } finally {
    reader.releaseLock();
  }
  const finalReply = cleanAssistantText(reply);
  if (!finalReply) throw new Error("پاسخ جریانی خالی بود.");
  return { reply: finalReply, remainingToday, remainingDeepToday, remainingImagesToday };
}
