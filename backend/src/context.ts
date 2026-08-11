import { loadEnv, type Env } from "./config/env.js";
import { createPool, type DbPool } from "./db/pool.js";
import { createLocalStorageService, type StorageService } from "./storage/storageService.js";

/**
 * A single dependency bag threaded through repositories/services/controllers.
 * Keeps modules testable (pass a fake pool/storage) without a DI framework.
 */
export interface AppContext {
  env: Env;
  db: DbPool;
  storage: StorageService;
}

let singleton: AppContext | null = null;

export function createAppContext(): AppContext {
  const env = loadEnv();
  return {
    env,
    db: createPool(env),
    storage: createLocalStorageService(env),
  };
}

export function getAppContext(): AppContext {
  if (!singleton) singleton = createAppContext();
  return singleton;
}
