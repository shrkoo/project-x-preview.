"use client";

import { useState } from "react";
import { createPasswordSalt, derivePasswordHash } from "../lib/api";

type Language = "en" | "fa" | "ar" | "ku";
type Account = { id: string; email: string; displayName: string; xp?: number; gamesPlayed?: number; role?: string };
type Props = { user: Account; onComplete: (user: Account, language: Language) => void };

const countries = [
  { code: "IR", name: "ایران", currency: "IRR", language: "fa" as Language, calendar: "jalali" },
  { code: "DE", name: "آلمان", currency: "EUR", language: "fa" as Language, calendar: "gregorian" },
  { code: "US", name: "ایالات متحده", currency: "USD", language: "en" as Language, calendar: "gregorian" },
  { code: "GB", name: "بریتانیا", currency: "GBP", language: "en" as Language, calendar: "gregorian" },
  { code: "IQ", name: "عراق", currency: "IQD", language: "ar" as Language, calendar: "gregorian" },
  { code: "TR", name: "ترکیه", currency: "TRY", language: "en" as Language, calendar: "gregorian" },
  { code: "AE", name: "امارات متحده عربی", currency: "AED", language: "ar" as Language, calendar: "gregorian" },
  { code: "SA", name: "عربستان سعودی", currency: "SAR", language: "ar" as Language, calendar: "ummalqura" },
  { code: "CA", name: "کانادا", currency: "CAD", language: "en" as Language, calendar: "gregorian" },
  { code: "FR", name: "فرانسه", currency: "EUR", language: "en" as Language, calendar: "gregorian" },
  { code: "AU", name: "استرالیا", currency: "AUD", language: "en" as Language, calendar: "gregorian" },
  { code: "IN", name: "هند", currency: "INR", language: "en" as Language, calendar: "gregorian" },
  { code: "PK", name: "پاکستان", currency: "PKR", language: "en" as Language, calendar: "gregorian" },
  { code: "AF", name: "افغانستان", currency: "AFN", language: "fa" as Language, calendar: "jalali" },
  { code: "TJ", name: "تاجیکستان", currency: "TJS", language: "fa" as Language, calendar: "jalali" },
  { code: "QA", name: "قطر", currency: "QAR", language: "ar" as Language, calendar: "gregorian" },
  { code: "KW", name: "کویت", currency: "KWD", language: "ar" as Language, calendar: "gregorian" },
  { code: "BH", name: "بحرین", currency: "BHD", language: "ar" as Language, calendar: "gregorian" },
  { code: "OM", name: "عمان", currency: "OMR", language: "ar" as Language, calendar: "gregorian" },
  { code: "EG", name: "مصر", currency: "EGP", language: "ar" as Language, calendar: "gregorian" },
  { code: "JP", name: "ژاپن", currency: "JPY", language: "en" as Language, calendar: "gregorian" },
  { code: "CN", name: "چین", currency: "CNY", language: "en" as Language, calendar: "gregorian" },
  { code: "RU", name: "روسیه", currency: "RUB", language: "en" as Language, calendar: "gregorian" },
  { code: "ZA", name: "آفریقای جنوبی", currency: "ZAR", language: "en" as Language, calendar: "gregorian" },
  { code: "BR", name: "برزیل", currency: "BRL", language: "en" as Language, calendar: "gregorian" },
  { code: "NL", name: "هلند", currency: "EUR", language: "en" as Language, calendar: "gregorian" },
  { code: "IT", name: "ایتالیا", currency: "EUR", language: "en" as Language, calendar: "gregorian" },
  { code: "ES", name: "اسپانیا", currency: "EUR", language: "en" as Language, calendar: "gregorian" },
  { code: "SE", name: "سوئد", currency: "SEK", language: "en" as Language, calendar: "gregorian" },
  { code: "CH", name: "سوئیس", currency: "CHF", language: "en" as Language, calendar: "gregorian" },
  { code: "NO", name: "نروژ", currency: "NOK", language: "en" as Language, calendar: "gregorian" }
];

export default function GoogleSetup({ user, onComplete }: Props) {
  const [country, setCountry] = useState("IR");
  const [currency, setCurrency] = useState("IRR");
  const [language, setLanguage] = useState<Language>("fa");
  const [calendar, setCalendar] = useState("jalali");
  const [lockType, setLockType] = useState<"none" | "pin" | "pattern">("none");
  const [lockValue, setLockValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const patternPoints = lockValue.split("-").filter(Boolean);

  function addPatternPoint(point: string) {
    if (!patternPoints.includes(point)) setLockValue(current => current ? current + "-" + point : point);
  }

  function changeCountry(code: string) {
    const selected = countries.find(item => item.code === code) || countries[0];
    setCountry(code);
    setCurrency(selected.currency);
    setLanguage(selected.language);
    setCalendar(selected.calendar);
  }

  async function finish() {
    if (busy) return;
    if (lockType === "pin" && !/^\d{4,8}$/.test(lockValue)) {
      setError("PIN باید ۴ تا ۸ رقم باشد؛ یا گزینه بدون قفل را انتخاب کن.");
      return;
    }
    if (lockType === "pattern") {
      const points = lockValue.split(/[\s,-]+/).filter(Boolean);
      if (points.length < 4 || points.some(point => !/^[1-9]$/.test(point)) || new Set(points).size !== points.length) {
        setError("الگو باید دست‌کم ۴ نقطه متفاوت از ۱ تا ۹ داشته باشد.");
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      localStorage.setItem("projectx-country", country);
      localStorage.setItem("projectx-currency", currency);
      localStorage.setItem("novyra-finance-currency", currency);
      localStorage.setItem("projectx-language", language);
      localStorage.setItem("projectx-calendar", calendar);
      const savedFinancePrefs = JSON.parse(localStorage.getItem("novyra-preferences-v1") || "{}");
      localStorage.setItem("novyra-preferences-v1", JSON.stringify({ ...savedFinancePrefs, calendar, digits: language === "en" ? "en" : "fa" }));
      localStorage.setItem("projectx-preferences-complete:" + user.id, "1");
      localStorage.setItem("projectx-layout-mode", "mobile");
      if (lockType === "none") {
        localStorage.removeItem("projectx-device-lock");
      } else {
        const salt = createPasswordSalt();
        const hash = await derivePasswordHash(lockValue, salt);
        localStorage.setItem("projectx-device-lock", JSON.stringify({ type: lockType, salt, hash }));
        localStorage.setItem("projectx-lock-just-created", "1");
      }
      document.documentElement.lang = language;
      document.documentElement.dir = language === "en" ? "ltr" : "rtl";
      onComplete(user, language);
    } catch {
      setError("ذخیره تنظیمات انجام نشد. دوباره تلاش کن.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="px-onboarding" dir="rtl" lang="fa">
      <header className="px-onboarding-brand"><span className="px-logo">H</span><span className="px-brand-wordmark">Homa AI</span></header>
      <section className="px-onboarding-stage">
        <div className="px-glass-panel px-auth-panel" style={{ width: "min(100%, 520px)" }}>
          <div className="px-eyebrow">HOMA AI / PERSONAL SETUP</div>
          <h1>حساب گوگل تأیید شد</h1>
          <p className="px-stage-subtitle">سلام {user.displayName || user.email}، قبل از ورود، تنظیمات اولیه را انتخاب کن.</p>
          <label className="px-field"><span>کشور</span>
            <select value={country} onChange={event => changeCountry(event.target.value)}>
              {countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          <label className="px-field"><span>واحد پول</span>
            <select value={currency} onChange={event => setCurrency(event.target.value)}>
              {["IRR","EUR","USD","GBP","IQD","TRY","AED","SAR","CAD","AFN","TJS","PKR","INR","AUD","QAR","KWD","BHD","OMR","EGP","JPY","CNY","RUB","ZAR","BRL","SEK","CHF","NOK"].map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="px-field"><span>زبان برنامه</span>
            <select value={language} onChange={event => setLanguage(event.target.value as Language)}>
              <option value="fa">فارسی</option><option value="en">English</option><option value="ar">العربية</option><option value="ku">کوردی</option>
            </select>
          </label>
          <label className="px-field"><span>نوع تقویم</span>
            <select value={calendar} onChange={event => setCalendar(event.target.value)}>
              <option value="jalali">هجری شمسی</option><option value="gregorian">میلادی</option><option value="ummalqura">هجری قمری</option>
            </select>
          </label>
          <div className="px-field">
            <span>قفل هنگام بازگشت به برنامه (اختیاری)</span>
            <select value={lockType} onChange={event => { setLockType(event.target.value as "none" | "pin" | "pattern"); setLockValue(""); }}>
              <option value="none">بدون رمز — ورود مستقیم</option><option value="pin">رمز عددی PIN</option><option value="pattern">الگوی ترسیمی (ترتیب نقاط ۱ تا ۹)</option>
            </select>
          </div>
          {lockType === "pin" && <label className="px-field"><span>PIN (۴ تا ۸ رقم)</span>
            <input value={lockValue} onChange={event => setLockValue(event.target.value)} type="password" inputMode="numeric" autoComplete="new-password" />
          </label>}
          {lockType === "pattern" && <div className="px-field"><span>الگوی خود را روی شبکه رسم کن (حداقل ۴ نقطه)</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 54px)", gap: 10, justifyContent: "center", padding: "12px 0" }}>
              {Array.from({ length: 9 }, (_, index) => String(index + 1)).map(point => <button key={point} type="button" disabled={patternPoints.includes(point)} onClick={() => addPatternPoint(point)} style={{ width: 54, height: 54, borderRadius: "50%", border: "1px solid #c9b58e", background: patternPoints.includes(point) ? "#c9b58e" : "transparent", color: patternPoints.includes(point) ? "#171717" : "inherit", fontSize: 17 }}>{point}</button>)}
            </div>
            <small style={{ display: "block", textAlign: "center" }}>نقاط انتخاب‌شده: {patternPoints.length ? patternPoints.join(" → ") : "هنوز انتخاب نشده"}</small>
            <button type="button" className="px-skip-action" onClick={() => setLockValue("")}>پاک کردن الگو</button>
          </div>}
          {error && <p role="alert" className="px-stage-subtitle">{error}</p>}
          <button type="button" className="px-primary-action" disabled={busy} onClick={finish}>{busy ? "در حال ذخیره..." : "ذخیره و ورود به برنامه"} <span>↗</span></button>
          <p className="px-footnote">از این پس با بازگشت به برنامه، ثبت‌نام و ورود دوباره لازم نیست. قفل دستگاه هم اختیاری است.</p>
        </div>
      </section>
    </main>
  );
}
