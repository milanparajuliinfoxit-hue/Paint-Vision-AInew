import type { DbPool } from "../db/pool.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

export interface Project {
  id: number;
  name: string;
  status: "active" | "archived";
  created_at: string;
  updated_at: string;
}

interface ProjectRow extends RowDataPacket, Project {}

export class ProjectsRepository {
  constructor(private readonly db: DbPool) {}

  async create(name: string): Promise<Project> {
    const [result] = await this.db.query<ResultSetHeader>(
      "INSERT INTO projects (name, status) VALUES (?, 'active')",
      [name]
    );
    const project = await this.findById(result.insertId);
    if (!project) throw new Error("failed to load project after insert");
    return project;
  }

  async findById(id: number): Promise<Project | null> {
    const [rows] = await this.db.query<ProjectRow[]>(
      "SELECT * FROM projects WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0] ?? null;
  }

  async list(limit = 50, offset = 0): Promise<Project[]> {
    const [rows] = await this.db.query<ProjectRow[]>(
      "SELECT * FROM projects ORDER BY updated_at DESC LIMIT ? OFFSET ?",
      [limit, offset]
    );
    return rows;
  }

  async update(id: number, patch: Partial<Pick<Project, "name" | "status">>): Promise<Project | null> {
    const fields: string[] = [];
    const params: unknown[] = [];

    if (patch.name !== undefined) {
      fields.push("name = ?");
      params.push(patch.name);
    }
    if (patch.status !== undefined) {
      fields.push("status = ?");
      params.push(patch.status);
    }
    if (fields.length === 0) return this.findById(id);

    params.push(id);
    await this.db.query(`UPDATE projects SET ${fields.join(", ")} WHERE id = ?`, params);
    return this.findById(id);
  }

  async delete(id: number): Promise<void> {
    await this.db.query("DELETE FROM projects WHERE id = ?", [id]);
  }
}
