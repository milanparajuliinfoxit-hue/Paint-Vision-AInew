import express, { type Express } from "express";
import cors from "cors";
import { pinoHttp } from "pino-http";
import path from "node:path";
import type { AppContext } from "./context.js";
import { buildRouter } from "./routes/index.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";

export function createApp(ctx: AppContext): Express {
  const app = express();

  app.use(pinoHttp({ logger }));
  app.use(cors({ origin: ctx.env.CORS_ORIGIN }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Served files are generated/uploaded images only - never source code or
  // application config lives under the storage root.
  app.use("/files", express.static(path.resolve(ctx.env.STORAGE_LOCAL_ROOT)));

  app.use("/api", buildRouter(ctx));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
