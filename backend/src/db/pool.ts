import mysql from "mysql2/promise";
import type { Env } from "../config/env.js";

export type DbPool = mysql.Pool;

export function createPool(env: Env): DbPool {
  return mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectionLimit: env.DB_CONNECTION_LIMIT,
    namedPlaceholders: false,
    dateStrings: false,
  });
}
