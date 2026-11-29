"use client";
import {useEffect,useMemo,useState,type MouseEvent} from "react";
import {CalendarDays,ChevronLeft,ChevronRight} from "lucide-react";
import {profilePreferences,formatDate as formatRegionalDate,formatNumber,monthName,weekdayName,type RegionalPreferences} from "../lib/regional-preferences";

type Props={value:string;onChange:(value:string)=>void;label:string;language:string;locale?:string;calendar?:string;digits?:string;direction?:"rtl"|"ltr";firstDay?:string;country?:string;dateFormat?:string};
type Parts={year:number;month:number;day:number};
type Position={top:number;inlineStart:number;width:number};
const isoDate=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const fromISO=(value:string)=>{const [y,m,d]=value.split("-").map(Number);return new Date(y,m-1,d,12)};
export default function JalaliDatePicker({value,onChange,label,language,locale,calendar,digits,direction,firstDay,country,dateFormat}:Props){
 const fallback=useMemo(()=>profilePreferences(country||"US"),[country]);
 const activeCalendar=calendar||fallback.calendar;
 const numberingSystem=digits||fallback.numberSystem;
 const activeLocale=locale||fallback.locale||"en-US";
 const dir=direction||fallback.direction;
 const startDay=({sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6} as Record<string,number>)[firstDay||fallback.firstDay]??1;
 const intlLocale=useMemo(()=>{try{return new Intl.Locale(activeLocale,{calendar:activeCalendar==="islamic"?"islamic-umalqura":activeCalendar,numberingSystem}).toString()}catch{return activeLocale}},[activeLocale,activeCalendar,numberingSystem]);
 const parserLocale=useMemo(()=>{try{return new Intl.Locale(activeLocale,{calendar:activeCalendar==="islamic"?"islamic-umalqura":activeCalendar,numberingSystem:"latn"}).toString()}catch{return activeLocale}},[activeLocale,activeCalendar]);
 const parser=useMemo(()=>new Intl.DateTimeFormat(parserLocale,{calendar:activeCalendar==="islamic"?"islamic-umalqura":activeCalendar,numberingSystem:"latn",year:"numeric",month:"numeric",day:"numeric"}),[parserLocale,activeCalendar]);
 const regional=useMemo<RegionalPreferences>(()=>({...fallback,language,direction:dir,currency:fallback.currency,calendar:activeCalendar==="islamic"?"islamic-umalqura":activeCalendar,numberSystem:numberingSystem,firstDay:firstDay as RegionalPreferences["firstDay"]||fallback.firstDay,locale:activeLocale,dateFormat:dateFormat||fallback.dateFormat}),[fallback,language,dir,activeCalendar,numberingSystem,firstDay,activeLocale,dateFormat]);
 const parts=(date:Date):Parts=>{const p=parser.formatToParts(date);const get=(key:string)=>Number(p.find(v=>v.type===key)?.value||0);return {year:get("year"),month:get("month"),day:get("day")}};
 const monthStartOf=(anchor:Date)=>{const cursor=new Date(anchor);for(let i=0;i<40;i++){if(parts(cursor).day===1)return cursor;cursor.setDate(cursor.getDate()-1)}return cursor};
 const shiftMonth=(anchor:Date,delta:number)=>{const direction=Math.sign(delta);if(!direction)return monthStartOf(anchor);const current=parts(anchor);let cursor=new Date(anchor);for(let i=0;i<40;i++){cursor.setDate(cursor.getDate()+direction);const next=parts(cursor);if(next.year!==current.year||next.month!==current.month)return monthStartOf(cursor)}return monthStartOf(anchor)};
 const [open,setOpen]=useState(false);
 const [monthStart,setMonthStart]=useState(()=>monthStartOf(value?fromISO(value):new Date()));
 const [position,setPosition]=useState<Position|null>(null);
 useEffect(()=>{if(value)setMonthStart(monthStartOf(fromISO(value)))},[value,intlLocale]);
 const monthParts=parts(monthStart);
 const grid=useMemo(()=>{const first=new Date(monthStart);first.setDate(first.getDate()-((first.getDay()-startDay+7)%7));return Array.from({length:42},(_,i)=>{const date=new Date(first);date.setDate(first.getDate()+i);return date})},[monthStart,startDay]);
 const monthTitle=monthName(isoDate(monthStart),regional)+" "+formatNumber(monthParts.year,regional,{useGrouping:false});
 const weekdays=useMemo(()=>Array.from({length:7},(_,i)=>{const date=new Date(2025,10,2,12);date.setDate(date.getDate()+((startDay+i-date.getDay()+7)%7));return weekdayName(date,regional,"short")}),[regional,startDay]);
 const displayDate=(date:Date)=>formatRegionalDate(date,regional);
 const toggle=(event:MouseEvent<HTMLButtonElement>)=>{if(open){setOpen(false);return}const rect=event.currentTarget.getBoundingClientRect(),width=Math.min(320,window.innerWidth-24),height=340;const inlineStart=dir==="rtl"?window.innerWidth-rect.right:rect.left;setPosition({top:Math.max(12,Math.min(rect.bottom+6,window.innerHeight-height-12)),inlineStart:Math.max(12,Math.min(inlineStart,window.innerWidth-width-12)),width});setOpen(true)};
 const english=language==="en";
 const selectDateLabel=english?"Select date":language==="tr"?"Tarih seç":language==="fa"?"انتخاب تاریخ":language==="ckb"?"بەروار هەڵبژێرە":language==="ar"?"اختيار التاريخ":"Select date";
 const calendarLabel=english?"Calendar":language==="tr"?"Takvim":language==="fa"?"تقویم شمسی":language==="ckb"?"ڕۆژژمێر":language==="ar"?"التقويم":"Calendar";
 const previousMonthLabel=english?"Previous month":language==="tr"?"Önceki ay":language==="fa"?"ماه قبل":language==="ckb"?"مانگی پێشوو":language==="ar"?"الشهر السابق":"Previous month";
 const nextMonthLabel=english?"Next month":language==="tr"?"Sonraki ay":language==="fa"?"ماه بعد":language==="ckb"?"مانگی داهاتوو":language==="ar"?"الشهر التالي":"Next month";
 const clearDateLabel=english?"Clear date":language==="tr"?"Tarihi temizle":language==="fa"?"پاک کردن تاریخ":language==="ckb"?"سڕینەوەی بەروار":language==="ar"?"مسح التاريخ":"Clear date";
 return <div className="nv-p-jalali-picker" dir={dir} lang={intlLocale}>
  <button type="button" className="nv-p-jalali-trigger" aria-label={label} aria-expanded={open} onClick={toggle}><CalendarDays size={14}/><span>{value?displayDate(fromISO(value)):selectDateLabel}</span></button>
  {open&&<div className="nv-p-jalali-calendar" dir={dir} style={position?{top:position.top,insetInlineStart:position.inlineStart,width:position.width}:undefined} role="dialog" aria-label={calendarLabel}>
   <div className="nv-p-jalali-calendar-head"><button type="button" aria-label={previousMonthLabel} onClick={()=>setMonthStart(current=>shiftMonth(current,-1))}>{dir==="rtl"?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button><strong className="nv-p-jalali-month">{monthTitle}</strong><button type="button" aria-label={nextMonthLabel} onClick={()=>setMonthStart(current=>shiftMonth(current,1))}>{dir==="rtl"?<ChevronLeft size={17}/>:<ChevronRight size={17}/>}</button></div>
   <div className="nv-p-jalali-grid nv-p-jalali-weekdays">{weekdays.map((day,i)=><span key={i}>{day}</span>)}</div>
   <div className="nv-p-jalali-grid">{grid.map((day)=>{const p=parts(day),inside=p.year===monthParts.year&&p.month===monthParts.month,dayISO=isoDate(day),selected=value===dayISO;return <button key={dayISO} type="button" data-iso={dayISO} className={"nv-p-jalali-day"+(inside?" current":" outside")+(selected?" selected":"")} aria-label={displayDate(day)} aria-pressed={selected} disabled={!inside} onClick={()=>{onChange(dayISO);setOpen(false)}}>{formatNumber(p.day,regional,{useGrouping:false,maximumFractionDigits:0})}</button>})}</div>
   {value&&<div className="nv-p-jalali-calendar-footer"><button type="button" onClick={()=>{onChange("");setOpen(false)}}>{clearDateLabel}</button></div>}
  </div>}
  <style jsx global>{`
   .nv-p-jalali-picker{position:relative!important;min-width:0!important}
   .nv-p-jalali-trigger{box-sizing:border-box!important;width:100%!important;min-width:0!important;min-height:38px!important;display:flex!important;align-items:center!important;gap:7px!important;padding:7px 9px!important;border:1px solid #dbe7ef!important;border-radius:11px!important;background:#fff!important;color:#496a83!important;font-size:11px!important;font-weight:600!important;text-align:start!important}
   .nv-p-jalali-trigger span{min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
   .nv-p-jalali-calendar{position:fixed!important;z-index:10050!important;box-sizing:border-box!important;max-width:calc(100vw - 24px)!important;padding:12px!important;border:1px solid #dce8f1!important;border-radius:17px!important;background:#fff!important;box-shadow:0 18px 48px rgba(27,55,79,.2)!important;color:#34546d!important}
   .nv-p-jalali-calendar-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;margin-block-end:10px!important}
   .nv-p-jalali-calendar-head strong{font-size:13px!important;font-weight:800!important}
   .nv-p-jalali-calendar-head button{width:30px!important;height:30px!important;display:grid!important;place-items:center!important;border:1px solid #e1ebf2!important;border-radius:9px!important;background:#f8fbfd!important;color:#54758f!important;padding:0!important}
   .nv-p-jalali-grid{display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr))!important;gap:4px!important}
   .nv-p-jalali-weekdays{margin-block-end:5px!important}
   .nv-p-jalali-weekdays span{height:27px!important;display:grid!important;place-items:center!important;color:#8198aa!important;font-size:10px!important;font-weight:700!important}
   .nv-p-jalali-day{height:34px!important;min-width:0!important;display:grid!important;place-items:center!important;border:1px solid transparent!important;border-radius:9px!important;background:#f6f9fb!important;color:#405f78!important;font-size:11px!important;font-weight:600!important;padding:0!important}
   .nv-p-jalali-day.outside{opacity:.22!important}.nv-p-jalali-day.selected{background:#2563eb!important;color:#fff!important;border-color:#2563eb!important}.nv-p-jalali-day:disabled{cursor:default!important}
   .nv-p-jalali-calendar-footer{display:flex!important;justify-content:flex-start!important;margin-block-start:9px!important;padding-block-start:8px!important;border-block-start:1px solid #edf2f6!important}
   .nv-p-jalali-calendar-footer button{border:0!important;background:transparent!important;color:#557b96!important;font-size:11px!important;font-weight:700!important;padding:4px 2px!important}
  `}</style>
 </div>;
}
