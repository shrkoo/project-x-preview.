import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const assistant = readFileSync(new URL("../../app/components/NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const chatStart = worker.indexOf('if(path==="/ai/chat" && request.method==="POST")');
const chatEnd = worker.indexOf("const gameMatch=", chatStart);
const chat = worker.slice(chatStart, chatEnd);

test("preview Worker preserves the personal ledger API and passes personal insights to the AI", () => {
  assert.ok(chatStart >= 0 && chatEnd > chatStart);
  assert.ok(worker.includes('path==="/finance/ledger"'));
  assert.match(worker, /startsWith\("PERSONAL FINANCE ONLY"\)/);
  assert.match(worker, /personalInsights/);
  assert.match(worker, /budgetStatus/);
  assert.match(worker, /savingsGoal/);
});

test("Grok can prepare personal income and expense drafts without saving them", () => {
  assert.match(chat, /name:"prepare_transaction_draft"/);
  assert.match(chat, /enum:\["income","expense"\]/);
  assert.match(chat, /draft:\{kind,title,amount,date,category/);
  assert.match(chat, /Nothing was saved/);
  assert.match(chat, /XAI_PAID_OPT_IN/);
});

test("client waits for cloud AI and reads the returned usage count", () => {
  assert.match(assistant, /abort\(\), 30000/);
  assert.match(chat, /usageCount:Number\(usage\.request_count/);
});
