import { create } from "zustand";

/**
 * Client-side undo/redo stack (Section 11, 27). Each entry is a pair of
 * async thunks that perform and reverse one edit against the backend
 * (recolor, mask change, visibility toggle, ...). The backend's own
 * `history_entries` table is the durable audit log (Section 18); this store
 * is the interactive undo/redo cursor on top of it.
 */
export interface UndoableCommand {
  label: string;
  redo: () => Promise<void>;
  undo: () => Promise<void>;
}

interface HistoryState {
  undoStack: UndoableCommand[];
  redoStack: UndoableCommand[];
  isBusy: boolean;

  push: (command: UndoableCommand) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  clear: () => void;
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  undoStack: [],
  redoStack: [],
  isBusy: false,

  push: (command) => {
    set((state) => ({ undoStack: [...state.undoStack, command], redoStack: [] }));
  },

  undo: async () => {
    const { undoStack, isBusy } = get();
    const command = undoStack[undoStack.length - 1];
    if (!command || isBusy) return;

    set({ isBusy: true });
    try {
      await command.undo();
      set((state) => ({
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, command],
      }));
    } finally {
      set({ isBusy: false });
    }
  },

  redo: async () => {
    const { redoStack, isBusy } = get();
    const command = redoStack[redoStack.length - 1];
    if (!command || isBusy) return;

    set({ isBusy: true });
    try {
      await command.redo();
      set((state) => ({
        redoStack: state.redoStack.slice(0, -1),
        undoStack: [...state.undoStack, command],
      }));
    } finally {
      set({ isBusy: false });
    }
  },

  clear: () => set({ undoStack: [], redoStack: [] }),
}));
