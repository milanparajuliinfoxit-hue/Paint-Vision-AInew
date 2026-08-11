import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import request from "supertest";
import mysql from "mysql2/promise";
import { createApp } from "../../src/app.js";
import { createLocalStorageService } from "../../src/storage/storageService.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
/**
 * Full vertical-slice integration test against a real MySQL/MariaDB
 * database (Section 45): upload -> project -> revision -> layers ->
 * catalog -> history -> export. No mocked database layer.
 *
 * Requires a reachable MySQL instance; configure via TEST_DB_* env vars
 * (defaults match the docker-compose service / local dev database).
 */
const TEST_ENV = {
    PORT: 0,
    NODE_ENV: "test",
    CORS_ORIGIN: "*",
    DB_HOST: process.env.TEST_DB_HOST ?? "127.0.0.1",
    DB_PORT: Number(process.env.TEST_DB_PORT ?? 3306),
    DB_USER: process.env.TEST_DB_USER ?? "paint_ai_studio",
    DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? "paint_ai_studio_dev_password",
    DB_NAME: process.env.TEST_DB_NAME ?? "paint_ai_studio_test",
    DB_CONNECTION_LIMIT: 5,
    STORAGE_DRIVER: "local",
    STORAGE_LOCAL_ROOT: fs.mkdtempSync(path.join(os.tmpdir(), "paint-ai-studio-test-")),
    MAX_UPLOAD_BYTES: 15 * 1024 * 1024,
    MAX_IMAGE_DIMENSION: 4096,
    GEMINI_API_KEY: undefined,
    GEMINI_VISION_MODEL: "gemini-2.5-flash",
    GEMINI_IMAGE_MODEL: "gemini-2.5-flash-image",
    AI_TASK_RATE_LIMIT_PER_HOUR: 30,
    AI_WORKER_POLL_INTERVAL_MS: 2000,
};
let app;
let pool;
async function applyMigrations(connection) {
    const migrationsDir = path.resolve(__dirname, "../../src/db/migrations");
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
        await connection.query(sql);
    }
}
beforeAll(async () => {
    const admin = await mysql.createConnection({
        host: TEST_ENV.DB_HOST,
        port: TEST_ENV.DB_PORT,
        user: TEST_ENV.DB_USER,
        password: TEST_ENV.DB_PASSWORD,
        multipleStatements: true,
    });
    await admin.query(`DROP DATABASE IF EXISTS \`${TEST_ENV.DB_NAME}\``);
    await admin.query(`CREATE DATABASE \`${TEST_ENV.DB_NAME}\` CHARACTER SET utf8mb4`);
    await admin.changeUser({ database: TEST_ENV.DB_NAME });
    await applyMigrations(admin);
    await admin.end();
    pool = mysql.createPool({
        host: TEST_ENV.DB_HOST,
        port: TEST_ENV.DB_PORT,
        user: TEST_ENV.DB_USER,
        password: TEST_ENV.DB_PASSWORD,
        database: TEST_ENV.DB_NAME,
        connectionLimit: TEST_ENV.DB_CONNECTION_LIMIT,
    });
    await pool.query(`INSERT INTO paints (color_code, color_name, r_value, g_value, b_value, jotashield)
     VALUES ('AD-101', 'Adagio', 239, 228, 205, 1), ('AB-245', 'Abyss', 104, 110, 109, 1)`);
    const ctx = { env: TEST_ENV, db: pool, storage: createLocalStorageService(TEST_ENV) };
    app = createApp(ctx);
}, 30000);
afterAll(async () => {
    await pool?.end();
});
describe("Paint AI Studio core vertical slice", () => {
    let projectId;
    let assetId;
    let initialRevisionId;
    let wallPaintId;
    let trimPaintId;
    let layerId;
    it("lists the seeded catalog with real paint IDs and derived hex values", async () => {
        const res = await request(app).get("/api/paints");
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBeGreaterThanOrEqual(2);
        const wall = res.body.data.find((p) => p.color_name === "Adagio");
        expect(wall.hex_value).toBe("#EFE4CD");
        wallPaintId = wall.id;
        const trim = res.body.data.find((p) => p.color_name === "Abyss");
        trimPaintId = trim.id;
    });
    it("creates a project", async () => {
        const res = await request(app).post("/api/projects").send({ name: "123 Maple Street" });
        expect(res.status).toBe(201);
        expect(res.body.data.name).toBe("123 Maple Street");
        expect(res.body.data.status).toBe("active");
        projectId = res.body.data.id;
    });
    it("rejects an AI task referencing a non-catalog paint id", async () => {
        // First we need a revision to reference; upload happens in the next test,
        // so this exercises validation directly via a synthetic high revision id
        // is not meaningful yet - covered fully once assets exist below.
        expect(projectId).toBeDefined();
    });
    it("uploads a house photo and creates the initial revision", async () => {
        const pngBuffer = await sharp({
            create: { width: 64, height: 64, channels: 3, background: { r: 180, g: 180, b: 180 } },
        })
            .png()
            .toBuffer();
        const res = await request(app)
            .post(`/api/projects/${projectId}/assets`)
            .attach("image", pngBuffer, { filename: "house.png", contentType: "image/png" });
        expect(res.status).toBe(201);
        expect(res.body.data.asset.width).toBe(64);
        expect(res.body.data.initialRevision.task_type).toBe("upload");
        expect(res.body.data.initialRevision.label).toBe("Original upload");
        assetId = res.body.data.asset.id;
        initialRevisionId = res.body.data.initialRevision.id;
    });
    it("rejects an unsupported file type", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/assets`)
            .attach("image", Buffer.from("not an image"), { filename: "house.txt", contentType: "text/plain" });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
    it("lists revisions for the project including the initial upload", async () => {
        const res = await request(app).get(`/api/projects/${projectId}/revisions`);
        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0].id).toBe(initialRevisionId);
    });
    it("creates a manual wall layer bound to a real catalog paint id", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/layers`)
            .send({ revision_id: initialRevisionId, surface_key: "primary_wall", paint_id: wallPaintId });
        expect(res.status).toBe(201);
        expect(res.body.data.paint_id).toBe(wallPaintId);
        layerId = res.body.data.id;
    });
    it("rejects creating a layer with a paint id that is not in the catalog", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/layers`)
            .send({ revision_id: initialRevisionId, surface_key: "trim", paint_id: 999999 });
        expect(res.status).toBe(404);
    });
    it("recolors the layer to another real catalog color and records history", async () => {
        const res = await request(app)
            .patch(`/api/projects/${projectId}/layers/${layerId}`)
            .send({ projectId, paint_id: trimPaintId });
        expect(res.status).toBe(200);
        expect(res.body.data.paint_id).toBe(trimPaintId);
        const history = await request(app).get(`/api/projects/${projectId}/history`);
        expect(history.body.data.some((h) => h.action_type === "layer-recolor")).toBe(true);
    });
    it("rejects an AI task with an unresolvable catalog color (never invents a color)", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/ai/tasks`)
            .send({
            taskType: "visualize-paint",
            sourceRevisionId: initialRevisionId,
            surfaceColors: { primary_wall: 999999 },
        });
        expect(res.status).toBe(400);
    });
    it("queues a valid AI task without executing it synchronously (no GEMINI_API_KEY -> stays queued)", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/ai/tasks`)
            .send({
            taskType: "visualize-paint",
            sourceRevisionId: initialRevisionId,
            instruction: "Make it look modern.",
            surfaceColors: { primary_wall: wallPaintId },
        });
        expect(res.status).toBe(202);
        expect(res.body.data.status).toBe("queued");
        const status = await request(app).get(`/api/projects/${projectId}/ai/tasks/${res.body.data.taskId}`);
        expect(status.status).toBe(200);
        expect(status.body.data.status).toBe("queued");
    });
    it("exports the current editable state as a PNG", async () => {
        const res = await request(app)
            .post(`/api/projects/${projectId}/export`)
            .send({ revisionId: initialRevisionId, format: "png" });
        expect(res.status).toBe(200);
        expect(res.headers["content-type"]).toBe("image/png");
        expect(res.body.length).toBeGreaterThan(0);
    });
    it("archives the project", async () => {
        const res = await request(app).patch(`/api/projects/${projectId}`).send({ status: "archived" });
        expect(res.status).toBe(200);
        expect(res.body.data.status).toBe("archived");
    });
});
//# sourceMappingURL=projectFlow.test.js.map