import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const chatStart = worker.indexOf('if(path==="/ai/chat" && request.method==="POST")');
const chatEnd = worker.indexOf("const gameMatch=", chatStart);
const chat = worker.slice(chatStart, chatEnd);

test("Grok and fallback providers expose a review-only personal transaction draft tool", () => {
  assert.ok(chatStart >= 0 && chatEnd > chatStart);
  assert.match(chat, /name:"prepare_transaction_draft"/);
  assert.match(chat, /enum:personalFinanceMode\?\["income","expense"\]:\["expense"\]/);
  assert.match(chat, /draft:\{kind,title,amount,date,category/);
  assert.match(chat, /Nothing was saved/);
  assert.doesNotMatch(chat, /prepare_expense_draft/);
});

test("income drafts are blocked outside the personal workspace", () => {
  assert.match(chat, /kind!=="income"\|\|personalFinanceMode/);
  assert.match(chat, /Only call prepare_transaction_draft for an explicitly requested business expense/);
  assert.match(chat, /personalFinanceMode\s*\?\s*\["income","expense"\]/);
});
