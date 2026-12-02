import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const component = await readFile(new URL("./NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const styles = await readFile(new URL("../homai-responsive.css", import.meta.url), "utf8");

test("HomaAi assistant landing matches the black minimalist accounting layout", () => {
  assert.match(component, /background:#000!important/);
  assert.match(component, /background:#1e1f22!important/);
  assert.match(component, /دریافت Plus/);
  for (const prompt of ["ثبت سند و هزینه را شروع کنید", "تحلیل فاکتور یا ترازنامه", "محاسبه مالیات یا سود خالص"]) {
    assert.ok(component.includes(prompt), "Missing accounting prompt: " + prompt);
  }
  assert.match(component, /از HomaAi بپرس/);
  assert.match(component, /nva-menu-trigger/);
  assert.match(component, /MessageCircleDashed size=\{21\}/);
  assert.doesNotMatch(component, /nva-redesign-brand">HomaAi/);
  assert.doesNotMatch(component, /چت صوتی را شروع کنید|ایجاد تصویر یا استیکر|بنویسید یا ویرایش کنید/);
});

test("assistant header uses the exact RTL order and an actual two-line menu icon", () => {
  assert.match(component, /nva-mobile-topbar[^\n]*dir="rtl"/);
  assert.match(component, /nva-header-spacer/);
  assert.match(component, /M2 4H20 M2 14H20/);
  assert.match(component, /\.nva-mobile-topbar\{[^}]*display:grid!important[^}]*grid-template-columns:48px auto minmax\(0,1fr\) 48px!important[^}]*direction:rtl!important/);
  assert.match(component, /grid-template-areas:"menu plus spacer temp"/);
  assert.match(component, /\.nva-header-left-actions \.nva-temporary-trigger\{[^}]*width:48px!important[^}]*transform:none!important/);
  assert.match(component, /\.nva-composer-section \.nva-mic\{background:transparent!important;color:#fff!important;border:0!important;box-shadow:none!important/);
  assert.doesNotMatch(component, /<Menu size=\{21\} \/>/);
});

test("plus menu provides camera, photos, files and deeper-thinking controls", () => {
  assert.match(component, /دوربین/);
  assert.match(component, /عکس‌ها/);
  assert.match(component, /فایل‌ها/);
  assert.match(component, /تفکر عمیق‌تر/);
  assert.match(component, /cameraInputRef\.current\?\.click\(\)/);
  assert.match(component, /photoInputRef\.current\?\.click\(\)/);
  assert.match(component, /fileInputRef\.current\?\.click\(\)/);
  assert.match(component, /accept="image\/\*" capture="environment"/);
  assert.match(component, /accept="image\/jpeg,image\/png,image\/webp" multiple/);
  assert.match(component, /accept="\.csv,\.pdf,text\/csv,application\/pdf" multiple/);
  assert.match(component, /image\/jpeg.*image\/png.*image\/webp/);
  assert.match(component, /mime: "text\/plain".*text/);
  assert.match(component, /attachments: sendAttachments\.map/);
  assert.doesNotMatch(component, /File extraction: coming soon|استخراج واقعی فایل به‌زودی فعال می‌شود/);
});

test("chat replies use compact native actions and the header exposes only a new-chat pencil", () => {
  assert.match(component, /nva-new-chat-trigger[^]*onClick=\{startNewChat\}[^]*<Pencil size=\{20\}\/>/);
  assert.match(component, /nva-new-chat-trigger\{display:grid!important;grid-area:temp!important/);
  assert.match(component, /ThumbsUp size=\{18\}/);
  assert.match(component, /ThumbsDown size=\{18\}/);
  assert.match(component, /Share2 size=\{18\}/);
  assert.match(component, /navigator\.share\(\{ title, text: message\.content \}\)/);
  assert.match(component, /void speakText\(message\.content\)/);
  assert.doesNotMatch(component.match(/nva-message-actions[\s\S]*?<\/div>/)?.[0] || "", /regenerateMessage|MoreHorizontal/);
  assert.match(component, /\.nva-message-actions button\{width:36px!important/);
  assert.match(component, /message\.from-assistant/);
  assert.match(component, /font-size:16px!important;font-weight:400!important;line-height:1\.95!important;text-align:right!important/);
  assert.match(component, /onClick=\{\(\) => void shareMessage\(message\)\}/);
});

test("assistant reply layout has no sparkle avatar and action controls align to the right", () => {
  assert.doesNotMatch(component, /nva-message-avatar|<Sparkles size=\\{15\\}\\/>/);
  assert.match(component, /nva-message-actions\\{display:flex!important;align-items:center!important;justify-content:flex-end!important;direction:ltr!important/);
  assert.match(component, /nva-new-chat-trigger\\{width:48px!important;height:48px!important;min-width:48px!important;flex:0 0 48px!important;border-radius:50%!important/);
  assert.match(component, /void speakText\\(message\\.content, message\\.id\\)/);
  assert.match(component, /Copy size=\\{18\\}\\/>/);
  assert.match(component, /ThumbsUp size=\\{18\\}\\/>/);
  assert.match(component, /ThumbsDown size=\\{18\\}\\/>/);
  assert.match(component, /Volume2 size=\\{18\\}\\/>/);
  assert.match(component, /Share2 size=\\{18\\}\\/>/);
});

test("temporary chat intro and personalization are present and temporary chats are not persisted", () => {
  assert.match(component, /homai-temporary-intro-seen/);
  assert.match(component, /چت موقت/);
  assert.match(component, /شخصی‌سازی‌شده/);
  assert.match(component, /بدون شخصی‌سازی/);
  assert.match(component, /temporaryPersonalized \? \{ financialContext: getFinancialContext\(\), assistantStyle \} : \{\}/);
  const temporarySender = component.slice(component.indexOf("async function sendTemporaryMessage"), component.indexOf("async function sendMessage"));
  assert.doesNotMatch(temporarySender, /setConversations|localStorage|\/ai\/conversations/);
});

test("voice input uses STT and TTS endpoints; message read-aloud has a device voice fallback", () => {
  assert.match(component, /"\/ai\/stt"/);
  assert.match(component, /"\/ai\/tts"/);
  assert.match(component, /nva-voice-fullscreen/);
  assert.match(component, /گوش می‌دهم/);
  assert.match(component, /فکر می‌کنم/);
  assert.match(component, /صحبت می‌کنم/);
  assert.match(component, /endVoiceMode/);
  assert.doesNotMatch(component, /webkitSpeechRecognition|SpeechRecognition/);
  assert.match(component, /speech\.speak\(utterance\)/);
  assert.match(component, /speechSynthesis\.cancel\(\)/);
  assert.match(component, /utterance\.lang = en \? "en-US" : \(props\.language === "ku" \? "ku-TR" : "fa-IR"\)/);
  assert.match(component, /microphoneAvailable &&/);
});

test("message read-aloud starts synchronously on tap and no typing status is rendered", () => {
  const speechFn = component.slice(component.indexOf("async function speakText"), component.indexOf("function createProject"));
  assert.match(speechFn, /speech\.speak\(utterance\)/);
  assert.ok(speechFn.indexOf("speech.speak(utterance)") < speechFn.indexOf("await apiRequest"), "device speech must start before awaiting network TTS");
  assert.match(speechFn, /utterance\.lang = language/);
  assert.match(speechFn, /speech\.getVoices\(\)/);
  assert.doesNotMatch(component, /در حال نوشتن|Writing…|className="nva-thinking"/);
});
test("Pro uses a separate informational sheet and does not simulate payment", () => {
  assert.match(component, /nva-pro-sheet/);
  assert.match(component, /اطلاع بده/);
  assert.match(component, /پرداخت هنوز فعال نیست/);
  assert.match(component, /setProSheetOpen\(true\)/);
});

test("assistant is scoped to its own component and keeps mobile safe-area/keyboard styles", () => {
  assert.match(component, /nva-composer-fixed/);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
  assert.match(styles, /--nva-keyboard-inset/);
  assert.match(styles, /@media\(max-width:390px\)/);
  assert.match(styles, /prefers-reduced-motion/);
});

test("assistant composer and prompt cards remain inside 360, 390 and 412px viewports with keyboard inset", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const markup = "<style>" + styles + "</style>" +
      '<main class="nv-finance nv-assistant-active" dir="rtl"><section class="nva-page nva-fullscreen assistant-theme-dark">' +
      '<section class="nva-home-prompts"><button>ثبت سند و هزینه را شروع کنید</button><button>تحلیل فاکتور یا ترازنامه</button><button>محاسبه مالیات یا سود خالص</button></section>' +
      '<form class="nva-composer nva-composer-fixed nva-composer-section"><button class="nva-attach">+</button><textarea></textarea><button class="nva-mic">mic</button><button class="nva-voice-chat">voice</button></form></section></main>';
    await page.setContent(markup);
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.documentElement.style.setProperty("--nva-keyboard-inset", "280px"));
      const metrics = await page.evaluate(() => {
        const composer = document.querySelector(".nva-composer-section").getBoundingClientRect();
        const prompts = [...document.querySelectorAll(".nva-home-prompts button")].map(el => el.getBoundingClientRect());
        return { pageWidth: document.documentElement.scrollWidth, left: composer.left, right: composer.right, bottom: composer.bottom, prompts };
      });
      assert.ok(metrics.pageWidth <= width, "no horizontal overflow at " + width);
      assert.ok(metrics.left >= 0 && metrics.right <= width, "composer inside viewport at " + width);
      assert.equal(metrics.prompts.length, 3);
      for (const prompt of metrics.prompts) assert.ok(prompt.left >= 0 && prompt.right <= width, "prompt inside viewport at " + width);
    }
  } finally { await browser.close(); }
});
