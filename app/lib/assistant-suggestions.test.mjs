import test from "node:test";
import assert from "node:assert/strict";
import { selectAssistantSuggestions } from "./assistant-suggestions.ts";

const actions = Array.from({ length: 15 }, (_, index) => ({
  id: "suggestion-" + index,
  category: "category-" + index
}));

test("selects three suggestions from different categories", () => {
  const result = selectAssistantSuggestions(actions, [], [], () => 0.5);
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map(item => item.category)).size, 3);
});

test("does not repeat any of the immediately previous three suggestions", () => {
  let previous = [];
  const history = [];
  for (let entry = 0; entry < 5; entry++) {
    const selected = selectAssistantSuggestions(actions, previous, [], () => 0.37);
    assert.equal(selected.length, 3);
    assert.equal(new Set(selected.map(item => item.category)).size, 3);
    assert.equal(selected.some(item => previous.includes(item.id)), false);
    history.push(selected.map(item => item.id));
    previous = selected.map(item => item.id);
  }
  assert.equal(history.length, 5);
});

test("preferred relevant suggestions are ranked first without breaking category diversity", () => {
  const result = selectAssistantSuggestions(actions, [], ["suggestion-7", "suggestion-8", "suggestion-9"], () => 0.9);
  assert.deepEqual(result.map(item => item.id), ["suggestion-7", "suggestion-8", "suggestion-9"]);
});

test("works with account-scoped previous selections and refills from unused categories", () => {
  const previous = ["suggestion-0", "suggestion-1", "suggestion-2"];
  const result = selectAssistantSuggestions(actions, previous, [], () => 0.1);
  assert.equal(result.length, 3);
  assert.equal(result.some(item => previous.includes(item.id)), false);
});
