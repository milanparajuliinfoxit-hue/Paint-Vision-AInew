CREATE TABLE IF NOT EXISTS revisions
(
    id                 INT AUTO_INCREMENT PRIMARY KEY,
    project_id         INT NOT NULL,
    asset_id           INT NOT NULL,
    parent_revision_id INT NULL,

    -- 'upload' | 'understand' | 'prepare' | 'remove-objects' | 'visualize-paint'
    -- | 'change-color' | 'restore' | 'manual-edit'
    task_type          VARCHAR(40) NOT NULL,

    source_path        VARCHAR(500) NULL,
    result_path        VARCHAR(500) NULL,

    user_instruction    TEXT NULL,
    prompt_metadata      JSON NULL,
    detected_surfaces    JSON NULL,

    -- 'pending' | 'processing' | 'succeeded' | 'failed'
    status             VARCHAR(20) NOT NULL DEFAULT 'succeeded',
    failure_stage       VARCHAR(60) NULL,
    error_message        TEXT NULL,

    provider            VARCHAR(40) NULL,
    model               VARCHAR(80) NULL,

    label                VARCHAR(255) NULL,

    created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,

    CONSTRAINT fk_revisions_project FOREIGN KEY (project_id)
        REFERENCES projects (id) ON DELETE CASCADE,
    CONSTRAINT fk_revisions_asset FOREIGN KEY (asset_id)
        REFERENCES assets (id) ON DELETE CASCADE,
    CONSTRAINT fk_revisions_parent FOREIGN KEY (parent_revision_id)
        REFERENCES revisions (id) ON DELETE SET NULL
);

CREATE INDEX idx_revisions_project ON revisions (project_id);
CREATE INDEX idx_revisions_parent ON revisions (parent_revision_id);
