import { test, expect } from "@playwright/test";

test("two independent browser contexts see the same account transactions from the shared API", async ({ browser }) => {
  test.setTimeout(180_000);
  const server = {
    items: [] as Array<Record<string, any>>,
    collections: { accounts: [] as Array<Record<string, any>>, categories: [] as Array<Record<string, any>>, recurring: [] as Array<Record<string, any>> },
    workspace: { id: "finance-sync-workspace", type: "personal", name: "Personal", currency: "IRT" },
    ledgerRevision: 1,
  };
  const makeContext = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
      localStorage.setItem("projectx-token", "finance-sync-e2e-token");
      localStorage.setItem("projectx-language", "fa");
      localStorage.setItem("novyra-text-direction", "rtl");
      localStorage.setItem("novyra-finance-currency", "IRT");
      for (const currency of ["IRR", "IRT", "USD"]) localStorage.setItem("nv-personal-accounts:" + currency, JSON.stringify([]));
      localStorage.setItem("novyra-preferences-v1", JSON.stringify({ country: "IR", language: "fa", direction: "rtl", currency: "IRT", calendar: "persian", dateFormat: "YYYY/MM/DD", numberSystem: "arabext", digits: "fa", firstDay: "saturday" }));
    });
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.hostname.includes("projectx-novyratam.workers.dev")) return route.continue();
      const path = url.pathname;
      if (path === "/finance/ledger") {
        if (request.method() === "GET") return route.fulfill({ json: { accounts: server.collections.accounts.map(item => ({ ...item })), transactions: server.items.map(item => ({ ...item })), revision: server.ledgerRevision } });
        if (request.method() === "PUT") { const payload = request.postDataJSON(); if (Number(payload.revision) !== server.ledgerRevision) return route.fulfill({ status: 409, json: { error: "revision_conflict" } }); server.collections.accounts = (payload.accounts || []).map((item: any) => ({ ...item })); server.items = (payload.transactions || []).map((item: any) => ({ ...item })); server.ledgerRevision += 1; return route.fulfill({ json: { ok: true, revision: server.ledgerRevision } }); }
      }
      if (path === "/auth/me") return route.fulfill({ json: { user: { id: "finance-sync-user", email: "sync@example.test", displayName: "Sync User", profile: { accountType: "personal", appLockType: "none" } } } });
      if (path === "/workspaces") return route.fulfill({ json: { workspaces: [server.workspace] } });
      const segments = path.split("/");
      if (segments[1] === "finance" && ["accounts", "categories", "recurring"].includes(segments[2])) {
        const resource = segments[2] as "accounts" | "categories" | "recurring";
        const rows = server.collections[resource];
        if (request.method() === "GET") return route.fulfill({ json: { items: rows.map(item => ({ ...item })) } });
        if (request.method() === "PUT") {
          const payload = request.postDataJSON();
          for (const item of payload.items || []) {
            const existing = rows.find(row => row.id === item.id);
            if (existing?.deletedAt) continue;
            if (existing) Object.assign(existing, item); else rows.push({ ...item });
          }
          return route.fulfill({ json: { ok: true, saved: (payload.items || []).length } });
        }
        if (request.method() === "DELETE") {
          const existing = rows.find(row => row.id === decodeURIComponent(segments[3] || ""));
          if (existing) existing.deletedAt = new Date().toISOString();
          return route.fulfill({ json: { ok: true } });
        }
      }
      if (path === "/finance/transactions" && request.method() === "GET") return route.fulfill({ json: { items: server.items.map(item => ({ ...item })) } });
      if (path === "/finance/transactions" && request.method() === "PUT") {
        const payload = request.postDataJSON();
        for (const item of payload.items || []) {
          const index = server.items.findIndex(row => row.id === item.id);
          if (index >= 0) server.items[index] = { ...item };
          else server.items.push({ ...item });
        }
        return route.fulfill({ json: { ok: true, saved: (payload.items || []).length } });
      }
      if (path.startsWith("/finance/transactions/") && request.method() === "DELETE") {
        const id = decodeURIComponent(path.split("/").pop() || "");
        server.items = server.items.filter(item => item.id !== id);
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ json: { ok: true } });
    });
    return context;
  };

  const firstContext = await makeContext();
  const first = await firstContext.newPage();
  await first.goto("/");
  await expect(first.locator(".nv-p-home")).toBeVisible({ timeout: 30_000 });

  await first.locator(".nv-p-quick button").first().click();
  let sheet = first.locator(".nv-tx-sheet");
  await expect(sheet).toBeVisible();
  await sheet.locator("#nv-tx-amount").fill("1250000");
  await sheet.locator(".nv-tx-field input").first().fill("Sync expense");
  await sheet.locator(".nv-tx-save").click();
  await expect(first.getByText("Sync expense")).toBeVisible();
  await expect.poll(() => server.items.some(item => item.title === "Sync expense")).toBe(true);

  await first.locator(".nv-p-quick button").nth(1).click();
  sheet = first.locator(".nv-tx-sheet");
  await sheet.locator("#nv-tx-amount").fill("5000000");
  await sheet.locator(".nv-tx-field input").first().fill("Sync income");
  await sheet.locator(".nv-tx-save").click();
  await expect.poll(() => server.items.some(item => item.title === "Sync income")).toBe(true);

  await first.locator(".nv-p-quick button").first().click();
  sheet = first.locator(".nv-tx-sheet");
  await sheet.locator(".nv-tx-seg").nth(2).click();
  await expect(sheet.locator(".nv-tx-no-transfer-accounts")).toBeVisible();
  await expect(sheet.locator("#nv-tx-amount")).toBeHidden();
  const openAccountModal = async () => { const emptyCta=sheet.locator(".nv-tx-no-transfer-accounts button"); if(await emptyCta.isVisible()) await emptyCta.click(); else await sheet.locator(".nv-tx-account-section .nv-tx-section-title button").filter({hasText:"افزودن حساب"}).click(); };
  const addAccount = async (name:string,kind:string,balance:string) => { await openAccountModal(); const modal=first.locator(".nv-tx-account-modal"); await expect(modal).toBeVisible(); if(name==="Cash"){await expect(modal.locator("label").nth(0).locator("input")).toHaveAttribute("required","");await expect(modal.locator("label").nth(1).locator("select")).not.toHaveAttribute("required");await expect(modal.locator("label").nth(1).locator("select")).toHaveValue("bank");await expect(modal.locator("label").filter({hasText:"موجودی افتتاحیه"}).locator("input")).toHaveAttribute("required","");} await modal.locator("label").nth(0).locator("input").fill(name); await modal.locator("label").nth(1).locator("select").selectOption(kind); await modal.locator("label").filter({hasText:"موجودی افتتاحیه"}).locator("input").fill(balance); await modal.getByRole("button",{name:"ذخیره حساب"}).click(); await expect(modal).toHaveCount(0); };
  await addAccount("Cash","cash","1000000");
  await expect(sheet.locator(".nv-tx-no-transfer-accounts")).toHaveCount(0);
  await expect(sheet.locator("#nv-tx-amount")).toBeVisible();
  await sheet.locator("#nv-tx-amount").fill("250000");
  await openAccountModal(); const duplicateModal=first.locator(".nv-tx-account-modal"); await duplicateModal.locator("label").nth(0).locator("input").fill("Cash"); await duplicateModal.getByRole("button",{name:"ذخیره حساب"}).click(); await expect(duplicateModal.locator(".nv-tx-account-error")).toContainText("قبلاً ثبت شده"); await duplicateModal.locator("header button").click();
  await addAccount("Bank","bank","500000");
  await expect(sheet.locator(".nv-tx-transfer select")).toHaveCount(2);
  await sheet.locator(".nv-tx-transfer select").nth(0).selectOption("Cash");
  await sheet.locator(".nv-tx-transfer select").nth(1).selectOption("Bank");
  await sheet.locator(".nv-tx-save").click();
  await expect.poll(() => server.items.some(item => item.kind === "transfer" && item.fromAccount === "Cash" && item.toAccount === "Bank")).toBe(true);

  const secondContext = await makeContext();
  const second = await secondContext.newPage();
  await second.goto("/");
  await expect(second.locator(".nv-p-home")).toBeVisible({ timeout: 30_000 });
  await expect.poll(()=>second.evaluate(()=>{const accounts=JSON.parse(localStorage.getItem("nv-personal-accounts:IRT")||"[]");return accounts.includes("Cash")&&accounts.includes("Bank")}),{timeout:30_000}).toBe(true);
  await expect.poll(()=>second.evaluate(()=>JSON.parse(localStorage.getItem("nv-personal-account-details:IRT")||"{}").Cash?.initialBalance),{timeout:30_000}).toBe(1000000);
  await expect(second.getByText("Sync expense")).toBeVisible();
  await expect(second.getByText("Sync income")).toBeVisible();
    const cashCard = second.locator(".nv-p-account-card").filter({hasText:"Cash"});
  const bankCard = second.locator(".nv-p-account-card").filter({hasText:"Bank"});
  await expect(cashCard).toContainText("۷۵۰,۰۰۰\u00A0تومان");
  await expect(bankCard).toContainText("۷۵۰,۰۰۰\u00A0تومان");
  await cashCard.click();
  await expect(second.locator(".nv-p-transactions")).toBeVisible();
  await expect(second.locator(".nv-p-account-filter-chip")).toContainText("Cash");
  await expect(second.locator(".nf-transaction").filter({hasText:"انتقال از Cash به Bank"})).toBeVisible();
  await second.locator(".nv-p-account-filter-chip").click();
  await second.reload();
  await expect(second.locator(".nv-p-home")).toBeVisible({timeout:30_000});
  await second.locator(".nv-p-section-head button").first().click();
  const transferListRow=second.locator(".nf-transaction").filter({hasText:"انتقال از Cash به Bank"});
  await expect(transferListRow).toBeVisible();
  const transferIconStyle = await transferListRow.locator(".nf-tx-icon.transfer").evaluate(el => ({color:getComputedStyle(el).color,background:getComputedStyle(el).backgroundColor}));
  expect(transferIconStyle.color).toBe("rgb(93, 131, 162)");
  await expect(second.locator(".nf-transaction").filter({ hasText: "Sync expense" })).toContainText("۱,۲۵۰,۰۰۰");
  await expect(second.locator(".nf-transaction").filter({ hasText: "Sync income" })).toContainText("۵,۰۰۰,۰۰۰");
  expect(server.items.some(item => item.kind === "transfer" && item.fromAccount === "Cash" && item.toAccount === "Bank")).toBe(true);
  expect(server.collections.accounts.find(item=>item.name==="Cash")?.initialBalance).toBe(1000000);
  expect(server.collections.accounts.find(item=>item.name==="Bank")?.initialBalance).toBe(500000);

  const expenseRow = second.locator(".nf-transaction").filter({ hasText: "Sync expense" });
  await expenseRow.getByRole("button", { name: "ویرایش تراکنش" }).click();
  const editSheet = second.locator(".nv-tx-sheet");
  await editSheet.locator("#nv-tx-amount").fill("1400000");
  await editSheet.locator(".nv-tx-save").click();
  await expect.poll(() => server.items.find(item => item.title === "Sync expense")?.amount).toBe(1400000);
  await first.reload();
  await expect(first.locator(".nv-p-home")).toBeVisible({ timeout: 30_000 });
  await first.locator(".nv-p-section-head button").first().click();
  await expect(first.locator(".nf-transaction").filter({ hasText: "Sync expense" })).toContainText("۱,۴۰۰,۰۰۰");

  // Saved accounts on a second device must preselect distinct transfer endpoints.
  await second.locator("nav.homai-bottom-nav button").first().click();
  await second.locator(".nv-p-quick button").first().click();
  const accountSheet = second.locator(".nv-tx-sheet");
  await accountSheet.locator(".nv-tx-seg").nth(2).click();
  const syncedAccounts = await second.evaluate(() => JSON.parse(localStorage.getItem("nv-personal-accounts:IRT") || "[]"));
  const fromAccount = await accountSheet.locator(".nv-tx-transfer select").nth(0).inputValue();
  const toAccount = await accountSheet.locator(".nv-tx-transfer select").nth(1).inputValue();
  expect(syncedAccounts).toContain(fromAccount);
  expect(syncedAccounts).toContain(toAccount);
  expect(fromAccount).not.toBe(toAccount);
  await accountSheet.locator(".nv-tx-seg").nth(0).click();
  await accountSheet.locator(".nv-tx-account-toggle").click();
  second.on("dialog", dialog => dialog.accept());
  await accountSheet.getByRole("button", { name: "حذف حساب Bank" }).click();
  await expect.poll(() => server.collections.accounts.find(item => item.name === "Bank")?.deletedAt).toBeTruthy();
  await expect.poll(() => second.evaluate(() => JSON.parse(localStorage.getItem("nv-personal-accounts:IRT") || "[]"))).not.toContain("Bank");
  await expect.poll(() => second.evaluate(() => JSON.parse(localStorage.getItem("nv-personal-accounts:IRT") || "[]"))).toContain("Cash");
  await accountSheet.locator(".nv-tx-close").click();
  await second.reload();
  await expect(second.locator(".nv-p-home")).toBeVisible({timeout:30_000});
  await expect(second.locator(".nv-p-account-card").filter({hasText:"Bank"})).toHaveCount(0);
  await expect(second.locator(".nv-p-account-card").filter({hasText:"Cash"})).toContainText("۷۵۰,۰۰۰\u00A0تومان");
  await first.reload();
  await expect(first.locator(".nv-p-home")).toBeVisible({timeout:30_000});
  await expect(first.locator(".nv-p-account-card").filter({hasText:"Bank"})).toHaveCount(0);
  await expect(first.locator(".nv-p-account-card").filter({hasText:"Cash"})).toContainText("۷۵۰,۰۰۰\u00A0تومان");

  await firstContext.close();
  await secondContext.close();
});
