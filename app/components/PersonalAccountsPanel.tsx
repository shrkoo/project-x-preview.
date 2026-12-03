"use client";
import { useState, type FormEvent } from "react";
import { Plus, Wallet, Pencil, Trash2, X } from "lucide-react";
import type { PersonalAccount, PersonalAccountType } from "../lib/personal-ledger";
import { cash } from "../lib/personal-ledger-ui";
import { parseMoney } from "../lib/money";

type Props = {
  accounts: PersonalAccount[];
  balances: Record<string, number>;
  transactionCounts: Record<string, number>;
  currency: string;
  locale: string;
  digits: "fa" | "en";
  language: string;
  syncStatus: "syncing" | "synced" | "offline" | "conflict";
  onRetrySync: () => void;
  onSave: (account: PersonalAccount) => void;
  onDelete: (id: string) => void;
};
const types: { value: PersonalAccountType; fa: string; en: string }[] = [
  { value: "bank", fa: "حساب بانکی", en: "Bank account" },
  { value: "cash", fa: "وجه نقد", en: "Cash" },
  { value: "card", fa: "کارت بانکی", en: "Debit card" },
  { value: "credit", fa: "کارت اعتباری / بدهی", en: "Credit card / debt" },
  { value: "savings", fa: "پس‌انداز", en: "Savings" },
  { value: "wallet", fa: "کیف پول", en: "Wallet" },
  { value: "other", fa: "سایر", en: "Other" },
  { value: "unassigned", fa: "حساب تعیین‌نشده", en: "Unassigned" }
];
export default function PersonalAccountsPanel({ accounts, balances, transactionCounts, currency, locale, digits, language, syncStatus, onRetrySync, onSave, onDelete }: Props) {
  const en = language === "en";
  const totals = accounts.filter(account=>account.type!=="unassigned").reduce<Record<string, number>>((result, account) => { result[account.currency] = (result[account.currency] || 0) + (balances[account.id] || 0); return result; }, {});const unassigned=accounts.filter(account=>account.type==="unassigned").reduce<Record<string,number>>((result,account)=>{result[account.currency]=(result[account.currency]||0)+(balances[account.id]||0);return result;},{});
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<PersonalAccountType>("bank");
  const [accountCurrency, setAccountCurrency] = useState(currency);
  const [openingBalance, setOpeningBalance] = useState("0");
  const [openingDate, setOpeningDate] = useState(new Date().toISOString().slice(0, 10));
  const [bankName, setBankName] = useState("");
  const [last4, setLast4] = useState("");
  const [error, setError] = useState("");
  function start(account?: PersonalAccount) {
    setEditing(account?.id || null);
    setName(account?.name || "");
    setType(account?.type || "bank");
    setAccountCurrency(account?.currency || currency);
    setOpeningBalance(String(account?.openingBalance ?? 0));
    setOpeningDate(account?.openingDate || new Date().toISOString().slice(0, 10));
    setBankName(account?.bankName || "");
    setLast4(account?.last4 || "");
    setError("");
    setOpen(true);
  }
  function save(event: FormEvent) {
    event.preventDefault();
    let rawAmount = Number.NaN; try { rawAmount = parseMoney(openingBalance, accountCurrency); } catch {}
    const amount = accountCurrency === "IRR" ? Math.round(rawAmount) : Math.round(rawAmount * 100) / 100;
    const duplicate = accounts.some(item => item.id !== editing && item.currency === accountCurrency && item.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    if (!name.trim() || duplicate || !Number.isFinite(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(openingDate)) { setError(duplicate ? (en ? "An account with this name already exists." : "حسابی با این نام وجود دارد.") : (en ? "Check the account name, opening balance and date." : "نام حساب، موجودی افتتاحیه و تاریخ را بررسی کن.")); return; }
    const old = accounts.find(item => item.id === editing);
    onSave({ id: old?.id || crypto.randomUUID(), name: name.trim().slice(0, 48), type, currency: accountCurrency, openingBalance: amount, openingDate, createdAt: old?.createdAt || new Date().toISOString(), bankName: bankName.trim().slice(0,48) || undefined, last4: last4.replace(/[^0-9]/g,"").slice(-4) || undefined });
    setError("");
    setOpen(false);
  }
  return <section className="nf-panel">
    <div className="nf-modal-head"><div><h2>{en ? "My accounts" : "حساب‌های شخصی من"}</h2><p>{en ? "Track bank, cash, debit, credit and savings accounts. Credit-card debt can start with a negative balance." : "حساب بانکی، نقدی، کارت، اعتباری و پس‌انداز را جداگانه مدیریت کن. بدهی کارت اعتباری را می‌توانی با موجودی افتتاحیه منفی ثبت کنی."}</p><small>{syncStatus==="synced"?(en?"Cloud sync active":"همگام‌سازی ابری فعال است"):syncStatus==="syncing"?(en?"Syncing your ledger":"در حال همگام‌سازی دفتر مالی"):syncStatus==="conflict"?(en?"Another device changed this ledger. Reload before editing.":"دفتر مالی در دستگاه دیگری تغییر کرده؛ برای جلوگیری از تداخل، صفحه را تازه‌سازی کن."): (en?"Offline: changes are saved on this device and will sync when the API is available.":"اتصال برقرار نیست؛ تغییرات روی همین دستگاه ذخیره می‌شوند و پس از اتصال همگام خواهند شد.")}</small>{syncStatus==="offline"&&<button type="button" className="nf-quiet" onClick={onRetrySync}>{en?"Retry sync":"تلاش دوباره برای همگام‌سازی"}</button>}</div><button type="button" className="nf-primary" onClick={() => start()}><Plus size={16}/>{en ? "Add account" : "افزودن حساب"}</button></div>
    {!accounts.length && <div className="nf-empty"><Wallet size={28}/><h3>{en ? "No accounts yet" : "هنوز حسابی ثبت نشده است"}</h3><p>{en ? "Create your first personal account and enter its opening balance." : "اولین حساب شخصی‌ات را بساز و موجودی افتتاحیه را وارد کن."}</p><button type="button" onClick={() => start()}>{en ? "Create account" : "ساخت حساب"}</button></div>}
    <div className="nf-metrics">{Object.entries(totals).map(([unit,total])=><article key={unit}><span>{en?"Total tracked in":"جمع موجودی"} {unit}</span><b>{cash(total,unit,locale,digits)}</b></article>)}</div>{Object.entries(unassigned).map(([unit,total])=><p className="nf-legacy-note" key={unit}>{en?"Unassigned legacy transactions (excluded from account totals): ":"تراکنش‌های قبلی بدون حساب (در جمع موجودی حساب‌ها محاسبه نمی‌شوند): "}{cash(total,unit,locale,digits)}</p>)}<div className="nf-account-list">{accounts.map(account => <article className="nf-transaction" key={account.id}>
      <span className="nf-tx-icon income"><Wallet size={17}/></span>
      <div className="nf-tx-title"><b>{account.name}</b><small>{(types.find(item => item.value === account.type)?.[en ? "en" : "fa"] || account.type)} · {account.currency} · {en ? "Opening" : "افتتاحیه"} {new Intl.DateTimeFormat(en ? "en-US" : "fa-IR").format(new Date(account.openingDate + "T12:00:00"))}</small><small>{en ? "Opening balance (negative for debt)" : "موجودی افتتاحیه (برای بدهی عدد منفی وارد کن)"}: {cash(account.openingBalance, account.currency, locale, digits)}</small>
      {(account.bankName||account.last4)&&<small>{[account.bankName,account.last4?"•••• "+account.last4:""].filter(Boolean).join(" · ")}</small>}</div>
      <strong>{cash(balances[account.id] || 0, account.currency, locale, digits)}</strong>
      <button type="button" onClick={() => start(account)} aria-label={en ? "Edit account" : "ویرایش حساب"}><Pencil size={14}/></button>
      {account.type !== "unassigned" && transactionCounts[account.id] === 0 && <button type="button" onClick={() => { if (window.confirm(en ? "Delete this empty account?" : "این حساب خالی حذف شود؟")) onDelete(account.id); }} aria-label={en ? "Delete account" : "حذف حساب"}><Trash2 size={14}/></button>}
    </article>)}</div>
    {open && <div className="nf-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><form className="nf-modal" onSubmit={save}>
      <div className="nf-modal-head"><h2>{editing ? (en ? "Edit account" : "ویرایش حساب") : (en ? "New personal account" : "حساب شخصی جدید")}</h2><button type="button" onClick={() => setOpen(false)}><X size={17}/></button></div>
      <label>{en ? "Account name" : "نام حساب"}<input required maxLength={48} value={name} onChange={event => setName(event.target.value)} placeholder={en ? "e.g. Main bank account" : "مثلاً حساب بانک ملی"}/></label>
      <label>{en ? "Account type" : "نوع حساب"}<select value={type} onChange={event => setType(event.target.value as PersonalAccountType)}>{types.filter(item => item.value !== "unassigned" || editing).map(item => <option value={item.value} key={item.value}>{en ? item.en : item.fa}</option>)}</select></label>
      <label>{en ? "Currency" : "واحد پول"}<select disabled={Boolean(transactionCounts[editing || ""])} value={accountCurrency} onChange={event => setAccountCurrency(event.target.value)}>{[...new Set([currency, "IRR", "USD", "EUR", "GBP", "TRY", "AED", "IQD"])].map(value => <option key={value} value={value}>{value}</option>)}</select>{Boolean(transactionCounts[editing || ""])&&<small>{en?"Currency is locked because this account has transactions.":"به‌دلیل وجود تراکنش، تغییر واحد پول این حساب غیرفعال است."}</small>}</label>
      {["bank","card","credit"].includes(type)&&<><label>{en?"Bank name":"نام بانک"}<input maxLength={48} value={bankName} onChange={event=>setBankName(event.target.value)} placeholder={en?"e.g. Mellat":"مثلاً بانک ملت"}/></label><label>{en?"Last four digits (optional)":"چهار رقم آخر کارت یا حساب (اختیاری)"}<input inputMode="numeric" maxLength={4} value={last4} onChange={event=>setLast4(event.target.value.replace(/[^0-9]/g,"").slice(0,4))} placeholder="1234"/></label></>}
      <label>{en ? "Opening balance (negative for debt)" : "موجودی افتتاحیه (برای بدهی عدد منفی وارد کن)"}<input required inputMode="decimal" value={openingBalance} onChange={event => setOpeningBalance(event.target.value)}/></label>
      <label>{en ? "Opening date (transactions from this date are included)" : "تاریخ افتتاحیه (تراکنش‌های این تاریخ به بعد محاسبه می‌شوند)"}<input required type="date" value={openingDate} onChange={event => setOpeningDate(event.target.value)}/></label>
      {error&&<p role="alert" className="nf-legacy-note">{error}</p>}
      <div className="nf-modal-actions"><button type="button" className="nf-quiet" onClick={() => setOpen(false)}>{en ? "Cancel" : "انصراف"}</button><button type="submit" className="nf-primary">{en ? "Save account" : "ذخیره حساب"}</button></div>
    </form></div>}
  </section>;
}
