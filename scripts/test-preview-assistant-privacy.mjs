import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const pagesUrl = String(process.env.PREVIEW_PAGES_URL || "").replace(/\/+$/, "");
const apiUrl = String(process.env.PREVIEW_API_URL || "https://novyra-preview-api.projectx-novyratam.workers.dev").replace(/\/+$/, "");
const emailA = process.env.TEST_ACCOUNT_EMAIL_A;
const emailB = process.env.TEST_ACCOUNT_EMAIL_B;
const passwordHash = process.env.TEST_PASSWORD_HASH;
const runId = process.env.GITHUB_RUN_ID || "local";
if (!pagesUrl || !emailA || !emailB || !passwordHash) throw new Error("Missing preview privacy test environment.");

async function login(email) {
  const response = await fetch(apiUrl + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, passwordHash })
  });
  const body = await response.json();
  assert.equal(response.status, 200, "test account login must succeed");
  assert.ok(body.token, "login must return a session token");
  return body.token;
}

async function openAssistant(browser, token, label) {
  // Exercise the current mobile Homa navigation; the bottom bar is intentionally hidden on desktop.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(({ tokenValue }) => {
    localStorage.setItem("projectx-token", tokenValue);
    localStorage.setItem("projectx-language", "en");
  }, { tokenValue: token });
  await page.goto(pagesUrl, { waitUntil: "domcontentloaded" });
  const readiness = await page.evaluate(async ({ api, bearer }) => {
    const response = await fetch(api + "/auth/me", { headers: { Authorization: "Bearer " + bearer } });
    const body = await response.text();
    return { authStatus: response.status, authBody: body.slice(0, 500), title: document.title, bodyText: document.body.innerText.slice(0, 1200), navPresent: Boolean(document.querySelector(".homai-bottom-nav")) };
  }, { api: apiUrl, bearer: token });
  if (readiness.authStatus !== 200) throw new Error("Preview app session is not accepted by its configured API: " + JSON.stringify(readiness));
  const assistantNav = page.locator('.homai-bottom-nav .homai-ai-button');
  try {
    await assistantNav.waitFor({ state: "visible", timeout: 20000 });
  } catch {
    throw new Error("Preview app did not render mobile navigation after successful auth: " + JSON.stringify(readiness));
  }
  await assistantNav.click();
  await page.locator(".nva-page").waitFor({ state: "visible", timeout: 30000 });
  assert.equal(await page.locator(".nva-chat-bubble-trigger").count(), 0, "header must not show a second new-chat icon");
  assert.equal(await page.locator(".nva-temporary-trigger").count(), 1, "header must show only one temporary-chat icon");
  assert.equal(await page.locator(".nva-menu-trigger").count(), 1, "header menu must remain available");
  assert.equal(await page.locator(".nva-plus-trigger").count(), 1, "Plus upgrade action must remain available");
  for (const width of [360, 393, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const root = document.querySelector(".nva-page");
      const composer = document.querySelector(".nva-composer-section");
      if (!root || !composer) return null;
      const rect = composer.getBoundingClientRect();
      return { viewport: window.innerWidth, documentWidth: document.documentElement.scrollWidth, rootWidth: root.clientWidth, composerHeight: rect.height, composerLeft: rect.left, composerRight: rect.right };
    });
    if (!layout || layout.documentWidth > width + 1 || layout.composerLeft < -1 || layout.composerRight > width + 1 || Math.abs(layout.composerHeight - 48) > 2) {
      throw new Error("Assistant layout failed at " + width + "px: " + JSON.stringify(layout));
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  return { context, page, label };
}

async function consent(page, token) {
  return page.evaluate(async ({ api, bearer }) => {
    const response = await fetch(api + "/ai/privacy-consent", { headers: { Authorization: "Bearer " + bearer } });
    if (!response.ok) throw new Error("Consent read failed: " + response.status);
    return response.json();
  }, { api: apiUrl, bearer: token });
}

async function suggestions(page) {
  return page.locator(".nva-accounting-suggestions button").allTextContents();
}

async function enterAssistantAgain(page) {
  await page.locator('.homai-bottom-nav button:first-child').evaluate(button => button.click());
  await page.locator('.homai-bottom-nav .homai-ai-button').click();
  await page.locator(".nva-accounting-suggestions button").first().waitFor({ state: "visible", timeout: 30000 });
}

const tokenA1 = await login(emailA);
const tokenA2 = await login(emailA);
const tokenB = await login(emailB);
const browser = await chromium.launch({ headless: true });
const contexts = [];
try {
  const a1 = await openAssistant(browser, tokenA1, "account A / browser 1");
  contexts.push(a1.context);
  await a1.page.locator(".nva-consent-backdrop").waitFor({ state: "visible", timeout: 30000 });
  await a1.page.locator(".nva-consent-decline").click();
  await a1.page.locator(".nva-consent-backdrop").waitFor({ state: "detached", timeout: 30000 });
  await a1.page.locator(".nva-attach").click();
  await a1.page.locator(".nva-attach-menu").waitFor({ state: "visible", timeout: 5000 });
  const attachmentOptions = await a1.page.locator(".nva-attach-menu-row").allTextContents();
  assert.equal(attachmentOptions.length, 4, "attachment menu must contain camera, photos, files and deeper thinking only");
  await a1.page.locator(".nva-attach-menu-backdrop").click({ position: { x: 4, y: 4 } });
  await a1.page.locator(".nva-accounting-suggestions button").first().waitFor({ state: "visible", timeout: 30000 });
  assert.deepEqual(await consent(a1.page, tokenA1).then(value => value.allowed), false, "decline must be saved to account A");
  const blockedAttachment = await a1.page.evaluate(async ({ api, bearer }) => {
    const response = await fetch(api + "/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + bearer },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Read this financial document." }],
        attachments: [{ name: "private-statement.pdf", mime: "application/pdf", dataUrl: "data:application/pdf;base64,AA==" }]
      })
    });
    return response.status;
  }, { api: apiUrl, bearer: tokenA1 });
  assert.equal(blockedAttachment, 403, "declined consent must block financial attachments at the API boundary");

  const textChat = await a1.page.evaluate(async ({ api, bearer }) => {
    const response = await fetch(api + "/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + bearer },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Reply with a short greeting." }],
        financialContext: JSON.stringify({ accountType: "personal", privateMarker: "must-not-reach-ai" })
      })
    });
    return response.status;
  }, { api: apiUrl, bearer: tokenA1 });
  assert.equal(textChat, 200, "ordinary text chat must continue when consent is declined");

  const a2 = await openAssistant(browser, tokenA2, "account A / browser 2");
  contexts.push(a2.context);
  await a2.page.locator(".nva-accounting-suggestions button").first().waitFor({ state: "visible", timeout: 30000 });
  await a2.page.locator(".nva-consent-backdrop").waitFor({ state: "detached", timeout: 10000 });
  assert.equal((await consent(a2.page, tokenA2)).allowed, false, "second browser must read the same account choice");

  const b = await openAssistant(browser, tokenB, "account B");
  contexts.push(b.context);
  await b.page.locator(".nva-consent-backdrop").waitFor({ state: "visible", timeout: 30000 });
  await b.page.locator(".nva-consent-accept").click();
  await b.page.locator(".nva-consent-backdrop").waitFor({ state: "detached", timeout: 30000 });
  await b.page.locator(".nva-accounting-suggestions button").first().waitFor({ state: "visible", timeout: 30000 });
  assert.equal((await consent(b.page, tokenB)).allowed, true, "account B choice must be saved");
  assert.equal((await consent(a2.page, tokenA2)).allowed, false, "account B choice must not affect account A");

  let previous = null;
  for (let entry = 0; entry < 5; entry++) {
    if (entry > 0) await enterAssistantAgain(a1.page);
    const current = await suggestions(a1.page);
    assert.equal(current.length, 3, "each assistant entry must show exactly three suggestions");
    assert.equal(new Set(current).size, 3, "suggestions within one entry must be unique");
    if (previous) {
      assert.equal(current.some(item => previous.includes(item)), false, "consecutive assistant entries must not repeat suggestions");
    }
    previous = current;
  }

  await a1.page.evaluate(async ({ api, bearer }) => {
    const response = await fetch(api + "/auth/logout", { method: "POST", headers: { Authorization: "Bearer " + bearer } });
    if (!response.ok) throw new Error("Logout failed: " + response.status);
    localStorage.removeItem("projectx-token");
  }, { api: apiUrl, bearer: tokenA1 });
  const tokenAfterLogin = await login(emailA);
  await a1.page.evaluate(token => localStorage.setItem("projectx-token", token), tokenAfterLogin);
  await a1.page.reload({ waitUntil: "domcontentloaded" });
  const reloginState = await a1.page.evaluate(async ({ api, bearer }) => {
    const [meResponse, consentResponse] = await Promise.all([
      fetch(api + "/auth/me", { headers: { Authorization: "Bearer " + bearer } }),
      fetch(api + "/ai/privacy-consent", { headers: { Authorization: "Bearer " + bearer } })
    ]);
    const me = await meResponse.json().catch(() => ({}));
    const savedConsent = await consentResponse.json().catch(() => ({}));
    return { authStatus: meResponse.status, consentStatus: consentResponse.status, accountId: me.user?.id, allowed: savedConsent.allowed };
  }, { api: apiUrl, bearer: tokenAfterLogin });
  assert.equal(reloginState.authStatus, 200, "new login session must be accepted after reload");
  assert.equal(reloginState.consentStatus, 200, "consent must remain readable after reload");
  assert.equal(reloginState.accountId, emailA.split("@")[0], "relogin must restore the same account");
  assert.equal(reloginState.allowed, false, "logout and login must preserve the server choice");

  console.log(JSON.stringify({
    result: "PASS",
    tests: [
      "account A consent persists across two isolated browser contexts",
      "account B consent is independent from account A",
      "five consecutive assistant entries show three unique, non-repeating suggestions",
      "logout and login preserve the server-stored consent choice"
    ],
    runId
  }, null, 2));
} finally {
  for (const context of contexts) await context.close();
  await browser.close();
}
