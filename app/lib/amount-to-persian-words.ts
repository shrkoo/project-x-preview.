const ONES = ["","یک","دو","سه","چهار","پنج","شش","هفت","هشت","نه"];
const TEENS = ["ده","یازده","دوازده","سیزده","چهارده","پانزده","شانزده","هفده","هجده","نوزده"];
const TENS = ["","","بیست","سی","چهل","پنجاه","شصت","هفتاد","هشتاد","نود"];
const HUNDREDS = ["","یکصد","دویست","سیصد","چهارصد","پانصد","ششصد","هفتصد","هشتصد","نهصد"];
const SCALES = ["","هزار","میلیون","میلیارد","تریلیون"];
function underThousand(n:number):string {
  const parts:string[]=[]; const h=Math.floor(n/100), r=n%100;
  if(h) parts.push(HUNDREDS[h]);
  if(r>=10&&r<20) parts.push(TEENS[r-10]);
  else {const t=Math.floor(r/10),o=r%10;if(t)parts.push(TENS[t]);if(o)parts.push(ONES[o]);}
  return parts.join(" و ");
}
export function amountToPersianWords(value:number|string,currency:"toman"|"rial"="toman"):string {
  const raw=typeof value==="number"?String(value):String(value).replace(/[۰-۹٠-٩]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)>=0?"۰۱۲۳۴۵۶۷۸۹".indexOf(d):"٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[٬,\s]/g,"");
  if(!/^\d+$/.test(raw))return ""; const n=Number(raw); if(!Number.isSafeInteger(n)||n<=0)return "";
  let rest=n,group=0;const parts:string[]=[];
  while(rest>0){const chunk=rest%1000;if(chunk){const words=underThousand(chunk);parts.unshift(SCALES[group]?words+" "+SCALES[group]:words);}rest=Math.floor(rest/1000);group++;}
  return parts.join(" و ")+" "+(currency==="rial"?"ریال":"تومان");
}
