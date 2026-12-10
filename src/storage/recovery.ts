import { del, get, set } from "idb-keyval";
import {
  createRecoverySnapshot,
  parseRecoverySnapshot,
  type RecoverySnapshot,
} from "./recoveryModel";

export async function saveRecoverySnapshot<T>(
  key: string,
  data: T,
  savedAt = Date.now(),
): Promise<void> {
  await set(key, createRecoverySnapshot(data, savedAt));
}

export async function loadRecoverySnapshot<T>(
  key: string,
): Promise<RecoverySnapshot<T> | null> {
  const stored = await get<unknown>(key);
  return parseRecoverySnapshot<T>(stored);
}

export async function clearRecoverySnapshot(key: string): Promise<void> {
  await del(key);
}
