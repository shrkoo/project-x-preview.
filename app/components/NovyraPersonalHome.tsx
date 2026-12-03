"use client";
import {useMemo,useRef,useState,type ReactNode} from "react";
import {PERSONAL_CATEGORIES,personalCategoryKey} from "../data/personal-categories";
import {localDateOffset,localDateKey,sumAccountBalances} from "../lib/personal-finance";
import type {PersonalFinanceInsights} from "../lib/personal-finance-insights";
import type {analyzePersonalFinance} from "../lib/personal-finance-engine";
import {regionalSystemLabel,regionalTransferText} from "../lib/i18n-strings";
import {ArrowDownLeft,ArrowUpRight,ChevronLeft,ChevronRight,Eye,EyeOff,ReceiptText,Sparkles,Utensils,CarFront,ShoppingBag,House,Plus} from "lucide-react";
type Tx={id:string;title:string;category:string;amount:number;kind:"income"|"expense"|"transfer";date:string;note?:string;fromAccount?:string;toAccount?:string};
type Props={language:string;direction?:"rtl"|"ltr";items:Tx[];pulseDelta?:{baseline:boolean;newTransactions:Tx[];updatedTransactions:Tx[];removedTransactionIds:string[]};engineInsights?:ReturnType<typeof analyzePersonalFinance>|null;premium?:boolean;onUpgrade?:()=>void;income:number;expense:number;previousExpense:number;previousMonthStart:string;topCategory:string;topCategoryShare:number;percent:(value:number)=>string;balance:number;budget:number;savingsTarget:number;savedForGoal:number;hidden:boolean;amount:(n:number,showSign?:boolean)=>ReactNode;dateLabel:(s:string)=>string;onToggleHidden:()=>void;onAdd:(k:"income"|"expense",date?:string)=>void;onTransactions:(q?:string,c?:string)=>void;onReports:()=>void;onAccounts:()=>void;accounts:Array<{name:string;balance:number}>;onAccountTransactions:(name:string)=>void;personalInsights?:PersonalFinanceInsights;onAssistant:()=>void};
export default function NovyraPersonalHome(p:Props){
 const en=p.language==="en",ar=p.language==="ar",ckb=p.language==="ckb",trLang=p.language==="tr",deLang=p.language==="de";const ForwardArrow=p.direction==="ltr"?ChevronRight:ChevronLeft;
 const localized:Record<string,{tr:string;de:string}>={"امروز":{tr:"Bugün",de:"Heute"},"دیروز":{tr:"Dün",de:"Gestern"},"روزهای قبل":{tr:"Önceki günler",de:"Frühere Tage"},"خالص جریان نقدی ثبت‌شده":{tr:"Kaydedilen net nakit akışı",de:"Netto aus erfassten Transaktionen"},"بودجه ماهانه":{tr:"Aylık bütçe",de:"Monatsbudget"},"هدف پس‌انداز":{tr:"Tasarruf hedefi",de:"Sparziel"},"ثبت هزینه":{tr:"Gider ekle",de:"Ausgabe hinzufügen"},"ثبت درآمد":{tr:"Gelir ekle",de:"Einnahme hinzufügen"},"بینش هوشمند":{tr:"Akıllı içgörü",de:"Finanzeinblick"},"هزینه‌ها نسبت به ماه قبل ":{tr:"Giderler geçen aya göre ",de:"Ausgaben im Vergleich zum Vormonat "},"بیشتر شده‌اند؛ جزئیات در گزارش‌ها.":{tr:"arttı; ayrıntılar Raporlar'da.",de:"gestiegen; Details in Berichte."},"کمتر شده‌اند؛ جزئیات در گزارش‌ها.":{tr:"azaldı; ayrıntılar Raporlar'da.",de:"gesunken; Details in Berichte."},"داده کافی برای مقایسه ماه قبل وجود ندارد.":{tr:"Geçen ayla karşılaştırmak için yeterli veri yok.",de:"Nicht genügend Daten für einen Monatsvergleich."},"اولین هزینه‌ات را ثبت کن تا بینش مالی بگیری.":{tr:"İlk giderini ekleyerek içgörü al.",de:"Erfassen Sie Ihre erste Ausgabe für Einblicke."},"حساب‌ها":{tr:"Hesaplar",de:"Konten"},"جمع کل":{tr:"Toplam",de:"Gesamt"},"مشاهده تراکنش‌ها":{tr:"İşlemleri görüntüle",de:"Transaktionen ansehen"},"آخرین تراکنش‌ها":{tr:"Son işlemler",de:"Letzte Transaktionen"},"مشاهده همه":{tr:"Tümünü gör",de:"Alle anzeigen"},"هنوز تراکنشی ثبت نشده است.":{tr:"Henüz işlem yok.",de:"Noch keine Transaktionen."},"دسته‌بندی‌ها":{tr:"Kategoriler",de:"Kategorien"},"جزئیات":{tr:"Detaylar",de:"Details"},"خالص تراکنش‌های ثبت‌شده":{tr:"Kaydedilen işlemlerin neti",de:"Netto aus erfassten Transaktionen"},"بر پایه تراکنش‌های ثبت‌شده؛ تعهدات ثبت‌نشده محاسبه نشده‌اند.":{tr:"Kaydedilen işlemlere göre; kaydedilmemiş yükümlülükler dahil değildir.",de:"Auf Basis erfasster Transaktionen; nicht erfasste Verpflichtungen sind ausgeschlossen."},"مانده بودجه":{tr:"Kalan bütçe",de:"Verbleibendes Budget"},"مانده تا هدف":{tr:"Hedefe kalan",de:"Bis zum Sparziel"}};
 const tr=(fa:string,e:string,a:string,k:string)=>en?e:ar?a:ckb?k:trLang?(localized[fa]?.tr||e):deLang?(localized[fa]?.de||e):fa;
 const [hero,setHero]=useState(0);const touchX=useRef<number|null>(null);const recent=useMemo(()=>[...p.items].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5),[p.items]);
 const days=useMemo(()=>{const out:Record<string,Tx[]>={};const today=localDateKey(),yesterday=localDateOffset(-1);recent.forEach(x=>{let key="";try{key=localDateKey(new Date(x.date+"T12:00:00"))}catch{}const k=key===today?tr("امروز","Today","اليوم","ئەمڕۆ"):key===yesterday?tr("دیروز","Yesterday","أمس","دوێنێ"):tr("روزهای قبل","Earlier","سابقاً","پێشتر");(out[k]||(out[k]=[])).push(x)});return out},[recent,p.language]);
 const icons:Record<string,any>={خوراک:Utensils,"حمل‌ونقل":CarFront,خرید:ShoppingBag,خانه:House,سایر:ReceiptText,عمومی:ReceiptText};const categoryRows:{key:string;label:string}[]=PERSONAL_CATEGORIES.filter(c=>c.kind==="expense"||c.kind==="both").map(c=>({key:c.key,label:c.label}));for(const label of new Set(p.items.filter(x=>x.kind==="expense").map(x=>x.category).filter(Boolean))){if(!categoryRows.some(c=>c.label===label))categoryRows.push({key:personalCategoryKey(label),label})}const cats=categoryRows.map(c=>({n:tr(c.label,c.key==="food"?"Food":c.key==="transport"?"Transport":c.key==="shopping"?"Shopping":c.key==="home"?"Home":c.key==="general"?"General":c.key==="health"?"Health":c.key==="education"?"Education":c.key==="bills"?"Bills":c.key==="other"?"Other":c.label,c.key==="food"?"الطعام":c.key==="transport"?"النقل":c.key==="shopping"?"التسوق":c.key==="home"?"المنزل":c.label,c.key==="food"?"خواردن":c.key==="transport"?"هاتووچۆ":c.key==="shopping"?"کڕین":c.key==="home"?"ماڵ":c.label),k:c.key,label:c.label,I:icons[c.label]||ReceiptText,total:p.items.filter(x=>x.kind==="expense"&&x.category===c.label).reduce((n,x)=>n+x.amount,0)})).sort((a,b)=>b.total-a.total);
 const slides=[0,...(p.budget>0?[1]:[]),...(p.savingsTarget>0?[2]:[])],show=(n:number,showSign=false)=>p.hidden?"••••":p.amount(n,showSign),showMarkup=(n:number,showSign=false)=><span className="nv-p-money" dir="ltr">{show(n,showSign)}</span>,accountTotal=sumAccountBalances(p.accounts);
 const insightData=p.personalInsights;
 const insightSummary=insightData?(()=>{
  const parts:string[]=[];
  const change=insightData.comparison.changePercent;
  if(change!==null)parts.push((en?"Spending is ":"هزینه‌های این بازه ")+p.percent(Math.abs(change))+(change>0?(en?" higher than the comparable period.":" بیشتر از بازه مشابه است."):change<0?(en?" lower than the comparable period.":" کمتر از بازه مشابه است."):(en?" unchanged.":" تغییری نداشته است.")));
  const top=insightData.categoryBreakdown[0];
  if(top)parts.push((en?"Top category: ":"بیشترین دسته: ")+regionalSystemLabel(top.category,p.language)+" "+p.percent(top.sharePercent));
  if(insightData.recurringExpenseCandidates.length)parts.push((en?"Possible recurring charges: ":"پرداخت تکرارشونده احتمالی: ")+insightData.recurringExpenseCandidates.length);
  if(insightData.unusualExpenses.length)parts.push((en?"Unusual transactions to review: ":"تراکنش‌های غیرعادی برای بررسی: ")+insightData.unusualExpenses.length);
  if(insightData.possibleDuplicates.length)parts.push((en?"Possible duplicates to review: ":"تراکنش‌های تکراری احتمالی: ")+insightData.possibleDuplicates.length);
  if((insightData.accounts.liabilities.creditCardDebt??0)>0)parts.push((en?"Recorded card debt: ":"بدهی ثبت‌شده کارت اعتباری: ")+show(insightData.accounts.liabilities.creditCardDebt??0));
  if(insightData.cashFlowProjection.projectedPeriodExpense!==null)parts.push((en?"Estimated month-end spending: ":"برآورد هزینه تا پایان ماه: ")+show(insightData.cashFlowProjection.projectedPeriodExpense));
  return parts.length?parts.join(" · "):(en?"Add a few transactions to unlock useful insights.":"با ثبت چند تراکنش، تحلیل دقیق‌تری فعال می‌شود.");
 })():null;
 return <div className="nv-p-home">
 <section className="nv-p-hero" onTouchStart={e=>{touchX.current=e.touches[0]?.clientX??null}} onTouchEnd={e=>{const end=e.changedTouches[0]?.clientX??null;if(touchX.current!==null&&end!==null&&Math.abs(end-touchX.current)>36){const at=slides.indexOf(hero);setHero(slides[(at+(end<touchX.current?1:slides.length-1))%slides.length])}touchX.current=null}}><div className="nv-p-hero-top"><span>{hero===0?tr("خالص جریان نقدی ثبت‌شده","Net recorded cash flow","صافي التدفق النقدي المسجل","خاڵی پارەی تۆمارکراو"):hero===1?tr("بودجه ماهانه","Monthly budget","الميزانية الشهرية","بودجەی مانگانە"):tr("هدف پس‌انداز","Savings goal","هدف الادخار","ئامانجی پاشەکەوت")}</span><button className="nv-p-eye" onClick={p.onToggleHidden} aria-label={p.hidden?(en?"Show amounts":"نمایش مبلغ‌ها"):(en?"Hide amounts":"پنهان‌کردن مبلغ‌ها")} aria-pressed={!p.hidden}>{p.hidden?<EyeOff/>:<Eye/>}</button></div>
 {hero===0?<><strong className={"nv-p-hero-amount"+(p.income-p.expense<0?" negative":"")}>{showMarkup(p.income-p.expense,true)}</strong><div className="nv-p-flow"><div><span>{tr("درآمد","Income","الدخل","داهات")}</span><b>{showMarkup(p.income)}</b></div><div><span>{tr("هزینه","Expenses","المصروفات","خەرجی")}</span><b>{showMarkup(p.expense)}</b></div><div className="nv-p-flow-track"><i className={p.income<p.expense?"negative":""} style={{width:(p.income<p.expense?100:(p.income+p.expense?Math.round(p.income/(p.income+p.expense)*100):0))+"%"}}/></div></div>{p.income<p.expense&&<div className="nv-p-deficit-note" role="status"><span>{tr("این ماه هزینه‌ها از درآمد بیشتر شده‌اند. می‌توانی هزینه‌های غیرضروری را مرور کنی.","This month, expenses are above income. Review non-essential spending to rebalance.","مصروفات هذا الشهر أعلى من الدخل. راجع النفقات غير الضرورية لإعادة التوازن.","ئەم مانگە خەرجی لە داهات زیاترە؛ خەرجییە ناپێویستەکان پێداچوونەوەیان بکە.")}</span><button type="button" onClick={p.onReports}>{tr("بررسی هزینه‌ها","Review spending","مراجعة المصروفات","پێداچوونەوەی خەرجی")}</button></div>}<small>{tr("بر پایه تراکنش‌های ثبت‌شده؛ تعهدات ثبت‌نشده محاسبه نشده‌اند.","Based on recorded transactions; unrecorded commitments are excluded.","الالتزامات غير المسجلة غير محسوبة.","پابەندی تۆمارنەکراو لەبەرچاو نەگیراوە.")}</small></>:hero===1?<><strong className="nv-p-hero-amount">{showMarkup(Math.max(0,p.budget-p.expense))}</strong><span>{tr("مانده بودجه","Budget remaining","المتبقي من الميزانية","ماوەی بودجە")}</span><div className="nv-p-progress"><i style={{width:Math.min(100,p.budget?p.expense/p.budget*100:0)+"%"}}/></div></>:<><strong className="nv-p-hero-amount">{showMarkup(Math.max(0,p.savingsTarget-p.savedForGoal))}</strong><span>{tr("مانده تا هدف","Left to goal","المتبقي للهدف","ماوە بۆ ئامانج")}</span><div className="nv-p-progress"><i style={{width:Math.min(100,Math.round(p.savedForGoal/p.savingsTarget*100))+"%"}}/></div></>}
 {slides.length>1&&<div className="nv-p-dots">{slides.map(i=><button key={i} className={hero===i?"active":""} aria-label={"Card "+(i+1)} onClick={()=>setHero(i)}/>)}</div>}</section>
 <div className="nv-p-quick"><button onClick={()=>p.onAdd("expense")}><ArrowUpRight/>{tr("ثبت هزینه","Add expense","إضافة مصروف","تۆمارکردنی خەرجی")}</button><button onClick={()=>p.onAdd("income")}><ArrowDownLeft/>{tr("ثبت درآمد","Add income","إضافة دخل","تۆمارکردنی داهات")}</button></div>
 {p.pulseDelta&&!p.pulseDelta.baseline&&(p.pulseDelta.newTransactions.length+p.pulseDelta.updatedTransactions.length+p.pulseDelta.removedTransactionIds.length)>0&&<section className="nv-p-pulse" aria-live="polite"><div className="nv-p-pulse-head"><Sparkles size={17}/><b>{tr("تغییرات تازه در امور مالی","New financial changes","تغييرات مالية جديدة","گۆڕانکارییە داراییە نوێکان")}</b></div><p>{tr("از آخرین بررسی،","Since the last review,","منذ آخر مراجعة،","لە دوای دوا پێداچوونەوە،")} {p.pulseDelta.newTransactions.length} {tr("تراکنش جدید،","new transactions,","معاملات جديدة،","مامەڵەی نوێ،")} {p.pulseDelta.updatedTransactions.length} {tr("ویرایش و","updates and","تعديلات و","دەستکاری و")} {p.pulseDelta.removedTransactionIds.length} {tr("حذف شناسایی شد.","deletions were detected.","عمليات حذف تم اكتشافها.","سڕینەوە دۆزرایەوە.")}</p>{[...p.pulseDelta.newTransactions,...p.pulseDelta.updatedTransactions].slice(0,3).map(item=><div className="nv-p-pulse-row" key={item.id}><span>{item.category||item.title} · {item.date}</span><b>{showMarkup(item.amount)}</b></div>)}</section>}
 {p.engineInsights&&<section className="nv-p-engine-pulse"><div className="nv-p-engine-head"><div><h2>{tr("مرکز نبض مالی من","My financial pulse","نبض مالي","پەلسی دارایی من")}</h2><small>{tr("بر پایه حساب‌ها و تراکنش‌های ثبت‌شده","Based on recorded accounts and transactions","بناءً على الحسابات والمعاملات المسجلة","لەسەر بنەمای هەژمار و مامەڵە تۆمارکراوەکان")}</small></div><Sparkles size={18}/></div><div className="nv-p-engine-grid"><div><small>{tr("هزینه امروز","Today's spending","مصروفات اليوم","خەرجی ئەمڕۆ")}</small><b>{showMarkup(p.engineInsights.today.expense)}</b><small>{p.engineInsights.today.versusAverage===null?tr("برای مقایسه، داده روزهای قبل کافی نیست.","Not enough previous-day data for comparison.","لا توجد بيانات كافية للمقارنة.","داتای ڕۆژانی پێشوو بۆ بەراورد بەس نییە."):tr("تفاوت با میانگین روزهای دارای تراکنش:","Change vs. average active day:","الفرق عن متوسط الأيام النشطة:","جیاوازی بەرامبەر ناوەندی ڕۆژانی چالاک:")+" "+showMarkup(p.engineInsights.today.versusAverage,true)}</small></div><div><small>{tr("درآمد این دوره","Period income","دخل الفترة","داهاتی ئەم ماوەیە")}</small><b>{showMarkup(p.engineInsights.period.income)}</b></div><div><small>{tr("هزینه این دوره","Period expenses","مصروفات الفترة","خەرجی ئەم ماوەیە")}</small><b>{showMarkup(p.engineInsights.period.expenses)}</b></div>{p.engineInsights.period.topCategory&&<div><small>{tr("پرمصرف‌ترین دسته","Top spending category","أعلى فئة إنفاقاً","پڕخەرجترین پۆل")}</small><b>{p.engineInsights.period.topCategory[0]}</b><small>{showMarkup(p.engineInsights.period.topCategory[1])}</small></div>}</div>{p.engineInsights.upcomingCommitments.length>0&&<div className="nv-p-engine-list"><b>{tr("پرداخت‌های نزدیک","Upcoming payments","المدفوعات القادمة","پارەدانە نزیکەکان")}</b>{p.engineInsights.upcomingCommitments.slice(0,3).map(item=><div key={item.id}><span>{item.title} · {p.dateLabel(item.dueDate)}</span><strong>{showMarkup(item.amount)}</strong></div>)}</div>}{((p.premium&&(p.engineInsights.unusualExpenses.length>0||p.engineInsights.suspiciousWithdrawals.length>0))||p.engineInsights.duplicateTransactions.length>0||p.engineInsights.lowBalanceAlerts.length>0)&&<div className="nv-p-engine-warning" role="status"><b>{tr("نیازمند بررسی","Needs review","يتطلب المراجعة","پێویستی بە پێداچوونەوەیە")}</b>{p.premium&&p.engineInsights.suspiciousWithdrawals.length>0&&<span>{p.engineInsights.suspiciousWithdrawals.length} {tr("برداشت مشکوک احتمالی","possible unusual withdrawals","عمليات سحب غير معتادة محتملة","کشانی نائاساییی ئەگەری")}</span>}{p.premium&&p.engineInsights.unusualExpenses.length>0&&<span>{p.engineInsights.unusualExpenses.length} {tr("هزینه غیرعادی احتمالی","possible unusual expenses","مصروفات غير معتادة محتملة","خەرجی نائاساییی ئەگەری")}</span>}{p.engineInsights.duplicateTransactions.length>0&&<span>{p.engineInsights.duplicateTransactions.length} {tr("تراکنش تکراری احتمالی","possible duplicate transactions","معاملات مكررة محتملة","مامەڵەی دووبارەی ئەگەری")}</span>}{p.engineInsights.lowBalanceAlerts.length>0&&<span>{p.engineInsights.lowBalanceAlerts.length} {tr("حساب زیر حد هشدار","accounts below alert threshold","حسابات دون حد التنبيه","هەژمار لەژێر سنووری ئاگادارکردنەوە")}</span>}</div>}{p.premium&&p.engineInsights.suspiciousWithdrawals.slice(0,2).map(item=><div className="nv-p-engine-flag" key={"withdrawal-"+item.transactionId}><span>{tr("برداشت نیازمند بررسی","Withdrawal to review","سحب يحتاج إلى مراجعة","کشانەی پێویستی بە پێداچوونەوە")} · {p.dateLabel(item.date)}</span><b>{showMarkup(item.amount)}</b></div>)}{p.premium&&p.engineInsights.unusualExpenses.slice(0,2).map(item=><div className="nv-p-engine-flag" key={item.transactionId}><span>{tr("هزینه غیرعادی احتمالی","Possible unusual expense","مصروف غير معتاد محتمل","خەرجی نائاساییی ئەگەری")} · {item.category} · {p.dateLabel(item.date)}</span><b>{showMarkup(item.amount)}</b></div>)}{p.engineInsights.duplicateTransactions.slice(0,2).map(item=><div className="nv-p-engine-flag" key={item.transactionId}><span>{tr("تراکنش تکراری احتمالی","Possible duplicate transaction","معاملة مكررة محتملة","مامەڵەی دووبارەی ئەگەری")} · {p.dateLabel(item.date)}</span><b>{showMarkup(item.amount)}</b></div>)}{p.premium?<div className="nv-p-engine-list"><b>{tr("پیش‌بینی پایان دوره","Period-end forecast","توقع نهاية الفترة","پێشبینی کۆتایی ماوە")}</b>{p.engineInsights.forecast.projectedEndingBalances.map(item=><div key={item.accountId}><span>{item.name}</span><strong>{item.projectedEndingBalance===null?tr("داده کافی نیست","Not enough data","بيانات غير كافية","داتا بەس نییە"):showMarkup(item.projectedEndingBalance)}</strong></div>)}</div>:<button type="button" className="nv-p-engine-upgrade" onClick={p.onUpgrade}>{tr("فعال‌سازی پیش‌بینی و تحلیل عمیق با Premium","Unlock forecasts and deep analysis with Premium","فعّل التوقعات والتحليل المتقدم مع Premium","پێشبینی و شیکاری قووڵ بە Premium چالاک بکە")}</button>}</section>}
 <div className="nv-p-insight-wrap"><button className="nv-p-insight" onClick={p.onReports}><Sparkles/><span><b>{tr("بینش هوشمند","Smart insight","رؤية ذكية","تێبینی زیرەک")}</b><small>{insightSummary|| (p.items.some(x=>x.kind==="expense")?tr("برای تحلیل مقایسه‌ای دقیق‌تر، تراکنش‌های دوره قبل را هم ثبت کن.","Record the previous period to unlock a more accurate comparison.","سجّل الفترة السابقة لمقارنة أدق.","بۆ بەراوردی وردتر، مامەڵەکانی ماوەی پێشوو تۆمار بکە."):tr("اولین هزینه‌ات را ثبت کن تا بینش مالی بگیری.","Add your first expense to get insights.","أضف أول مصروف للحصول على رؤى.","یەکەم خەرجی تۆمار بکە بۆ تێبینی."))}</small></span><ForwardArrow/></button><button type="button" className="nv-p-insight-action" onClick={p.onAssistant}><Sparkles size={16} aria-hidden="true"/>{tr("تحلیل عمیق با دستیار هما","Ask Homa AI for a deeper analysis","اطلب تحليلاً أعمق من هما","شیکاری قووڵتر لە هما داوا بکە")}</button></div>
 {p.accounts.length>0&&<section className="nv-p-section nv-p-accounts-section"><div className="nv-p-section-head"><h2>{tr("حساب‌ها","Accounts","الحسابات","هەژمارەکان")}</h2><span><small>{tr("مجموع خالص حساب‌ها","Net tracked total","صافي أرصدة الحسابات المسجلة","کۆی خالصی هەژمارە تۆمارکراوەکان")}</small><b>{showMarkup(accountTotal)}</b></span></div><div className="nv-p-account-frame"><div className="nv-p-account-cards">{p.accounts.map(a=><button type="button" className="nv-p-account-card" key={a.name} onClick={()=>p.onAccountTransactions(a.name)}><b>{regionalSystemLabel(a.name,p.language)}</b><strong>{showMarkup(a.balance)}</strong><small>{tr("مشاهده تراکنش‌ها","View transactions","عرض المعاملات","بینینی مامەڵەکان")}</small></button>)}</div></div></section>}
 <section className="nv-p-section"><div className="nv-p-section-head"><h2>{tr("آخرین تراکنش‌ها","Latest transactions","أحدث المعاملات","دوایین مامەڵەکان")}</h2><button onClick={()=>p.onTransactions()}>{tr("مشاهده همه","See all","عرض الكل","بینینی هەموو")} <ForwardArrow size={15}/></button></div>
 {recent.length===0?<div className="nv-p-empty"><span className="nv-p-empty-copy"><ReceiptText/><span>{tr("هنوز تراکنشی ثبت نشده است.","No transactions yet.","لا توجد معاملات بعد.","هێشتا مامەڵەیەک نییە.")}</span></span><button type="button" onClick={()=>p.onAdd("expense")}>{tr("اولین هزینه را ثبت کنید","Add your first expense","أضف أول مصروف","یەکەم خەرجی تۆمار بکە")}</button></div>:Object.entries(days).map(([day,rows])=><div className="nv-p-day" key={day}><h3>{day}</h3>{rows.map(x=>{const Icon=/خوراک|غذا|food|dining/i.test(x.category)?Utensils:/حمل|رفت|transport|travel/i.test(x.category)?CarFront:/خرید|shopping/i.test(x.category)?ShoppingBag:/خانه|housing|home/i.test(x.category)?House:ReceiptText;return <button className="nv-p-tx" key={x.id} onClick={()=>p.onTransactions(x.title)}><span className={"nv-p-tx-icon "+x.kind}>{x.kind==="transfer"?<ArrowDownLeft size={18}/>:<Icon size={18}/>}</span><span className="nv-p-tx-name"><b>{x.kind==="transfer"?regionalTransferText(regionalSystemLabel(x.fromAccount||"—",p.language),regionalSystemLabel(x.toAccount||"—",p.language),p.language):x.title}</b><small>{x.kind==="transfer"?[regionalTransferText(regionalSystemLabel(x.fromAccount||"—",p.language),regionalSystemLabel(x.toAccount||"—",p.language),p.language),x.note||"",p.dateLabel(x.date)].filter(Boolean).join(" · "):[x.title.trim()===x.category.trim()?"":regionalSystemLabel(x.category,p.language),x.note||"",p.dateLabel(x.date)].filter(Boolean).join(" · ")}</small></span><strong className={x.kind==="income"?"positive":x.kind==="transfer"?"":"negative"}><bdi dir="ltr">{showMarkup(x.kind==="income"?Math.abs(x.amount):x.kind==="expense"?-Math.abs(x.amount):x.amount)}</bdi></strong></button>})}</div>)}</section>
 <section className="nv-p-section"><div className="nv-p-section-head"><h2>{tr("دسته‌بندی‌ها","Categories","الفئات","هاوپۆلەکان")}</h2><button onClick={()=>p.onTransactions(undefined,"__group_by_category__")}>{tr("جزئیات","Details","التفاصيل","وردەکاری")} <ForwardArrow size={15}/></button></div><div className="nv-p-category-frame"><div className="nv-p-category-strip">{cats.map(c=>{const total=c.total;return <button key={c.n} data-category-key={c.k} onClick={()=>p.onTransactions(undefined,c.k)}><span><c.I/></span><b>{regionalSystemLabel(c.n,p.language)}</b><small>{showMarkup(total)}</small></button>})}</div></div></section>
 <style jsx global>{`
.nv-finance.nv-personal-v1.nv-home-active{min-height:100svh!important;background:linear-gradient(180deg,#c6e6fa 0%,#c6e6fa 100%)!important}
.nv-finance.nv-personal-v1.nv-home-active .nf-shell,.nv-finance.nv-personal-v1.nv-home-active .nf-main{background:transparent!important}
.nv-finance.nv-personal-v1 .nf-main{padding-bottom:calc(74px + env(safe-area-inset-bottom))!important}
.nv-finance.nv-personal-v1 .nf-topbar .nv-personal-bell{display:grid!important;place-items:center!important;width:48px!important;height:48px!important;min-width:48px!important;min-height:48px!important;border:1px solid #ffffffb8!important;border-radius:13px!important;background:#ffffffa8!important;color:#2878d0!important}
.nv-finance.nv-personal-v1 .nv-p-home{display:flex!important;flex-direction:column!important;padding-bottom:12px!important}
.nv-finance.nv-personal-v1 .nv-p-home{gap:16px!important}
.nv-finance.nv-personal-v1 .nv-p-section{gap:0!important}
.nv-finance.nv-personal-v1 .nv-p-hero{padding:14px 16px 12px!important;border-radius:22px!important}
.nv-finance.nv-personal-v1 .nv-p-account-link{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;grid-template-rows:auto auto!important;align-items:center!important;gap:3px 8px!important;width:100%!important;max-width:100%!important;min-height:58px!important;box-sizing:border-box!important;white-space:normal!important;padding-block:7px!important}
.nv-finance.nv-personal-v1 .nv-p-account-link>span{grid-column:1!important;grid-row:1!important;min-width:0!important;white-space:normal!important;line-height:1.45!important;overflow-wrap:anywhere!important}
.nv-finance.nv-personal-v1 .nv-p-account-link>strong{grid-column:1!important;grid-row:2!important;min-width:0!important;max-width:100%!important;white-space:nowrap!important;direction:ltr!important;unicode-bidi:isolate!important;font-variant-numeric:tabular-nums!important}
.nv-finance.nv-personal-v1 .nv-p-account-link>svg{grid-column:2!important;grid-row:1/3!important;justify-self:end!important}
.nv-finance.nv-personal-v1 .nv-p-accounts-section .nv-p-section-head>span{display:flex!important;align-items:flex-end!important;flex-direction:column!important;gap:2px!important;color:#557b96!important}.nv-finance.nv-personal-v1 .nv-p-accounts-section .nv-p-section-head>span small{font-size:9px!important;color:#7896aa!important}.nv-finance.nv-personal-v1 .nv-p-accounts-section .nv-p-section-head>span b{font-size:13px!important;font-weight:800!important;color:#365c79!important;direction:ltr!important;unicode-bidi:isolate!important}
.nv-finance.nv-personal-v1 .nv-p-account-cards{display:flex!important;gap:10px!important;overflow-x:auto!important;overflow-y:hidden!important;padding:2px 16px 5px!important;margin-inline:-16px!important;scroll-padding-inline:16px!important;box-sizing:border-box!important;scroll-snap-type:x mandatory!important;scrollbar-width:none!important;overscroll-behavior-x:contain!important}.nv-finance.nv-personal-v1 .nv-p-account-cards::-webkit-scrollbar{display:none!important}.nv-finance.nv-personal-v1 .nv-p-account-card{box-sizing:border-box!important;flex:0 0 min(72%,220px)!important;min-width:150px!important;min-height:104px!important;display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:space-between!important;gap:8px!important;padding:13px!important;border:1px solid rgba(255,255,255,.86)!important;border-radius:17px!important;background:rgba(255,255,255,.72)!important;color:#365a76!important;text-align:start!important;scroll-snap-align:start!important}.nv-finance.nv-personal-v1 .nv-p-account-card>b{font-size:12px!important;font-weight:700!important;max-width:100%!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}.nv-finance.nv-personal-v1 .nv-p-account-card>strong{font-size:16px!important;line-height:1.3!important;font-weight:800!important;direction:ltr!important;unicode-bidi:isolate!important;white-space:nowrap!important}.nv-finance.nv-personal-v1 .nv-p-account-card>small{font-size:9px!important;color:#7895aa!important}
.nv-finance.nv-personal-v1 .nv-p-deficit-note{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;margin-top:10px!important;padding:9px 11px!important;border:1px solid rgba(255,221,166,.42)!important;border-radius:12px!important;background:rgba(92,49,16,.16)!important;color:#fff!important;font-size:11px!important;line-height:1.55!important}.nv-finance.nv-personal-v1 .nv-p-deficit-note>span{min-width:0!important}.nv-finance.nv-personal-v1 .nv-p-deficit-note>button{flex:0 0 auto!important;min-height:36px!important;padding:0 10px!important;border:1px solid rgba(255,255,255,.38)!important;border-radius:9px!important;background:rgba(255,255,255,.16)!important;color:#fff!important;font:inherit!important;font-weight:700!important;white-space:nowrap!important}
.nv-finance.nv-personal-v1 .nv-p-hero-amount.negative{color:#ffe1e4!important}
.nv-finance.nv-personal-v1 .nv-p-flow-track>i.negative{background:#ef4444!important;width:100%!important}
.nv-finance.nv-personal-v1 .nv-p-hero>small{display:block!important;margin-top:7px!important;font-size:10px!important;line-height:1.45!important;opacity:.78!important}
.nv-finance.nv-personal-v1 .nv-p-hero-amount{font-size:clamp(25px,7vw,32px)!important;line-height:1.15!important}
.nv-finance.nv-personal-v1 .nv-p-quick{gap:10px!important}
.nv-finance.nv-personal-v1 .nv-p-quick button{height:52px!important;min-height:52px!important;padding-block:0!important}
.nv-finance.nv-personal-v1 .nv-p-insight{min-height:64px!important;padding:10px 13px!important;gap:10px!important}
.nv-finance.nv-personal-v1 .nv-p-insight>span{gap:3px!important}
.nv-finance.nv-personal-v1 .nv-p-insight small{font-size:10px!important;line-height:1.4!important;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
.nv-finance.nv-personal-v1 .nv-p-empty{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;min-height:42px!important;padding:7px 10px!important;border-radius:13px!important}
.nv-finance.nv-personal-v1 .nv-p-empty-copy{display:flex!important;align-items:center!important;gap:7px!important;min-width:0!important;font-size:11px!important;white-space:nowrap!important}
.nv-finance.nv-personal-v1 .nv-p-empty-copy>svg{width:16px!important;height:16px!important;flex:0 0 auto!important}
.nv-finance.nv-personal-v1 .nv-p-empty-copy>span{overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
.nv-finance.nv-personal-v1 .nv-p-empty>button{flex:0 0 auto!important;min-height:29px!important;padding:0 10px!important;border-radius:9px!important;font-size:10px!important}
.nv-finance.nv-personal-v1 .nv-p-category-strip{gap:8px!important}
.nv-finance.nv-personal-v1 .nv-p-dock{inset-inline:14px!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px!important;height:66px!important;min-height:66px!important;padding:5px 8px!important;border-radius:22px!important;background:rgba(255,255,255,.86)!important;border:1px solid rgba(255,255,255,.92)!important;box-shadow:0 8px 26px rgba(40,90,140,.12)!important;backdrop-filter:blur(22px) saturate(145%)!important;-webkit-backdrop-filter:blur(22px) saturate(145%)!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:4px!important;width:100%!important;height:54px!important;min-height:54px!important;padding:2px 0!important;border:0!important;border-radius:14px!important;background:transparent!important;color:#8196aa!important;font-size:11px!important;box-shadow:none!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button.active{color:#2f80ed!important}
.nv-finance.nv-personal-v1 .nv-p-dock{grid-template-columns:repeat(5,minmax(0,1fr))!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button{font-size:0!important;gap:0!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button>span{display:none!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button.nv-p-dock-center{width:58px!important;height:58px!important;min-height:58px!important;justify-self:center!important;align-self:center!important;margin-top:-16px!important;border-radius:50%!important;background:linear-gradient(135deg,#4f7dff,#9b5cff,#ff5db1,#ffb84d,#4dd9c8)!important;color:white!important;box-shadow:0 7px 22px rgba(94,91,255,.35),inset 0 1px 2px #ffffffa8!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button.nv-p-dock-center svg{width:27px!important;height:27px!important;stroke-width:2.2!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button:not(.nv-p-dock-center){height:54px!important;min-height:54px!important}
.nv-finance.nv-personal-v1 .nv-p-dock>button:not(.nv-p-dock-center) svg{width:22px!important;height:22px!important}
.nv-finance.nv-personal-v1 .nv-p-category-strip{display:flex!important;overflow-x:auto!important;overflow-y:hidden!important;overscroll-behavior-x:contain!important;scrollbar-width:none!important;scroll-snap-type:x mandatory!important;scroll-padding-inline:16px!important;margin-inline:-16px!important;padding:0 16px 2px!important;box-sizing:border-box!important;mask-image:linear-gradient(to left, #000 0%, #000 90%, transparent 100%)!important;-webkit-mask-image:linear-gradient(to left, #000 0%, #000 90%, transparent 100%)!important}.nv-finance.nv-personal-v1 .nv-p-category-strip>button{scroll-snap-align:start!important}
.nv-finance.nv-personal-v1 .nv-p-category-strip::-webkit-scrollbar{display:none!important}
.nv-finance.nv-personal-v1 .nv-p-hero{background:linear-gradient(135deg,#55a8ec 0%,#55a8ec 100%)!important;color:#fff!important}
.nv-finance.nv-personal-v1 .nv-p-hero span,.nv-finance.nv-personal-v1 .nv-p-hero small,.nv-finance.nv-personal-v1 .nv-p-hero b{color:#fff!important;text-shadow:0 1px 3px rgba(0,24,66,.28)!important}
.nv-finance.nv-personal-v1 .nv-p-hero-amount{font-size:clamp(28px,8vw,34px)!important;letter-spacing:0!important;letter-spacing:.01em!important;text-shadow:0 1px 3px rgba(0,24,66,.25)!important}
.nv-finance.nv-personal-v1 .nv-p-eye{width:30px!important;height:30px!important;min-width:30px!important;padding:4px!important;border-radius:50%!important;background:rgba(255,255,255,.14)!important;border:1px solid rgba(255,255,255,.25)!important}
.nv-finance.nv-personal-v1 .nv-p-eye svg{width:16px!important;height:16px!important}
.nv-finance.nv-personal-v1 .nv-p-insight>svg:last-child{color:#3b82f6!important}
.nv-finance.nv-personal-v1 .nv-p-empty{justify-content:flex-start!important}
.nv-finance.nv-personal-v1 .nv-p-empty-copy>span{direction:inherit!important;text-align:start!important}

.nv-finance.nv-personal-v1 .nv-p-dock>button svg{width:20px!important;height:20px!important;stroke-width:1.8!important}

/* Precise final home layout overrides. */
.nv-finance.nv-personal-v1.nv-home-active{min-height:100svh!important;background:linear-gradient(180deg,#c6e6fa 0%,#c6e6fa 100%)!important}
.nv-finance.nv-personal-v1 .nv-p-section-head{margin:0 0 12px!important;padding:0!important;min-height:0!important}
.nv-finance.nv-personal-v1 .nv-p-section{margin:0!important;padding:0!important;min-height:0!important}
.nv-finance.nv-personal-v1 .nv-p-eye{width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;flex:0 0 36px!important;padding:0!important;border-radius:50%!important;aspect-ratio:1/1!important}
.nv-finance.nv-personal-v1 .nv-p-hero{background:linear-gradient(135deg,#55a8ec 0%,#55a8ec 100%)!important}
.nv-finance.nv-personal-v1 .nv-p-hero>small,.nv-finance.nv-personal-v1 .nv-p-hero-top>span,.nv-finance.nv-personal-v1 .nv-p-flow span,.nv-finance.nv-personal-v1 .nv-p-flow b,.nv-finance.nv-personal-v1 .nv-p-hero>span,.nv-finance.nv-personal-v1 .nv-p-account-link{color:#fff!important;font-weight:600!important;text-shadow:0 1px 2px rgba(0,40,80,.18)!important}
.nv-finance.nv-personal-v1 .nv-p-category-strip>button{height:80px!important;min-height:80px!important;max-height:80px!important;flex:0 0 82px!important;min-width:82px!important}
.nv-finance.nv-personal-v1 .nv-p-category-strip>button b,.nv-finance.nv-personal-v1 .nv-p-category-strip>button small{font-weight:600!important}

@media (min-width:768px){
  body:has(.nv-finance.nv-personal-v1.nv-home-active){
    background:linear-gradient(135deg,#c6e6fa 0%,#d9effc 48%,#b9def6 100%)!important;
  }
  .nv-finance.nv-personal-v1.nv-home-active{
    width:min(100%,480px)!important;
    max-width:480px!important;
    min-height:100vh!important;
    margin-inline:auto!important;
    background:linear-gradient(180deg,#c6e6fa 0%,#c6e6fa 100%)!important;
    box-shadow:0 0 36px rgba(42,112,170,.08)!important;
  }
  .nv-finance.nv-personal-v1.nv-home-active .nf-main{
    width:100%!important;
    max-width:480px!important;
    margin-inline:auto!important;
  }
  .nv-finance.nv-personal-v1.nv-home-active .nv-p-dock{
    position:fixed!important;
    inset-inline-start:50%!important;
    inset-inline-end:auto!important;
    width:min(480px,calc(100vw - 28px))!important;
    max-width:480px!important;
    transform:translateX(-50%)!important;
    background:rgba(255,255,255,.78)!important;
    border:1px solid rgba(255,255,255,.9)!important;
    box-shadow:0 8px 26px rgba(40,90,140,.14)!important;
    backdrop-filter:blur(22px) saturate(145%)!important;
    -webkit-backdrop-filter:blur(22px) saturate(145%)!important;
  }
  .nv-finance.nv-personal-v1.nv-home-active .nv-p-eye{
    flex:0 0 36px!important;
  }

}
/* Both horizontal finance strips share the same inset, snap points and trailing runway. */
.nv-finance.nv-personal-v1 .nv-p-account-cards,
.nv-finance.nv-personal-v1 .nv-p-category-strip{
 scroll-snap-type:x mandatory!important;
 scroll-padding-inline:16px!important;
 overscroll-behavior-inline:contain!important;
}
.nv-finance.nv-personal-v1 .nv-p-account-cards::after,
.nv-finance.nv-personal-v1 .nv-p-category-strip::after{
 content:""!important;display:block!important;flex:0 0 16px!important;min-width:16px!important;
}
.nv-finance.nv-personal-v1 .nv-p-account-cards>.nv-p-account-card,
.nv-finance.nv-personal-v1 .nv-p-category-strip>button{
 scroll-snap-align:start!important;scroll-snap-stop:always!important;flex-shrink:0!important;
}
.nv-finance.nv-personal-v1 .nv-p-category-strip{
 mask-image:none!important;-webkit-mask-image:none!important;
}
/* Edge fades stay attached to the viewport frames, never to scrolling content. */
.nv-finance.nv-personal-v1 .nv-p-account-frame,
.nv-finance.nv-personal-v1 .nv-p-category-frame{position:relative!important;min-width:0!important;isolation:isolate!important}
.nv-finance.nv-personal-v1 .nv-p-account-frame::before,
.nv-finance.nv-personal-v1 .nv-p-account-frame::after,
.nv-finance.nv-personal-v1 .nv-p-category-frame::before,
.nv-finance.nv-personal-v1 .nv-p-category-frame::after{content:""!important;position:absolute!important;z-index:2!important;top:2px!important;bottom:2px!important;width:7px!important;pointer-events:none!important}
.nv-finance.nv-personal-v1 .nv-p-account-frame::before,
.nv-finance.nv-personal-v1 .nv-p-category-frame::before{inset-inline-start:0!important;background:linear-gradient(to right,rgba(198,230,250,.9),transparent)!important}
.nv-finance.nv-personal-v1 .nv-p-account-frame::after,
.nv-finance.nv-personal-v1 .nv-p-category-frame::after{inset-inline-end:0!important;background:linear-gradient(to left,rgba(198,230,250,.9),transparent)!important}
.nv-finance.nv-personal-v1 .nv-p-account-cards{scroll-snap-type:x mandatory!important;scroll-padding-inline:16px!important;overflow-x:auto!important;direction:inherit!important}
.nv-finance.nv-personal-v1 .nv-p-account-cards>.nv-p-account-card{scroll-snap-align:start!important;scroll-snap-stop:always!important;}
.nv-p-pulse{margin:0 16px 14px;padding:13px 14px;border:1px solid rgba(59,130,246,.16);border-radius:18px;background:rgba(255,255,255,.64);color:#1f2937}
.nv-p-pulse-head{display:flex;align-items:center;gap:8px;color:#2563eb;font-size:13px}
.nv-p-pulse p{margin:7px 0 5px;font-size:12px;line-height:1.8;color:#64748b}
.nv-p-pulse-row{display:flex;justify-content:space-between;gap:12px;padding-top:7px;font-size:12px}
.nv-p-pulse-row span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nv-p-pulse-row b{white-space:nowrap}
.nv-p-engine-pulse{margin:0 16px 14px;padding:15px;border:1px solid rgba(59,130,246,.17);border-radius:19px;background:rgba(255,255,255,.68);color:#1f2937}
.nv-p-engine-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;color:#2563eb}
.nv-p-engine-head h2{margin:0;font-size:15px;color:#111827}
.nv-p-engine-head small{display:block;margin-top:3px;color:#64748b;font-size:11px}
.nv-p-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.nv-p-engine-grid>div{min-width:0;padding:10px;border-radius:13px;background:rgba(15,23,42,.035)}
.nv-p-engine-grid small{display:block;color:#64748b;font-size:11px;line-height:1.7}
.nv-p-engine-grid b{display:block;margin:4px 0;font-size:15px;overflow-wrap:anywhere}
.nv-p-engine-list{margin-top:12px;padding-top:10px;border-top:1px solid rgba(15,23,42,.08);font-size:12px}
.nv-p-engine-list>div{display:flex;justify-content:space-between;gap:10px;padding:7px 0}
.nv-p-engine-list>div span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nv-p-engine-warning{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;padding:10px;border-radius:12px;background:rgba(245,158,11,.09);color:#92400e;font-size:11px}
.nv-p-engine-warning b{width:100%}
.nv-p-engine-flag{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid rgba(15,23,42,.07);font-size:11px;color:#92400e}
.nv-p-engine-flag span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nv-p-engine-flag b{white-space:nowrap}
.nv-p-engine-upgrade{width:100%;margin-top:12px;padding:11px;border:1px solid rgba(37,99,235,.2);border-radius:12px;background:rgba(37,99,235,.08);color:#1d4ed8;font:inherit;font-size:12px}

`}
</style>
 </div>;
}