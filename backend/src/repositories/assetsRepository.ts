import type { DbPool } from "../db/pool.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

export interface Asset {
  id: number;
  project_id: number;
  original_path: string;
  width: number;
  height: number;
  mime_type: string;
  byte_size: number;
  checksum_sha256: string | null;
  created_at: string;
}

interface AssetRow extends RowDataPacket, Asset {}

export class AssetsRepository {
  constructor(private readonly db: DbPool) {}

  async create(input: Omit<Asset, "id" | "created_at">): Promise<Asset> {
    const [result] = await this.db.query<ResultSetHeader>(
      `INSERT INTO assets
        (project_id, original_path, width, height, mime_type, byte_size, checksum_sha256)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.project_id,
        input.original_path,
        input.width,
        input.height,
        input.mime_type,
        input.byte_size,
        input.checksum_sha256,
      ]
    );
    const asset = await this.findById(result.insertId);
    if (!asset) throw new Error("failed to load asset after insert");
    return asset;
  }

  async findById(id: number): Promise<Asset | null> {
    const [rows] = await this.db.query<AssetRow[]>(
      "SELECT * FROM assets WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0] ?? null;
  }

  async listByProject(projectId: number): Promise<Asset[]> {
    const [rows] = await this.db.query<AssetRow[]>(
      "SELECT * FROM assets WHERE project_id = ? ORDER BY created_at DESC",
      [projectId]
    );
    return rows;
  }
}
