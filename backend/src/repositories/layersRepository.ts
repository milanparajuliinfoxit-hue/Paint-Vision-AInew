import type { DbPool } from "../db/pool.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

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
  created_at: string;
  updated_at: string;
}

interface LayerRow extends RowDataPacket, Omit<Layer, "visible" | "locked" | "opacity"> {
  visible: number;
  locked: number;
  opacity: string | number;
}

function mapRow(row: LayerRow): Layer {
  return {
    ...row,
    visible: !!row.visible,
    locked: !!row.locked,
    opacity: Number(row.opacity),
  };
}

export interface CreateLayerInput {
  project_id: number;
  revision_id: number;
  surface_key: string;
  paint_id: number | null;
  mask_path: string | null;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
  z_index?: number;
}

export class LayersRepository {
  constructor(private readonly db: DbPool) {}

  async create(input: CreateLayerInput): Promise<Layer> {
    const [result] = await this.db.query<ResultSetHeader>(
      `INSERT INTO layers
        (project_id, revision_id, surface_key, paint_id, mask_path, opacity, visible, locked, z_index)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        input.revision_id,
        input.surface_key,
        input.paint_id,
        input.mask_path,
        input.opacity ?? 1,
        input.visible ?? true ? 1 : 0,
        input.locked ?? false ? 1 : 0,
        input.z_index ?? 0,
      ]
    );
    const layer = await this.findById(result.insertId);
    if (!layer) throw new Error("failed to load layer after insert");
    return layer;
  }

  async findById(id: number): Promise<Layer | null> {
    const [rows] = await this.db.query<LayerRow[]>(
      "SELECT * FROM layers WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async listByProject(projectId: number): Promise<Layer[]> {
    const [rows] = await this.db.query<LayerRow[]>(
      "SELECT * FROM layers WHERE project_id = ? ORDER BY z_index ASC, id ASC",
      [projectId]
    );
    return rows.map(mapRow);
  }

  async listByRevision(revisionId: number): Promise<Layer[]> {
    const [rows] = await this.db.query<LayerRow[]>(
      "SELECT * FROM layers WHERE revision_id = ? ORDER BY z_index ASC, id ASC",
      [revisionId]
    );
    return rows.map(mapRow);
  }

  async update(
    id: number,
    patch: Partial<Pick<Layer, "paint_id" | "mask_path" | "opacity" | "visible" | "locked" | "z_index">>
  ): Promise<Layer | null> {
    const fields: string[] = [];
    const params: unknown[] = [];

    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      fields.push(`${key} = ?`);
      if (key === "visible" || key === "locked") {
        params.push(value ? 1 : 0);
      } else {
        params.push(value);
      }
    }
    if (fields.length === 0) return this.findById(id);

    params.push(id);
    await this.db.query(`UPDATE layers SET ${fields.join(", ")} WHERE id = ?`, params);
    return this.findById(id);
  }

  async delete(id: number): Promise<void> {
    await this.db.query("DELETE FROM layers WHERE id = ?", [id]);
  }
}
