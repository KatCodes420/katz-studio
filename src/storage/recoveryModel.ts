export type RecoverySnapshot<T> = {
  version: 1;
  savedAt: number;
  data: T;
};

export function createRecoverySnapshot<T>(
  data: T,
  savedAt = Date.now(),
): RecoverySnapshot<T> {
  return { version: 1, savedAt, data };
}

export function parseRecoverySnapshot<T>(
  value: unknown,
): RecoverySnapshot<T> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (
    record.version !== 1 ||
    typeof record.savedAt !== "number" ||
    !Number.isFinite(record.savedAt) ||
    record.savedAt < 0 ||
    !Object.prototype.hasOwnProperty.call(record, "data")
  ) {
    return null;
  }

  return {
    version: 1,
    savedAt: record.savedAt,
    data: record.data as T,
  };
}

export function isRecoveryNewer(
  recovery: RecoverySnapshot<unknown> | null,
  primarySavedAt: number,
): boolean {
  return recovery !== null && recovery.savedAt > primarySavedAt;
}
