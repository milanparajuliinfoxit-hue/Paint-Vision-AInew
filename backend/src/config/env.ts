import dotenv from "dotenv";

let cached: Env | null = null;

export interface Env {
  PORT: number;
  NODE_ENV: string;
  CORS_ORIGIN: string;

  DB_HOST: string;
  DB_PORT: number;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_NAME: string;
  DB_CONNECTION_LIMIT: number;

  STORAGE_DRIVER: "local";
  STORAGE_LOCAL_ROOT: string;
  MAX_UPLOAD_BYTES: number;
  MAX_IMAGE_DIMENSION: number;

  AI_PROVIDER: "gemini" | "local";

  GEMINI_API_KEY: string | undefined;
  GEMINI_VISION_MODEL: string;
  GEMINI_IMAGE_MODEL: string;

  // Local provider (Section: LOCAL_AI_INTEGRATION.md). Ollama serves the
  // vision-understanding model and the Kimi K2 text/intent model; image
  // *generation* is not an Ollama capability, so it's a separate HTTP service.
  OLLAMA_BASE_URL: string;
  OLLAMA_VISION_MODEL: string;
  OLLAMA_TEXT_MODEL: string;
  LOCAL_IMAGE_SERVICE_URL: string;

  AI_TASK_RATE_LIMIT_PER_HOUR: number;
  AI_WORKER_POLL_INTERVAL_MS: number;
}

function num(value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadEnv(): Env {
  if (cached) return cached;
  dotenv.config();

  cached = {
    PORT: num(process.env.PORT, 4000),
    NODE_ENV: process.env.NODE_ENV ?? "development",
    CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://localhost:5173",

    DB_HOST: process.env.DB_HOST ?? "127.0.0.1",
    DB_PORT: num(process.env.DB_PORT, 3306),
    DB_USER: process.env.DB_USER ?? "paint_ai_studio",
    DB_PASSWORD: process.env.DB_PASSWORD ?? "",
    DB_NAME: process.env.DB_NAME ?? "paint_ai_studio",
    DB_CONNECTION_LIMIT: num(process.env.DB_CONNECTION_LIMIT, 10),

    STORAGE_DRIVER: "local",
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT ?? "./storage",
    MAX_UPLOAD_BYTES: num(process.env.MAX_UPLOAD_BYTES, 15 * 1024 * 1024),
    MAX_IMAGE_DIMENSION: num(process.env.MAX_IMAGE_DIMENSION, 4096),

    AI_PROVIDER: process.env.AI_PROVIDER === "local" ? "local" : "gemini",

    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    GEMINI_VISION_MODEL: process.env.GEMINI_VISION_MODEL ?? "gemini-2.5-flash",
    GEMINI_IMAGE_MODEL:
      process.env.GEMINI_IMAGE_MODEL ?? "gemini-2.5-flash-image",

    OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
    OLLAMA_VISION_MODEL: process.env.OLLAMA_VISION_MODEL ?? "llava",
    OLLAMA_TEXT_MODEL: process.env.OLLAMA_TEXT_MODEL ?? "kimi-k2",
    LOCAL_IMAGE_SERVICE_URL:
      process.env.LOCAL_IMAGE_SERVICE_URL ?? "http://127.0.0.1:8088",

    AI_TASK_RATE_LIMIT_PER_HOUR: num(
      process.env.AI_TASK_RATE_LIMIT_PER_HOUR,
      30
    ),
    AI_WORKER_POLL_INTERVAL_MS: num(
      process.env.AI_WORKER_POLL_INTERVAL_MS,
      2000
    ),
  };

  return cached;
}
