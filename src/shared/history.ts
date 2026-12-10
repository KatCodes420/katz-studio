export const MAX_UNDO_STEPS = 100;
export const MAX_HISTORY_STATES = MAX_UNDO_STEPS + 1;

export type StackHistory<T> = {
  past: T[];
  future: T[];
};

export type IndexedHistory<T> = {
  entries: T[];
  index: number;
};

export function recordHistorySnapshot<T>(
  history: StackHistory<T>,
  current: T,
  limit = MAX_UNDO_STEPS,
): StackHistory<T> {
  return {
    past: [...history.past, current].slice(-limit),
    future: [],
  };
}

export function undoHistorySnapshot<T>(
  history: StackHistory<T>,
  current: T,
  limit = MAX_UNDO_STEPS,
): { history: StackHistory<T>; snapshot: T | null } {
  const snapshot = history.past[history.past.length - 1];
  if (snapshot === undefined) return { history, snapshot: null };

  return {
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, current].slice(-limit),
    },
    snapshot,
  };
}

export function redoHistorySnapshot<T>(
  history: StackHistory<T>,
  current: T,
  limit = MAX_UNDO_STEPS,
): { history: StackHistory<T>; snapshot: T | null } {
  const snapshot = history.future[history.future.length - 1];
  if (snapshot === undefined) return { history, snapshot: null };

  return {
    history: {
      past: [...history.past, current].slice(-limit),
      future: history.future.slice(0, -1),
    },
    snapshot,
  };
}

export function appendIndexedHistory<T>(
  history: IndexedHistory<T>,
  next: T,
  maxStates = MAX_HISTORY_STATES,
): IndexedHistory<T> {
  const entries = [
    ...history.entries.slice(0, history.index + 1),
    next,
  ].slice(-maxStates);

  return { entries, index: entries.length - 1 };
}

export function stepIndexedHistory<T>(
  history: IndexedHistory<T>,
  direction: -1 | 1,
): { history: IndexedHistory<T>; snapshot: T | null } {
  const index = Math.max(
    0,
    Math.min(history.entries.length - 1, history.index + direction),
  );

  if (history.entries.length === 0 || index === history.index) {
    return { history, snapshot: null };
  }

  return {
    history: { ...history, index },
    snapshot: history.entries[index] ?? null,
  };
}
