import { test, expect } from "@playwright/test";

const account={id:"preview-user",email:"saved@example.com",displayName:"Saved User",xp:0,gamesPlayed:0,profile:{accountType:"personal",appLockType:"none"}};
const savedToken="preview-session-token-012345678901234567890123456789";

for (const width of [360,412]) {
  test(`saved session survives startup and sessionStorage clearing at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:820});
    await page.addInitScript(({token,user})=>{
      localStorage.setItem("projectx-token",token);
      localStorage.setItem("projectx-account",JSON.stringify({name:user.displayName,email:user.email}));
      localStorage.setItem("projectx-user-id",user.id);
    },{token:savedToken,user:account});
    await page.route("**/auth/me",route=>route.abort("internetdisconnected"));
    await page.goto("/");
    await expect(page.locator("main.nv-finance")).toBeVisible();
    await page.evaluate(()=>sessionStorage.clear());
    await page.reload();
    await expect(page.locator("main.nv-finance")).toBeVisible();
    await expect(page.locator("main.nv-finance")).not.toHaveCount(0);
    await expect(page.getByText(/اتصال موقتاً در دسترس نیست/)).toBeVisible();
    expect(await page.evaluate(()=>localStorage.getItem("projectx-token"))).toBe(savedToken);
  });
}

test("saved localStorage session restores in a fresh browser context after tab discard",async({browser,page})=>{
  await page.addInitScript(({token,user})=>{localStorage.setItem("projectx-token",token);localStorage.setItem("projectx-account",JSON.stringify({name:user.displayName,email:user.email}));localStorage.setItem("projectx-user-id",user.id);},{token:savedToken,user:account});
  await page.route("**/auth/me",route=>route.abort("internetdisconnected"));
  await page.goto("/");
  await expect(page.locator("main.nv-finance")).toBeVisible();
  const storageState=await page.context().storageState();
  const discarded=await browser.newContext({storageState});
  const restored=await discarded.newPage();
  await restored.route("**/auth/me",route=>route.abort("internetdisconnected"));
  await restored.goto("/");
  await expect(restored.locator("main.nv-finance")).toBeVisible();
  await discarded.close();
});

test("only an authoritative 401 clears the saved session",async({page})=>{
  await page.addInitScript(({token,user})=>{
    localStorage.setItem("projectx-token",token);
    localStorage.setItem("projectx-account",JSON.stringify({name:user.displayName,email:user.email}));
    localStorage.setItem("projectx-user-id",user.id);
  },{token:savedToken,user:account});
  await page.route("**/auth/me",route=>route.fulfill({status:401,contentType:"application/json",body:JSON.stringify({message:"Session expired"})}));
  await page.goto("/");
  await expect(page.locator("main.nv-finance")).toHaveCount(0);
  await expect(page.getByRole("button",{name:/Create account|ساخت حساب/})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("projectx-token"))).toBeNull();
});

test("touch phone in emulated desktop-site mode selects phone layout",async({browser})=>{
  const context=await browser.newContext({viewport:{width:980,height:900},hasTouch:true,isMobile:false,userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"});
  const page=await context.newPage();
  await page.addInitScript(()=>{Object.defineProperty(screen,"width",{configurable:true,value:412});});
  await page.goto("/");
  await expect.poll(()=>page.locator("html").getAttribute("class")).toContain("novyra-layout-phone");
  await expect(page.locator(".novyra-desktop-site-hint")).toBeVisible();
  await context.close();
});

test("real desktop defaults to centered desktop layout",async({browser})=>{
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  const page=await context.newPage();
  await page.goto("/");
  await expect.poll(()=>page.locator("html").getAttribute("class")).toContain("novyra-layout-desktop");
  await context.close();
});

test("new Google callback enters onboarding, not the app, and asks for no second password",async({page})=>{
  await page.route("**/auth/me",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:{...account,displayName:"Google Preview User",profile:{accountType:"personal",onboardingCompleted:false}}})}));
  await page.goto("/#google_token="+savedToken+"&google_new=1");
  await expect(page.locator(".px-signup-one-page")).toBeVisible();
  await expect(page.locator("main.nv-finance")).toHaveCount(0);
  await expect(page.getByLabel(/First name|نام/)).toBeVisible();
  await expect(page.locator('input[autocomplete="new-password"]')).toHaveCount(0);
  expect(await page.evaluate(()=>location.hash)).toBe("");
});

test("returning Google callback enters the app without onboarding",async({page})=>{
  await page.route("**/auth/me",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:account})}));
  await page.goto("/#google_token="+savedToken);
  await expect(page.locator("main.nv-finance")).toBeVisible();
  await expect(page.locator(".px-signup-one-page")).toHaveCount(0);
});

test("31-second background interval returns to the local lock instead of login",async({page})=>{
  await page.addInitScript(({token,user})=>{
    localStorage.setItem("projectx-token",token);
    localStorage.setItem("projectx-account",JSON.stringify({name:user.displayName,email:user.email}));
    localStorage.setItem("projectx-user-id",user.id);
    localStorage.setItem("projectx-app-lock-type","pin");
    localStorage.setItem("projectx-app-lock-user",user.id);
    localStorage.setItem("projectx-app-lock-configured","1");
    localStorage.setItem("projectx-last-background-at",String(Date.now()-31000));
  },{token:savedToken,user:account});
  await page.route("**/auth/me",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({user:account})}));
  await page.goto("/");
  await expect(page.locator(".nv-lock-screen")).toBeVisible();
  await expect(page.getByText(/Enter your PIN|رمز خود را وارد کن/)).toBeVisible();
});

test("email signup country selection applies editable Iran defaults immediately",async({page})=>{
  await page.goto("/");
  await page.getByRole("button",{name:/Create account|ساخت حساب/}).click();
  await page.getByRole("combobox",{name:/Country|کشور/}).click();
  await page.getByRole("searchbox").fill("Iran");
  await page.getByRole("option").filter({hasText:"IR"}).getByRole("button").click();
  await expect.poll(()=>page.locator("html").getAttribute("lang")).toBe("fa");
  await expect(page.locator(".nv-country-preferences select").nth(0)).toHaveValue("fa");
  await expect(page.locator(".nv-country-preferences select").nth(1)).toHaveValue("IRT");
  await expect(page.locator(".nv-country-preferences select").nth(2)).toHaveValue("persian");
  await expect(page.locator(".nv-country-preferences select").nth(3)).toHaveValue("arabext");
  await expect(page.locator(".nv-country-preferences select").nth(4)).toHaveValue("saturday");
});
