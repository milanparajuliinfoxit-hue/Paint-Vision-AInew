import type { DbPool } from "../db/pool.js";
import type { RowDataPacket } from "mysql2";

export interface Paint {
  id: number;
  s_id: number | null;
  color_code: string;
  color_name: string;
  tenprotect: boolean;
  brightshine: boolean;
  colorfuleco: boolean;
  jotashield: boolean;
  majestic: boolean;
  sevenprotect: boolean;
  surprised: boolean;
  r_value: number;
  g_value: number;
  b_value: number;
  hex_value: string;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

interface PaintRow extends RowDataPacket, Omit<Paint, "tenprotect" | "brightshine" | "colorfuleco" | "jotashield" | "majestic" | "sevenprotect" | "surprised" | "is_deleted"> {
  tenprotect: number;
  brightshine: number;
  colorfuleco: number;
  jotashield: number;
  majestic: number;
  sevenprotect: number;
  surprised: number;
  is_deleted: number;
}

const PRODUCT_LINES = [
  "tenprotect",
  "brightshine",
  "colorfuleco",
  "jotashield",
  "majestic",
  "sevenprotect",
  "surprised",
] as const;

function mapRow(row: PaintRow): Paint {
  return {
    ...row,
    tenprotect: !!row.tenprotect,
    brightshine: !!row.brightshine,
    colorfuleco: !!row.colorfuleco,
    jotashield: !!row.jotashield,
    majestic: !!row.majestic,
    sevenprotect: !!row.sevenprotect,
    surprised: !!row.surprised,
    is_deleted: !!row.is_deleted,
  };
}

export class PaintsRepository {
  constructor(private readonly db: DbPool) {}

  async findById(id: number): Promise<Paint | null> {
    const [rows] = await this.db.query<PaintRow[]>(
      "SELECT * FROM paints WHERE id = ? AND is_deleted = 0 LIMIT 1",
      [id]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  }

  async findByIds(ids: number[]): Promise<Paint[]> {
    if (ids.length === 0) return [];
    const [rows] = await this.db.query<PaintRow[]>(
      `SELECT * FROM paints WHERE id IN (${ids.map(() => "?").join(",")}) AND is_deleted = 0`,
      ids
    );
    return rows.map(mapRow);
  }

  async list(options: { productLine?: string; limit?: number; offset?: number } = {}): Promise<Paint[]> {
    const conditions = ["is_deleted = 0"];
    const params: unknown[] = [];

    if (options.productLine && (PRODUCT_LINES as readonly string[]).includes(options.productLine)) {
      conditions.push(`${options.productLine} = 1`);
    }

    const limit = Math.min(options.limit ?? 200, 500);
    const offset = options.offset ?? 0;

    const [rows] = await this.db.query<PaintRow[]>(
      `SELECT * FROM paints WHERE ${conditions.join(" AND ")}
       ORDER BY color_name ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    return rows.map(mapRow);
  }

  async search(term: string, limit = 50): Promise<Paint[]> {
    const like = `%${term}%`;
    const [rows] = await this.db.query<PaintRow[]>(
      `SELECT * FROM paints
       WHERE is_deleted = 0 AND (color_name LIKE ? OR color_code LIKE ?)
       ORDER BY color_name ASC LIMIT ?`,
      [like, like, Math.min(limit, 200)]
    );
    return rows.map(mapRow);
  }
}
