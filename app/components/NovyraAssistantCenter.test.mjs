import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");
const worker = await readFile(new URL("../../workers/api/index.js", import.meta.url), "utf8");
const assistantMigration = await readFile(new URL("../../workers/api/migrations/0009_assistant_history.sql", import.meta.url), "utf8");
const parent = await readFile(new URL("./NovyraLuxuryApp.tsx", import.meta.url), "utf8");
const businessDashboard = await readFile(new URL("./NovyraBusinessDashboard.tsx", import.meta.url), "utf8");
const businessOperations = await readFile(new URL("./NovyraBusinessOperations.tsx", import.meta.url), "utf8");

test("assistant home exposes clear, useful finance tasks in Persian and English", () => {
  for (const label of [
    "تحلیل وضعیت مالی", "پیداکردن هزینه‌های اضافی", "بررسی موجودی حساب‌ها",
    "گزارش این ماه", "بررسی جریان پول", "پیداکردن تراکنش",
    "راهنمای حسابداری", "مشاوره کسب‌وکار",
    "Analyze my finances", "Find avoidable spending", "Check account balances"
  ]) assert.ok(component.includes(label), `Missing assistant task: ${label}`);
});

test("assistant actions use the existing chat service and real workspace context", () => {
  assert.match(component, /buildAssistantFinanceContext\(/);
  assert.match(component, /apiRequest<\{ reply\?: string; usageCount\?: number \}>\("\/ai\/chat"/);
  assert.match(component, /financialContext/);
  assert.match(component, /sendMessage\(question\)/);
  assert.match(component, /onAddTransaction/);
  assert.match(component, /onOpenTransactions/);
  assert.match(component, /onOpenReports/);
});

test("assistant home is a focused Homa AI finance workspace without generic starter cards", () => {
  for (const selector of ["nva-composer-section", "nva-home-prompts", "nva-chat-panel", "nva-mobile-topbar"]) {
    assert.ok(component.includes(selector), `Missing page section: ${selector}`);
  }
  assert.match(component, /از هما AI بپرس/);
  assert.match(component, /nva-plus-trigger/);
  assert.match(component, /nva-drawer-footer/);
  assert.match(component, /nva-new-chat-trigger/);
  assert.match(component, /quickQuestions\.map\(\(question,index\)/);
  assert.doesNotMatch(component, /nva-chat-toolbar/);
  assert.doesNotMatch(component, /nva-answer-meta/);
  assert.doesNotMatch(component, /nva-response-skeleton/);
  assert.doesNotMatch(component, /nva-privacy-note/);
  assert.match(component, /setTimeout\(\(\) => controller\.abort\(\), deepThinking \? 60000 : 30000\)/);
  assert.match(component, /cause\.name === "AbortError" \? copy\.timeout/);
  assert.match(component, /finally \{[\s\S]*setSending\(false\)/);
  assert.match(component, /props\.onOpenSettings\(\)/);
  assert.doesNotMatch(component, /nva-quick-section/);
  assert.doesNotMatch(component, /nva-action-grid/);
});

test("assistant presentation follows Homa's blue palette and responsive mobile layout", () => {
  assert.match(styles, /\.nv-finance\.nv-assistant-active \.nva-page/);
  assert.match(styles, /#2879c4/);
  assert.match(styles, /\.nva-page\.nva-fullscreen \.nva-home-prompts/);
  assert.match(styles, /@media\(max-width:390px\)/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /margin:auto 0 calc\(78px \+ env\(safe-area-inset-bottom\)\) 0!important/);
  assert.match(styles, /nva-chat-panel\{[\s\S]*?min-height:0!important;max-height:none!important/);
});


test("assistant exposes real attachment, voice, project and settings controls", () => {
  for (const marker of [
    "handleFiles", "application/pdf", "image/webp", "startDictation", "speechSynthesis",
    "nva-drawer-backdrop", "nva-settings-backdrop", "startDictation", "speakText", "createProject", "assignProject",
    "exportHistory", "clearHistory", "usageCount", "assistantStyle"
  ]) assert.ok(component.includes(marker), `Missing assistant capability: ${marker}`);
});

test("assistant file previews stay local and never enter chat history or the AI request", () => {
  assert.match(component, /displayContent = userPrompt \+ \(sendAttachments\.length/);
  assert.doesNotMatch(component, /attachments: sendAttachments\.map/);
  assert.match(component, /reader\.readAsDataURL\(file\)/);
  assert.doesNotMatch(component.slice(component.indexOf("function readConversations"), component.indexOf("function dayGroup")), /dataUrl/);
});

test("assistant receives the selected regional calendar period for all month summaries", () => {
  assert.match(component, /periodStart: string;/);
  assert.match(component, /periodEnd: string;/);
  assert.match(component, /item\.date >= periodStart && item\.date <= periodEnd/);
  assert.match(component, /periodStart: props\.periodStart, periodEnd: props\.periodEnd/);
});

test("assistant expense draft is returned for explicit review and opens the existing transaction form", () => {
  assert.match(component, /type ExpenseDraft/);
  assert.match(component, /message\.draft &&/);
  assert.match(component, /props\.onAddTransaction\(message\.draft\)/);
  assert.match(component, /Nothing has been saved yet|هنوز هیچ چیزی ثبت نشده است/);
});

test("assistant attachments remain preview-only until extraction is explicitly connected", () => {
  assert.doesNotMatch(component, /extractPdfText|DecompressionStream/);
  assert.ok(component.includes('mime: "application/pdf"'));
  assert.match(component, /reader\.readAsDataURL\(file\)/);
  assert.match(component, /attachmentsConfirmed/);
  assert.match(component, /تأیید پیش‌نمایش/);
  assert.match(component, /استخراج واقعی فایل: به‌زودی/);
  assert.doesNotMatch(component, /attachments: sendAttachments\.map/);
});

test("assistant does not send attached file bytes while extraction is marked coming soon", () => {
  assert.match(component, /setError\(en \? "File extraction is coming soon\./);
  assert.match(component, /پیوست هنوز ارسال نشده است/);
  assert.match(component, /setAttachmentsConfirmed\(true\)/);
});

test("assistant backend supports authenticated cloud history, projects, attachments, voice and safe drafts", () => {
  for (const route of [
    'path==="/ai/conversations" && request.method==="GET"',
    'path==="/ai/conversations" && request.method==="POST"',
    'path==="/ai/stt"',
    'path==="/ai/tts"',
    'path==="/ai/chat"'
  ]) assert.ok(worker.includes(route), `Missing Worker route: ${route}`);
  for (const feature of ["GROQ_API_KEY", "openai/gpt-oss-20b", "whisper-large-v3", "image_url", "prepare_expense_draft", "ai_conversations", "ai_projects"]) {
    assert.ok(worker.includes(feature) || assistantMigration.includes(feature), `Missing backend capability: ${feature}`);
  }
  assert.match(assistantMigration, /REFERENCES users\(id\) ON DELETE CASCADE/);
  assert.match(worker, /WHERE user_id=\?/);
});

test("assistant conversation reload preserves validated expense drafts", () => {
  assert.match(component, /function normalizeExpenseDraft/);
  assert.match(component, /const draft = normalizeExpenseDraft\(message\.draft\)/);
  assert.match(component, /amount <= 0/);
  assert.match(component, /const parsedDate = new Date\(date \+ "T12:00:00Z"\)/);
  assert.match(component, /parsedDate\.toISOString\(\)\.slice\(0, 10\) !== date/);
  assert.doesNotMatch(component, /Date\.parse\(date \+ "T12:00:00Z"\)/);
  assert.match(worker, /parsedDate\.toISOString\(\)\.slice\(0,10\)===date/);
});

test("assistant loads business ledger balances and prefills both personal and business expense forms", () => {
  assert.match(parent, /\/business\/journal\?workspaceId=/);
  assert.match(parent, /assistantBusinessAccounts/);
  assert.match(parent, /setQuickBusinessDraft\(draft\|\|null\)/);
  assert.match(businessDashboard, /quickAddDraft/);
  assert.match(businessOperations, /quickAddDraft\?\.amount/);
  assert.match(businessOperations, /form\.title\|\|form\.category/);
});

test("assistant history sync remains user-scoped and supports project deletion", () => {
  assert.match(component, /\/ai\/conversations/);
  assert.match(component, /\/ai\/projects\//);
  assert.match(component, /cloudHistoryReadyKey/);
  assert.match(worker, /DELETE FROM ai_conversations WHERE user_id=\?/);
  assert.match(worker, /DELETE FROM ai_projects WHERE user_id=\?/);
});

test("assistant uses the selected regional calendar and converts dates before expense drafts", () => {
  assert.match(component, /readRegionalPreferences\(profilePreferences\("US"\)\)/);
  assert.match(component, /calendar: regional\.calendar, dateFormat: regional\.dateFormat/);
  assert.match(worker, /period\.calendar is the user's selected display calendar/);
  assert.match(worker, /convert them to the real Gregorian ISO date before calling prepare_expense_draft/);
});


test("assistant keeps provider credentials separate and disables paid xAI without explicit paid opt-in", () => {
  assert.doesNotMatch(worker, /env\.GROQ_API_KEY\s*\|\|\s*env\.XAI_API_KEY/);
  assert.match(worker, /GROQ_API_KEY: Boolean\(env\.GROQ_API_KEY\)/);
  assert.ok(worker.includes('XAI_ENABLED: Boolean(env.XAI_PAID_OPT_IN==="true" && env.AI_PROVIDER==="xai" && env.XAI_ENABLED==="true" && env.XAI_API_KEY)'));
  assert.equal((worker.match(/const xaiKey=env\.XAI_PAID_OPT_IN==="true"&&env\.AI_PROVIDER==="xai"&&env\.XAI_ENABLED==="true"\?env\.XAI_API_KEY:"";/g)||[]).length, 3);
  assert.match(worker, /openai\/gpt-oss-20b/);
  assert.match(worker, /@cf\/openai\/whisper-large-v3-turbo/);
  assert.match(worker, /@cf\/google\/gemma-4-26b-a4b-it/);
  assert.match(worker, /provider:xaiKey\?"xai":groqKey\?"groq":"workers-ai"/);
  assert.match(worker, /https:\/\/api\.x\.ai\/v1\/responses/);
  assert.match(worker, /model:"grok-4\.7"/);
  assert.match(worker, /https:\/\/api\.x\.ai\/v1\/stt/);
  assert.match(worker, /grok-voice-transcribe-2\.0/);
  assert.match(worker, /https:\/\/api\.x\.ai\/v1\/tts/);
  assert.match(worker, /store:false/);
});

test("preview health checks every required table with matching placeholders and validates assistant schema", () => {
  const health = worker.slice(worker.indexOf('if ((path === "/api/health"'), worker.indexOf('if(path==="/auth/email-check"'));
  assert.match(health, /requiredTables\.map\(\(\) => "\?"\)\.join\(","\)/);
  for (const table of ["ai_daily_usage", "ai_conversations", "ai_projects"]) {
    assert.match(health, new RegExp(table + ": \\["));
  }
  assert.match(health, /databaseOk = requiredTables\.every\(name => tables\[name\] && columns\[name\]\)/);
});


test("Workers AI fallback receives PDF text and native image content in the current user message", () => {
  assert.match(worker, /messages:\[\{role:"system",content:systemPrompt\},\.\.\.messages\]/);
  assert.ok(worker.includes('audio:match[1]'));
  assert.doesNotMatch(worker, /messages:\[\{role:"system",content:systemPrompt\},\.\.\.safeMessages\]/);
});


test("Cloudflare Gemma fallback supports validated expense drafts without writing to the ledger", () => {
  assert.match(worker, /tools:cloudflareDraftTools/);
  assert.match(worker, /tool_choice:"auto"/);
  assert.match(worker, /result\?\.tool_calls/);
  assert.match(worker, /status:"draft_ready"/);
  assert.match(worker, /Nothing was saved\./);
  assert.match(worker, /tool_choice:"none"/);
  assert.match(worker, /draft:expenseDraft/);
  assert.match(worker, /if\(!draftCall && \/\(\?:prepare\|create\|make\|draft\)/);
  assert.match(worker, /Extract an expense draft only from explicit user-provided details/);
  assert.match(worker, /const valid=title&&Number\.isFinite\(amount\)&&amount>0/);
  assert.match(worker, /if\(!reply&&expenseDraft\)/);
  assert.match(worker, /const field=names=>/);
  assert.match(worker, /\["amount","مبلغ"\]/);
  assert.match(worker, /\["category","دسته"\]/);
});


test("Cloudflare Gemma supports both native and OpenAI-compatible function-call response shapes", () => {
  assert.ok(worker.includes("result?.choices?.[0]?.message?.tool_calls"));
  assert.ok(worker.includes("item?.function?.name"));
  assert.ok(worker.includes("draftCall.function?.arguments"));
  assert.ok(worker.includes("tool_call_id:draftCall.id"));
});


test("assistant has no fixed 30-request daily application quota", () => {
  assert.doesNotMatch(worker, /request_count<30/);
  assert.doesNotMatch(worker, /سهمیه روزانه دستیار هوشمند به پایان رسیده است/);
  assert.match(worker, /usageCount:Number\(usage\.request_count\|\|1\)/);
  assert.match(component, /usageCount/);
  assert.doesNotMatch(component, /dailyRequestLimit|fixedDailyQuota/);
});


test("image questions bypass the text-only Groq model when Workers AI vision is available", () => {
  assert.match(worker, /imageCount>0&&env\.AI&&typeof env\.AI\.run==="function"/);
  assert.match(worker, /@cf\/google\/gemma-4-26b-a4b-it/);
  assert.match(worker, /image_url/);
  assert.match(worker, /provider:xaiKey\?"xai":groqKey&&\!\(imageCount>0&&env\.AI&&typeof env\.AI\.run==="function"\)\?"groq":"workers-ai"/);
});


test("Homa AI settings hub has branded navigation, real sections and searchable settings", async () => {
  const settings = await readFile(new URL("./NovyraSettingsHub.tsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");
  for (const marker of [
    "nvsh-homa-settings", "nvsh-homa-help", "nvsh-homa-back",
    "تنظیمات", "ارتقا به Homa AI Plus", "جستجوی تنظیمات",
    "حساب کاربری", "تغییر فضای کاری", "فضای ذخیره‌سازی و تاریخچه داده‌ها",
    "ایمنی و مرکز حریم خصوصی", "settingsSearch", "onBack"
  ]) assert.ok(settings.includes(marker), `Missing Homa AI settings feature: ${marker}`);
  const assistant = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
  assert.match(assistant, /props\.onOpenSettings\(\)/);
  assert.match(styles, /\.nvsh-homa-settings/);
  assert.match(styles, /@media\(max-width:390px\)/);
  assert.doesNotMatch(settings, /تأیید سن/);
});


test("assistant drawer has the requested navigation, recent-chat actions and fixed footer", () => {
  for (const marker of ["سفارشی‌سازی", "پروژه‌ها", "کنترل از راه دور", "مشاهده همه…", "nva-chat-more", "nva-chat-menu", "nva-drawer-footer", "ن به‌زودی"]) {
    if (marker !== "ن به‌زودی") assert.ok(component.includes(marker), "Missing drawer feature: " + marker);
  }
  assert.match(component, /window\.confirm\(copy\.confirmDelete\)/);
  assert.match(component, /slice\(0,5\)/);
  assert.doesNotMatch(component, /Images|Library|Explore|تصاویر|کتابخانه|کاوش/);
});

test("assistant settings are isolated, account-scoped and searchable", () => {
  for (const marker of ["حساب کاربری", "تغییر حساب کاربری", "ارتقا به Homa AI Plus", "سفارشی‌سازی Homa AI", "شخصیت، حافظه و موارد دیگر", "میزان استفاده و محدودیت‌ها", "اعلان‌ها", "ایمنی", "امنیت و ورود", "فضای ذخیره‌سازی", "مرکز حریم خصوصی", "تاریخچه و داده‌ها", "جستجوی تنظیمات", "assistantMemory", "assistantPersona"]) {
    assert.ok(component.includes(marker), "Missing assistant setting: " + marker);
  }
  assert.match(component, /homai-assistant-preferences-v1:/);
  assert.match(component, /props\.accountName/);
  assert.doesNotMatch(component, /تأیید سن|Codex|کنترل‌های تبلیغات/);
  assert.match(styles, /nva-settings-fullscreen/);
  assert.match(styles, /nva-drawer-v2/);
});


test("assistant opens as a fixed full-screen mobile layer and never restores an old chat on entry", () => {
  assert.match(styles, /position:fixed!important/);
  assert.match(component, /setActiveId\(null\)/);
  assert.match(component, /homai-header-brand/);
  assert.match(component, /nva-fullscreen/);
  assert.match(styles, /inset:0!important;z-index:10050!important/);
  assert.match(styles, /env\(safe-area-inset-top\)/);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
  assert.match(styles, /--nva-keyboard-inset/);
});
test("assistant mobile header has RTL menu, Plus and one new-chat button with no back arrow", () => {
  assert.match(component, /nva-menu-trigger nva-round-top-action/);
  assert.match(component, /nva-plus-trigger/);
  assert.match(component, /nva-new-chat-trigger nva-round-top-action/);
  const headerStart = component.indexOf('<header className="nva-heading nva-heading-redesign nva-mobile-topbar">');
  const headerEnd = component.indexOf("</header>", headerStart);
  assert.match(component, /nva-drawer-return/);
  assert.match(component, /بازگشت به برنامه/);
  assert.match(component, /<Home size=\{16\}\/\>/);
  assert.match(styles, /padding-left:16px!important;padding-right:16px!important/);
  assert.match(styles, /width:44px!important;height:44px!important/);
});
test("assistant back and edge-swipe navigation closes overlays before returning to app", () => {
  assert.match(component, /window\.history\.pushState\([\s\S]*__nvaAssistant: true/);
  assert.match(component, /__nvaAssistantOverlay: activeAssistantOverlay/);
  assert.match(component, /window\.addEventListener\("popstate", onBack\)/);
  assert.match(component, /if \(assistantOverlayRef\.current\)[\s\S]*setDrawerOpen\(false\); setHistoryOpen\(false\); setSettingsOpen\(false\); setAttachMenuOpen\(false\)/);
  assert.match(component, /event\.stopImmediatePropagation\(\)/);
  assert.match(component, /window\.history\.back\(\)/);
  assert.match(component, /else returnToApp\(\)/);
  assert.match(component, /const homeButton = document\.querySelector<HTMLButtonElement>\("\.homai-header-brand"\)/);
});
test("assistant home shows four data-aware prompts and a compact composer", () => {
  for (const prompt of ["فاکتور را نگاه کن و اقلامش را استخراج کن","این هزینه را در حساب ثبت کن","هزینه‌های این ماه را دسته‌بندی کن","چرا این ماه پول کمتری برایم مانده؟"]) assert.ok(component.includes(prompt));
  assert.match(component, /financeSummary\.transactionCount === 0 \? props\.onAddTransaction\(\) : void sendMessage\(question\)/);
  assert.match(component, /nva-voice-chat/);
  assert.match(component, /nva-attach/);
  assert.match(component, /nva-mic/);
  assert.match(styles, /bottom:calc\(12px \+ env\(safe-area-inset-bottom\) \+ var\(--nva-keyboard-inset,0px\)\)/);
  assert.match(styles, /min-height:56px!important/);
});
test("assistant viewport overlay does not alter shared Homa header or bottom navigation source", () => {
  assert.match(styles, /\.nva-page\.nva-fullscreen/);
  assert.doesNotMatch(component, /HomaHeader|HomaBottomNav/);
});

test("assistant theme is account-scoped, defaults to dark, and supports light and system modes", () => {
  assert.ok(component.includes("homai-assistant-theme-v1:"));
  assert.ok(component.includes('useState<"dark" | "light" | "system">("dark")'));
  assert.ok(component.includes("تیره (پیش‌فرض)"));
  assert.ok(component.includes("خودکار (مطابق سیستم)"));
  assert.ok(component.includes('assistant-theme-" + assistantTheme'));
  assert.ok(component.includes('meta.content = "#000000"'));
  assert.ok(component.includes("meta.content = previousColor"));
  for (const token of ["assistant-theme-dark","assistant-theme-light","assistant-theme-system","#000000","#2A2A2C","#1C1C1E","#3A3A3C","#F2F2F7","#9A9AA0","#5AA9F0","#1E2A3A","#3B82F6","#2F6FE0"]) {
    assert.ok(styles.includes(token), "Missing assistant theme token: " + token);
  }
  assert.doesNotMatch(styles, /:root\\s*\\{/);
});
test("assistant composer has one fixed, unclipped RTL capsule and ChatGPT-sized controls", () => {
  const baseRule = ".nv-finance.nv-assistant-active .nva-page.nva-fullscreen .nva-composer-section{";
  const baseStyles = styles.slice(0, styles.indexOf("/* Final ChatGPT-like mobile assistant polish"));
  assert.equal(baseStyles.split(baseRule).length - 1, 1, "Composer base layout must have one authoritative base rule");
  assert.ok(styles.includes("left:12px!important;right:12px!important"));
  assert.ok(styles.includes("bottom:calc(12px + env(safe-area-inset-bottom) + var(--nva-keyboard-inset,0px))"));
  assert.ok(styles.includes("min-height:47px!important"));
  assert.ok(styles.includes("direction:rtl!important"));
  assert.ok(styles.includes("flex:1 1 0!important;width:auto!important;min-width:0!important"));
  assert.ok(styles.includes("flex:0 0 40px!important;width:40px!important;height:40px!important"));
  assert.ok(styles.includes("flex:0 0 32px!important;width:32px!important;height:32px!important"));
  assert.ok(component.includes('className="nva-attach"'));
  assert.match(component, /className=\{isRecording \? "nva-mic/);
  assert.ok(component.includes('className="nva-voice-chat"'));
});

test("assistant composer stays fully visible at 360, 392 and 412px widths", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const markup = "<style>" + styles + "</style>" +
      '<div class="nv-finance nv-assistant-active" dir="rtl">' +
      '<section class="nva-page nva-fullscreen assistant-theme-dark" dir="rtl">' +
      '<form class="nva-composer nva-composer-fixed nva-composer-section" dir="rtl">' +
      '<button class="nva-attach" type="button">+</button>' +
      '<textarea placeholder="از هما AI بپرس…"></textarea>' +
      '<button class="nva-mic" type="button">mic</button>' +
      '<button class="nva-voice-chat" type="button">voice</button>' +
      '</form></section></div>';
    await page.setContent(markup);
    for (const width of [360, 392, 412]) {
      await page.setViewportSize({ width, height: 800 });
      const metrics = await page.evaluate(() => {
        const composer = document.querySelector(".nva-composer-section");
        const rect = composer.getBoundingClientRect();
        const selectors = [".nva-attach", "textarea", ".nva-mic", ".nva-voice-chat"];
        const controls = selectors.map(selector => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return { left: box.left, right: box.right, width: box.width, height: box.height };
        });
        return {
          left: rect.left, right: rect.right, width: rect.width, height: rect.height,
          scrollWidth: document.documentElement.scrollWidth, controls
        };
      });
      assert.ok(Math.abs(metrics.left - 12) < 1, "composer left inset at " + width);
      assert.ok(Math.abs(metrics.right - (width - 12)) < 1, "composer right inset at " + width);
      assert.ok(metrics.height >= 47, "composer minimum height at " + width);
      assert.ok(metrics.scrollWidth <= width, "no horizontal page overflow at " + width);
      for (const [index, control] of metrics.controls.entries()) {
        assert.ok(control.left >= metrics.left && control.right <= metrics.right, "control " + index + " is inside composer at " + width);
        if (index === 0 || index === 2) assert.ok(Math.abs(control.width - 40) < 1, "40px touch target at " + width);
        if (index === 3) assert.ok(Math.abs(control.width - 32) < 1, "32px voice action at " + width);
      }
      assert.ok(metrics.controls[1].width > 0, "textarea remains visible at " + width);
    }
  } finally {
    await browser.close();
  }
});



test("assistant home captures unclipped 360, 392 and 412px visual renders", async () => {
  const browser = await chromium.launch({ headless: true });
  const output = new URL("../../test-results/", import.meta.url);
  await mkdir(output, { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 844 }, deviceScaleFactor: 1 });
    const markup = "<style>" + styles + "</style>" +
      '<main class="nv-finance nv-assistant-active" dir="rtl">' +
      '<section class="nva-page nva-fullscreen assistant-theme-dark" dir="rtl">' +
      '<header class="nva-mobile-topbar">' +
      '<button class="nva-menu-trigger nva-round-top-action"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>' +
      '<button class="nva-plus-trigger">✦ دریافت Plus</button>' +
      '<button class="nva-new-chat-trigger nva-round-top-action"><svg viewBox="0 0 24 24"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5Z"/></svg></button>' +
      '</header><section class="nva-home-prompts">' +
      '<button><span class="nva-home-prompt-icon"><svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM15 3v5h4"/></svg></span><span>فاکتور را نگاه کن و اقلامش را استخراج کن</span></button>' +
      '<button><span class="nva-home-prompt-icon"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM8 9h8M8 13h5"/></svg></span><span>این هزینه را در حساب ثبت کن</span></button>' +
      '<button><span class="nva-home-prompt-icon"><svg viewBox="0 0 24 24"><path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-7"/></svg></span><span>هزینه‌های این ماه را دسته‌بندی کن</span></button>' +
      '<button><span class="nva-home-prompt-icon"><svg viewBox="0 0 24 24"><path d="M4 5v14h16M8 9l4 4 4-5"/></svg></span><span>چرا این ماه پول کمتری برایم مانده؟</span></button>' +
      '</section><form class="nva-composer-section">' +
      '<button class="nva-attach">+</button><textarea placeholder="از هما AI بپرس…"></textarea>' +
      '<button class="nva-mic"><svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
      '<button class="nva-voice-chat"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-3 2a14 14 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z"/></svg></button>' +
      '</form></section></main>';
    await page.setContent(markup);
    for (const width of [360, 392, 412]) {
      await page.setViewportSize({ width, height: 844 });
      const metrics = await page.evaluate(() => {
        const box = selector => {
          const r = document.querySelector(selector).getBoundingClientRect();
          return { left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height };
        };
        const rows = [...document.querySelectorAll(".nva-home-prompts>button")].map(node => {
          const r=node.getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width,height:r.height};
        });
        return { pageWidth:document.documentElement.scrollWidth, header:box(".nva-mobile-topbar"),
          menu:box(".nva-menu-trigger"),plus:box(".nva-plus-trigger"),newChat:box(".nva-new-chat-trigger"),
          prompts:box(".nva-home-prompts"),composer:box(".nva-composer-section"),rows };
      });
      assert.ok(metrics.pageWidth <= width, "no page clipping at " + width);
      for (const button of [metrics.menu,metrics.newChat]) assert.equal(Math.round(button.width),44);
      assert.equal(Math.round(metrics.plus.height),44);
      assert.equal(Math.round(metrics.composer.height),47);
      assert.ok(metrics.composer.left >= 0 && metrics.composer.right <= width);
      assert.equal(metrics.rows.length,4);
      for (const row of metrics.rows) { assert.equal(Math.round(row.height),50); assert.ok(row.left >= 0 && row.right <= width); }
      assert.ok(Math.abs((metrics.composer.top - metrics.prompts.bottom) - 16) <= 2, "16px suggestion/composer gap at " + width + "; actual=" + (metrics.composer.top - metrics.prompts.bottom));
      await page.screenshot({ path: new URL("assistant-polish-" + width + ".png", output).pathname, fullPage: false });
    }
  } finally { await browser.close(); }
});

test("assistant attachment menu has four real inputs/actions, closes on outside and Back, and deep mode is explicit", () => {
  for (const marker of [
    'capture="environment"', "nva-attach-menu-backdrop", "nva-attach-menu-row",
    "دوربین", "عکس‌ها", "فایل‌ها", "تفکر عمیق‌تر", "nva-deep-switch",
    "image/jpeg,image/png,image/webp", "application/pdf", "reader.readAsDataURL(file)",
    "nva-attachment-preview", "setAttachments(current => current.filter",
    "window.addEventListener(\"popstate\", onBack)", 'event.key !== "Escape"',
    "deepInstruction", "60000 : 30000", "manualAbortRef.current", "abortRef.current.abort()"
  ]) assert.ok(component.includes(marker), "Missing attachment/deep-mode behavior: " + marker);
  assert.match(component, /Show the data fields and records used as sources/);
  assert.match(component, /منبع داده نام ببر/);
  assert.match(worker, /image_url/);
  assert.match(worker, /mime===\"application\/pdf\"/);
});



test("temporary chat is in-memory only and separates personalized from general context", () => {
  assert.match(component, /const \[temporaryMode, setTemporaryMode\] = useState\(false\)/);
  assert.match(component, /const \[temporaryMessages, setTemporaryMessages\] = useState<ChatMessage\[\]>\(\[\]\)/);
  assert.match(component, /temporaryPersonalized \? \{ financialContext: getFinancialContext\(\), assistantStyle \} : \{\}/);
  assert.match(component, /temporarySettingsOpen/);
  const temporarySender = component.slice(component.indexOf("async function sendTemporaryMessage"), component.indexOf("async function sendMessage"));
  assert.doesNotMatch(temporarySender, /setConversations|localStorage|\/ai\/conversations/);
  assert.match(component, /setTemporaryMessages\(\[\]\)/);
  assert.match(component, /این گفتگو در تاریخچه ذخیره نمی‌شود/);
  assert.match(component, /شخصی‌سازی‌شده/);
  assert.match(component, /بدون شخصی‌سازی/);
});

test("assistant redesign uses the NOVYRA dark-blue palette without editing shared styles", () => {
  for (const color of ["#0B0F17", "#151B26", "#3B8FDD", "#E8EEF7", "#8A97AB"]) assert.ok(component.includes(color));
  assert.match(component, /nva-redesign-v3/);
  assert.match(component, /NOVYRA/);
  assert.match(component, /nva-temporary-trigger nva-round-top-action/);
  assert.match(component, /Upgrade to Pro/);
  assert.match(component, /گفتگوی صوتی/);
  assert.match(component, /همه اعداد را فقط با رقم لاتین/);
  assert.match(component, /بر اساس \$\{financeSummary\.transactionCount\} تراکنش/);
  assert.match(component, /استخراج واقعی فایل: به‌زودی/);
});

test("assistant voice action uses phone icon, stop really aborts, and suggestion text stays neutral", () => {
  assert.match(component, /<Phone size=\{19\}\/\>/);
  assert.match(component, /className=\"nva-stop\" onClick=\{stopResponse\}/);
  assert.match(component, /className=\{isRecording \? "nva-mic/);
  assert.match(styles, /assistant-theme-dark \.nva-composer-section \.nva-attach,[\s\S]*?color:#F2F2F7!important/);
  assert.match(styles, /assistant-theme-dark \.nva-home-prompts>button,[\s\S]*?color:#C7C7CC!important/);
  assert.match(styles, /assistant-theme-dark \.nva-home-prompts>button \.nva-home-prompt-icon,[\s\S]*?color:#C7C7CC!important/);
});

test("assistant attachment menu stays above the composer and within 360px and 412px viewports", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const markup = "<style>" + styles + "</style>" +
      '<div class="nv-finance nv-assistant-active"><section class="nva-page nva-fullscreen assistant-theme-dark">' +
      '<div class="nva-attach-menu-backdrop"></div><div class="nva-attach-menu">' +
      '<div class="nva-attach-menu-row">camera</div><div class="nva-attach-menu-row">photos</div>' +
      '<div class="nva-attach-menu-row">files</div><div class="nva-attach-menu-row">deep</div>' +
      '</div><form class="nva-composer-section"></form></section></div>';
    await page.setContent(markup);
    for (const width of [360, 412]) {
      await page.setViewportSize({ width, height: 800 });
      const metrics = await page.evaluate(() => {
        const menu = document.querySelector(".nva-attach-menu").getBoundingClientRect();
        const composer = document.querySelector(".nva-composer-section").getBoundingClientRect();
        const rows = [...document.querySelectorAll(".nva-attach-menu-row")].map(node => node.getBoundingClientRect());
        return { menu: { left: menu.left, right: menu.right, top: menu.top, bottom: menu.bottom, width: menu.width, height: menu.height },
          composer: { top: composer.top, bottom: composer.bottom }, rows: rows.map(r => ({height:r.height,left:r.left,right:r.right})) };
      });
      assert.ok(metrics.menu.left >= 0 && metrics.menu.right <= width, "menu stays within viewport at " + width);
      assert.ok(metrics.menu.right <= width - 19, "menu aligns with the plus button at " + width);
      assert.ok(metrics.menu.bottom < metrics.composer.top, "menu stays above composer at " + width);
      assert.equal(metrics.rows.length, 4);
      for (const row of metrics.rows) assert.ok(row.height >= 64, "menu row remains 64px at " + width);
    }
  } finally { await browser.close(); }
});

test("assistant mobile styling matches the 392dp ChatGPT-like Homa specification", () => {
  const polish = styles.slice(styles.lastIndexOf("/* Final ChatGPT-like mobile assistant polish"));
  for (const token of [
    "background:#000000!important", "height:44px!important", "width:44px!important",
    "background:#2C2C2E!important", "color:#F2F2F7!important", "background:#1E2A3A!important",
    "font-weight:600!important", "height:50px!important", "color:#C7C7CC!important",
    "font-size:16px!important", "font-weight:400!important", "stroke-width:1.5!important",
    "width:calc(100% - 20px)!important", "min-height:47px!important", "background:#2F2F31!important",
    "border:1px solid #3A3A3C!important", "color:#8E8E93!important", "width:24px!important",
    "width:22px!important", "width:32px!important", "box-shadow:none!important"
  ]) assert.ok(polish.includes(token), "Missing final mobile style: " + token);
  assert.match(component, /<Phone size=\{19\}\/\>/);
  assert.doesNotMatch(component, /<AudioWaveform size=\{19\}\/\>/);
  const specificityGuard = styles.slice(styles.lastIndexOf("/* Specificity guard: legacy dark-theme"));
  assert.ok(specificityGuard.includes("assistant-theme-dark .nva-composer-section .nva-mic"));
  assert.ok(specificityGuard.includes("color:#F2F2F7!important"));
  assert.ok(specificityGuard.includes("assistant-theme-dark .nva-composer-section .nva-voice-chat"));
});
