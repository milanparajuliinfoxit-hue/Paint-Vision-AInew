# Database

MySQL 8 (or MariaDB 10.11+ — see note below). Migrations are plain `.sql` files in `backend/src/db/migrations/`, applied in filename order by `backend/src/db/migrate.ts`, tracked in a `schema_migrations` table. There is no down-migration tooling; this is a forward-only greenfield schema, consistent with the project having no legacy state to reconcile.

Run with `npm run migrate` (from the repo root, or `--workspace backend`).

## `paints` — the authoritative catalog

This table's shape is **fixed by the spec** (Section 12) and must not be altered to accommodate AI features:

```sql
CREATE TABLE paints
(
    id           INT AUTO_INCREMENT PRIMARY KEY,
    s_id         INT NULL,
    color_code   VARCHAR(50) NOT NULL,
    color_name   VARCHAR(150) NOT NULL,
    tenprotect   TINYINT(1) DEFAULT 0 NOT NULL,
    brightshine  TINYINT(1) DEFAULT 0 NOT NULL,
    colorfuleco  TINYINT(1) DEFAULT 0 NOT NULL,
    jotashield   TINYINT(1) DEFAULT 0 NOT NULL,
    majestic     TINYINT(1) DEFAULT 0 NOT NULL,
    sevenprotect TINYINT(1) DEFAULT 0 NOT NULL,
    surprised    TINYINT(1) DEFAULT 0 NOT NULL,
    r_value      SMALLINT UNSIGNED NOT NULL,
    g_value      SMALLINT UNSIGNED NOT NULL,
    b_value      SMALLINT UNSIGNED NOT NULL,
    hex_value    VARCHAR(7) AS (CONCAT('#', LPAD(HEX(r_value),2,'0'),
                                        LPAD(HEX(g_value),2,'0'),
                                        LPAD(HEX(b_value),2,'0'))) STORED,
    is_deleted   TINYINT(1) DEFAULT 0 NOT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,
    updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_color_code UNIQUE (color_code)
);
CREATE INDEX idx_color_name ON paints (color_name);
```

`hex_value` is a **generated/stored column** — the database computes it from `r_value`/`g_value`/`b_value`, so it is never stored redundantly or allowed to drift from the RGB values. Verified against a live MariaDB 10.11 instance during development (`SELECT id, color_code, color_name, hex_value FROM paints` correctly returns e.g. `#EFE4CD` for `r=239,g=228,b=205`).

Every other table that needs a color stores `paint_id INT` with a foreign key to `paints.id` — **never** a raw hex string as the identity of a color (Section 31). Hex/RGB are always resolved from the catalog at read time.

## New-project tables

### `projects`
```sql
id, name, status ENUM('active','archived'), created_at, updated_at
```

### `assets`
One uploaded source photo per row (a project can have more than one over time, though the current UI works with the first).
```sql
id, project_id -> projects.id, original_path, width, height, mime_type,
byte_size, checksum_sha256, created_at
```

### `revisions`
Every AI operation *and* every meaningful state change creates one of these (Section 18). `task_type` distinguishes `upload`, `understand`, `prepare`, `remove-objects`, `visualize-paint`, `change-color`, `restore`.
```sql
id, project_id, asset_id, parent_revision_id -> revisions.id (nullable, self-referencing),
task_type, source_path, result_path, user_instruction,
prompt_metadata JSON, detected_surfaces JSON,
status ('pending'|'processing'|'succeeded'|'failed'), failure_stage, error_message,
provider, model, label, created_at
```
`prompt_metadata` stores the resolved paint IDs, surface keys, prompt version, and whether an override attempt was flagged — full traceability from a generated image back to the exact catalog colors and instruction that produced it (Section 22).

### `revision_surface_colors`
The explicit, queryable link between a revision and the catalog colors used to produce it.
```sql
id, revision_id -> revisions.id, surface_key, paint_id -> paints.id
UNIQUE (revision_id, surface_key)
```

### `layers`
The editable representation (Section 9's "Representation B"). One row per surface being manually controlled on top of a revision.
```sql
id, project_id, revision_id, surface_key, paint_id -> paints.id (nullable),
mask_path, opacity DECIMAL(4,3), visible, locked, z_index, created_at, updated_at
```

### `history_entries`
Append-only audit log backing undo/redo reconstruction (Section 18, 27). `sequence` is a per-project monotonically increasing cursor.
```sql
id, project_id, action_type, payload JSON, sequence, created_at
UNIQUE (project_id, sequence)
```

### `ai_tasks`
The DB-backed async job queue (Section 34). `id` is a UUID (matches the async task-id contract in Section 33), not an auto-increment int, so task IDs are safe to expose to the frontend without leaking sequence information.
```sql
id CHAR(36), project_id, source_revision_id -> revisions.id,
task_type, instruction, surface_colors JSON, idempotency_key,
status ('queued'|'processing'|'succeeded'|'failed'|'canceled'),
result_revision_id -> revisions.id (nullable),
failure_stage, error_message, retryable,
provider, model, queued_at, started_at, completed_at
UNIQUE (project_id, idempotency_key)
```

## Entity relationships

```
projects 1──* assets
projects 1──* revisions ──* revision_surface_colors ──1 paints
   revisions self-references via parent_revision_id (revision chain)
projects 1──* layers ──1 paints (nullable)
   layers *──1 revisions
projects 1──* history_entries
projects 1──* ai_tasks ──1 revisions (source), ──1 revisions (result, nullable)
```

## Why MariaDB was used for verification, not MySQL 8 itself

The sandboxed development environment could not reach the Ubuntu `mysql-8.0` package mirror (persistent `404`s from `security.ubuntu.com`, unrelated to this project). `mariadb-server` 10.11 was installable and was used to run every migration and the full integration test suite for real, rather than skip database verification entirely. MariaDB 10.11 supports everything this schema needs — generated/stored columns, `JSON` columns, `ON UPDATE CURRENT_TIMESTAMP`, foreign keys — and the driver (`mysql2`) speaks the MySQL wire protocol MariaDB implements. The migrations use no MySQL-8-only syntax. Before a production deployment, re-run `npm run migrate && npm run test:backend` against your actual MySQL 8 instance to confirm — this is a reasonable, disclosed substitution, not an assumption papered over.
