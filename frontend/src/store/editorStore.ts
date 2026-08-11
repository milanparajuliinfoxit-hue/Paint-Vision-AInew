import { create } from "zustand";
import type { SurfaceKey } from "../api/types";

export type EditorTool = "select" | "rectangle" | "lasso" | "brush" | "eraser" | "eyedropper";
export type CompareMode = "none" | "original-vs-current" | "side-by-side" | "slider";

interface Viewport {
  scale: number;
  x: number;
  y: number;
}

interface EditorState {
  activeProjectId: number | null;
  currentRevisionId: number | null;

  activeTool: EditorTool;
  brushSize: number;
  activeSurfaceKey: SurfaceKey | null;
  activeLayerId: number | null;
  pendingPaintId: number | null;

  viewport: Viewport;
  compareMode: CompareMode;

  isInspectorOpen: boolean;
  isConversationOpen: boolean;

  setActiveProject: (projectId: number | null) => void;
  setCurrentRevision: (revisionId: number | null) => void;
  setActiveTool: (tool: EditorTool) => void;
  setBrushSize: (size: number) => void;
  setActiveSurfaceKey: (key: SurfaceKey | null) => void;
  setActiveLayerId: (id: number | null) => void;
  setPendingPaintId: (id: number | null) => void;
  setViewport: (viewport: Partial<Viewport>) => void;
  resetViewport: () => void;
  setCompareMode: (mode: CompareMode) => void;
  toggleInspector: () => void;
  toggleConversation: () => void;
}

const DEFAULT_VIEWPORT: Viewport = { scale: 1, x: 0, y: 0 };

export const useEditorStore = create<EditorState>((set) => ({
  activeProjectId: null,
  currentRevisionId: null,

  activeTool: "select",
  brushSize: 24,
  activeSurfaceKey: null,
  activeLayerId: null,
  pendingPaintId: null,

  viewport: DEFAULT_VIEWPORT,
  compareMode: "none",

  isInspectorOpen: true,
  isConversationOpen: true,

  setActiveProject: (projectId) => set({ activeProjectId: projectId }),
  setCurrentRevision: (revisionId) => set({ currentRevisionId: revisionId }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setBrushSize: (size) => set({ brushSize: size }),
  setActiveSurfaceKey: (key) => set({ activeSurfaceKey: key }),
  setActiveLayerId: (id) => set({ activeLayerId: id }),
  setPendingPaintId: (id) => set({ pendingPaintId: id }),
  setViewport: (viewport) => set((state) => ({ viewport: { ...state.viewport, ...viewport } })),
  resetViewport: () => set({ viewport: DEFAULT_VIEWPORT }),
  setCompareMode: (mode) => set({ compareMode: mode }),
  toggleInspector: () => set((state) => ({ isInspectorOpen: !state.isInspectorOpen })),
  toggleConversation: () => set((state) => ({ isConversationOpen: !state.isConversationOpen })),
}));
