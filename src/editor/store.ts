import { create } from "zustand";
import { normalizeSelection } from "../shared/selection";
import { appendIndexedHistory, stepIndexedHistory } from "../shared/history";
import {
  DEFAULT_FILL,
  DEFAULT_STROKE,
  DEFAULT_STROKE_WIDTH,
  type BrushType,
  type CanvasShape,
  type EditorTool,
} from "./types";

interface EditorState {
  history: CanvasShape[][];
  historyIndex: number;
  selectedIds: string[];
  activeTool: EditorTool;
  brushType: BrushType;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;

  setActiveTool: (tool: EditorTool) => void;
  setBrushType: (brush: BrushType) => void;
  setSelectedIds: (ids: string[]) => void;
  setFillColor: (color: string) => void;
  setStrokeColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  commitShapes: (shapes: CanvasShape[]) => void;
  patchShapes: (ids: string[], patch: Partial<CanvasShape>) => void;
  replaceDocument: (shapes: CanvasShape[]) => void;
  resetSettings: () => void;
  undo: () => void;
  redo: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  history: [[]],
  historyIndex: 0,
  selectedIds: [],
  activeTool: "select",
  brushType: "pen",
  fillColor: DEFAULT_FILL,
  strokeColor: DEFAULT_STROKE,
  strokeWidth: DEFAULT_STROKE_WIDTH,

  setActiveTool: (tool) => set({ activeTool: tool }),
  setBrushType: (brush) => set({ brushType: brush }),
  setSelectedIds: (ids) => set({ selectedIds: normalizeSelection(ids) }),
  setFillColor: (color) => set({ fillColor: color }),
  setStrokeColor: (color) => set({ strokeColor: color }),
  setStrokeWidth: (width) => set({ strokeWidth: width }),

  commitShapes: (shapes) => set((state) => {
    const next = appendIndexedHistory(
      { entries: state.history, index: state.historyIndex },
      shapes,
    );

    return {
      history: next.entries,
      historyIndex: next.index,
    };
  }),

  patchShapes: (ids, patch) => {
    const current = get().history[get().historyIndex] ?? [];
    const selected = new Set(ids);

    get().commitShapes(current.map((shape) =>
      selected.has(shape.id) ? { ...shape, ...patch } : shape
    ));
  },

  replaceDocument: (shapes) => set({
    history: [shapes],
    historyIndex: 0,
    selectedIds: [],
  }),

  resetSettings: () => set({
    selectedIds: [],
    activeTool: "select",
    brushType: "pen",
    fillColor: DEFAULT_FILL,
    strokeColor: DEFAULT_STROKE,
    strokeWidth: DEFAULT_STROKE_WIDTH,
  }),

  undo: () => set((state) => {
    const result = stepIndexedHistory(
      { entries: state.history, index: state.historyIndex },
      -1,
    );
    return { historyIndex: result.history.index, selectedIds: [] };
  }),

  redo: () => set((state) => {
    const result = stepIndexedHistory(
      { entries: state.history, index: state.historyIndex },
      1,
    );
    return { historyIndex: result.history.index, selectedIds: [] };
  }),
}));
