import { randomUUID } from "node:crypto";
import type { DbPool } from "../db/pool.js";
import type { RowDataPacket } from "mysql2";

export type AiTaskStatus = "queued" | "processing" | "succeeded" | "failed" | "canceled";

export interface AiTask {
  id: string;
  project_id: number;
  source_revision_id: number;
  task_type: string;
  instruction: string | null;
  surface_colors: Record<string, number> | null;
  idempotency_key: string | null;
  status: AiTaskStatus;
  result_revision_id: number | null;
  failure_stage: string | null;
  error_message: string | null;
  retryable: boolean | null;
  provider: string | null;
  model: string | null;
  queued_at: string;
  started_at: string | null;
  completed_at: string | null;
}

interface AiTaskRow extends RowDataPacket, Omit<AiTask, "surface_colors" | "retryable"> {
  surface_colors: string | null;
  retryable: number | null;
}

function mapRow(row: AiTaskRow): AiTask {
  return {
    ...row,
    surface_colors: row.surface_colors
      ? typeof row.surface_colors === "string"
        ? JSON.parse(row.surface_colors)
        : row.surface_colors
      : null,
    retryable: row.retryable === null ? null : !!row.retryable,
  };
}

export interface CreateAiTaskInput {
  project_id: number;
  source_revision_id: number;
  task_type: string;
  instruction: string | null;
  surface_colors: Record<string, number> | null;
  idempotency_key: string | null;
}

export class AiTasksRepository {
  constructor(private readonly db: DbPool) {}

  async create(input: CreateAiTaskInput): Promise<AiTask> {
    const id = randomUUID();
    await this.db.query(
      `INSERT INTO ai_tasks
        (id, project_id, source_revision_id, task_type, instruction, surface_colors, idempotency_key, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'queued')`,
      [
        id,
        input.project_id,
        input.source_revision_id,
        input.task_type,
        input.instruction,
        input.surface_colors ? JSON.stringify(input.surface_colors) : null,
        input.idempotency_key,
      ]
    );
    const task = await this.findById(id);
    if (!task) throw new Error("failed to load ai_task after insert");
    return task;
  }

  async findExistingByIdempotencyKey(projectId: number, key: string): Promise<AiTask | null> {
    const [rows] = await this.db.query<AiTaskRow[]>(
      "SELECT * FROM ai_tasks WHERE project_id = ? AND idempotency_key = ? LIMIT 1",
      [projectId, key]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async findById(id: string): Promise<AiTask | null> {
    const [rows] = await this.db.query<AiTaskRow[]>(
      "SELECT * FROM ai_tasks WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async claimNextQueued(): Promise<AiTask | null> {
    // Simple DB-backed queue claim. At the scale of a single-worker deployment
    // this is safe; a multi-worker deployment should swap this repository's
    // implementation for BullMQ/Redis (Section 34) without touching callers.
    const [rows] = await this.db.query<AiTaskRow[]>(
      "SELECT * FROM ai_tasks WHERE status = 'queued' ORDER BY queued_at ASC LIMIT 1"
    );
    const candidate = rows[0];
    if (!candidate) return null;

    const [result] = await this.db.query<import("mysql2").ResultSetHeader>(
      "UPDATE ai_tasks SET status = 'processing', started_at = NOW() WHERE id = ? AND status = 'queued'",
      [candidate.id]
    );
    if (result.affectedRows === 0) return null;
    return this.findById(candidate.id);
  }

  async markSucceeded(id: string, resultRevisionId: number, provider: string, model: string): Promise<void> {
    await this.db.query(
      `UPDATE ai_tasks
       SET status = 'succeeded', result_revision_id = ?, provider = ?, model = ?, completed_at = NOW()
       WHERE id = ?`,
      [resultRevisionId, provider, model, id]
    );
  }

  async markFailed(
    id: string,
    failureStage: string,
    errorMessage: string,
    retryable: boolean
  ): Promise<void> {
    await this.db.query(
      `UPDATE ai_tasks
       SET status = 'failed', failure_stage = ?, error_message = ?, retryable = ?, completed_at = NOW()
       WHERE id = ?`,
      [failureStage, errorMessage, retryable ? 1 : 0, id]
    );
  }

  async countRecentByProject(projectId: number, sinceMinutesAgo: number): Promise<number> {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM ai_tasks
       WHERE project_id = ? AND queued_at >= (NOW() - INTERVAL ? MINUTE)`,
      [projectId, sinceMinutesAgo]
    );
    return Number(rows[0]?.cnt ?? 0);
  }

  async listByProject(projectId: number): Promise<AiTask[]> {
    const [rows] = await this.db.query<AiTaskRow[]>(
      "SELECT * FROM ai_tasks WHERE project_id = ? ORDER BY queued_at DESC",
      [projectId]
    );
    return rows.map(mapRow);
  }
}
