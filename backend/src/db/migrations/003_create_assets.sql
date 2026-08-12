CREATE TABLE IF NOT EXISTS assets
(
    id            INT AUTO_INCREMENT PRIMARY KEY,
    project_id    INT NOT NULL,
    original_path VARCHAR(500) NOT NULL,
    width         INT NOT NULL,
    height        INT NOT NULL,
    mime_type     VARCHAR(100) NOT NULL,
    byte_size     INT UNSIGNED NOT NULL,
    checksum_sha256 CHAR(64) NULL,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,

    CONSTRAINT fk_assets_project FOREIGN KEY (project_id)
        REFERENCES projects (id) ON DELETE CASCADE
);

CREATE INDEX idx_assets_project ON assets (project_id);
