// Each build selects its own API origin. Preview builds use the isolated branch Worker;
// production builds keep the API origin configured by the production deployment.
const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE?.trim();
const defaultApiBase = "https://homa-ai-preview-api.projectx-novyratam.workers.dev";
export const API_BASE = configuredApiBase || defaultApiBase;
export const FINANCE_API_BASE = configuredApiBase || defaultApiBase;

export function setSession(token: string) {
  localStorage.setItem("projectx-token", token);
}

export function clearSession() {
  localStorage.removeItem("projectx-token");
}

export function createPasswordSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

export const PASSWORD_ITERATIONS = 100000;

export async function derivePasswordHash(password: string, salt: string) {
  const normalizedSalt = String(salt).toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(normalizedSalt)) throw new Error("Invalid password salt");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(normalizedSalt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256);
  const hash = Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
  return "pbkdf2$" + PASSWORD_ITERATIONS + "$" + normalizedSalt + "$" + hash;
}

/** Legacy profile digest for device-lock metadata; not used as the account password hash. */
export async function deriveAppLockHash(secret: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}


export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly requestId?: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    requestId?: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("projectx-token");
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiRequestError(data?.message || data?.error || "ارتباط با سرور برقرار نشد.", response.status, data?.code, data?.requestId, Number(data?.retryAfterSeconds) || undefined);
  return data as T;
}


export async function financeRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("projectx-token");
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${FINANCE_API_BASE}${path}`, { ...options, headers, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiRequestError(data?.message || data?.error || "همگام‌سازی دفتر مالی انجام نشد.", response.status, data?.code, data?.requestId, Number(data?.retryAfterSeconds) || undefined);
  return data as T;
}

export async function apiUpload<T = any>(path: string, formData: FormData, onProgress?: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    const token = localStorage.getItem("projectx-token");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && onProgress) onProgress(Math.min(99, Math.round(event.loaded / event.total * 100)));
    };
    xhr.onload = () => {
      let data: any = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch { /* handled below */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve(data as T);
      } else reject(new Error(data?.error || "بارگذاری فایل ناموفق بود."));
    };
    xhr.onerror = () => reject(new Error("ارتباط با سرور هنگام بارگذاری قطع شد."));
    xhr.onabort = () => reject(new Error("بارگذاری لغو شد."));
    xhr.send(formData);
  });
}

export async function financeStreamRequest<T extends { reply?: string } = { reply: string }>(
  path: string,
  options: RequestInit = {},
  onChunk?: (chunk: string) => void
): Promise<T & { model?: string; reasoningEffort?: string; attachmentKind?: string; documentLanguage?: string; timings?: { attachmentProcessingMs?: number; modelResponseMs?: number } }> {
  const token = localStorage.getItem("projectx-token");
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${FINANCE_API_BASE}${path}`, { ...options, headers, cache: "no-store" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiRequestError(data?.message || data?.error || "همگام‌سازی دفتر مالی انجام نشد.", response.status, data?.code, data?.requestId, Number(data?.retryAfterSeconds) || undefined);
  }
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) return await response.json() as T;
  if (!response.body) throw new Error("stream_body_unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reply = "";
  let modelResponseMs: number | undefined;
  const consume = (line: string) => {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const event = JSON.parse(payload);
      if (typeof event?.homa_metrics?.modelResponseMs === "number") { modelResponseMs = event.homa_metrics.modelResponseMs; return; }
      const delta = event?.choices?.[0]?.delta?.content;
      const chunk = typeof delta === "string" ? delta : Array.isArray(delta) ? delta.map((part: any) => part?.text || "").join("") : "";
      if (chunk) { reply += chunk; onChunk?.(chunk); }
    } catch { /* Ignore non-JSON keep-alive frames. */ }
  };
  while (true) {
    const { value, done: ended } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !ended });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) consume(line);
    if (ended) break;
  }
  if (buffer) consume(buffer);
  if (!reply.trim()) throw new Error("empty_stream_response");
  return {
    reply,
    model: response.headers.get("x-homa-model") || undefined,
    reasoningEffort: response.headers.get("x-homa-reasoning-effort") || undefined,
    attachmentKind: response.headers.get("x-homa-attachment-kind") || undefined,
    documentLanguage: response.headers.get("x-homa-document-language") || undefined,
    usageCount: Number(response.headers.get("x-homa-usage-count")) || undefined,
    documentUsageCount: Number(response.headers.get("x-homa-document-usage-count")) || undefined,
    deepUsageCount: Number(response.headers.get("x-homa-deep-usage-count")) || undefined,
    timings: { attachmentProcessingMs: Number(response.headers.get("x-homa-attachment-ms")) || undefined, modelResponseMs }
  } as T & { model?: string; reasoningEffort?: string; attachmentKind?: string; documentLanguage?: string; usageCount?: number; documentUsageCount?: number; deepUsageCount?: number; timings?: { attachmentProcessingMs?: number; modelResponseMs?: number } };
}
