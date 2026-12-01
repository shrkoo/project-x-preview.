import { test, expect, type Page } from "@playwright/test";

const apiPattern = /workers\.dev/;

async function prepare(page: Page, language: "fa" | "en", accountType: "personal" | "business") {
  await page.addInitScript(({ language, accountType }) => {
    localStorage.setItem("projectx-token", "playwright-preview-token");
    localStorage.setItem("projectx-language", language);
    localStorage.setItem("projectx-account-type", accountType);
    localStorage.setItem("novyra-finance-currency", language === "fa" ? "IRT" : "USD");
    localStorage.setItem("novyra-preferences-v1", JSON.stringify({ country: language === "fa" ? "IR" : "US", language, currency: language === "fa" ? "IRT" : "USD", calendar: language === "fa" ? "persian" : "gregory", dateFormat: language === "fa" ? "YYYY/MM/DD" : "MM/DD/YYYY", numberSystem: language === "fa" ? "arabext" : "latn", digits: language === "fa" ? "fa" : "en", firstDay: language === "fa" ? "saturday" : "sunday", weekend: language === "fa" ? [5] : [0,6] }));
    localStorage.removeItem("novyra-text-direction");
    localStorage.removeItem("projectx-app-lock-type");
    localStorage.removeItem("projectx-app-lock-configured");
  }, { language, accountType });

  await page.route(apiPattern, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    let body: unknown = {};
    if (path.endsWith("/auth/me")) {
      body = { user: { id: "pw-user", email: "preview@example.test", displayName: "Preview User", profile: { accountType, appLockType: "none" } } };
    } else if (path.endsWith("/workspaces") && method === "GET") {
      body = { workspaces: [{ id: "pw-workspace", type: accountType, name: "Preview", currency: language === "fa" ? "IRR" : "USD" }] };
    } else if (path.endsWith("/workspaces") && method === "POST") {
      body = { workspace: { id: "pw-workspace", type: accountType, name: "Preview", currency: language === "fa" ? "IRR" : "USD" } };
    } else if (path.endsWith("/finance/transactions")) {
      body = method === "GET" ? { items: [] } : { ok: true };
    } else if (path.endsWith("/business/records")) {
      body = method === "GET" ? { records: { invoices: [], payables: [], customers: [], products: [], transactions: [], cheques: [], loans: [], team: [], activity: [], trash: [], settings: {}, bankImports: [] }, revision: 1, role: "owner" } : { ok: true, revision: 1 };
    } else if (path.endsWith("/business/team")) body = { team: [] };
    else if (path.endsWith("/business/audit")) body = { events: [] };
    else if (path.endsWith("/business/journal")) body = { entries: [], accounts: [] };
    else if (path.endsWith("/business/reminders")) body = { reminders: [] };
    else body = { ok: true };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

for (const language of ["fa", "en"] as const) {
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 412, height: 844 }]) {
    for (const accountType of ["personal", "business"] as const) {
      test(`${accountType} workspace / ${language} / ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
        await page.setViewportSize(viewport);
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(error.message));
        await prepare(page, language, accountType);
        await page.goto("/");
        await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({ timeout: 30_000 });
        await expect(page.locator(".homai-bottom-nav")).toBeVisible();

        if (accountType === "business") {
          const home = page.locator(".nvbd-root");
          await expect(home).toBeVisible();
          const homeText = await home.innerText();
          expect(homeText).not.toContain("\\n");
          expect(homeText).not.toContain("n\\");
          expect(homeText).not.toContain('n\\"');
          if (language === "fa") expect(homeText).not.toContain("$");
          await expect(page.locator(".nvbd-action-secondary")).toHaveCount(3);
          for (const tile of await page.locator(".nvbd-action-secondary").all()) {
            await expect(tile.locator("svg")).toBeVisible();
            await tile.click();
            await expect(page.locator(".nvbd-sheet")).toBeVisible();
            await page.locator(".nvbd-close").click();
          }
          for (const metric of await page.locator(".nvbd-metric").all()) {
            await metric.click();
            await expect(page.locator(".nvbd-sheet")).toBeVisible();
            await page.locator(".nvbd-close").click();
          }
          await expect(page.locator(".nvbd-chart-empty")).toBeVisible();
          await expect(page.locator("body")).not.toContainText("permission to view reminders");
          const toastStyles = await page.evaluate(() => Array.from(document.querySelectorAll(".nf-toast,.nvbd-toast,.nbo-toast,.nvsh-toast,.toast")).map(el => getComputedStyle(el).backgroundColor));
          expect(toastStyles.every(color => !/rgb\(1[0-9], ?[0-9], ?[0-9]/.test(color))).toBeTruthy();
        }

        const dock = page.locator(".homai-bottom-nav");
        await expect(dock).toBeVisible();
        const brand = page.locator(".homai-header-brand .nf-brand-wordmark");
        await expect(brand).toHaveText("HomaAi");
        if (viewport.width === 360) await expect(page.locator(".homai-sync-indicator")).toBeHidden();
        const assistant = dock.locator("button").nth(2);
        await expect(assistant).toHaveAttribute("aria-label", language === "fa" ? "دستیار" : "Assistant");
        await expect(assistant.locator(".homai-nav-label")).toHaveText(language === "fa" ? "دستیار" : "Assistant");
        const assistantPaint = await assistant.evaluate(node => ({
          buttonBackground: getComputedStyle(node).backgroundImage,
          orbBackground: getComputedStyle(node.querySelector("span")!).backgroundImage,
          children: Array.from(node.children).map(child => child.tagName)
        }));
        expect(assistantPaint.buttonBackground).toBe("none");
        expect(assistantPaint.orbBackground).toContain("conic-gradient");
        expect(assistantPaint.children).toEqual(["SPAN", "SMALL"]);
        const firstItemChildren = await dock.locator("button").first().evaluate(node => Array.from(node.children).map(child => child.tagName));
        expect(firstItemChildren).toEqual(["svg", "SMALL"]);
        const noHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth);
        expect(noHorizontalOverflow).toBeTruthy();
        const pageBottomPadding = await page.locator(".nf-main").evaluate(node => parseFloat(getComputedStyle(node).paddingBottom));
        expect(pageBottomPadding).toBeGreaterThanOrEqual(150);
        const nav = page.locator(".homai-bottom-nav button");
        const navCount = await nav.count();
        expect(navCount).toBe(5);
        for (let i = 0; i < navCount; i++) {
          if (i === 2) continue; // the center orb is tested separately below
          await nav.nth(i).click({ force: true });
          await expect(page.locator(".homai-bottom-nav")).toBeVisible();
        }

        if (accountType === "business") {
          await nav.nth(1).click({ force: true });
          await expect(page.locator(".nvbd-sales-tabs")).toBeVisible();
          if (language === "fa" && viewport.width === 390) {
            await page.screenshot({ path: testInfo.outputPath("business-sales-390x844.png"), fullPage: false });
          }
          const invoicesText = await page.locator(".nvbd-root").innerText();
          expect(invoicesText).not.toContain("\\n");
          expect(invoicesText).not.toContain("n\\");
          await page.getByRole("button", { name: language === "fa" ? "پیش‌فاکتورها" : "Quotes" }).click();
          await expect(page.locator(".nvbd-sales-tabs")).toBeVisible();
          await page.getByRole("button", { name: language === "fa" ? "مشتریان" : "Customers" }).click();
          await expect(page.locator(".nvbd-sales-tabs")).toBeVisible();
          await page.getByRole("button", { name: language === "fa" ? "گزارش‌ها" : "Reports" }).click();
          await expect(page.locator(".nvr-root")).toBeVisible();
          const reportsText = await page.locator("body").innerText();
          expect(reportsText).not.toContain("\\n");
          expect(reportsText).not.toContain("n\\");
          await page.locator(".nvr-export").click();
          await nav.nth(4).click();
          await expect(page.locator(".nbo-more-menu")).toBeVisible();
        } else {
          const home = page.locator(".nv-p-home");
          await nav.nth(0).click();
          await expect(home).toBeVisible();
          await page.screenshot({ path: testInfo.outputPath(`personal-home-${viewport.width}x${viewport.height}-${language}.png`), fullPage: true });
          const spacing = await home.evaluate(element => {
            const sections = Array.from(element.querySelectorAll(".nv-p-section"));
            const heading = sections[1]?.querySelector(".nv-p-section-head");
            const cards = sections[1]?.querySelector(".nv-p-category-strip");
            const card = cards?.querySelector("button");
            if (!sections[0] || !sections[1] || !heading || !cards || !card) return null;
            const first = sections[0].getBoundingClientRect();
            const second = sections[1].getBoundingClientRect();
            return {
              titleToCards: Math.round(cards.getBoundingClientRect().top - heading.getBoundingClientRect().bottom),
              betweenSections: Math.round(second.top - first.bottom),
              cardHeight: Math.round(card.getBoundingClientRect().height)
            };
          });
          expect(spacing).not.toBeNull();
          expect(spacing?.titleToCards).toBe(12);
          expect(spacing?.betweenSections).toBe(16);
          expect(spacing?.cardHeight).toBe(80);
          const homeText = await home.innerText();
          await page.locator(".nv-personal-bell").click();
          const notificationSheet = page.getByRole("dialog", { name: /Notifications|اعلان‌ها/ });
          await expect(notificationSheet).toBeVisible();
          await notificationSheet.getByRole("button", { name: /Close|بستن/ }).click();
          if (language === "fa") expect(homeText).not.toContain("$");
          expect(homeText).not.toContain("\\n");
          expect(homeText).not.toContain('n\\"');
          await home.locator(".nv-p-eye").click();
          await home.locator(".nv-p-eye").click();
          for (const action of await home.locator(".nv-p-quick button").all()) {
            await action.click();
            await expect(page.locator(".nv-tx-sheet")).toBeVisible();
            await page.locator(".nv-tx-close").click();
          }
          const emptyAction = home.locator(".nv-p-empty button");
          if (await emptyAction.count()) {
            await emptyAction.click();
            await expect(page.locator(".nv-tx-sheet")).toBeVisible();
            await page.locator(".nv-tx-close").click();
          }
          await home.locator(".nv-p-insight").click();
          await expect(page.locator(".nf-report-actions")).toBeVisible();
          await nav.nth(0).click();
          await home.locator(".nv-p-section-head button").first().click();
          await expect(page.locator(".nv-p-transactions")).toBeVisible();
          await expect(page.locator(".nv-p-transactions")).toHaveAttribute("data-group-by-category","false");
          await nav.nth(0).click();
          const categoryCard=home.locator(".nv-p-category-strip button").first();
          const categoryKey=await categoryCard.getAttribute("data-category-key");
          expect(categoryKey).toBeTruthy();
          await categoryCard.click();
          await expect(page.locator(".nv-p-transactions")).toBeVisible();
          await expect(page.locator(".nv-p-filter-row select").nth(1)).toHaveValue(categoryKey!);
          await nav.nth(0).click();
          await home.locator(".nv-p-section-head button").nth(1).click();
          await expect(page.locator(".nv-p-transactions")).toHaveAttribute("data-group-by-category","true");
          await nav.nth(1).click();
          await expect(nav.nth(1)).toHaveClass(/active/);
          await nav.nth(3).click();
          await expect(nav.nth(3)).toHaveClass(/active/);
          await expect(page.locator("main.nv-goals-screen")).toBeVisible();
          await nav.nth(0).click();
          await home.locator(".nv-p-insight").click();
          await expect(page.locator(".nf-report-actions")).toBeVisible();
          await nav.nth(4).click();
          await expect(nav.nth(4)).toHaveClass(/active/);
        }

        const quick = page.locator(".homai-ai-button");
        await quick.click();
        if (accountType === "business") {
          await expect(page.getByText(language === "fa" ? "افزودن سریع" : "Quick add")).toBeVisible();
          const expenseChoice = page.getByRole("button", { name: language === "fa" ? "هزینه" : "Expense" });
          await expenseChoice.click();
          await expect(page.locator(".nbo-root")).toBeVisible();
          await expect(page.locator(".nbo-card")).toBeVisible();
        } else {
          await expect(page.locator(".nf-modal")).toBeVisible();
          await page.locator(".nf-modal-head button").click();
        }

        await page.locator("#profileBtn").click();
        await expect(page.locator(".nvsh-root")).toBeVisible();

        const layout = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          page: document.documentElement.scrollWidth,
          direction: document.querySelector("main.nv-finance")?.getAttribute("dir"),
          smallTargets: Array.from(document.querySelectorAll("main.nv-finance button")).filter(el => { const r=el.getBoundingClientRect(); return r.width>0&&r.height>0&&(r.width<48||r.height<48); }).map(el => { const r=el.getBoundingClientRect(); return {label:el.getAttribute("aria-label")||el.textContent?.trim(),width:Math.round(r.width),height:Math.round(r.height)}; }),
          textOverflows: Array.from(document.querySelectorAll("main.nv-finance button")).filter(el => { const r=el.getBoundingClientRect(); return r.width>0&&r.height>0&&el.scrollWidth>el.clientWidth+2; }).map(el => ({label:el.getAttribute("aria-label")||el.textContent?.trim(),scroll:el.scrollWidth,client:el.clientWidth})),
        }));
        expect(layout.page).toBeLessThanOrEqual(layout.viewport + 1);
        expect(layout.direction).toBe(language === "fa" ? "rtl" : "ltr");
        expect(layout.smallTargets).toEqual([]);
        expect(layout.textOverflows).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  }
}


for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 412, height: 844 }]) {
  test(`negative balance label never overlaps amount at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await prepare(page, "fa", "personal");
    await page.addInitScript(() => {
      localStorage.setItem("novyra-finance-currency", "IRT");
      localStorage.setItem("novyra-preferences-v1", JSON.stringify({
        country: "IR", language: "fa", direction: "rtl", currency: "IRT", calendar: "persian",
        dateFormat: "YYYY/MM/DD", numberSystem: "arabext", digits: "fa", firstDay: "saturday"
      }));
      localStorage.setItem("novyra-finance-transactions-v1:pw-user:personal", JSON.stringify([
        { id: "negative-layout-proof", title: "Negative balance proof", amount: 100000, kind: "expense", category: "عمومی", date: "2026-11-28", updatedAt: "2026-11-28T10:00:00.000Z" }
      ]));
    });
    await page.goto("/");
    const link = page.locator(".nv-p-account-card").first();
    await expect(link).toBeVisible({ timeout: 30_000 });
    const text = (await link.locator("strong").innerText()).replace(/[\u2066-\u2069]/g, "");
    expect(text).toContain("−۱۰۰,۰۰۰\u00A0تومان");
    const geometry = await link.evaluate(element => {
      const label = element.querySelector("span")!.getBoundingClientRect();
      const amount = element.querySelector("strong")!.getBoundingClientRect();
      return { labelBottom: label.bottom, amountTop: amount.top, amountBottom: amount.bottom, linkBottom: element.getBoundingClientRect().bottom, width: element.getBoundingClientRect().width, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
    });
    expect(geometry.amountTop).toBeGreaterThanOrEqual(geometry.labelBottom);
    expect(geometry.amountBottom).toBeLessThanOrEqual(geometry.linkBottom + 1);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
    await page.screenshot({ path: testInfo.outputPath(`negative-balance-${viewport.width}.png`), fullPage: false });
  });
}

test("transaction date range uses a real Jalali calendar and combines filters", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page, "fa", "personal");
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const todayISO = `${todayParts.find(part => part.type === "year")!.value}-${todayParts.find(part => part.type === "month")!.value}-${todayParts.find(part => part.type === "day")!.value}`;
  const yesterdayDate = new Date(`${todayISO}T12:00:00+03:30`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(yesterdayDate);
  const yesterdayISO = `${yesterdayParts.find(part => part.type === "year")!.value}-${yesterdayParts.find(part => part.type === "month")!.value}-${yesterdayParts.find(part => part.type === "day")!.value}`;
  await page.addInitScript(({ todayISO, yesterdayISO }) => {
    localStorage.setItem("novyra-finance-transactions-v1:pw-user:personal", JSON.stringify([
      { id: "filter-general-today", title: "General expense today", amount: 100000, kind: "expense", category: "عمومی", date: todayISO, updatedAt: todayISO + "T10:00:00.000Z" },
      { id: "filter-general-yesterday", title: "General expense yesterday", amount: 150000, kind: "expense", category: "عمومی", date: yesterdayISO, updatedAt: yesterdayISO + "T10:00:00.000Z" },
      { id: "filter-salary-today", title: "Salary today", amount: 500000, kind: "income", category: "حقوق", date: todayISO, updatedAt: todayISO + "T10:00:00.000Z" }
    ]));
  }, { todayISO, yesterdayISO });
  await page.goto("/");
  await page.getByRole("button", { name: /مشاهده همه/ }).click();
  await expect(page.locator(".nv-p-transactions")).toBeVisible();
  const search = page.locator(".nv-p-filter-search input");
  const filters = page.locator(".nv-p-filter-row select");
  await filters.nth(0).selectOption("expense");
  await filters.nth(1).selectOption({ label: "عمومی" });
  await expect(search).toHaveValue("");
  await expect(page.locator(".nv-p-category-filter-chip")).toContainText("دسته: عمومی");
  await expect(page.locator(".nf-transaction")).toHaveCount(2);

  const fromPicker = page.locator(".nv-p-jalali-trigger").nth(0);
  const toPicker = page.locator(".nv-p-jalali-trigger").nth(1);
  await fromPicker.click();
  const calendar = page.locator(".nv-p-jalali-calendar");
  await expect(calendar).toBeVisible();
  await expect(calendar.locator(".nv-p-jalali-month")).toContainText("۱۴۰");
  await calendar.locator(`.nv-p-jalali-day[data-iso="${todayISO}"]`).click();
  await toPicker.click();
  await expect(calendar).toBeVisible();
  await calendar.locator(`.nv-p-jalali-day[data-iso="${todayISO}"]`).click();
  await expect(fromPicker).toContainText("/");
  await expect(toPicker).toContainText("/");
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  await expect(page.locator(".nf-transaction")).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath("jalali-date-filters-390.png"), fullPage: false });

  await page.locator(".nv-p-clear-date").click();
  await expect(fromPicker).toContainText("انتخاب تاریخ");
  await expect(toPicker).toContainText("انتخاب تاریخ");
  await expect(page.locator(".nf-transaction")).toHaveCount(2);
  await filters.nth(1).selectOption({ label: "خوراک" });
  await expect(search).toHaveValue("");
  await expect(page.locator(".nv-p-empty")).toBeVisible();
  await page.locator(".nv-p-empty button").click();
  await expect(filters.nth(0)).toHaveValue("all");
  await expect(filters.nth(1)).toHaveValue("all");
  await expect(search).toHaveValue("");
  await expect(page.locator(".nf-transaction")).toHaveCount(3);
  await expect(page.getByRole("navigation", { name: "ناوبری اصلی" }).getByRole("button", { name: "خانه" })).toHaveClass(/active/);
});


for (const viewport of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test(`personal desktop home is centered and captured at ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await prepare(page, "fa", "personal");
    await page.goto("/");
    await expect(page.locator(".nv-finance.nv-personal-v1.nv-home-active")).toBeVisible({ timeout: 30_000 });
    const measurements = await page.evaluate(() => {
      const app = document.querySelector<HTMLElement>(".nv-finance.nv-personal-v1.nv-home-active")!;
      const rect = app.getBoundingClientRect();
      const nav = document.querySelector<HTMLElement>(".homai-bottom-nav");
      return { appWidth: rect.width, appLeft: rect.left, viewportCenter: window.innerWidth / 2,
        background: getComputedStyle(document.body).backgroundImage, navDisplay: nav ? getComputedStyle(nav).display : "none" };
    });
    console.log("DESKTOP_DOCK_LAYOUT", JSON.stringify(measurements));
    await page.screenshot({ path: testInfo.outputPath(`personal-home-${viewport.width}x${viewport.height}.png`), fullPage: false });
    expect(measurements.appWidth).toBeLessThanOrEqual(480);
    expect(Math.abs(measurements.appLeft + measurements.appWidth / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
    expect(measurements.navDisplay).toBe("none");

    expect(measurements.background).toContain("gradient");
  });
}

for (const viewport of [{ width: 768, height: 900 }, { width: 390, height: 844 }]) {
  test(`personal dock aligns to app column at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await prepare(page, "fa", "personal");
    await page.goto("/");
    await expect(page.locator(".nv-finance.nv-personal-v1.nv-home-active")).toBeVisible({ timeout: 30_000 });
    const result = await page.evaluate(() => {
      const app = document.querySelector<HTMLElement>(".nv-finance.nv-personal-v1.nv-home-active")!;
      const nav = app.querySelector<HTMLElement>(".homai-bottom-nav");
      const a = app.getBoundingClientRect(), d = nav?.getBoundingClientRect();
      return { appCenter: a.left + a.width / 2, navDisplay: nav ? getComputedStyle(nav).display : "none",
        navCenter: d ? d.left + d.width / 2 : 0, navWidth: d?.width || 0, position: nav ? getComputedStyle(nav).position : "none" };
    });
    if (viewport.width <= 760) {
      expect(result.navDisplay).not.toBe("none");
      expect(result.position).toBe("fixed");
      expect(result.navWidth).toBeLessThanOrEqual(480);
      expect(Math.abs(result.navCenter - result.appCenter)).toBeLessThanOrEqual(1);
    } else {
      expect(result.navDisplay).toBe("none");
    }
  });
}


for (const viewport of [{ width: 360, height: 760 }, { width: 390, height: 844 }, { width: 412, height: 844 }]) {
  for (const dataSize of ["one", "many"] as const) {
    test("spending chart responsive dashboard rebuild / "+viewport.width+"px / "+dataSize+" transactions", async ({ page }) => {
      await page.setViewportSize(viewport);
      await prepare(page, "fa", "personal");
      await page.addInitScript(({ dataSize }) => {
        localStorage.setItem("homai-debug-chart","1");
        (window as any).__homaChartLogs = [];
        const originalConsoleLog = console.log.bind(console);
        console.log = (...args: unknown[]) => {
          if (args[0] === "[HomaAi chart source]") (window as any).__homaChartLogs.push(args[1]);
          originalConsoleLog(...args);
        };
        const today = new Date();
        const key = (date: Date) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
        const todayKey = key(today);
        const rows = dataSize === "one"
          ? [{ id:"chart-one",title:"سلامت",amount:10000,kind:"expense",category:"سلامت",date:todayKey }]
          : Array.from({length:42},(_,index)=>{const date=new Date(today);date.setDate(date.getDate()-(41-index));return{id:"chart-many-"+index,title:"هزینه "+(index+1),amount:15000+(index%9)*235000,kind:"expense",category:index%2?"سلامت":"خوراک",date:key(date)}});
        localStorage.setItem("novyra-finance-transactions-v1:pw-user:personal",JSON.stringify(rows));
        const currency = "IRT";
        localStorage.setItem("nv-personal-accounts:"+currency,JSON.stringify(["ملی","پس‌انداز","کارت"]));
        localStorage.setItem("nv-personal-account-details:"+currency,JSON.stringify({"ملی":{initialBalance:1319010},"پس‌انداز":{initialBalance:2500000},"کارت":{initialBalance:500000}}));
      }, { dataSize });
      await page.goto("/");
      await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({timeout:30000});
      await expect(page.locator(".homai-header")).toBeVisible();
      const homeGeometry=await page.evaluate(()=>{
        const root=document.querySelector("main.nv-finance")!;
        const rect=(el:Element)=>{const r=el.getBoundingClientRect();return{left:r.left,right:r.right,width:r.width}};
        const header=root.querySelector(".homai-header")!,brand=header.querySelector(".homai-header-brand")!,logo=brand.querySelector(".nv-brand-mark")!,actions=header.querySelector(".homai-header-actions")!,hero=root.querySelector(".nv-p-hero")!,rail=root.querySelector(".nv-p-account-cards")!,account=rail.querySelector(".nv-p-account-card")!,money=hero.querySelector(".nv-p-money")!;
        const moneyStyle=getComputedStyle(money),railStyle=getComputedStyle(rail);
        return{pageWidth:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,header:rect(header),hero:rect(hero),brand:rect(brand),logo:rect(logo),actions:rect(actions),account:rect(account),scrollPadding:railStyle.scrollPaddingInlineStart,railPadding:railStyle.paddingInlineStart,cardBasis:getComputedStyle(account).flexBasis,money:{letterSpacing:moneyStyle.letterSpacing,wordSpacing:moneyStyle.wordSpacing,direction:moneyStyle.direction,unicodeBidi:moneyStyle.unicodeBidi,text:money.textContent}};
      });
      console.log("HOMA_HOME_GEOMETRY",JSON.stringify(homeGeometry));
      await page.screenshot({path:`test-results/homai-home-${viewport.width}.png`,fullPage:true});
      expect(homeGeometry.pageWidth).toBeLessThanOrEqual(homeGeometry.viewport+1);
      expect(Math.abs(homeGeometry.header.left-homeGeometry.hero.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(homeGeometry.header.right-homeGeometry.hero.right)).toBeLessThanOrEqual(1);
      expect(homeGeometry.logo.left).toBeGreaterThanOrEqual(homeGeometry.header.left);
      expect(homeGeometry.logo.right).toBeLessThanOrEqual(homeGeometry.header.right);
      expect(homeGeometry.brand.right).toBeGreaterThan(homeGeometry.actions.right);
      expect(homeGeometry.scrollPadding).toBe("16px");
      expect(homeGeometry.railPadding).toBe("16px");
      expect(homeGeometry.cardBasis).toBe("85%");
      expect(["normal","0px"]).toContain(homeGeometry.money.letterSpacing);
      expect(homeGeometry.money.wordSpacing).toBe("0px");
      expect(homeGeometry.money.direction).toBe("ltr");
      expect(homeGeometry.money.unicodeBidi).toBe("isolate");
      expect(homeGeometry.money.text).toContain("−");
      const nav=page.locator(".homai-bottom-nav button");
      await nav.nth(1).click();
      await expect(page.locator(".nvd-chart-card")).toBeVisible();
      await expect.poll(async()=>page.evaluate(()=>(window as any).__homaChartLogs?.length||0)).toBeGreaterThan(0);
      const sourceRows=await page.evaluate(()=>(window as any).__homaChartLogs?.[0]||[]);
      expect(sourceRows.map((row:any)=>row.date)).toEqual(sourceRows.map((row:any)=>row.date).slice().sort());
      expect(sourceRows.reduce((sum:number,row:any)=>sum+row.transactions,0)).toBe(sourceRows.reduce((sum:number,row:any)=>sum+row.daily,0));
      expect(sourceRows.every((row:any,index:number,rows:any[])=>index===0||row.cumulative>=rows[index-1].cumulative)).toBeTruthy();
      const geometry=await page.evaluate(()=>{
        const rect=(selector:string)=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
        const root=document.querySelector("main.nv-finance")!,main=root.querySelector(".nf-main")!,dock=root.querySelector(".homai-bottom-nav")!,center=dock.querySelector(".homai-ai-button")!;
        const dr=dock.getBoundingClientRect(),cr=center.getBoundingClientRect();
        const cards=Array.from(root.querySelectorAll(".nvd-stat")).map(el=>el.getBoundingClientRect().width);
        const controls=rect(".nvd-controls"),chart=rect(".nvd-chart-card"),stats=rect(".nvd-stats"),heading=rect(".nf-page-top"),shell=rect(".nvd-shell"),quick=rect(".nvd-quick"),header=rect(".homai-header"),tooltip=rect(".nvd-point-tooltip"),carousel=rect(".nvd-carousel"),highlight=rect(".nvd-highlight");
        const grid=getComputedStyle(root.querySelector(".nvd-controls")!),columns=grid.gridTemplateColumns.split(" ");
        const selection=root.querySelector(".nvd-plot")!;
        return{viewport:document.documentElement.clientWidth,pageWidth:document.documentElement.scrollWidth,mainWidth:main.getBoundingClientRect().width,heading,chart,controls,stats,shell,quick,header,tooltip,carousel,highlight,plot:rect(".nvd-plot"),yAxis:rect(".nvd-y-axis"),centerOffset:Math.abs((cr.left+cr.width/2)-(dr.left+dr.width/2)),cardWidths:cards,chartVisible:!!root.querySelector(".nvd-svg"),navPosition:getComputedStyle(dock).position,navColumns:getComputedStyle(dock).gridTemplateColumns,controlColumns:columns,tooltipZ:getComputedStyle(root.querySelector(".nvd-point-tooltip")!).zIndex,tooltipDisplay:getComputedStyle(root.querySelector(".nvd-point-tooltip")!).display,highlightRatio:highlight!.width/((root.querySelector(".nvd-carousel") as HTMLElement).clientWidth-32),carouselBackground:getComputedStyle(root.querySelector(".nvd-carousel")!).backgroundColor,selectedDay:(selection as HTMLElement).getAttribute("aria-valuenow"),selectedDayMax:(selection as HTMLElement).getAttribute("aria-valuemax"),changeCount:root.querySelectorAll(".nvd-change").length};
      });
      expect(geometry.chartVisible).toBeTruthy();
      expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.viewport+1);
      expect(geometry.mainWidth).toBeLessThanOrEqual(480);
      expect(geometry.navPosition).toBe("fixed");
      expect(geometry.header!.left).toBeGreaterThanOrEqual(0);
      expect(geometry.header!.right).toBeLessThanOrEqual(geometry.viewport);
      expect(geometry.tooltip).not.toBeNull();
      expect(geometry.tooltipDisplay).not.toBe("none");
      expect(Number(geometry.tooltipZ)).toBeGreaterThanOrEqual(1);
      expect(geometry.controlColumns).toHaveLength(2);
      expect(Math.abs(Number.parseFloat(geometry.controlColumns[0])-Number.parseFloat(geometry.controlColumns[1]))).toBeLessThanOrEqual(1);
      expect(geometry.highlightRatio).toBeGreaterThanOrEqual(0.84);
      expect(geometry.highlightRatio).toBeLessThanOrEqual(0.86);
      expect(geometry.carouselBackground).toBe("rgba(0, 0, 0, 0)");
      expect(geometry.selectedDay).toBe(geometry.selectedDayMax);
      const chartSeries = await page.locator(".nvd-svg").evaluate(svg => ({
        dates: (svg.getAttribute("data-chart-dates") || "").split(",").filter(Boolean),
        daily: (svg.getAttribute("data-daily-values") || "").split(",").map(Number),
        cumulative: (svg.getAttribute("data-cumulative-values") || "").split(",").map(Number),
        direction: getComputedStyle(svg).direction,
        mode: svg.getAttribute("data-chart-mode"),
      }));
      expect(chartSeries.direction).toBe("ltr");
      expect(chartSeries.dates).toEqual([...chartSeries.dates].sort());
      expect(chartSeries.cumulative.every((value,index,values)=>index===0||value>=values[index-1])).toBeTruthy();
      expect(await page.locator(".nvd-point-tooltip bdi").innerText()).toBe(await page.locator(".nvd-selection bdi").innerText());
      expect(chartSeries.mode).toBe("cumulative");
      expect(geometry.centerOffset).toBeLessThanOrEqual(2);
      expect(geometry.heading!.bottom).toBeLessThanOrEqual(geometry.chart!.top+2);
      expect(geometry.chart!.bottom).toBeLessThanOrEqual(geometry.controls!.top+2);
      expect(geometry.controls!.bottom).toBeLessThanOrEqual(geometry.stats!.top+2);
      expect(Math.max(...geometry.cardWidths)-Math.min(...geometry.cardWidths)).toBeLessThanOrEqual(1);
      expect(geometry.quick!.width).toBeLessThanOrEqual(geometry.shell!.width+1);
      expect(geometry.changeCount).toBeLessThanOrEqual(1);
      await page.screenshot({path:`test-results/homai-analytics-${viewport.width}.png`,fullPage:true});
      await page.locator(".nvd-range button").nth(0).click();
      await expect.poll(async()=> (await page.locator(".nvd-svg").getAttribute("data-chart-dates")||"").split(",").filter(Boolean).length).toBe(Math.min(7,chartSeries.dates.length));
      await page.locator(".nvd-range button").nth(1).click();
      await expect.poll(async()=> (await page.locator(".nvd-svg").getAttribute("data-chart-dates")||"").split(",").filter(Boolean).length).toBe(chartSeries.dates.length);
      await page.locator(".nvd-mode button").nth(1).click();
      await expect(page.locator(".nvd-mode button").nth(1)).toHaveAttribute("aria-pressed","true");
      await expect(page.locator(".nvd-svg")).toHaveAttribute("data-chart-mode","daily");
      const dailySeries = (await page.locator(".nvd-svg").getAttribute("data-daily-values")||"").split(",").map(Number);
      expect(dailySeries.some(value=>value>0)).toBeTruthy();
      await page.locator(".nvd-mode button").nth(0).click();
      await expect(page.locator(".nvd-svg")).toHaveAttribute("data-chart-mode","cumulative");
      await page.locator(".homai-bottom-nav button").nth(0).click();
      await expect(page.locator(".nv-p-home")).toBeVisible();
      await page.locator(".nv-p-home .nv-p-section").last().locator(".nv-p-section-head button").click();
      await expect(page.locator(".nv-p-transactions")).toBeVisible();
      const transactionsWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
      expect(transactionsWidth).toBeLessThanOrEqual(viewport.width+1);
      const settingsButton=page.getByRole("button",{name:"تنظیمات"});
      await settingsButton.click({force:true});
      await expect(settingsButton).toHaveAttribute("aria-current","page");
      await expect(page.locator(".nvsh-root")).toBeVisible();
      const settingsWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
      expect(settingsWidth).toBeLessThanOrEqual(viewport.width+1);
    });
  }
}


test("country changes rebuild the shared HomaAi locale without stale chart formatting", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page, "fa", "personal");
  await page.addInitScript(() => {
    const marker = "HOMAAI_LOCALE:";
    if (window.name.startsWith(marker)) {
      const profile = JSON.parse(window.name.slice(marker.length));
      const prefs = {
        country: profile.country, language: profile.language, currency: profile.currency,
        calendar: profile.calendar, numberSystem: profile.numberSystem, digits: profile.digits,
        firstDay: profile.firstDay, weekend: profile.weekend, dateFormat: profile.dateFormat
      };
      localStorage.setItem("projectx-country", profile.country);
      localStorage.setItem("projectx-language", profile.language);
      localStorage.setItem("novyra-finance-currency", profile.currency);
      localStorage.setItem("novyra-date-format", profile.dateFormat);
      localStorage.setItem("novyra-preferences-v1", JSON.stringify(prefs));
    }
    const now = new Date();
    const date = [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"), String(now.getDate()).padStart(2,"0")].join("-");
    localStorage.setItem("novyra-finance-transactions-v1:pw-user:personal", JSON.stringify([
      { id:"locale-switch-expense", title:"Locale check", amount:12345, kind:"expense", category:"خوراک", date }
    ]));
  });
  await page.goto("/");
  await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({ timeout: 30_000 });

  const profiles = [
    { country:"IR", language:"fa", currency:"IRT", calendar:"persian", numberSystem:"arabext", digits:"fa", firstDay:"saturday", weekend:[5], dateFormat:"YYYY/MM/DD", direction:"rtl" },
    { country:"US", language:"en", currency:"USD", calendar:"gregory", numberSystem:"latn", digits:"en", firstDay:"sunday", weekend:[0,6], dateFormat:"MM/DD/YYYY", direction:"ltr" },
    { country:"AF", language:"fa", currency:"AFN", calendar:"persian", numberSystem:"arabext", digits:"fa", firstDay:"saturday", weekend:[5], dateFormat:"YYYY/MM/DD", direction:"rtl" },
    { country:"SA", language:"ar", currency:"SAR", calendar:"islamic-umalqura", numberSystem:"arab", digits:"ar", firstDay:"sunday", weekend:[5,6], dateFormat:"DD/MM/YYYY", direction:"rtl" },
    { country:"TR", language:"tr", currency:"TRY", calendar:"gregory", numberSystem:"latn", digits:"en", firstDay:"monday", weekend:[0,6], dateFormat:"DD.MM.YYYY", direction:"ltr" },
    { country:"IN", language:"hi", currency:"INR", calendar:"gregory", numberSystem:"latn", digits:"en", firstDay:"monday", weekend:[0,6], dateFormat:"DD/MM/YYYY", direction:"ltr" }
  ];

  for (const profile of profiles) {
    if (profile.country !== "IR") {
      await page.evaluate(value => { window.name = "HOMAAI_LOCALE:" + JSON.stringify(value); }, profile);
      await page.reload();
      await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({ timeout: 30_000 });
    }
    await page.locator(".homai-bottom-nav button").nth(1).click();
    const root = page.locator("main.nv-finance");
    await expect(root).toHaveAttribute("lang", profile.language);
    await expect(root).toHaveAttribute("dir", profile.direction);
    await expect(page.locator(".nvd-currency bdi")).toHaveText(profile.currency);
    await expect(page.locator(".nvd-selection")).toBeVisible();
    await expect(page.locator(".nvd-svg circle")).toBeVisible();
    await expect(page.locator(".nvd-x-axis span").first()).not.toBeEmpty();
    const width = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
    expect(width.page).toBeLessThanOrEqual(width.viewport + 1);
  }
});

test("financial calendar stores monthly installments and restores them after reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page, "fa", "personal");
  await page.goto("/");
  await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({ timeout: 30_000 });
  await page.locator(".homai-bottom-nav button").nth(1).click();
  await page.getByRole("button", { name: /تقویم مالی/ }).click();
  await expect(page.locator(".cal-screen")).toBeVisible();

  const dueDate = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 2);
    return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
  });
  await page.locator(".cal-events-head button").click();
  const modal = page.locator(".cal-commitment-modal");
  await expect(modal).toBeVisible();
  await modal.locator("input").nth(0).fill("قسط آزمایشی");
  await modal.locator("input").nth(1).fill("125000");
  await modal.locator('input[type="date"]').fill(dueDate);
  await modal.locator("input").nth(3).fill("وام");
  await modal.locator("input").nth(4).fill("3");
  await modal.locator("select").selectOption("3");
  await modal.getByRole("button", { name: "ذخیره سررسید" }).click();

  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem("novyra-finance-commitments-v1:pw-user:personal") || "[]");
    return rows.length;
  })).toBe(3);
  await expect(page.locator(".cal-upcoming-reminders")).toContainText("قسط آزمایشی");
  await page.reload();
  await expect(page.locator(".nv-finance[data-account-type]")).toBeVisible({ timeout: 30_000 });
  await page.locator(".homai-bottom-nav button").nth(1).click();
  await page.getByRole("button", { name: /تقویم مالی/ }).click();
  await expect(page.locator(".cal-upcoming-reminders")).toContainText("قسط آزمایشی");
  await page.locator(".cal-upcoming-reminders button").first().click();
  await expect(page.locator(".cal-commitment-event")).toHaveCount(1);
  await page.locator(".cal-commitment-toggle").click();
  await expect(page.locator(".cal-commitment-event")).toHaveClass(/is-paid/);
});


for (const width of [360, 412]) {
  test(`shared HomaAi header keeps the complete brand visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await prepare(page, "fa", "personal");
    await page.goto("/");
    const brand = page.locator(".homai-header-brand .nf-brand-wordmark");
    await expect(brand).toHaveText("HomaAi");
    for (const tabIndex of [0, 1, 3, 4]) {
      if (tabIndex !== 0) await page.locator(".homai-bottom-nav button").nth(tabIndex).click();
      await expect(brand).toBeVisible();
      const geometry = await brand.evaluate(el => { const r=el.getBoundingClientRect(); const s=getComputedStyle(el); return {left:r.left,right:r.right,width:r.width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,direction:s.direction,unicodeBidi:s.unicodeBidi,whiteSpace:s.whiteSpace}; });
      expect(geometry.width).toBeGreaterThan(35);
      expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
      expect(geometry.direction).toBe("ltr");
      expect(geometry.unicodeBidi).toBe("isolate");
      expect(geometry.whiteSpace).toBe("nowrap");
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(width);
    }
  });
}

test("transaction edit and confirmed delete work from the full transaction list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page, "fa", "personal");
  await page.addInitScript(() => {
    localStorage.setItem("novyra-finance-transactions-v1:pw-user:personal", JSON.stringify([
      { id: "edit-delete-e2e", title: "Original expense", amount: 1000, kind: "expense", category: "خوراک", date: "2026-12-01", note: "" }
    ]));
  });
  await page.goto("/");
  await expect(page.locator(".nv-p-home")).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: /مشاهده همه/ }).click();
  const row = page.locator(".nf-transaction").filter({ hasText: "Original expense" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "ویرایش تراکنش" }).click();
  const sheet = page.locator(".nv-tx-sheet");
  await expect(sheet).toBeVisible();
  await sheet.locator(".nv-tx-field input").first().fill("Edited expense");
  await sheet.locator("#nv-tx-amount").fill("2000");
  await sheet.locator(".nv-tx-save").click();
  await expect(sheet).toBeHidden({timeout:15000});
  await expect(page.locator(".nf-transaction").filter({ hasText: "Edited expense" })).toBeVisible({timeout:15000});
  const edited = page.locator(".nf-transaction").filter({ hasText: "Edited expense" });
  page.once("dialog", dialog => dialog.accept());
  await edited.locator('button[title="حذف"]').click();
  await expect(edited).toHaveCount(0);
});
