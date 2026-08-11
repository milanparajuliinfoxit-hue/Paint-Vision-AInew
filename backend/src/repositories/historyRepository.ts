import type { DbPool } from "../db/pool.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

export interface HistoryEntry {
  id: number;
  project_id: number;
  action_type: string;
  payload: Record<string, unknown>;
  sequence: number;
  created_at: string;
}

interface HistoryRow extends RowDataPacket, Omit<HistoryEntry, "payload"> {
  payload: string;
}

function mapRow(row: HistoryRow): HistoryEntry {
  return { ...row, payload: typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload };
}

/**
 * Append-only log used to reconstruct undo/redo. `sequence` is the
 * project-scoped cursor position; undo/redo simply moves the cursor and
 * replays payloads up to that point rather than mutating history.
 */
export class HistoryRepository {
  constructor(private readonly db: DbPool) {}

  async append(
    projectId: number,
    actionType: string,
    payload: Record<string, unknown>
  ): Promise<HistoryEntry> {
    const [maxRows] = await this.db.query<RowDataPacket[]>(
      "SELECT COALESCE(MAX(sequence), 0) AS maxSeq FROM history_entries WHERE project_id = ?",
      [projectId]
    );
    const nextSequence = (maxRows[0]?.maxSeq as number) + 1;

    const [result] = await this.db.query<ResultSetHeader>(
      "INSERT INTO history_entries (project_id, action_type, payload, sequence) VALUES (?, ?, ?, ?)",
      [projectId, actionType, JSON.stringify(payload), nextSequence]
    );

    const [rows] = await this.db.query<HistoryRow[]>(
      "SELECT * FROM history_entries WHERE id = ?",
      [result.insertId]
    );
    return mapRow(rows[0]);
  }

  async listByProject(projectId: number): Promise<HistoryEntry[]> {
    const [rows] = await this.db.query<HistoryRow[]>(
      "SELECT * FROM history_entries WHERE project_id = ? ORDER BY sequence ASC",
      [projectId]
    );
    return rows.map(mapRow);
  }
}
