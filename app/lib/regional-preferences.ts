import { formatMoney as formatMoneyValue } from "./money.ts";
import { countryCatalog } from "../data/country-catalog.ts";

export type CalendarKind = "jalali" | "gregorian" | "hijri";
export type DigitKind = "fa" | "ar" | "en";
export type RegionalPreferences = {
  country: string; language: string; direction: "rtl" | "ltr"; currency: string;
  calendar: string; dateFormat: string; numberSystem: string; firstDay: "sunday"|"monday"|"tuesday"|"wednesday"|"thursday"|"friday"|"saturday";
  weekend?: number[]; locale?: string; digits?: DigitKind; overrides?: Partial<Record<"language"|"currency"|"calendar"|"digits"|"firstDay"|"dateFormat"|"weekend",boolean>>;
  tomanDisplay?: boolean;
};
export type UserLocale = RegionalPreferences & { currencyInfo: { code: string; symbol: string; fractionDigits: number; symbolPosition: "before" | "after" }; separators: { group: string; decimal: string }; firstDayOfWeek: RegionalPreferences["firstDay"] };
export type RegionProfile = { code:string; nameFa:string; nameEn:string; nameNative:string; language:string; currency:string; calendar:CalendarKind; digits:DigitKind; firstDay:number; weekend:number[]; dir:"rtl"|"ltr"; locale:string };
const profile=(code:string,nameFa:string,nameEn:string,nameNative:string,language:string,currency:string,calendar:CalendarKind,digits:DigitKind,firstDay:number,weekend:number[],dir:"rtl"|"ltr",locale:string):RegionProfile=>({code,nameFa,nameEn,nameNative,language,currency,calendar,digits,firstDay,weekend,dir,locale});
export const REGION_PROFILES:Record<string,RegionProfile>={
 IR:profile("IR","ایران","Iran","ایران","fa","IRT","jalali","fa",6,[5],"rtl","fa-IR"),
 AF:profile("AF","افغانستان","Afghanistan","افغانستان","fa","AFN","jalali","fa",6,[5],"rtl","fa-AF"),
 US:profile("US","ایالات متحده","United States","United States","en","USD","gregorian","en",0,[0,6],"ltr","en-US"),
 GB:profile("GB","بریتانیا","United Kingdom","United Kingdom","en","GBP","gregorian","en",1,[0,6],"ltr","en-GB"),
 DE:profile("DE","آلمان","Germany","Deutschland","de","EUR","gregorian","en",1,[0,6],"ltr","de-DE"),
 TR:profile("TR","ترکیه","Türkiye","Türkiye","tr","TRY","gregorian","en",1,[0,6],"ltr","tr-TR"),
 AE:profile("AE","امارات متحده عربی","United Arab Emirates","الإمارات العربية المتحدة","ar","AED","gregorian","ar",1,[0,6],"rtl","ar-AE"),
 SA:profile("SA","عربستان سعودی","Saudi Arabia","المملكة العربية السعودية","ar","SAR","hijri","ar",0,[5,6],"rtl","ar-SA"),
 IQ:profile("IQ","عراق","Iraq","العراق","ar","IQD","gregorian","ar",6,[5,6],"rtl","ar-IQ"),
 TJ:profile("TJ","تاجیکستان","Tajikistan","Тоҷикистон","tg","TJS","gregorian","en",1,[0,6],"ltr","tg-TJ"),
 AU:profile("AU","استرالیا","Australia","Australia","en","AUD","gregorian","en",1,[0,6],"ltr","en-AU"),
 CA:profile("CA","کانادا","Canada","Canada","en","CAD","gregorian","en",0,[0,6],"ltr","en-CA"),
 FR:profile("FR","فرانسه","France","France","fr","EUR","gregorian","en",1,[0,6],"ltr","fr-FR"),
 IN:profile("IN","هند","India","भारत","hi","INR","gregorian","en",1,[0,6],"ltr","hi-IN")
};
const STORAGE_KEY="novyra-preferences-v1";
const calendarIntl=(calendar:string)=>calendar==="jalali"?"persian":calendar==="hijri"?"islamic-umalqura":calendar==="gregorian"?"gregory":calendar;
const digitIntl=(digits:string)=>digits==="fa"?"arabext":digits==="ar"?"arab":digits==="en"?"latn":digits;
const firstDayCode=(day:number):RegionalPreferences["firstDay"]=>{const days:Record<number,RegionalPreferences["firstDay"]>={0:"sunday",1:"monday",2:"tuesday",3:"wednesday",4:"thursday",5:"friday",6:"saturday"};return days[day]||"monday"};
const dateFormatFor=(locale:string)=>{try{const parts=new Intl.DateTimeFormat(locale,{year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(Date.UTC(2025,10,24)));const order=parts.filter(p=>["year","month","day"].includes(p.type)).map(p=>p.type==="year"?"YYYY":p.type==="month"?"MM":"DD");const literal=parts.find(p=>p.type==="literal")?.value.replace(/[\u200e\u200f\u061c]/g,"").trim();const separator=literal&&/^[-./年月日]$/.test(literal)?literal:"-";return order.join(separator)}catch{return "YYYY-MM-DD"}};
export function detectCountry():string {
  if(typeof Intl==="undefined")return "";
  let zone="";try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch{}
  const zones:Record<string,string>={"Asia/Tehran":"IR","Asia/Kabul":"AF","Asia/Dubai":"AE","Asia/Riyadh":"SA","Asia/Baghdad":"IQ","Asia/Dushanbe":"TJ","Europe/London":"GB","Europe/Berlin":"DE","Europe/Istanbul":"TR","Europe/Paris":"FR","America/New_York":"US","America/Los_Angeles":"US","America/Toronto":"CA","Australia/Sydney":"AU","Asia/Kolkata":"IN"};
  if(zones[zone])return zones[zone];
  let locale="";try{locale=Intl.DateTimeFormat().resolvedOptions().locale||""}catch{}
  let region="";try{region=new Intl.Locale(locale).region||""}catch{}
  return /^[A-Z]{2}$/.test(region)?region:"";
}
export function regionalProfileForCountry(country:string):RegionProfile|undefined {
  const code=String(country||"").trim().toUpperCase();
  return REGION_PROFILES[code];
}
export function profilePreferences(country:string):RegionalPreferences {
  const code=String(country||"").trim().toUpperCase();
  const p=regionalProfileForCountry(code);
  if(p)return {country:p.code,language:p.language,direction:p.dir,currency:p.currency,calendar:calendarIntl(p.calendar),dateFormat:dateFormatFor(p.locale),numberSystem:digitIntl(p.digits),digits:p.digits,firstDay:firstDayCode(p.firstDay),weekend:[...p.weekend],locale:p.locale};
  const catalog=countryCatalog.find(item=>item.code===code);
  const region=/^[A-Z]{2}$/.test(code)?code:"US";
  const language=catalog?.defaultLanguage||"en";
  const numberingSystem=catalog?.defaultNumberSystem||"latn";
  const digits:DigitKind=numberingSystem==="arab"?"ar":numberingSystem==="arabext"?"fa":"en";
  const calendar=calendarIntl(catalog?.defaultCalendar||"gregory");
  const currency=catalog?.defaultCurrency&&catalog.defaultCurrency!=="XXX"?catalog.defaultCurrency:"USD";
  const direction:"rtl"|"ltr"=["ar","fa","he","ur","ps","ckb"].includes(language)?"rtl":"ltr";
  const firstDayName=catalog?.weekStart||"monday";
  const firstDay=({sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6} as Record<string,number>)[firstDayName]??1;
  let locale="en-US";
  try { locale=new Intl.Locale(`${language}-${region}`,{calendar,numberingSystem}).toString(); }
  catch { try { locale=new Intl.Locale(`en-${region}`).toString(); } catch { locale="en-US"; } }
  let intlLocale:Intl.Locale;
  try { intlLocale=new Intl.Locale(locale); }
  catch { locale="en-US";intlLocale=new Intl.Locale("en-US"); }
  let weekend=[0,6];
  try {
    const info=(intlLocale as any).weekInfo||(intlLocale as any).getWeekInfo?.();
    if(info) weekend=Array.isArray(info.weekend)?info.weekend.map((day:number)=>day===7?0:day):weekend;
  } catch {}
  return {
    country:code||"US",language,direction,currency,calendar,
    dateFormat:dateFormatFor(locale),numberSystem:numberingSystem,digits,
    firstDay:firstDayCode(firstDay),weekend,locale
  };
}
export function applyRegionOverrides(profilePrefs:RegionalPreferences,saved:Partial<RegionalPreferences>):RegionalPreferences {
  const has=(key:keyof RegionalPreferences)=>Object.prototype.hasOwnProperty.call(saved,key)&&saved[key]!==undefined&&saved[key]!==null&&saved[key]!=="";
  const digitKind:DigitKind=saved.digits==="fa"||saved.digits==="ar"||saved.digits==="en"?saved.digits:saved.numberSystem==="arabext"?"fa":saved.numberSystem==="arab"?"ar":"en";
  const legacyNumber=(saved.digits as string)==="fa"?"arabext":(saved.digits as string)==="ar"?"arab":(saved.digits as string)==="en"?"latn":saved.numberSystem;
  const legacyCalendar=saved.calendar==="jalali"?"persian":saved.calendar==="gregorian"?"gregory":saved.calendar;
  const valueFor=(key:"language"|"currency"|"calendar"|"digits"|"firstDay"|"dateFormat"|"weekend")=>key==="digits"?digitKind:key==="calendar"?legacyCalendar:saved[key];
  const defaultFor=(key:"language"|"currency"|"calendar"|"digits"|"firstDay"|"dateFormat"|"weekend")=>key==="digits"?profilePrefs.digits:key==="calendar"?profilePrefs.calendar:profilePrefs[key];
  const explicit=(key:"language"|"currency"|"calendar"|"digits"|"firstDay"|"dateFormat"|"weekend")=>{
    const value=valueFor(key),defaultValue=defaultFor(key);
    const present=key==="digits"?(has("digits")||has("numberSystem")):has(key as keyof RegionalPreferences);
    if(!present)return false;
    const same=Array.isArray(value)&&Array.isArray(defaultValue)?JSON.stringify(value)===JSON.stringify(defaultValue):String(value??"")===String(defaultValue??"");
    const legacyFlag=(saved as any)[key+"Manual"];
    if(typeof legacyFlag==="boolean")return legacyFlag&&!same;
    if(saved.overrides&&typeof saved.overrides[key]==="boolean")return saved.overrides[key]!&&!same;
    return !same;
  };
  const numberOverride=explicit("digits"),calendarOverride=explicit("calendar");
  return {...profilePrefs,...saved,
    language:explicit("language")?String(saved.language):profilePrefs.language,
    currency:explicit("currency")?String(saved.currency):profilePrefs.currency,
    calendar:calendarOverride?String(legacyCalendar):profilePrefs.calendar,
    numberSystem:numberOverride?String(legacyNumber):profilePrefs.numberSystem,
    firstDay:explicit("firstDay")?saved.firstDay!:profilePrefs.firstDay,
    dateFormat:explicit("dateFormat")?String(saved.dateFormat):profilePrefs.dateFormat,
    weekend:explicit("weekend")&&Array.isArray(saved.weekend)?saved.weekend:profilePrefs.weekend,
    digits:numberOverride?digitKind:profilePrefs.digits,
    direction:profilePrefs.direction,
    overrides:{language:explicit("language"),currency:explicit("currency"),calendar:calendarOverride,digits:numberOverride,firstDay:explicit("firstDay"),dateFormat:explicit("dateFormat"),weekend:explicit("weekend")}
  };
}
export function localeForPreferences(prefs:Pick<RegionalPreferences,"language"|"calendar"|"numberSystem"> & Partial<RegionalPreferences>):string {
  const base=prefs.locale||({fa:"fa-IR",ar:"ar-SA",ckb:"ckb-IQ",en:"en-US",de:"de-DE",ja:"ja-JP",hi:"hi-IN",tr:"tr-TR",ps:"ps-AF",tg:"tg-TJ",fr:"fr-FR"} as Record<string,string>)[prefs.language]||prefs.language||"en-US";
  try{const parsed=new Intl.Locale(base);const parts=[prefs.language||parsed.language,parsed.script,parsed.region].filter(Boolean);return new Intl.Locale(parts.join("-")||"en-US",{calendar:calendarIntl(prefs.calendar||"gregory"),numberingSystem:digitIntl(prefs.numberSystem||"latn")}).toString()}catch{return base}
}
export function createUserLocale(prefs:RegionalPreferences):UserLocale {
  const locale=localeForPreferences(prefs);
  const currencyFormatter=new Intl.NumberFormat(locale,{style:"currency",currency:prefs.currency});
  const currencyParts=currencyFormatter.formatToParts(1234.5);
  const symbol=currencyParts.find(part=>part.type==="currency")?.value||prefs.currency;
  const currencyIndex=currencyParts.findIndex(part=>part.type==="currency");
  const numberIndex=currencyParts.findIndex(part=>part.type==="integer");
  const numberParts=new Intl.NumberFormat(locale,{useGrouping:true,minimumFractionDigits:1,maximumFractionDigits:1}).formatToParts(1234.5);
  return {...prefs,locale,currencyInfo:{code:prefs.currency,symbol,fractionDigits:currencyFormatter.resolvedOptions().maximumFractionDigits,symbolPosition:currencyIndex<numberIndex?"before":"after"},separators:{group:numberParts.find(part=>part.type==="group")?.value||",",decimal:numberParts.find(part=>part.type==="decimal")?.value||"."},firstDayOfWeek:prefs.firstDay};
}
export function readRegionalPreferences(fallback:RegionalPreferences):RegionalPreferences {
  if(typeof window==="undefined")return fallback;
  try{const saved=JSON.parse(window.localStorage.getItem(STORAGE_KEY)||"{}");const merged={...saved};if(!merged.country)merged.country=window.localStorage.getItem("projectx-country")||detectCountry()||fallback.country||"US";if(!merged.language)merged.language=window.localStorage.getItem("projectx-language")||undefined;if(!merged.currency)merged.currency=window.localStorage.getItem("novyra-finance-currency")||undefined;if(!merged.dateFormat)merged.dateFormat=window.localStorage.getItem("novyra-date-format")||undefined;const base=profilePreferences(merged.country);return applyRegionOverrides(base,{...merged,numberSystem:merged.numberSystem||merged.digits})}catch{return fallback}
}
export function saveRegionalPreferences(preferences:RegionalPreferences):RegionalPreferences {
  if(typeof window==="undefined")return preferences;
  const numberSystem=preferences.numberSystem||"latn";const digitKind:DigitKind=preferences.digits==="fa"||preferences.digits==="ar"||preferences.digits==="en"?preferences.digits:({arabext:"fa",arab:"ar",latn:"en"} as Record<string,DigitKind>)[numberSystem]||"en";const normalized={...preferences,numberSystem,digits:digitKind};
  window.localStorage.setItem(STORAGE_KEY,JSON.stringify(normalized));
  window.localStorage.setItem("projectx-country",normalized.country);
  window.localStorage.setItem("projectx-language",normalized.language);
  window.localStorage.setItem("novyra-finance-currency",normalized.currency);
  window.localStorage.setItem("novyra-date-format",normalized.dateFormat);
  window.document.documentElement.lang=localeForPreferences(normalized);
  window.document.documentElement.dir=normalized.direction;
  window.dispatchEvent(new CustomEvent("novyra:preferences-change",{detail:normalized}));
  return normalized;
}
export function formatNumber(value:number,prefs:RegionalPreferences,options:Intl.NumberFormatOptions={}):string {
  const locale=localeForPreferences(prefs);return new Intl.NumberFormat(locale,{useGrouping:true,...options}).format(value);
}
export function fmt(value:number,prefs:RegionalPreferences,options:Intl.NumberFormatOptions={}):string {
  return formatNumber(value,prefs,options);
}
export function money(value:number,prefs:RegionalPreferences,options:{hidden?:boolean}={}):string {
  return formatMoneyValue(value,prefs.currency,localeForPreferences(prefs),{hidden:options.hidden});
}
export function formatMoney(value:number,prefs:RegionalPreferences,options:Intl.NumberFormatOptions & {hidden?:boolean}={}):string {
  return money(value,prefs,{hidden:options.hidden});
}
export function pct(value:number,prefs:RegionalPreferences):string {
  const locale=localeForPreferences(prefs),absolute=Math.abs(value);
  const number=new Intl.NumberFormat(locale,{minimumFractionDigits:0,maximumFractionDigits:2,useGrouping:false}).format(absolute);
  const sign=value<0?"−":"";
  const percentSign=new Intl.NumberFormat(locale,{style:"percent"}).formatToParts(0).find(part=>part.type==="percentSign")?.value||"%";
  return "\u2066"+sign+number+percentSign+"\u2069";
}
export type RegionalDateStyle="day"|"month"|"weekday"|"monthYear"|"short"|"medium"|"long"|"full";
export function formatDate(value:Date|string|number,prefs:RegionalPreferences,options:Intl.DateTimeFormatOptions|RegionalDateStyle={}):string {
  const date=value instanceof Date?value:typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)?(()=>{const [year,month,day]=value.split("-").map(Number);return new Date(year,month-1,day,12)})():new Date(value);
  if(Number.isNaN(date.getTime()))throw new RangeError("Invalid date");
  const locale=localeForPreferences(prefs);
  if(typeof options==="string"){
    const styles:Record<RegionalDateStyle,Intl.DateTimeFormatOptions>={day:{day:"numeric"},month:{month:"long"},weekday:{weekday:"long"},monthYear:{month:"long",year:"numeric"},short:{dateStyle:"short"},medium:{dateStyle:"medium"},long:{dateStyle:"long"},full:{dateStyle:"full"}};
    return new Intl.DateTimeFormat(locale,styles[options]).format(date);
  }
  const hasStyle=options.dateStyle!==undefined||options.timeStyle!==undefined;
  const formatter=new Intl.DateTimeFormat(locale,hasStyle?options:{year:"numeric",month:"2-digit",day:"2-digit",...options});
  if(hasStyle||(options.day===undefined&&Object.keys(options).length>0))return formatter.format(date);
  const parts=Object.fromEntries(formatter.formatToParts(date).map(p=>[p.type,p.value]));
  const pattern=prefs.dateFormat||"YYYY-MM-DD";
  return pattern.replace(/YYYY|MM|DD/g,t=>t==="YYYY"?(parts.year||""):t==="MM"?(parts.month||""):(parts.day||""));
}
const calendarDateUtc=(value:Date|string|number):Date=>{if(value instanceof Date)return new Date(Date.UTC(value.getFullYear(),value.getMonth(),value.getDate(),12));if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)){const [year,month,day]=value.split("-").map(Number);return new Date(Date.UTC(year,month-1,day,12))}const parsed=new Date(value);if(Number.isNaN(parsed.getTime()))return parsed;return new Date(Date.UTC(parsed.getFullYear(),parsed.getMonth(),parsed.getDate(),12))};
export function monthName(value:Date|string|number,prefs:RegionalPreferences,style:"long"|"short"="long"):string {
  return new Intl.DateTimeFormat(localeForPreferences(prefs),{month:style,timeZone:"UTC"}).format(calendarDateUtc(value));
}
export function weekdayName(value:Date|string|number,prefs:RegionalPreferences,style:"long"|"short"="short"):string {
  return new Intl.DateTimeFormat(localeForPreferences(prefs),{weekday:style,timeZone:"UTC"}).format(calendarDateUtc(value));
}
export function weekRange(value:Date|string|number,prefs:RegionalPreferences):{start:Date;end:Date} {
  const start=weekStart(value,prefs.firstDay);const end=new Date(start);end.setUTCDate(end.getUTCDate()+6);return {start,end};
}
export function weekStart(value:Date|string|number,firstDay:RegionalPreferences["firstDay"]):Date {
  const date=calendarDateUtc(value);if(Number.isNaN(date.getTime()))throw new RangeError("Invalid date");
  const start=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate(),0));
  const day=start.getUTCDay(),target=({sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6} as const)[firstDay];start.setUTCDate(start.getUTCDate()-((day-target+7)%7));return start;
}
export function monthRange(value:Date|string|number,prefs:RegionalPreferences):{start:string;end:string;days:number} {
  const date=calendarDateUtc(value);
  if(Number.isNaN(date.getTime()))throw new RangeError("Invalid date");
  const locale=new Intl.Locale(localeForPreferences(prefs),{numberingSystem:"latn"}).toString();
  const formatter=new Intl.DateTimeFormat(locale,{year:"numeric",month:"numeric",timeZone:"UTC"});
  const parts=(d:Date)=>formatter.formatToParts(d),year=Number(parts(date).find(p=>p.type==="year")?.value),month=Number(parts(date).find(p=>p.type==="month")?.value);
  let first=new Date(date),last=new Date(date);
  for(let i=0;i<32;i++){const previous=new Date(first);previous.setUTCDate(previous.getUTCDate()-1);const p=parts(previous);if(Number(p.find(x=>x.type==="year")?.value)!==year||Number(p.find(x=>x.type==="month")?.value)!==month)break;first=previous;}
  for(let i=0;i<32;i++){const next=new Date(last);next.setUTCDate(next.getUTCDate()+1);const p=parts(next);if(Number(p.find(x=>x.type==="year")?.value)!==year||Number(p.find(x=>x.type==="month")?.value)!==month)break;last=next;}
  const start=first.toISOString().slice(0,10),end=last.toISOString().slice(0,10),days=Math.round((Date.parse(end+"T00:00:00Z")-Date.parse(start+"T00:00:00Z"))/86400000)+1;
  return {start,end,days};
}
export function monthLength(value:Date|string|number,prefs:RegionalPreferences):number { return monthRange(value,prefs).days; }
export function calendarYear(value:Date|string|number,prefs:RegionalPreferences):string {const date=calendarDateUtc(value);if(Number.isNaN(date.getTime()))throw new RangeError("Invalid date");const locale=new Intl.Locale(localeForPreferences(prefs),{numberingSystem:"latn"}).toString();return new Intl.DateTimeFormat(locale,{year:"numeric",timeZone:"UTC"}).format(date)}
export function compact(value:number,prefs:RegionalPreferences):string {
  const abs=Math.abs(value),language=prefs.language;
  if(abs<1000)return formatNumber(value,prefs,{maximumFractionDigits:0});
  const scales=[{divisor:1_000_000_000_000,suffix:"T"},{divisor:1_000_000_000,suffix:"B"},{divisor:1_000_000,suffix:"M"},{divisor:1_000,suffix:"K"}];
  const scale=scales.find(item=>abs>=item.divisor)!;
  const n=formatNumber(value/scale.divisor,prefs,{maximumFractionDigits:1});
  const suffixes:Record<string,Record<string,string>>={
    fa:{"1000":" هزار","1000000":" م","1000000000":" میلیارد","1000000000000":" تریلیون"},
    ps:{"1000":" زره","1000000":" م","1000000000":" میلیارد","1000000000000":" ټریلیون"},
    ar:{"1000":" ألف","1000000":" مليون","1000000000":" مليار","1000000000000":" تريليون"},
    tr:{"1000":" B","1000000":" Mn","1000000000":" Mr","1000000000000":" Tn"},
    de:{"1000":" Tsd","1000000":" Mio","1000000000":" Mrd","1000000000000":" Bio"},
    fr:{"1000":" k","1000000":" M","1000000000":" Md","1000000000000":" Bn"},
    hi:{"1000":" हज़ार","1000000":" मि.","1000000000":" अरब","1000000000000":" खरब"},
    tg:{"1000":" ҳазор","1000000":" млн","1000000000":" млрд","1000000000000":" трлн"}
  };
  return n+(suffixes[language]?.[String(scale.divisor)]||scale.suffix);
}
export function defaultDateFormat(language:string,country:string):string {
  const profile=regionalProfileForCountry(country);if(profile)return dateFormatFor(profile.locale);
  const locale=language||"en-US";return dateFormatFor(locale);
}
