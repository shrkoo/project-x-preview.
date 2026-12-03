import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const assistant = readFileSync(new URL("../../app/components/NovyraAssistantCenter.tsx", import.meta.url), "utf8");
const chatStart = worker.indexOf('if(path==="/ai/chat" && request.method==="POST")');
const nextRoute = worker.indexOf("\n   if(path===", chatStart + 1);
const chatEnd = nextRoute > chatStart ? nextRoute : worker.length;
const chat = worker.slice(chatStart, chatEnd);

test("preview Worker exposes workspace, finance collection and transaction APIs", () => {
  assert.ok(chatStart >= 0 && chatEnd > chatStart);
  assert.ok(worker.includes('path==="/workspaces"'));
  assert.ok(worker.includes('path==="/finance/transactions"'));
  assert.match(worker, /financeCollectionDeleteMatch/);
  assert.match(worker, /accounts\|categories\|recurring/);
});

test("Grok can prepare personal income and expense drafts without saving them", () => {
  assert.match(chat, /name:"prepare_transaction_draft"/);
  assert.match(chat, /enum:personalFinanceMode\?\["income","expense"\]:\["expense"\]/);
  assert.match(chat, /draft:\{kind,title,amount,date,category/);
  assert.match(chat, /Nothing was saved/);
  assert.match(chat, /XAI_PAID_OPT_IN/);
  assert.match(chat, /personalInsights/);
  assert.match(chat, /budgetStatus/);
  assert.match(chat, /savingsGoal/);
});

test("client waits for cloud AI and reads the returned usage count", () => {
  assert.match(assistant, /abort\(\), 30000/);
  assert.match(chat, /usageCount:Number\(usage\.request_count/);
});

test("AI is an explanation layer and receipt images never route to text-only Groq", () => {
  assert.match(chat, /The deterministic JavaScript finance engine is the only authority for arithmetic/);
  assert.match(chat, /Only quote and explain values already supplied in deterministicPersonalEngine/);
  assert.match(chat, /imageCount>0&&!xaiKey&&!\(env\.AI&&typeof env\.AI\.run==="function"\)/);
  assert.match(chat, /groqKey && imageCount===0/);
});
