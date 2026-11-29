"use client";

import { useEffect, useState, type ReactNode } from "react";
import { derivePasswordHash } from "../lib/api";

type LockConfig = { type: "pin" | "pattern"; salt: string; hash: string };

export default function AppAccessGate({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<LockConfig | null>(null);
  const [locked, setLocked] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const patternPoints = value.split("-").filter(Boolean);

  function addPatternPoint(point: string) {
    if (!patternPoints.includes(point)) setValue(current => current ? current + "-" + point : point);
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem("projectx-device-lock");
      const justCreated = localStorage.getItem("projectx-lock-just-created") === "1";
      if (justCreated) localStorage.removeItem("projectx-lock-just-created");
      if (raw) {
        const parsed = JSON.parse(raw) as LockConfig;
        if ((parsed.type === "pin" || parsed.type === "pattern") && parsed.salt && parsed.hash) {
          setConfig(parsed);
          if (!justCreated) setLocked(true);
        }
      }
    } catch { localStorage.removeItem("projectx-device-lock"); }
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && localStorage.getItem("projectx-device-lock")) setLocked(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  async function unlock() {
    if (!config) return;
    const candidate = await derivePasswordHash(value, config.salt);
    if (candidate === config.hash) {
      setLocked(false);
      setValue("");
      setError("");
    } else {
      setError("رمز یا الگو درست نیست.");
      setValue("");
    }
  }

  if (!locked || !config) return <>{children}</>;
  return (
    <main className="px-onboarding" dir="rtl" lang="fa">
      <section className="px-onboarding-stage">
        <div className="px-glass-panel px-auth-panel">
          <div className="px-auth-emblem">N</div>
          <h1>برنامه قفل است</h1>
          <p className="px-stage-subtitle">برای ادامه، {config.type === "pin" ? "PIN" : "الگوی"} خود را وارد کن.</p>
          {config.type === "pin" ? <label className="px-field"><span>PIN</span>
            <input autoFocus type="password" inputMode="numeric" value={value} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === "Enter") void unlock(); }} />
          </label> : <div className="px-field"><span>الگوی ورود را رسم کن</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 54px)", gap: 10, justifyContent: "center", padding: "12px 0" }}>
              {Array.from({ length: 9 }, (_, index) => String(index + 1)).map(point => <button key={point} type="button" disabled={patternPoints.includes(point)} onClick={() => addPatternPoint(point)} style={{ width: 54, height: 54, borderRadius: "50%", border: "1px solid #c9b58e", background: patternPoints.includes(point) ? "#c9b58e" : "transparent", color: patternPoints.includes(point) ? "#171717" : "inherit", fontSize: 17 }}>{point}</button>)}
            </div>
            <small style={{ display: "block", textAlign: "center" }}>ترتیب انتخاب: {patternPoints.join(" → ")}</small>
            <button type="button" className="px-skip-action" onClick={() => setValue("")}>پاک کردن الگو</button>
          </div>}
          {error && <p role="alert" className="px-stage-subtitle">{error}</p>}
          <button className="px-primary-action" onClick={() => void unlock()}>باز کردن قفل</button>
        </div>
      </section>
    </main>
  );
}
