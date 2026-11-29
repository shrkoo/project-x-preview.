"use client";

import { useEffect, useState } from "react";
import NovyraSignupFlow from "./components/NovyraSignupFlow";
import Onboarding from "./components/Onboarding";
import NovyraLuxuryApp from "./components/NovyraLuxuryApp";
import AppLockScreen from "./components/AppLockScreen";
import { apiRequest, clearSession, ApiRequestError } from "./lib/api";
import { languages, languageByCode } from "./data/languages";
import {removeDeviceLock} from "./lib/device-lock";
import { resolveDeviceLayout, type LayoutPreference } from "./lib/device-layout";

type Language = (typeof languages)[number]["code"];
type Account = { id: string; email: string; displayName: string; xp?: number; gamesPlayed?: number; role?: string; profile?: { accountType?: "personal" | "business"; appLockType?: "none"|"pin"|"pattern"|"biometric" } };

const allowedLanguages = new Set(languages.map(item => item.code));

export default function Home() {
  const [account, setAccount] = useState<Account | null>(null);
  const [language, setLanguage] = useState<Language>("fa");
  const [directionOverride,setDirectionOverride] = useState<"rtl"|"ltr"|null>(null);
  const [startupReady, setStartupReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [locked, setLocked] = useState(false);
  const [googleOnboarding, setGoogleOnboarding] = useState(false);
  const [desktopSiteHint,setDesktopSiteHint]=useState(false);

  useEffect(() => {
    const applyLayout=()=>{
      const stored=(localStorage.getItem("projectx-layout-preference")||"auto") as LayoutPreference;
      const result=resolveDeviceLayout({preference:stored,coarsePointer:window.matchMedia("(pointer: coarse)").matches,maxTouchPoints:navigator.maxTouchPoints||0,screenWidth:window.screen.width||window.innerWidth,innerWidth:window.innerWidth,visualViewportWidth:window.visualViewport?.width||window.innerWidth});
      document.documentElement.classList.toggle("novyra-layout-phone",result.layout==="phone");
      document.documentElement.classList.toggle("novyra-layout-desktop",result.layout==="desktop");
      document.documentElement.classList.toggle("novyra-layout-desktop-wide",result.wideDesktop);
      setDesktopSiteHint(result.desktopSiteHint && localStorage.getItem("novyra-desktop-hint-dismissed")!=="1");
    };
    applyLayout();
    window.addEventListener("resize",applyLayout);
    window.addEventListener("orientationchange",applyLayout);
    window.addEventListener("novyra:layout-change",applyLayout);
    return ()=>{window.removeEventListener("resize",applyLayout);window.removeEventListener("orientationchange",applyLayout);window.removeEventListener("novyra:layout-change",applyLayout);};
  }, []);

  function handleSessionFailure(error: unknown) {
    if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) {
      clearSession();
      setAccount(null);
      setGoogleOnboarding(false);
      return;
    }
    // Keep the saved token when the server is temporarily unreachable.
    // A network hiccup must never silently sign the user out.
    setNotice("اتصال موقتاً در دسترس نیست؛ با حساب ذخیره‌شده ادامه می‌دهی.");
  }


  useEffect(() => {
    let alive = true;
    const storedLanguage = localStorage.getItem("projectx-language");
    const savedLanguage = (storedLanguage === "ku" ? "ckb" : storedLanguage) as Language | null;
    if (storedLanguage === "ku") { localStorage.setItem("projectx-language-legacy", "ku"); localStorage.setItem("projectx-language", "ckb"); }
    const nextLanguage = savedLanguage && allowedLanguages.has(savedLanguage) ? savedLanguage : "fa";
    setLanguage(nextLanguage);
    document.documentElement.lang = nextLanguage;
    const savedDirection=localStorage.getItem("novyra-text-direction");
    const direction=savedDirection==="rtl"||savedDirection==="ltr"?savedDirection:null;
    setDirectionOverride(direction);
    document.documentElement.dir = direction || (languageByCode.get(nextLanguage)?.rtl ? "rtl" : "ltr");

    const currentUrl = new URL(window.location.href);
    // A password-reset link must take priority over any existing saved session.
    // Otherwise the app restores the old session and never mounts the reset form.
    const passwordResetToken = currentUrl.searchParams.get("reset");
    if (passwordResetToken) {
      clearSession();
      setAccount(null);
      setStartupReady(true);
      return () => { alive = false; };
    }

    const fragment = new URLSearchParams(currentUrl.hash.replace(/^#/, ""));
    const googleToken = fragment.get("google_token");
    const googleNew = fragment.get("google_new") === "1";
    const googleError = fragment.get("google_error") || currentUrl.searchParams.get("error");
    if (googleError) { currentUrl.hash = ""; currentUrl.searchParams.delete("error"); window.history.replaceState({}, "", currentUrl.pathname + currentUrl.search); setNotice(googleError === "access_denied" ? "ورود با Google لغو شد؛ هر زمان خواستی دوباره تلاش کن." : googleError); setStartupReady(true); return () => { alive = false; }; }
    if (googleToken && googleNew && localStorage.getItem("projectx-onboarding-complete:" + (localStorage.getItem("projectx-user-id") || "")) !== "1") { setGoogleOnboarding(true); setStartupReady(true); return () => { alive = false; }; }
    if (googleToken) {
      const lockRecoveryPending=localStorage.getItem("projectx-lock-recovery-pending")==="1";
      if(lockRecoveryPending){localStorage.setItem("projectx-lock-recovery-authorized","1");localStorage.removeItem("projectx-lock-recovery-pending");}
      localStorage.setItem("projectx-token", googleToken);
      try { void navigator.storage?.persist?.().catch(() => false); } catch {}
      currentUrl.hash = "";
      window.history.replaceState({}, "", currentUrl.pathname + currentUrl.search);
      apiRequest<{user:Account}>("/auth/me").then(data => {
        if (!alive) return;
        setAccount(data.user);
        if(lockRecoveryPending)setLocked(true);
        localStorage.setItem("projectx-user-id",data.user.id);
        localStorage.setItem("projectx-account", JSON.stringify({name:data.user.displayName,email:data.user.email}));
        setStartupReady(true);
      }).catch(error => {
        if (!alive) return;
        handleSessionFailure(error);
        setStartupReady(true);
      });
      return () => { alive = false; };
    }

    const verificationToken = currentUrl.searchParams.get("verify");
    if (verificationToken) {
      apiRequest<{ message?: string }>("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: verificationToken })
      }).then(result => {
        if (alive) setNotice(result.message || "ایمیل با موفقیت تأیید شد.");
      }).catch(error => {
        if (alive) setNotice(error instanceof Error ? error.message : "تأیید ایمیل ناموفق بود.");
      });
      currentUrl.searchParams.delete("verify");
      window.history.replaceState({}, "", currentUrl.pathname + currentUrl.search + currentUrl.hash);
    }

    const token = localStorage.getItem("projectx-token");
    if (!token) {
      setStartupReady(true);
      return () => { alive = false; };
    }

    let cached: {name?:string;email?:string}|null=null;
    try { cached=JSON.parse(localStorage.getItem("projectx-account")||"null"); } catch {}
    setAccount({id:localStorage.getItem("projectx-user-id")||"cached-session",email:cached?.email||"",displayName:cached?.name||"Homa AI"});
    setStartupReady(true);
    apiRequest<{ user: Account }>("/auth/me").then(data => {
      if (!alive) return;
      setAccount(data.user);
      localStorage.setItem("projectx-user-id",data.user.id);
      const hiddenAt=Number(localStorage.getItem("projectx-last-background-at")||0);
      const delayRaw=localStorage.getItem("projectx-app-lock-delay")||"30s";
      const delay=delayRaw==="1m"?60000:delayRaw==="5m"?300000:30000;
      const deviceLock=localStorage.getItem("projectx-app-lock-type");
      if (hiddenAt>0 && Date.now()-hiddenAt>=delay && ["pin","pattern","biometric"].includes(deviceLock||"") && localStorage.getItem("projectx-app-lock-user")===data.user.id) setLocked(true);
      localStorage.removeItem("projectx-last-background-at");
      localStorage.setItem("projectx-account", JSON.stringify({ name: data.user.displayName, email: data.user.email }));
    }).catch(error => {
      if (!alive) return;
      handleSessionFailure(error);
      setStartupReady(true);
    });

    return () => { alive = false; };
  }, []);

  function completeOnboarding(user: Account | null, nextLanguage: Language) {
    setLanguage(nextLanguage);
    localStorage.setItem("projectx-language", nextLanguage);
    document.documentElement.lang = nextLanguage;
    const savedDirection=localStorage.getItem("novyra-text-direction");
    const direction=savedDirection==="rtl"||savedDirection==="ltr"?savedDirection:null;
    setDirectionOverride(direction);
    document.documentElement.dir = direction || (languageByCode.get(nextLanguage)?.rtl ? "rtl" : "ltr");
    if (user) {
      setAccount(user);
      localStorage.setItem("projectx-user-id",user.id);
      localStorage.setItem("projectx-onboarding-complete:"+user.id,"1");
      const deviceLock = localStorage.getItem("projectx-app-lock-type");
      if (["pin","pattern","biometric"].includes(deviceLock||"") && (localStorage.getItem("projectx-app-lock-configured") === "1" || localStorage.getItem("projectx-app-lock-credential")) && localStorage.getItem("projectx-app-lock-user") === user.id) setLocked(true);
      localStorage.setItem("projectx-account", JSON.stringify({ name: user.displayName, email: user.email }));
      setStartupReady(true);
      return;
    }
    const token = localStorage.getItem("projectx-token");
    if (token) {
      apiRequest<{ user: Account }>("/auth/me").then(data => { setAccount(data.user); const type=localStorage.getItem("projectx-app-lock-type"); if((type==="pin"||type==="pattern")&&localStorage.getItem("projectx-app-lock-user")===data.user.id&&localStorage.getItem("projectx-app-lock-configured")==="1") setLocked(true); }).catch(error => {
        handleSessionFailure(error);
      }).finally(() => setStartupReady(true));
    } else {
      setAccount(null);
      setStartupReady(true);
    }
  }

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    localStorage.setItem("projectx-language", nextLanguage);
    localStorage.removeItem("novyra-text-direction");
    setDirectionOverride(null);
    document.documentElement.lang = nextLanguage;
    document.documentElement.dir = languageByCode.get(nextLanguage)?.rtl ? "rtl" : "ltr";
  }




  useEffect(() => {
    if (!account) return;
    let hiddenAt = 0;
    const delay = () => {
      const value = localStorage.getItem("projectx-app-lock-delay") || "30s";
      return value === "1m" ? 60000 : value === "5m" ? 300000 : 30000;
    };
    const lockIfConfigured = () => {
      const type = localStorage.getItem("projectx-app-lock-type") || "none";
      const owner = localStorage.getItem("projectx-app-lock-user");
      if (["pin","pattern","biometric"].includes(type) && owner === account.id && (localStorage.getItem("projectx-app-lock-configured") === "1" || localStorage.getItem("projectx-app-lock-credential"))) setLocked(true); else document.documentElement.classList.remove("novyra-app-obscured");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); localStorage.setItem("projectx-last-background-at",String(hiddenAt)); document.documentElement.classList.add("novyra-app-obscured"); }
      else if (hiddenAt) { if (Date.now() - hiddenAt >= delay()) lockIfConfigured(); else document.documentElement.classList.remove("novyra-app-obscured"); localStorage.removeItem("projectx-last-background-at"); }
    };
    const onPageHide = () => { hiddenAt = Date.now(); localStorage.setItem("projectx-last-background-at",String(hiddenAt)); document.documentElement.classList.add("novyra-app-obscured"); };
    const onPageShow = () => { if (hiddenAt && Date.now() - hiddenAt >= delay()) lockIfConfigured(); else document.documentElement.classList.remove("novyra-app-obscured"); localStorage.removeItem("projectx-last-background-at"); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [account?.id]);

  function logoutComplete() {
    clearSession();
    void removeDeviceLock();
    ["projectx-app-lock-type","projectx-app-lock-hash","projectx-app-lock-user","projectx-app-lock-configured","projectx-app-lock-credential","projectx-app-lock-biometric","projectx-app-lock-pin-length","novyra-lock-failures","novyra-lock-until"].forEach(key => localStorage.removeItem(key));
    setLocked(false);
    setAccount(null);
    setNotice("");
  }

  if (locked) return <AppLockScreen email={account?.email||""} name={account?.displayName||""} language={language} onUnlock={()=>{setLocked(false);document.documentElement.classList.remove("novyra-app-obscured");}} onLogout={logoutComplete}/>;

  if (!startupReady) return <main className="social-startup" aria-label="Homa AI"><span className="social-startup-mark">H</span><span>Homa AI</span></main>;

  if (googleOnboarding) return <Onboarding onComplete={completeOnboarding} initialNotice={notice} />;
  if (!account) return <NovyraSignupFlow onComplete={completeOnboarding} initialNotice={notice} />;

  return <>
  {desktopSiteHint&&<aside className="novyra-desktop-site-hint" role="status"><span>در حال مشاهده نسخه رایانه‌ای هستید؛ از منوی مرورگر «نسخه موبایل» را انتخاب کنید.</span><button type="button" aria-label="بستن" onClick={()=>{localStorage.setItem("novyra-desktop-hint-dismissed","1");setDesktopSiteHint(false);}}>×</button></aside>}
  <NovyraLuxuryApp
    account={account}
    language={language}
    notice={notice}
    onClearNotice={() => setNotice("")}
    onLanguageChange={changeLanguage}
    directionOverride={directionOverride}
    accountType={account?.profile?.accountType || (typeof window !== "undefined" ? localStorage.getItem("projectx-account-type") as "personal"|"business" : null) || "personal"}
    onAccountTypeChange={async (nextType) => { try { if(nextType==="business") { await apiRequest("/workspaces",{method:"POST",body:JSON.stringify({type:"business",companyName:localStorage.getItem("novyra-business-name")||"Business",currency:localStorage.getItem("novyra-finance-currency")||"USD"})}); } else { await apiRequest("/workspaces",{method:"POST",body:JSON.stringify({type:"personal",name:"Personal",currency:localStorage.getItem("novyra-finance-currency")||"USD"})}); } await apiRequest("/auth/profile",{method:"PATCH",body:JSON.stringify({accountType:nextType})}); localStorage.setItem("projectx-account-type",nextType); setAccount(current => current ? {...current,profile:{...current.profile,accountType:nextType}} : current); } catch(error) { setNotice(error instanceof Error?error.message:"Could not update account type."); } }}
    onLogout={logoutComplete}
  />
  </>;
}
