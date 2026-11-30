import {numberSystems} from "../data/number-systems.ts";
/** Money display/input helpers. Stored values remain exactly in the selected major unit. */
export type MoneyOptions = { hidden?: boolean };
export const MONEY_HIDDEN_TEXT = "••••";
const ZERO_DECIMAL = new Set(["IRR","IRT","TOMAN","BIF","CLP","DJF","GNF","ISK","JPY","KRW","PYG","RWF","UGX","VND","VUV","XAF","XOF","XPF"]);
const DIGITS:Record<string,string>=Object.fromEntries(numberSystems.flatMap(system=>Array.from(system.digits).map((digit,index)=>[digit,String(index)])));
export function normalizeLocalizedDigits(value:string):string{return Array.from(value,char=>DIGITS[char]??char).join("")}
const codeOf=(currency:string)=>String(currency||"USD").toUpperCase();
export function currencyDigits(currency:string):number {
  const code=codeOf(currency);
  if(ZERO_DECIMAL.has(code))return 0;
  try{return new Intl.NumberFormat("en",{style:"currency",currency:code}).resolvedOptions().maximumFractionDigits ?? 2;}catch{return 2;}
}
export const CURRENCY_DISPLAY_LABELS:Record<string,Record<string,string>>={
 IRT:{fa:"تومان",en:"Toman",ar:"تومان",tr:"تومان",de:"تومان",fr:"تومان",hi:"تومان",tg:"туман",ps:"تومان"},TOMAN:{fa:"تومان",en:"تومان",ar:"تومان",tr:"تومان",de:"تومان",fr:"تومان",hi:"تومان",tg:"туман",ps:"تومان"},
 IRR:{fa:"ریال",en:"IRR",ar:"ريال",tr:"IRR",de:"Rial",fr:"rial",hi:"रियाल",tg:"риёл",ps:"ریال"},USD:{fa:"دلار",en:"$",ar:"دولار",tr:"$",de:"$",fr:"$",hi:"$",tg:"$",ps:"$"},
 AED:{fa:"درهم",en:"AED",ar:"درهم",tr:"AED",de:"Dirham",fr:"dirham",hi:"दिरहम",tg:"дирҳам",ps:"درهم"},AFN:{fa:"افغانی",en:"AFN",ar:"أفغاني",tr:"AFN",de:"Afghani",fr:"afghani",hi:"अफ़ग़ानी",tg:"афғонӣ",ps:"افغانۍ"},
 TRY:{fa:"لیر",en:"₺",ar:"ليرة",tr:"₺",de:"₺",fr:"₺",hi:"₺",tg:"₺",ps:"₺"},SAR:{fa:"ریال",en:"SAR",ar:"ريال",tr:"SAR",de:"Riyal",fr:"riyal saoudien",hi:"रियाल",tg:"риёли Саудӣ",ps:"سعودي ریال"},
 GBP:{fa:"پوند",en:"£",ar:"جنيه",tr:"£",de:"£",fr:"£",hi:"£",tg:"£",ps:"£"},EUR:{fa:"یورو",en:"€",ar:"يورو",tr:"€",de:"€",fr:"€",hi:"€",tg:"€",ps:"€"},
 CAD:{fa:"دلار کانادا",en:"CA$",ar:"دولار كندي",tr:"CA$",de:"CA$",fr:"CA$",hi:"CA$",tg:"CA$",ps:"CA$"},AUD:{fa:"دلار استرالیا",en:"A$",ar:"دولار أسترالي",tr:"A$",de:"A$",fr:"A$",hi:"A$",tg:"A$",ps:"A$"},
 IQD:{fa:"دینار",en:"IQD",ar:"دينار",tr:"IQD",de:"Irakischer Dinar",fr:"dinar irakien",hi:"इराकी दीनार",tg:"динори Ироқ",ps:"عراقي دینار"},TJS:{fa:"سامانی",en:"TJS",ar:"ساموني",tr:"TJS",de:"Somoni",fr:"somoni",hi:"सोमोनी",tg:"сомонӣ",ps:"ساماني"},INR:{fa:"روپیه",en:"₹",ar:"روبية",tr:"₹",de:"₹",fr:"₹",hi:"₹",tg:"₹",ps:"₹"}
};
function formatMoneyNumber(value:number,locale:string,language:string,options:Intl.NumberFormatOptions):string {
 const formatted=new Intl.NumberFormat(language==="fa"?"en-US":locale,options).format(value);
 if(language!=="fa")return formatted;
 let system="arabext";
 try{system=new Intl.Locale(locale).numberingSystem||"arabext"}catch{}
 const digits=numberSystems.find(item=>item.code===system)?.digits||"۰۱۲۳۴۵۶۷۸۹";
 return formatted.replace(/[0-9]/g,digit=>digits[Number(digit)]);
}
export function formatMoney(amount:number,currency:string,locale:string,options:MoneyOptions={}):string {
 if(options.hidden)return MONEY_HIDDEN_TEXT;
 const value=Number(amount);if(!Number.isFinite(value))return "—";
 const code=codeOf(currency),language=String(locale||"en").split("-")[0].toLowerCase(),digits=currencyDigits(code);
 const labels=CURRENCY_DISPLAY_LABELS[code];
 if(!labels)return "\u2066"+new Intl.NumberFormat(locale,{style:"currency",currency:code,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value)+"\u2069";
 const label=labels[language]||labels.en||code,absolute=Math.abs(value),symbolOnly=/^(\$|CA\$|A\$|£|€|₺|₹)$/.test(label);
 const minimumFractionDigits=digits;
 const number=formatMoneyNumber(absolute,locale,language,{minimumFractionDigits,maximumFractionDigits:digits,useGrouping:true});
 const negative=value<0?"−":"";
 const placeBefore=currencySymbolBefore(code,language,locale);
 const rendered=placeBefore?negative+label+(symbolOnly?"":" ")+number:negative+number+" "+label;
 return ["fa","ar","ckb","ps"].includes(language)?"\u2066"+rendered+"\u2069":rendered;
}
export function currencyDisplayLabel(currency:string,language:string):string {const code=codeOf(currency),labels=CURRENCY_DISPLAY_LABELS[code];if(labels)return labels[language]||labels.en||code;try{return new Intl.DisplayNames([language],{type:"currency"}).of(code)||code}catch{return code}}
export function currencySymbolBefore(currency:string,language:string,locale:string):boolean {
 const code=codeOf(currency),lang=String(language||"en").split("-")[0].toLowerCase();
 const label=currencyDisplayLabel(code,lang),symbolOnly=/^(\$|CA\$|A\$|£|€|₺|₹)$/.test(label);
 if(code==="USD"||(code==="IRT"&&lang==="en")||(lang==="en"&&symbolOnly&&code!=="IRT"))return true;
 if(code==="IRT"||["fa","ar","ckb","ps"].includes(lang))return false;
 try{const parts=new Intl.NumberFormat(locale,{style:"currency",currency:code,currencyDisplay:"symbol"}).formatToParts(1);return parts.findIndex(p=>p.type==="currency")<parts.findIndex(p=>p.type==="integer")}catch{return false}
}
/** Parse user-entered major units; no currency conversion or scaling is performed. */
export function parseMoney(input:string,currency:string):number {
  const digits=currencyDigits(currency);
  let raw=String(input??"").replace(/[۰-۹٠-٩]/g,d=>DIGITS[d]||d).replace(/[\u00a0\u202f\s']/g,"").replace(/[٬،]/g,",");
  if(!raw||!/^[-+]?([0-9.,٫]+)$/.test(raw))throw new TypeError("Invalid money amount");
  raw=raw.replace(/٫/g,".");
  const comma=raw.lastIndexOf(","), dot=raw.lastIndexOf(".");
  if(digits===0) {
    const separatorAt=Math.max(comma,dot);
    if(separatorAt>=0) {
      const separator=raw[separatorAt], trailing=raw.length-separatorAt-1;
      const repeated=raw.split(separator).length>2;
      if(!repeated&&trailing>0&&trailing<=2)throw new TypeError("This currency does not support decimal amounts");
    }
  }
  let decimalAt=-1;
  if(digits>0&&comma>=0&&dot>=0)decimalAt=Math.max(comma,dot);
  else if(digits>0&&(comma>=0||dot>=0)){
    const at=Math.max(comma,dot), sep=raw[at], trailing=raw.length-at-1;
    const repeated=raw.split(sep).length>2;
    if(!repeated&&trailing>0&&trailing<=digits)decimalAt=at;
  }
  let whole=decimalAt>=0?raw.slice(0,decimalAt):raw;
  let fraction=decimalAt>=0?raw.slice(decimalAt+1):"";
  whole=whole.replace(/[.,]/g,"");fraction=fraction.replace(/[.,]/g,"");
  const negative=whole.startsWith("-")||raw.startsWith("-");
  whole=whole.replace(/^[-+]/,"");
  if(!whole)whole="0";
  if(!/^\d+$/.test(whole)||!/^\d*$/.test(fraction))throw new TypeError("Invalid money amount");
  if(digits===0&&fraction)throw new TypeError("This currency does not support decimal amounts");
  const normalized=whole+(fraction?"."+fraction:"");
  const value=Number(normalized)*(negative?-1:1);
  if(!Number.isFinite(value))throw new RangeError("Money amount is out of range");
  return value;
}
/** Backwards-compatible name; values are major units, not minor units. */
export const formatLegacyMoney = formatMoney;
export function formatMoneyInput(amount:number,locale:string,maximumFractionDigits=2):string {
  if(!Number.isFinite(amount))return "";
  const language=String(locale||"en").split("-")[0].toLowerCase();
  return formatMoneyNumber(amount,locale,language,{maximumFractionDigits,useGrouping:true});
}
