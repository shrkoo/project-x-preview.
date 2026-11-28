import test from "node:test";
import assert from "node:assert/strict";
import { amountToPersianWords } from "./amount-to-persian-words.ts";
const cases:[number,string][]=[[1,"یک تومان"],[10,"ده تومان"],[11,"یازده تومان"],[19,"نوزده تومان"],[20,"بیست تومان"],[100,"یکصد تومان"],[101,"یکصد و یک تومان"],[1000,"یک هزار تومان"],[10000,"ده هزار تومان"],[100000,"یکصد هزار تومان"],[500000,"پانصد هزار تومان"],[1000000,"یک میلیون تومان"],[1001001,"یک میلیون و یک هزار و یک تومان"],[1234567890,"یک میلیارد و دویست و سی و چهار میلیون و پانصد و شصت و هفت هزار و هشتصد و نود تومان"]];
test("Persian amount words cover requested boundaries",()=>{for(const [n,expected] of cases)assert.equal(amountToPersianWords(n),expected,String(n));});
test("empty, zero, invalid and currency units",()=>{assert.equal(amountToPersianWords(0),"");assert.equal(amountToPersianWords(""),"");assert.equal(amountToPersianWords("abc"),"");assert.equal(amountToPersianWords(500000,"rial"),"پانصد هزار ریال");assert.equal(amountToPersianWords("۱٬۲۵۰٬۰۰۰"),"یک میلیون و دویست و پنجاه هزار تومان");});
