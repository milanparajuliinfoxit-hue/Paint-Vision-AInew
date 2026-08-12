import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Env } from "../config/env.js";

/**
 * Local-disk storage driver behind a narrow interface. Swapping to an
 * S3-compatible backend later means implementing this interface again,
 * not touching any caller (Section 21).
 */
export interface StorageService {
  /** Persists a buffer under a namespaced key and returns the stored relative path. */
  save(namespace: string, buffer: Buffer, extension: string): Promise<string>;
  read(relativePath: string): Promise<Buffer>;
  absoluteUrl(relativePath: string): string;
  delete(relativePath: string): Promise<void>;
}

export function createLocalStorageService(env: Env): StorageService {
  const root = path.resolve(env.STORAGE_LOCAL_ROOT);

  async function ensureDir(dir: string) {
    await fs.mkdir(dir, { recursive: true });
  }

  return {
    async save(namespace, buffer, extension) {
      const dir = path.join(root, namespace);
      await ensureDir(dir);
      const filename = `${randomUUID()}.${extension.replace(/^\./, "")}`;
      const fullPath = path.join(dir, filename);
      await fs.writeFile(fullPath, buffer);
      return path.join(namespace, filename);
    },

    async read(relativePath) {
      return fs.readFile(path.join(root, relativePath));
    },

    absoluteUrl(relativePath) {
      return `/files/${relativePath.split(path.sep).join("/")}`;
    },

    async delete(relativePath) {
      await fs.rm(path.join(root, relativePath), { force: true });
    },
  };
}
