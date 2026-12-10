import { get, set } from "idb-keyval";
import type { CanvasShape } from "../editor/types";

const STORAGE_KEY = "katz-studio:active-project:v1";
const LEGACY_STORAGE_KEY = `${["kite", "canvas"].join("")}:active-project:v1`;
export const DRAWING_RECOVERY_KEY = "katz-studio:active-project:recovery:v1";

interface StoredProject {
  version: 1;
  savedAt: number;
  shapes: CanvasShape[];
}

export async function loadLocalDocumentRecord(): Promise<StoredProject | null> {
  let project = await get<StoredProject>(STORAGE_KEY);

  if (!project) {
    project = await get<StoredProject>(LEGACY_STORAGE_KEY);
    if (project) {
      await set(STORAGE_KEY, project);
    }
  }

  if (
    !project ||
    project.version !== 1 ||
    !Array.isArray(project.shapes)
  ) {
    return null;
  }

  return {
    version: 1,
    savedAt: Number.isFinite(project.savedAt)
      ? Math.max(0, project.savedAt)
      : 0,
    shapes: project.shapes,
  };
}

export async function loadLocalDocument(): Promise<CanvasShape[] | null> {
  const project = await loadLocalDocumentRecord();
  return project?.shapes ?? null;
}

export async function saveLocalDocument(
  shapes: CanvasShape[],
  savedAt = Date.now(),
): Promise<void> {
  const project: StoredProject = {
    version: 1,
    savedAt,
    shapes,
  };

  await set(STORAGE_KEY, project);
}
