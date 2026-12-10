export type SelectionValue = string | number;

/** Remove duplicates and optionally discard values outside the valid set. */
export function normalizeSelection<T extends SelectionValue>(
  values: readonly T[],
  validValues?: Iterable<T>,
): T[] {
  const valid = validValues === undefined ? null : new Set(validValues);
  const seen = new Set<T>();

  return values.filter((value) => {
    if (seen.has(value) || (valid && !valid.has(value))) return false;
    seen.add(value);
    return true;
  });
}

/** Toggle one item while retaining the existing selection order. */
export function toggleSelection<T extends SelectionValue>(
  selection: readonly T[],
  value: T,
  validValues?: Iterable<T>,
): T[] {
  const valid = validValues === undefined ? undefined : new Set(validValues);
  const current = normalizeSelection(selection, valid);
  if (valid && !valid.has(value)) return current;

  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

/** Select or deselect a whole group as one operation. */
export function toggleSelectionGroup<T extends SelectionValue>(
  selection: readonly T[],
  group: readonly T[],
  validValues?: Iterable<T>,
): T[] {
  const valid = validValues === undefined ? undefined : new Set(validValues);
  const current = normalizeSelection(selection, valid);
  const targets = normalizeSelection(group, valid);
  if (targets.length === 0) return current;

  const selected = new Set(current);
  const allSelected = targets.every((item) => selected.has(item));

  if (allSelected) {
    const removing = new Set(targets);
    return current.filter((item) => !removing.has(item));
  }

  return normalizeSelection([...current, ...targets]);
}

/** Select an inclusive range in the supplied item order. */
export function selectRange<T extends SelectionValue>(
  orderedValues: readonly T[],
  anchor: T,
  target: T,
  currentSelection: readonly T[] = [],
  additive = false,
): T[] {
  const start = orderedValues.indexOf(anchor);
  const end = orderedValues.indexOf(target);
  if (start < 0 || end < 0) {
    return normalizeSelection(currentSelection, orderedValues);
  }

  const range = orderedValues.slice(
    Math.min(start, end),
    Math.max(start, end) + 1,
  );

  return normalizeSelection(
    additive ? [...currentSelection, ...range] : range,
    orderedValues,
  );
}
