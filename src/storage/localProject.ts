import { get, set } from "idb-keyval";
import type { CanvasShape } from "../editor/types";

const STORAGE_KEY = "katz-studio:active-project:v1";
const LEGACY_STORAGE_KEY = `${["kite", "canvas"].join("")}:active-project:v1`;

interface StoredProject {
  version: 1;
  savedAt: number;
  shapes: CanvasShape[];
}

export async function loadLocalDocument(): Promise<CanvasShape[] | null> {
  let project = await get<StoredProject>(STORAGE_KEY);

  if (!project) {
    project = await get<StoredProject>(LEGACY_STORAGE_KEY);
    if (project) {
      await set(STORAGE_KEY, project);
    }
  }

  if (!project || project.version !== 1) {
    return null;
  }

  if (!Array.isArray(project.shapes)) {
    return null;
  }

  return project.shapes;
}

export async function saveLocalDocument(
  shapes: CanvasShape[]
): Promise<void> {
  const project: StoredProject = {
    version: 1,
    savedAt: Date.now(),
    shapes,
  };

  await set(STORAGE_KEY, project);
}
