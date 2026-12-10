/**
 * Create an independent clipboard snapshot of plain project data.
 * Supports nested objects and arrays without sharing references.
 */
export function cloneClipboardData<T>(value: T): T {
  return structuredClone(value);
}
