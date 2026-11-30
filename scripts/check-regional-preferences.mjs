import assert from "node:assert/strict";
import {
  REGION_PROFILES, profilePreferences, createUserLocale, applyRegionOverrides, defaultDateFormat, formatDate,
  formatMoney, formatNumber, pct, compact, weekStart, weekRange, monthLength, monthRange, calendarYear
} from "../app/lib/regional-preferences.ts";
import { currencies } from "../app/data/currencies.ts";
import { countries } from "../app/data/countries.ts";

const cases = [
  { country:"IR", language:"fa", direction:"rtl", currency:"IRT", calendar:"persian", numberSystem:"arabext", firstDay:"saturday", weekend:[5] },
  { country:"US", language:"en", direction:"ltr", currency:"USD", calendar:"gregory", numberSystem:"latn", firstDay:"sunday", weekend:[0,6] },
  { country:"AE", language:"ar", direction:"rtl", currency:"AED", calendar:"gregory", numberSystem:"arab", firstDay:"monday", weekend:[0,6] },
  { country:"AF", language:"fa", direction:"rtl", currency:"AFN", calendar:"persian", numberSystem:"arabext", firstDay:"saturday", weekend:[5] },
  { country:"GB", language:"en", direction:"ltr", currency:"GBP", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"DE", language:"de", direction:"ltr", currency:"EUR", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"TR", language:"tr", direction:"ltr", currency:"TRY", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"SA", language:"ar", direction:"rtl", currency:"SAR", calendar:"islamic-umalqura", numberSystem:"arab", firstDay:"sunday", weekend:[5,6] },
  { country:"IQ", language:"ar", direction:"rtl", currency:"IQD", calendar:"gregory", numberSystem:"arab", firstDay:"saturday", weekend:[5,6] },
  { country:"TJ", language:"tg", direction:"ltr", currency:"TJS", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"CA", language:"en", direction:"ltr", currency:"CAD", calendar:"gregory", numberSystem:"latn", firstDay:"sunday", weekend:[0,6] },
  { country:"AU", language:"en", direction:"ltr", currency:"AUD", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"FR", language:"fr", direction:"ltr", currency:"EUR", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] },
  { country:"IN", language:"hi", direction:"ltr", currency:"INR", calendar:"gregory", numberSystem:"latn", firstDay:"monday", weekend:[0,6] }
];

for (const expected of cases) {
  const profile = REGION_PROFILES[expected.country];
  assert.ok(profile.nameFa && profile.nameEn && profile.nameNative, expected.country + " localized profile names");
  assert.equal(profile.firstDay, ({sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6})[expected.firstDay], expected.country + " numeric first day");
  const prefs = profilePreferences(expected.country);
  for (const key of ["language","direction","currency","calendar","numberSystem","firstDay"]) {
    assert.equal(prefs[key], expected[key], expected.country + " " + key);
  }
  assert.deepEqual(prefs.weekend, expected.weekend, expected.country + " weekend");
  const userLocale = createUserLocale(prefs);
  assert.equal(userLocale.currencyInfo.code, expected.currency, expected.country + " locale currency code");
  assert.equal(userLocale.firstDayOfWeek, expected.firstDay, expected.country + " first day of week");
  assert.ok(userLocale.currencyInfo.symbol.length > 0, expected.country + " currency symbol");
  if (expected.currency === "IRT") assert.equal(userLocale.currencyInfo.fractionDigits, 0, "Toman has no decimal digits");
  assert.ok(userLocale.separators.group.length > 0 && userLocale.separators.decimal.length > 0, expected.country + " number separators");
  assert.ok(formatMoney(1_234, prefs).length > 0, expected.country + " money");
  assert.ok(formatNumber(1_234, prefs).length > 0, expected.country + " number");
  assert.ok(formatDate(new Date("2026-11-28T12:00:00Z"), prefs).length > 0, expected.country + " date");
  assert.equal(formatDate("2026-11-28",prefs),formatDate(new Date("2026-11-28T12:00:00Z"),prefs),expected.country+" ISO date parsing");
  assert.ok(monthLength(new Date("2026-11-28T12:00:00Z"), prefs) >= 28 && monthLength(new Date("2026-11-28T12:00:00Z"), prefs) <= 31, expected.country + " calendar month length");
  const activeMonth=monthRange("2026-11-28",prefs);
  assert.ok(activeMonth.start<="2026-11-28"&&activeMonth.end>="2026-11-28",expected.country+" active month bounds");
  assert.equal(activeMonth.days,monthLength("2026-11-28",prefs),expected.country+" active month range length");
  assert.equal(weekStart(new Date("2026-11-24T12:00:00Z"), prefs.firstDay).getUTCDay(), ({saturday:6,sunday:0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5})[prefs.firstDay]);
  const range = weekRange(new Date("2026-11-28T12:00:00Z"), prefs);
  assert.equal(Math.round((range.end.getTime()-range.start.getTime())/86400000), 6, expected.country + " week range");
}

const ir = profilePreferences("IR"), us = profilePreferences("US"), ae = profilePreferences("AE"), af = profilePreferences("AF");
assert.match(formatMoney(1_320_000, ir), /تومان/);
assert.doesNotMatch(formatMoney(1_320_000, ir), /IRT|IRR/);
assert.match(formatNumber(1_234, ir), /[۰-۹]/);
assert.doesNotMatch(formatNumber(1_234, ir), /,/);
assert.match(formatNumber(1_234, us), /1,234/);
assert.match(formatNumber(1_234, ae), /[٠-٩]/);
assert.doesNotMatch(formatNumber(1_234, ae), /,/);
assert.match(formatNumber(1_234, af), /[۰-۹]/);
assert.doesNotMatch(formatNumber(1_234, af), /,/);
assert.equal(pct(4.65, ir).replace(/[\u2066\u2069]/g,""), "۴٫۶۵٪");
assert.equal(pct(4.65, us).replace(/[\u2066\u2069]/g,""), "4.65%");
assert.equal(compact(500_000, ir), "۵۰۰ هزار");
assert.equal(compact(1_500_000, ir), "۱٫۵ م");
assert.equal(compact(1_500_000, us), "1.5M");
assert.equal(defaultDateFormat("fa","IR"),"YYYY/MM/DD");
assert.equal(defaultDateFormat("en","US"),"MM/DD/YYYY");
assert.equal(defaultDateFormat("de","DE"),"DD.MM.YYYY");
assert.equal(calendarYear("2026-11-28",ir),"1405");
assert.equal(calendarYear("2026-11-28",us),"2026");
assert.equal(applyRegionOverrides(ir,{country:"US",currency:"EUR",currencyManual:true}).currency,"EUR");
assert.equal(applyRegionOverrides(ir,{country:"US",currency:"EUR",currencyManual:false}).currency,"IRT");
assert.equal(applyRegionOverrides(ir,{digits:"en",numberSystem:"latn",overrides:{digits:false}}).numberSystem,"arabext");
assert.equal(applyRegionOverrides(ir,{digits:"en",numberSystem:"latn",overrides:{digits:true}}).numberSystem,"latn");

for (const [country,prefs] of [["IR",ir],["US",us],["AE",ae],["AF",af]]) assert.equal(monthLength("2026-11-28",prefs),30,country+" active calendar month length");
for (const expected of cases) {
  const country=countries.find(item=>item.code===expected.country);
  assert.ok(country,expected.country+" country option exists");
  assert.equal(country.defaultCurrency,expected.currency,expected.country+" country currency comes from profile");
  assert.equal(country.defaultLanguage,expected.language,expected.country+" country language comes from profile");
  assert.equal(country.weekStart,expected.firstDay,expected.country+" country week start comes from profile");
  assert.equal(country.defaultNumberSystem,expected.numberSystem,expected.country+" country digits come from profile");
}
for (const country of countries) {
  if (REGION_PROFILES[country.code]) continue;
  const prefs=profilePreferences(country.code);
  assert.equal(prefs.currency,country.defaultCurrency==="XXX"?"USD":country.defaultCurrency,country.code+" regional currency comes from the country catalog");
  assert.equal(prefs.language,country.defaultLanguage,country.code+" regional language comes from the country catalog");
  assert.equal(prefs.firstDay,country.weekStart,country.code+" regional week start comes from the country catalog");
  assert.equal(prefs.numberSystem,country.defaultNumberSystem,country.code+" regional numbering system comes from the country catalog");
}
const norway = countries.find(item => item.code === "NO");
assert.ok(norway, "Norway country option exists");
assert.equal(norway.defaultCurrency, "NOK", "non-profile countries retain their catalog currency");
assert.equal(norway.defaultLanguage, "no", "non-profile countries retain their catalog language");
assert.equal(norway.weekStart, "monday", "non-profile countries retain their catalog week start");
const activeCodes = new Set(currencies.map(item => item.code));
for (const retired of ["BGN","CUC","HRK","SLL","SVC","ZWL"]) assert.equal(activeCodes.has(retired), false, retired + " must not appear in the active currency chooser");
for (const special of ["XAG","XAU","XBA","XBB","XBC","XBD","XDR","XSU","XTS","XXX"]) assert.equal(activeCodes.has(special), false, special + " is not a regular active money currency");
for (const current of ["USD","EUR","GBP","CAD","IRR","IRT","XCG","ZWG"]) assert.equal(activeCodes.has(current), true, current + " must be available");

for (const [code,prefs] of [["IR",ir],["US",us],["AE",ae],["AF",af]]) {
  console.log(code, JSON.stringify({money:formatMoney(1_320_000,prefs),percent:pct(4.65,prefs),date:formatDate(new Date("2026-11-28T12:00:00Z"),prefs),compact:compact(1_500_000,prefs),firstDay:prefs.firstDay,weekend:prefs.weekend,direction:prefs.direction,monthDays:monthLength("2026-11-28",prefs)}));
}
console.log("PASS: country profiles, regional formatting, week ranges and active-calendar month lengths");
