"use client";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

type JalaliDatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  language: string;
};

type JalaliParts = { year: number; month: number; day: number };
type PopoverPosition = { top: number; left: number; width: number };

function jalaliParts(date: Date): JalaliParts {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value || 0),
    month: Number(parts.find((part) => part.type === "month")?.value || 0),
    day: Number(parts.find((part) => part.type === "day")?.value || 0),
  };
}

function fromGregorianISO(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T12:00:00+03:30`);
}

function toGregorianISO(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value || "";
  const month = parts.find((part) => part.type === "month")?.value || "";
  const day = parts.find((part) => part.type === "day")?.value || "";
  return `${year}-${month}-${day}`;
}

function firstDayOfJalaliMonth(anchor: Date): Date {
  const cursor = new Date(anchor);
  for (let index = 0; index < 35; index += 1) {
    if (jalaliParts(cursor).day === 1) return cursor;
    cursor.setDate(cursor.getDate() - 1);
  }
  return cursor;
}

function shiftJalaliMonth(anchor: Date, direction: number): Date {
  const shifted = new Date(anchor);
  shifted.setDate(shifted.getDate() + direction * 40);
  return firstDayOfJalaliMonth(shifted);
}

function formatJalaliDate(value: string, language: string): string {
  if (!value) return "";
  const parts = jalaliParts(fromGregorianISO(value));
  const locale = language === "en" ? "en-US" : "fa-IR-u-nu-arabext";
  const format = (number: number) => new Intl.NumberFormat(locale, { useGrouping: false }).format(number).padStart(2, language === "en" ? "0" : "۰");
  return `${format(parts.year)}/${format(parts.month)}/${format(parts.day)}`;
}

export default function JalaliDatePicker({ value, onChange, label, language }: JalaliDatePickerProps) {
  const isEnglish = language === "en";
  const [open, setOpen] = useState(false);
  const [monthStart, setMonthStart] = useState(() => firstDayOfJalaliMonth(value ? fromGregorianISO(value) : new Date()));
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  useEffect(() => {
    if (value) setMonthStart(firstDayOfJalaliMonth(fromGregorianISO(value)));
  }, [value]);

  const monthParts = jalaliParts(monthStart);
  const days = useMemo(() => {
    const offset = (monthStart.getDay() + 1) % 7;
    const gridStart = new Date(monthStart);
    gridStart.setDate(gridStart.getDate() - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + index);
      return day;
    });
  }, [monthStart]);

  const locale = isEnglish ? "en-US-u-ca-persian-nu-latn" : "fa-IR-u-ca-persian-nu-arabext";
  const monthTitle = new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "long",
  }).format(monthStart);
  const weekdayNames = isEnglish
    ? ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
    : ["ش", "ی", "د", "س", "چ", "پ", "ج"];
  const formatDay = (date: Date) => new Intl.NumberFormat(isEnglish ? "en-US" : "fa-IR-u-nu-arabext", { useGrouping: false }).format(jalaliParts(date).day);

  const toggleCalendar = (event: MouseEvent<HTMLButtonElement>) => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const height = 340;
    setPosition({
      top: Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - height - 12)),
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      width,
    });
    setOpen(true);
  };

  return (
    <div className="nv-p-jalali-picker" data-side={label === "از تاریخ" ? "from" : "to"}>
      <button type="button" className="nv-p-jalali-trigger" aria-label={label} aria-expanded={open} onClick={toggleCalendar}>
        <CalendarDays size={14} />
        <span>{value ? formatJalaliDate(value, language) : isEnglish ? "Select date" : "انتخاب تاریخ"}</span>
      </button>
      {open && (
        <div className="nv-p-jalali-calendar" style={position ? { top: position.top, left: position.left, width: position.width } : undefined} role="dialog" aria-label={isEnglish ? "Jalali calendar" : "تقویم شمسی"}>
          <div className="nv-p-jalali-calendar-head">
            <button type="button" aria-label={isEnglish ? "Previous month" : "ماه قبل"} onClick={() => setMonthStart((current) => shiftJalaliMonth(current, -1))}>
              {isEnglish ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
            </button>
            <strong className="nv-p-jalali-month">{monthTitle}</strong>
            <button type="button" aria-label={isEnglish ? "Next month" : "ماه بعد"} onClick={() => setMonthStart((current) => shiftJalaliMonth(current, 1))}>
              {isEnglish ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
          </div>
          <div className="nv-p-jalali-grid nv-p-jalali-weekdays">
            {weekdayNames.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="nv-p-jalali-grid">
            {days.map((day) => {
              const parts = jalaliParts(day);
              const currentMonth = parts.year === monthParts.year && parts.month === monthParts.month;
              const dayISO = toGregorianISO(day);
              const selected = value === dayISO;
              return (
                <button
                  key={dayISO}
                  type="button"
                  className={"nv-p-jalali-day" + (currentMonth ? " current" : " outside") + (selected ? " selected" : "")}
                  data-iso={dayISO}
                  aria-label={formatJalaliDate(dayISO, language)}
                  aria-pressed={selected}
                  disabled={!currentMonth}
                  onClick={() => { onChange(dayISO); setOpen(false); }}
                >
                  {formatDay(day)}
                </button>
              );
            })}
          </div>
          {value && <div className="nv-p-jalali-calendar-footer"><button type="button" onClick={() => { onChange(""); setOpen(false); }}>{isEnglish ? "Clear date" : "پاک کردن تاریخ"}</button></div>}
        </div>
      )}
      <style jsx global>{`
        .nv-p-jalali-picker{position:relative!important;min-width:0!important}
        .nv-p-jalali-trigger{box-sizing:border-box!important;width:100%!important;min-width:0!important;min-height:38px!important;display:flex!important;align-items:center!important;gap:7px!important;padding:7px 9px!important;border:1px solid #dbe7ef!important;border-radius:11px!important;background:#fff!important;color:#496a83!important;font-size:11px!important;font-weight:600!important;text-align:start!important}
        .nv-p-jalali-trigger span{min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
        .nv-p-jalali-calendar{position:fixed!important;z-index:10050!important;box-sizing:border-box!important;max-width:calc(100vw - 24px)!important;padding:12px!important;border:1px solid #dce8f1!important;border-radius:17px!important;background:#fff!important;box-shadow:0 18px 48px rgba(27,55,79,.2)!important;color:#34546d!important;direction:rtl!important}
        .nv-p-jalali-calendar-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;margin-bottom:10px!important}
        .nv-p-jalali-calendar-head strong{font-size:13px!important;font-weight:800!important}
        .nv-p-jalali-calendar-head button{width:30px!important;height:30px!important;display:grid!important;place-items:center!important;border:1px solid #e1ebf2!important;border-radius:9px!important;background:#f8fbfd!important;color:#54758f!important;padding:0!important}
        .nv-p-jalali-grid{display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr))!important;gap:4px!important}
        .nv-p-jalali-weekdays{margin-bottom:5px!important}
        .nv-p-jalali-weekdays span{height:27px!important;display:grid!important;place-items:center!important;color:#8198aa!important;font-size:10px!important;font-weight:700!important}
        .nv-p-jalali-day{height:34px!important;min-width:0!important;display:grid!important;place-items:center!important;border:1px solid transparent!important;border-radius:9px!important;background:#f6f9fb!important;color:#405f78!important;font-size:11px!important;font-weight:600!important;padding:0!important}
        .nv-p-jalali-day.outside{opacity:.22!important}
        .nv-p-jalali-day.selected{background:#2563eb!important;color:#fff!important;border-color:#2563eb!important}
        .nv-p-jalali-day:disabled{cursor:default!important}
        .nv-p-jalali-calendar-footer{display:flex!important;justify-content:flex-start!important;margin-top:9px!important;padding-top:8px!important;border-top:1px solid #edf2f6!important}
        .nv-p-jalali-calendar-footer button{border:0!important;background:transparent!important;color:#557b96!important;font-size:11px!important;font-weight:700!important;padding:4px 2px!important}
      `}</style>
    </div>
  );
}
