export interface Paint {
  id: number;
  color_code: string;
  color_name: string;
  hex_value: string;
  r_value: number;
  g_value: number;
  b_value: number;
  tenprotect: boolean;
  brightshine: boolean;
  colorfuleco: boolean;
  jotashield: boolean;
  majestic: boolean;
  sevenprotect: boolean;
  surprised: boolean;
}

export interface Project {
  id: number;
  name: string;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: number;
  project_id: number;
  original_path: string;
  width: number;
  height: number;
  mime_type: string;
}

export type RevisionStatus = "pending" | "processing" | "succeeded" | "failed";

export interface DetectedSurface {
  key: string;
  label: string;
  confidence: number;
}

export interface Revision {
  id: number;
  project_id: number;
  asset_id: number;
  parent_revision_id: number | null;
  task_type: string;
  source_path: string | null;
  result_path: string | null;
  user_instruction: string | null;
  detected_surfaces: DetectedSurface[] | null;
  status: RevisionStatus;
  failure_stage: string | null;
  error_message: string | null;
  provider: string | null;
  label: string | null;
  created_at: string;
}

export interface Layer {
  id: number;
  project_id: number;
  revision_id: number;
  surface_key: string;
  paint_id: number | null;
  mask_path: string | null;
  opacity: number;
  visible: boolean;
  locked: boolean;
  z_index: number;
}

export type AiTaskType =
  | "understand"
  | "prepare"
  | "remove-objects"
  | "visualize-paint"
  | "change-color"
  | "restore";

export type AiTaskStatus = "queued" | "processing" | "succeeded" | "failed" | "canceled";

export interface AiTask {
  id: string;
  project_id: number;
  source_revision_id: number;
  task_type: AiTaskType;
  instruction: string | null;
  status: AiTaskStatus;
  result_revision_id: number | null;
  failure_stage: string | null;
  error_message: string | null;
  retryable: boolean | null;
}

export interface HistoryEntry {
  id: number;
  project_id: number;
  action_type: string;
  payload: Record<string, unknown>;
  sequence: number;
  created_at: string;
}

export const SURFACE_CATEGORIES = [
  { key: "primary_wall", label: "Walls" },
  { key: "trim", label: "Trim" },
  { key: "door", label: "Doors" },
  { key: "window", label: "Windows" },
  { key: "roof", label: "Roof" },
  { key: "balcony", label: "Balcony" },
  { key: "railing", label: "Railings" },
  { key: "column", label: "Pillars / Columns" },
  { key: "ceiling", label: "Ceiling" },
  { key: "gate", label: "Gate" },
  { key: "compound_wall", label: "Compound Wall" },
  { key: "other", label: "Other" },
] as const;

export type SurfaceKey = (typeof SURFACE_CATEGORIES)[number]["key"];
