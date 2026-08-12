import { z } from "zod";
import { AI_TASK_TYPES } from "../ai/taskTypes.js";
import { isKnownSurfaceKey } from "../ai/prompts/surfaceCategories.js";

export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const revisionIdParams = z.object({
  id: z.coerce.number().int().positive(),
  revisionId: z.coerce.number().int().positive(),
});
export const layerIdParams = z.object({
  id: z.coerce.number().int().positive(),
  layerId: z.coerce.number().int().positive(),
});
export const taskIdParams = z.object({
  id: z.coerce.number().int().positive(),
  taskId: z.string().uuid(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(255),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  status: z.enum(["active", "archived"]).optional(),
});

const surfaceColorsSchema = z
  .record(z.string(), z.coerce.number().int().positive())
  .refine((obj) => Object.keys(obj).every((key) => isKnownSurfaceKey(key)), {
    message: "One or more surface keys are not recognized",
  })
  .optional();

export const createAiTaskSchema = z.object({
  taskType: z.enum(AI_TASK_TYPES),
  sourceRevisionId: z.coerce.number().int().positive(),
  instruction: z.string().max(800).optional(),
  surfaceColors: surfaceColorsSchema,
  idempotencyKey: z.string().max(120).optional(),
});

export const createLayerSchema = z.object({
  revision_id: z.coerce.number().int().positive(),
  surface_key: z.string().refine(isKnownSurfaceKey, { message: "Unrecognized surface key" }),
  paint_id: z.coerce.number().int().positive().nullable(),
  mask_path: z.string().nullable().optional(),
  opacity: z.coerce.number().min(0).max(1).optional(),
  visible: z.coerce.boolean().optional(),
  locked: z.coerce.boolean().optional(),
  z_index: z.coerce.number().int().optional(),
});

export const updateLayerSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  paint_id: z.coerce.number().int().positive().optional(),
  visible: z.coerce.boolean().optional(),
  mask_path: z.string().nullable().optional(),
});

export const deleteLayerSchema = z.object({
  projectId: z.coerce.number().int().positive(),
});

export const historyAppendSchema = z.object({
  actionType: z.string().min(1).max(60),
  payload: z.record(z.string(), z.unknown()),
});

export const exportSchema = z.object({
  revisionId: z.coerce.number().int().positive(),
  format: z.enum(["png", "jpg"]).default("png"),
});

export const searchQuerySchema = z.object({
  q: z.string().min(1).max(150),
});

export const parseIntentSchema = z.object({
  text: z.string().trim().min(1).max(800),
});
