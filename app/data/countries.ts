// ISO 3166-1 alpha-2 country and territory catalog (249 entries).
// English country labels: umpirski/country-list; native labels are resolved through Intl.DisplayNames.
// Phone prefixes and tax identifier patterns are convenience metadata; tax rules change and require jurisdictional review.
export type CountryOption={code:string;name:string;nativeName:string;flag:string;phoneCode:string;defaultCurrency:string|null;defaultCalendar:string;defaultNumberFormat:string;defaultNumberSystem:NumberSystemCode;weekStart:"saturday"|"sunday"|"monday"|"tuesday"|"wednesday"|"thursday"|"friday";defaultLanguage:string;taxId:{label:string;pattern:string}|null};
import { countryCatalog } from "./country-catalog.ts";
import type { NumberSystemCode } from "./number-systems.ts";

;
const regionalCountryDefaults:Record<string,Partial<CountryOption>>={
  IR:{name:"Iran",nativeName:"ایران",defaultCurrency:"IRT",defaultCalendar:"persian",defaultNumberFormat:"۱٬۲۳۴٫۵۶",defaultNumberSystem:"arabext",weekStart:"saturday",defaultLanguage:"fa"},
  AF:{name:"Afghanistan",nativeName:"افغانستان",defaultCurrency:"AFN",defaultCalendar:"persian",defaultNumberFormat:"۱٬۲۳۴٫۵۶",defaultNumberSystem:"arabext",weekStart:"saturday",defaultLanguage:"fa"},
  US:{name:"United States",nativeName:"United States",defaultCurrency:"USD",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"sunday",defaultLanguage:"en"},
  GB:{name:"United Kingdom",nativeName:"United Kingdom",defaultCurrency:"GBP",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"en"},
  DE:{name:"Germany",nativeName:"Deutschland",defaultCurrency:"EUR",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"de"},
  TR:{name:"Türkiye",nativeName:"Türkiye",defaultCurrency:"TRY",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"tr"},
  AE:{name:"United Arab Emirates",nativeName:"الإمارات العربية المتحدة",defaultCurrency:"AED",defaultCalendar:"gregory",defaultNumberFormat:"١٬٢٣٤٫٥٦",defaultNumberSystem:"arab",weekStart:"monday",defaultLanguage:"ar"},
  SA:{name:"Saudi Arabia",nativeName:"المملكة العربية السعودية",defaultCurrency:"SAR",defaultCalendar:"islamic-umalqura",defaultNumberFormat:"١٬٢٣٤٫٥٦",defaultNumberSystem:"arab",weekStart:"sunday",defaultLanguage:"ar"},
  IQ:{name:"Iraq",nativeName:"العراق",defaultCurrency:"IQD",defaultCalendar:"gregory",defaultNumberFormat:"١٬٢٣٤٫٥٦",defaultNumberSystem:"arab",weekStart:"saturday",defaultLanguage:"ar"},
  TJ:{name:"Tajikistan",nativeName:"Тоҷикистон",defaultCurrency:"TJS",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"tg"},
  AU:{name:"Australia",nativeName:"Australia",defaultCurrency:"AUD",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"en"},
  CA:{name:"Canada",nativeName:"Canada",defaultCurrency:"CAD",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"sunday",defaultLanguage:"en"},
  FR:{name:"France",nativeName:"France",defaultCurrency:"EUR",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"fr"},
  IN:{name:"India",nativeName:"भारत",defaultCurrency:"INR",defaultCalendar:"gregory",defaultNumberSystem:"latn",weekStart:"monday",defaultLanguage:"hi"}
};
export const countries:CountryOption[]=countryCatalog.map(item=>({...item,...regionalCountryDefaults[item.code]}));
export const countryByCode=new Map(countries.map(item=>[item.code,item]));
export const countryCodes=new Set(countries.map(item=>item.code));
export const numberFormatCodes=new Set(countries.map(item=>item.defaultNumberFormat));
export function validateTaxId(countryCode:string,value:string):boolean|null{
 const country=countryByCode.get(countryCode.toUpperCase());if(!country?.taxId)return null;
 try{return new RegExp(country.taxId.pattern,"i").test(value.trim());}catch{return null;}
}
