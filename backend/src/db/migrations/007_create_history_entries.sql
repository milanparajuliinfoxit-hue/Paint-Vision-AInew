CREATE TABLE IF NOT EXISTS history_entries
(
    id          INT AUTO_INCREMENT PRIMARY KEY,
    project_id  INT NOT NULL,
    -- 'layer-recolor' | 'mask-edit' | 'layer-visibility' | 'layer-order'
    -- | 'revision-restore' | 'revision-create'
    action_type VARCHAR(40) NOT NULL,
    payload     JSON NOT NULL,
    -- monotonically increasing per-project sequence used for undo/redo cursor
    sequence    INT NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,

    CONSTRAINT fk_history_project FOREIGN KEY (project_id)
        REFERENCES projects (id) ON DELETE CASCADE,
    CONSTRAINT uq_history_sequence UNIQUE (project_id, sequence)
);

CREATE INDEX idx_history_project ON history_entries (project_id);
