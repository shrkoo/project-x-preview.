"use client";

import { useEffect, useState } from "react";
import Onboarding from "./components/Onboarding";
import GoogleSetup from "./components/GoogleSetup";
import AppAccessGate from "./components/AppAccessGate";
import NovyraLuxuryApp from "./components/NovyraLuxuryApp";
import { apiRequest, clearSession, setSession } from "./lib/api";

type Language = "en" | "fa" | "ar" | "ku";
type Account = { id: string; email: string; displayName: string; xp?: number; gamesPlayed?: number; role?: string };

const allowedLanguages: Language[] = ["fa", "en", "ar", "ku"];

export default function Home() {
  const [account, setAccount] = useState<Account | null>(null);
  const [googleSetupUser, setGoogleSetupUser] = useState<Account | null>(null);
  const [googleSetupPending, setGoogleSetupPending] = useState(false);
  const [language, setLanguage] = useState<Language>("fa");
  const [startupReady, setStartupReady] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    const savedLanguage = localStorage.getItem("projectx-language") as Language | null;
    const nextLanguage = savedLanguage && allowedLanguages.includes(savedLanguage) ? savedLanguage : "fa";
    setLanguage(nextLanguage);
    document.documentElement.lang = nextLanguage;
    document.documentElement.dir = nextLanguage === "en" ? "ltr" : "rtl";

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const googleToken = hash.get("google_token");
    const googleError = hash.get("google_error");
    if (googleToken) {
      setSession(googleToken);
      localStorage.setItem("projectx-google-setup-pending", "1");
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
      setGoogleSetupPending(true);
      apiRequest<{ user: Account }>("/auth/me").then(data => {
        if (!alive) return;
        if (localStorage.getItem("projectx-preferences-complete:" + data.user.id) === "1") {
          localStorage.removeItem("projectx-google-setup-pending");
          setGoogleSetupPending(false);
          setAccount(data.user);
        } else {
          setGoogleSetupUser(data.user);
        }
        setStartupReady(true);
      }).catch(() => {
        if (!alive) return;
        clearSession();
        setGoogleSetupPending(false);
        setNotice("ورود با Google کامل نشد؛ دوباره تلاش کن.");
        setStartupReady(true);
      });
      return () => { alive = false; };
    }
    if (googleError) {
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
      setNotice(googleError);
    }

    const currentUrl = new URL(window.location.href);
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
    if (token && localStorage.getItem("projectx-google-setup-pending") === "1") {
      setGoogleSetupPending(true);
      apiRequest<{ user: Account }>("/auth/me").then(data => {
        if (!alive) return;
        if (localStorage.getItem("projectx-preferences-complete:" + data.user.id) === "1") {
          localStorage.removeItem("projectx-google-setup-pending");
          setGoogleSetupPending(false);
          setAccount(data.user);
        } else {
          setGoogleSetupUser(data.user);
        }
        setStartupReady(true);
      }).catch(() => {
        if (!alive) return;
        clearSession();
        localStorage.removeItem("projectx-google-setup-pending");
        setGoogleSetupPending(false);
        setNotice("ورود با Google کامل نشد؛ دوباره تلاش کن.");
        setStartupReady(true);
      });
      return () => { alive = false; };
    }
    if (!token) {
      setStartupReady(true);
      return () => { alive = false; };
    }

    apiRequest<{ user: Account }>("/auth/me").then(data => {
      if (!alive) return;
      setAccount(data.user);
      localStorage.setItem("projectx-account", JSON.stringify({ name: data.user.displayName, email: data.user.email }));
      setStartupReady(true);
    }).catch(() => {
      if (!alive) return;
      clearSession();
      setAccount(null);
      setStartupReady(true);
    });

    return () => { alive = false; };
  }, []);

  function completeOnboarding(user: Account | null, nextLanguage: Language) {
    setLanguage(nextLanguage);
    localStorage.setItem("projectx-language", nextLanguage);
    document.documentElement.lang = nextLanguage;
    document.documentElement.dir = nextLanguage === "en" ? "ltr" : "rtl";
    if (user) {
      localStorage.removeItem("projectx-google-setup-pending");
      setAccount(user);
      localStorage.setItem("projectx-account", JSON.stringify({ name: user.displayName, email: user.email }));
      setGoogleSetupPending(false);
      setGoogleSetupUser(null);
      setStartupReady(true);
      return;
    }
    const token = localStorage.getItem("projectx-token");
    if (token) {
      apiRequest<{ user: Account }>("/auth/me").then(data => setAccount(data.user)).catch(() => {
        clearSession();
        setAccount(null);
      }).finally(() => setStartupReady(true));
    } else {
      setAccount(null);
      setStartupReady(true);
    }
  }

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    localStorage.setItem("projectx-language", nextLanguage);
    document.documentElement.lang = nextLanguage;
    document.documentElement.dir = nextLanguage === "en" ? "ltr" : "rtl";
  }

  function logoutComplete() {
    clearSession();
    setAccount(null);
    setGoogleSetupUser(null);
    setGoogleSetupPending(false);
    setNotice("");
  }

  if (!startupReady) return <main className="social-startup" aria-label="Homa AI"><span className="social-startup-mark">H</span><span>Homa AI</span></main>;

  if (googleSetupPending && googleSetupUser) {
    return <GoogleSetup user={googleSetupUser} onComplete={(user, nextLanguage) => completeOnboarding(user, nextLanguage)} />;
  }
  if (!account) return <Onboarding onComplete={completeOnboarding} initialNotice={notice} />;

  return <AppAccessGate>
    <NovyraLuxuryApp
      account={account}
      language={language}
      notice={notice}
      onClearNotice={() => setNotice("")}
      onLanguageChange={changeLanguage}
      onLogout={logoutComplete}
    />
  </AppAccessGate>;
}
