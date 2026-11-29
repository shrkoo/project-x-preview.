"use client";
import {useMemo,useState} from "react";
import {Check,LockKeyhole,ShieldCheck,Wallet,BriefcaseBusiness} from "lucide-react";
import {apiRequest,deriveAppLockHash} from "../lib/api";
import {saveDeviceLock} from "../lib/device-lock";
import {countries} from "../data/countries";
import {currencies} from "../data/currencies";
import {languages} from "../data/languages";
import {profilePreferences} from "../lib/regional-preferences";
import {CountrySelect} from "./novyra/CountrySelect";
import {PinPad} from "./novyra/PinPad";
import {PatternLock} from "./novyra/PatternLock";
import type {Locale} from "./novyra/i18n";

type Lock="none"|"pin"|"pattern";
type Props={user:{id:string;email:string;displayName:string};onComplete:(language:string,user:any)=>void};
const supportedLocale=(value:string):Locale=>["fa","en","ar","tr","de"].includes(value)?value as Locale:"en";
export default function GoogleAccountSetup({user,onComplete}:Props){
 const suggested=typeof Intl!=="undefined"?(()=>{try{const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;return ({"Asia/Tehran":"IR","Asia/Kabul":"AF","Asia/Dubai":"AE","Asia/Riyadh":"SA","Asia/Baghdad":"IQ","Europe/London":"GB","Europe/Berlin":"DE","Europe/Istanbul":"TR","Europe/Paris":"FR","America/New_York":"US","America/Los_Angeles":"US","America/Toronto":"CA","Asia/Kolkata":"IN"} as Record<string,string>)[zone]||new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).region||"US"}catch{return "US"}})():"US";
 const [country,setCountry]=useState(countries.some(c=>c.code===suggested)?suggested:"US");
 const initial=countries.find(c=>c.code===(countries.some(c=>c.code===suggested)?suggested:"US"))!;
 const [language,setLanguage]=useState(initial.defaultLanguage);
 const [currency,setCurrency]=useState(initial.defaultCurrency||"USD");
 const [lock,setLock]=useState<Lock>("none"),[pin,setPin]=useState(""),[pinConfirm,setPinConfirm]=useState(""),[pattern,setPattern]=useState(""),[patternConfirm,setPatternConfirm]=useState("");
 const [accountType,setAccountType]=useState<"personal"|"business">("personal"),[company,setCompany]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [phase,setPhase]=useState<"create"|"confirm">("create");
 const selected=countries.find(c=>c.code===country)!;
 const locale=supportedLocale(language);
 const profile=useMemo(()=>profilePreferences(country),[country]);
 const dateFormat=useMemo(()=>{try{const parts=new Intl.DateTimeFormat(language+"-"+country,{year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(Date.UTC(2025,10,24)));const order=parts.filter(p=>["year","month","day"].includes(p.type)).map(p=>p.type==="year"?"YYYY":p.type==="month"?"MM":"DD");const sep=parts.find(p=>p.type==="literal")?.value.trim()||"-";return order.join(sep)}catch{return profile.dateFormat||"YYYY-MM-DD"}},[language,country,profile.dateFormat]);
 const text=language==="fa";
 function chooseCountry(code:string){const next=countries.find(c=>c.code===code);if(!next)return;setCountry(code);setCurrency(next.defaultCurrency||"USD");setLanguage(next.defaultLanguage);}
 async function finish(){
  if(busy)return;setError("");
  if(!currency){setError(text?"واحد پول را انتخاب کن.":"Choose a currency.");return}
  if(lock==="pin"&&(pin.length!==6||pin!==pinConfirm)){setError(text?"رمز شش‌رقمی با تأیید آن یکسان نیست.":"Enter and confirm the same six-digit PIN.");return}
  if(lock==="pattern"&&(pattern.split("-").length<4||pattern!==patternConfirm)){setError(text?"الگوی تأییدشده باید حداقل چهار نقطه و یکسان باشد.":"Confirm the same pattern using at least four points.");return}
  if(accountType==="business"&&!company.trim()){setError(text?"نام کسب‌وکار را وارد کن.":"Enter your business name.");return}
  setBusy(true);
  try{
   const names=user.displayName.trim().split(/\s+/);const firstName=names.shift()||"Google";const lastName=names.join(" ")||firstName;
   const secret=lock==="pin"?pin:lock==="pattern"?pattern:"";
   const appLockHash=lock==="none"?null:await deriveAppLockHash(secret,user.email);
   const weekStart=["saturday","sunday","monday"].includes(selected.weekStart)?selected.weekStart:"monday";
   await apiRequest("/auth/profile",{method:"PATCH",body:JSON.stringify({firstName,lastName,country,currency,calendar:selected.defaultCalendar,numberFormat:selected.defaultNumberFormat,numberSystem:selected.defaultNumberSystem,dateFormat,weekStart,language,accountType,appLockType:lock,appLockHash,appLockTimeout:300})});
   await apiRequest("/workspaces",{method:"POST",body:JSON.stringify({type:accountType,name:accountType==="business"?company.trim():"Personal",companyName:accountType==="business"?company.trim():undefined,currency})});
   await saveDeviceLock(user.id,lock,secret||undefined);
   localStorage.setItem("projectx-app-lock-user",user.id);
   localStorage.setItem("projectx-language",language);
   localStorage.setItem("projectx-country",country);
   localStorage.setItem("projectx-account-type",accountType);
   localStorage.setItem("novyra-finance-currency",currency);
   localStorage.setItem("projectx-first-run-complete","1");
   localStorage.setItem("projectx-account",JSON.stringify({name:user.displayName,email:user.email}));
   localStorage.setItem("novyra-preferences-v1",JSON.stringify({country,language,currency,calendar:selected.defaultCalendar,digits:selected.defaultNumberSystem,firstDay:weekStart,weekend:profile.weekend||[0,6],dateFormat,currencyManual:currency!==(selected.defaultCurrency||currency),calendarManual:false,digitsManual:false,firstDayManual:false,dateFormatManual:false,languageManual:language!==selected.defaultLanguage,weekendManual:false}));
   const refreshed=await apiRequest<{user:any}>("/auth/me");
   onComplete(language,refreshed.user);
  }catch(e){setError(e instanceof Error?e.message:(text?"ذخیره تنظیمات انجام نشد.":"Could not save your setup."));}
  finally{setBusy(false)}
 }
 return <main className="nv-google-setup" dir={languages.find(x=>x.code===language)?.rtl?"rtl":"ltr"}>
  <section className="nv-google-setup-card">
   <div className="nv-google-setup-mark">H</div><small>HOMA AI · {text?"تکمیل راه‌اندازی":"COMPLETE SETUP"}</small>
   <h1>{text?"حساب Google تأیید شد":"Google account verified"}</h1>
   <p>{text?"فقط این چند مورد را انتخاب کن تا فضای مالی‌ات آماده شود.":"Choose your region and optional app lock to finish setting up your workspace."}</p>
   <div className="nv-google-setup-field"><CountrySelect value={country} onChange={chooseCountry} locale={locale} label={text?"کشور":"Country"} placeholder={text?"جست‌وجوی کشور":"Search countries"}/></div>
   <label>{text?"زبان برنامه":"App language"}<select value={language} onChange={e=>setLanguage(e.target.value)}>{languages.filter(x=>["fa","en","ar","tr","de","ckb","ps","ur","fr","es","it","pt","hi"].includes(x.code)).map(x=><option key={x.code} value={x.code}>{x.nativeName} · {x.name}</option>)}</select></label>
   <label>{text?"واحد پول":"Currency"}<select value={currency} onChange={e=>setCurrency(e.target.value)}>{currencies.map(x=><option key={x.code} value={x.code}>{x.code} — {x.name}</option>)}</select></label>
   <div className="nv-google-setup-mode"><button type="button" className={accountType==="personal"?"selected":""} onClick={()=>setAccountType("personal")}><Wallet size={18}/>{text?"شخصی":"Personal"}</button><button type="button" className={accountType==="business"?"selected":""} onClick={()=>setAccountType("business")}><BriefcaseBusiness size={18}/>{text?"کسب‌وکار":"Business"}</button></div>
   {accountType==="business"&&<label>{text?"نام کسب‌وکار":"Business name"}<input value={company} onChange={e=>setCompany(e.target.value)} autoComplete="organization"/></label>}
   <h2>{text?"قفل اختیاری برنامه":"Optional app lock"}</h2>
   <div className="nv-google-setup-locks"><button type="button" className={lock==="none"?"selected":""} onClick={()=>{setLock("none");setPin("");setPinConfirm("");setPattern("");setPatternConfirm("");}}><ShieldCheck size={18}/>{text?"بدون قفل":"No lock"}</button><button type="button" className={lock==="pin"?"selected":""} onClick={()=>{setLock("pin");setPhase("create");}}><LockKeyhole size={18}/>PIN</button><button type="button" className={lock==="pattern"?"selected":""} onClick={()=>{setLock("pattern");setPhase("create");}}><Wallet size={18}/>{text?"الگو":"Pattern"}</button></div>
   {lock==="pin"&&<div className="nv-google-setup-secret"><p>{phase==="create"?(text?"رمز شش‌رقمی را انتخاب کن":"Choose a six-digit PIN"):(text?"رمز را دوباره وارد کن":"Confirm your PIN")}</p><PinPad value={phase==="create"?pin:pinConfirm} onChange={v=>phase==="create"?setPin(v.slice(0,6)):setPinConfirm(v.slice(0,6))}/>{phase==="create"?<button type="button" disabled={pin.length!==6} onClick={()=>setPhase("confirm")}>{text?"ادامه":"Continue"}</button>:<button type="button" disabled={pinConfirm.length!==6} onClick={()=>setPhase("create")}>{text?"بازگشت":"Back"}</button>}</div>}
   {lock==="pattern"&&<div className="nv-google-setup-secret"><p>{phase==="create"?(text?"الگو را رسم کن":"Draw your pattern"):(text?"الگو را دوباره رسم کن":"Confirm your pattern")}</p><PatternLock value={phase==="create"?pattern:patternConfirm} onChange={v=>phase==="create"?setPattern(v):setPatternConfirm(v)}/><button type="button" onClick={()=>setPhase(phase==="create"?"confirm":"create")}>{phase==="create"?(text?"ادامه":"Continue"):(text?"بازگشت":"Back")}</button></div>}
   {error&&<div role="alert" className="nv-google-setup-error">{error}</div>}
   <button type="button" className="nv-google-setup-submit" disabled={busy} onClick={()=>void finish()}>{busy?"…":text?"ادامه و ورود به برنامه":"Continue to Homa AI"} <Check size={18}/></button>
  </section>
 </main>
}
