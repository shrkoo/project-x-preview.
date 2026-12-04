export type AssistantSuggestionCandidate = {
  id: string;
  category: string;
};

export function selectAssistantSuggestions<T extends AssistantSuggestionCandidate>(
  actions: T[],
  previousIds: string[] = [],
  preferredIds: string[] = [],
  random: () => number = Math.random
): T[] {
  const previous = new Set(previousIds);
  const preferredRank = new Map(preferredIds.map((id, index) => [id, index]));
  const pool = actions.filter(action => !previous.has(action.id));
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  shuffled.sort((a, b) =>
    (preferredRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
    (preferredRank.get(b.id) ?? Number.MAX_SAFE_INTEGER)
  );
  const chosen: T[] = [];
  const categories = new Set<string>();
  for (const action of shuffled) {
    if (!action.category || categories.has(action.category)) continue;
    chosen.push(action);
    categories.add(action.category);
    if (chosen.length === 3) break;
  }
  return chosen;
}
