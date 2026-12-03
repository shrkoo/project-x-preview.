export type PulseTransaction = {
  id: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  updatedAt?: string;
};
export type PersonalFinancePulseSnapshot = {
  version: 1;
  checkedAt: string;
  transactions: Record<string, { amount: number; kind: PulseTransaction["kind"]; date: string; updatedAt: string }>;
};
export type PersonalFinancePulseDelta = {
  initialized: boolean;
  addedCount: number;
  updatedCount: number;
  removedCount: number;
  incomeDelta: number;
  expenseDelta: number;
  checkedAt: string;
};

function signedContribution(item: Pick<PulseTransaction, "amount" | "kind">) {
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { income: 0, expense: 0 };
  return item.kind === "income" ? { income: amount, expense: 0 }
    : item.kind === "expense" ? { income: 0, expense: amount }
    : { income: 0, expense: 0 };
}

export function createPersonalFinancePulseSnapshot(items: PulseTransaction[], checkedAt = new Date().toISOString()): PersonalFinancePulseSnapshot {
  const transactions: PersonalFinancePulseSnapshot["transactions"] = {};
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || !item.id || !Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0) continue;
    transactions[item.id] = {
      amount: Number(item.amount),
      kind: item.kind,
      date: String(item.date || "").slice(0, 10),
      updatedAt: String(item.updatedAt || "")
    };
  }
  return { version: 1, checkedAt, transactions };
}

export function comparePersonalFinancePulse(
  previous: PersonalFinancePulseSnapshot | null,
  currentItems: PulseTransaction[],
  checkedAt = new Date().toISOString()
): { snapshot: PersonalFinancePulseSnapshot; delta: PersonalFinancePulseDelta } {
  const snapshot = createPersonalFinancePulseSnapshot(currentItems, checkedAt);
  if (!previous || previous.version !== 1 || !previous.transactions || typeof previous.transactions !== "object") {
    return {
      snapshot,
      delta: { initialized: true, addedCount: 0, updatedCount: 0, removedCount: 0, incomeDelta: 0, expenseDelta: 0, checkedAt }
    };
  }
  let addedCount = 0, updatedCount = 0, removedCount = 0, incomeDelta = 0, expenseDelta = 0;
  for (const [id, current] of Object.entries(snapshot.transactions)) {
    const old = previous.transactions[id];
    const nextContribution = signedContribution(current);
    if (!old) {
      addedCount += 1;
      incomeDelta += nextContribution.income;
      expenseDelta += nextContribution.expense;
      continue;
    }
    if (old.amount !== current.amount || old.kind !== current.kind || old.date !== current.date || old.updatedAt !== current.updatedAt) {
      updatedCount += 1;
      const oldContribution = signedContribution(old);
      incomeDelta += nextContribution.income - oldContribution.income;
      expenseDelta += nextContribution.expense - oldContribution.expense;
    }
  }
  for (const [id, old] of Object.entries(previous.transactions)) {
    if (snapshot.transactions[id]) continue;
    removedCount += 1;
    const oldContribution = signedContribution(old);
    incomeDelta -= oldContribution.income;
    expenseDelta -= oldContribution.expense;
  }
  return {
    snapshot,
    delta: { initialized: false, addedCount, updatedCount, removedCount, incomeDelta, expenseDelta, checkedAt }
  };
}
