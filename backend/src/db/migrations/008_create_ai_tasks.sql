-- Database-backed job queue for asynchronous AI processing (Section 34).
-- Can be swapped for BullMQ/Redis later without changing the service contract.
CREATE TABLE IF NOT EXISTS ai_tasks
(
    id                  CHAR(36) PRIMARY KEY,
    project_id          INT NOT NULL,
    source_revision_id  INT NOT NULL,

    task_type           VARCHAR(40) NOT NULL,
    instruction          TEXT NULL,
    surface_colors        JSON NULL,
    idempotency_key       VARCHAR(120) NULL,

    -- 'queued' | 'processing' | 'succeeded' | 'failed' | 'canceled'
    status              VARCHAR(20) NOT NULL DEFAULT 'queued',
    result_revision_id  INT NULL,

    failure_stage        VARCHAR(60) NULL,
    error_message         TEXT NULL,
    retryable            TINYINT(1) NULL,

    provider             VARCHAR(40) NULL,
    model                VARCHAR(80) NULL,

    queued_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,
    started_at          TIMESTAMP NULL,
    completed_at        TIMESTAMP NULL,

    CONSTRAINT fk_ai_tasks_project FOREIGN KEY (project_id)
        REFERENCES projects (id) ON DELETE CASCADE,
    CONSTRAINT fk_ai_tasks_source_revision FOREIGN KEY (source_revision_id)
        REFERENCES revisions (id),
    CONSTRAINT fk_ai_tasks_result_revision FOREIGN KEY (result_revision_id)
        REFERENCES revisions (id) ON DELETE SET NULL,
    CONSTRAINT uq_ai_tasks_idempotency UNIQUE (project_id, idempotency_key)
);

CREATE INDEX idx_ai_tasks_status ON ai_tasks (status);
CREATE INDEX idx_ai_tasks_project ON ai_tasks (project_id);
