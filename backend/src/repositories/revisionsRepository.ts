import type { DbPool } from "../db/pool.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

export type RevisionStatus = "pending" | "processing" | "succeeded" | "failed";

export interface Revision {
  id: number;
  project_id: number;
  asset_id: number;
  parent_revision_id: number | null;
  task_type: string;
  source_path: string | null;
  result_path: string | null;
  user_instruction: string | null;
  prompt_metadata: Record<string, unknown> | null;
  detected_surfaces: unknown[] | null;
  status: RevisionStatus;
  failure_stage: string | null;
  error_message: string | null;
  provider: string | null;
  model: string | null;
  label: string | null;
  created_at: string;
}

interface RevisionRow extends RowDataPacket, Omit<Revision, "prompt_metadata" | "detected_surfaces"> {
  prompt_metadata: string | null;
  detected_surfaces: string | null;
}

function mapRow(row: RevisionRow): Revision {
  return {
    ...row,
    prompt_metadata: row.prompt_metadata
      ? typeof row.prompt_metadata === "string"
        ? JSON.parse(row.prompt_metadata)
        : row.prompt_metadata
      : null,
    detected_surfaces: row.detected_surfaces
      ? typeof row.detected_surfaces === "string"
        ? JSON.parse(row.detected_surfaces)
        : row.detected_surfaces
      : null,
  };
}

export interface CreateRevisionInput {
  project_id: number;
  asset_id: number;
  parent_revision_id: number | null;
  task_type: string;
  source_path: string | null;
  result_path: string | null;
  user_instruction: string | null;
  prompt_metadata: Record<string, unknown> | null;
  detected_surfaces?: unknown[] | null;
  status: RevisionStatus;
  provider?: string | null;
  model?: string | null;
  label?: string | null;
}

export class RevisionsRepository {
  constructor(private readonly db: DbPool) {}

  async create(input: CreateRevisionInput): Promise<Revision> {
    const [result] = await this.db.query<ResultSetHeader>(
      `INSERT INTO revisions
        (project_id, asset_id, parent_revision_id, task_type, source_path, result_path,
         user_instruction, prompt_metadata, detected_surfaces, status, provider, model, label)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        input.asset_id,
        input.parent_revision_id,
        input.task_type,
        input.source_path,
        input.result_path,
        input.user_instruction,
        input.prompt_metadata ? JSON.stringify(input.prompt_metadata) : null,
        input.detected_surfaces ? JSON.stringify(input.detected_surfaces) : null,
        input.status,
        input.provider ?? null,
        input.model ?? null,
        input.label ?? null,
      ]
    );
    const revision = await this.findById(result.insertId);
    if (!revision) throw new Error("failed to load revision after insert");
    return revision;
  }

  async markFailed(id: number, failureStage: string, errorMessage: string): Promise<void> {
    await this.db.query(
      "UPDATE revisions SET status = 'failed', failure_stage = ?, error_message = ? WHERE id = ?",
      [failureStage, errorMessage, id]
    );
  }

  async findById(id: number): Promise<Revision | null> {
    const [rows] = await this.db.query<RevisionRow[]>(
      "SELECT * FROM revisions WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async listByProject(projectId: number): Promise<Revision[]> {
    const [rows] = await this.db.query<RevisionRow[]>(
      "SELECT * FROM revisions WHERE project_id = ? ORDER BY id ASC",
      [projectId]
    );
    return rows.map(mapRow);
  }

  async saveSurfaceColors(revisionId: number, surfaceColors: Record<string, number>): Promise<void> {
    const entries = Object.entries(surfaceColors);
    if (entries.length === 0) return;
    const values = entries.map(() => "(?, ?, ?)").join(", ");
    const params = entries.flatMap(([surfaceKey, paintId]) => [revisionId, surfaceKey, paintId]);
    await this.db.query(
      `INSERT INTO revision_surface_colors (revision_id, surface_key, paint_id) VALUES ${values}`,
      params
    );
  }

  async getSurfaceColors(revisionId: number): Promise<Record<string, number>> {
    const [rows] = await this.db.query<RowDataPacket[]>(
      "SELECT surface_key, paint_id FROM revision_surface_colors WHERE revision_id = ?",
      [revisionId]
    );
    const out: Record<string, number> = {};
    for (const row of rows) out[row.surface_key as string] = row.paint_id as number;
    return out;
  }
}
