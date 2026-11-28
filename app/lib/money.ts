/** Money display/input helpers. Stored values remain exactly in the selected major unit. */
export type MoneyOptions = { hidden?: boolean };
export const MONEY_HIDDEN_TEXT = "••••";
const ZERO_DECIMAL = new Set(["IRR","IRT","TOMAN","BIF","CLP","DJF","GNF","ISK","JPY","KRW","PYG","RWF","UGX","VND","VUV","XAF","XOF","XPF"]);
const DIGITS: Record<string,string> = {"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};
const codeOf=(currency:string)=>String(currency||"USD").toUpperCase();
export function currencyDigits(currency:string):number {
  const code=codeOf(currency);
  if(ZERO_DECIMAL.has(code))return 0;
  try{return new Intl.NumberFormat("en",{style:"currency",currency:code}).resolvedOptions().maximumFractionDigits ?? 2;}catch{return 2;}
}
export const CURRENCY_DISPLAY_LABELS:Record<string,Record<string,string>>={
 IRT:{fa:"تومان",en:"Toman",ar:"تومان",tr:"Toman"},TOMAN:{fa:"تومان",en:"Toman",ar:"تومان",tr:"Toman"},
 IRR:{fa:"ریال",en:"IRR",ar:"ريال",tr:"IRR"},USD:{fa:"دلار",en:"$",ar:"دولار",tr:"$"},
 AED:{fa:"درهم",en:"AED",ar:"درهم",tr:"AED"},AFN:{fa:"افغانی",en:"AFN",ar:"أفغاني",tr:"AFN"},
 TRY:{fa:"لیر",en:"₺",ar:"ليرة",tr:"₺"},SAR:{fa:"ریال",en:"SAR",ar:"ريال",tr:"SAR"},
 GBP:{fa:"پوند",en:"£",ar:"جنيه",tr:"£"},EUR:{fa:"یورو",en:"€",ar:"يورو",tr:"€"},
 CAD:{fa:"دلار کانادا",en:"CA$",ar:"دولار كندي",tr:"CA$"},AUD:{fa:"دلار استرالیا",en:"A$",ar:"دولار أسترالي",tr:"A$"},
 IQD:{fa:"دینار",en:"IQD",ar:"دينار",tr:"IQD"},TJS:{fa:"سامانی",en:"TJS",ar:"ساموني",tr:"TJS"},INR:{fa:"روپیه",en:"₹",ar:"روبية",tr:"₹"}
};
export function formatMoney(amount:number,currency:string,locale:string,options:MoneyOptions={}):string {
 if(options.hidden)return MONEY_HIDDEN_TEXT;
 const value=Number(amount);if(!Number.isFinite(value))return "—";
 const code=codeOf(currency),language=String(locale||"en").split("-")[0].toLowerCase();
 const digits=currencyDigits(code);
 const labels=CURRENCY_DISPLAY_LABELS[code];
 if(labels){
  const label=labels[language]||labels.en||code;
  const number=new Intl.NumberFormat(locale,{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:true}).format(Math.abs(value));
  const negative=value<0?(language==="fa"||language==="ar"?"−":"-"):"";
  const rtl=["fa","ar","ckb","ps"].includes(language);
  const rendered=rtl?negative+number+" "+label:label===" $"||label==="€"||label==="£"||label==="₺"||label==="$"||label==="CA$"||label==="A$"||label==="₹"?negative+label+number:negative+label+" "+number;
  return rtl?"\u2066"+rendered+"\u2069":rendered;
 }
 return new Intl.NumberFormat(locale,{style:"currency",currency:code,minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
}
export function currencyDisplayLabel(currency:string,language:string):string {const labels=CURRENCY_DISPLAY_LABELS[codeOf(currency)];return labels?.[language]||labels?.en||codeOf(currency)}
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
  return new Intl.NumberFormat(locale,{maximumFractionDigits,useGrouping:true}).format(amount);
}

/** Persian-digit amount input with the Persian thousands separator. */
export function formatMoneyInputFa(amount: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(amount)) return "";
  return new Intl.NumberFormat("fa-IR", { numberingSystem: "arabext", useGrouping: true, maximumFractionDigits }).format(amount).replace(/,/g, "٬");
}
