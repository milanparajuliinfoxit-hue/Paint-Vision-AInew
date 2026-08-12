CREATE TABLE IF NOT EXISTS layers
(
    id          INT AUTO_INCREMENT PRIMARY KEY,
    project_id  INT NOT NULL,
    revision_id INT NOT NULL,
    surface_key VARCHAR(60) NOT NULL,
    paint_id    INT NULL,
    mask_path   VARCHAR(500) NULL,
    opacity     DECIMAL(4,3) NOT NULL DEFAULT 1.000,
    visible     TINYINT(1) NOT NULL DEFAULT 1,
    locked      TINYINT(1) NOT NULL DEFAULT 0,
    z_index     INT NOT NULL DEFAULT 0,

    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_layers_project FOREIGN KEY (project_id)
        REFERENCES projects (id) ON DELETE CASCADE,
    CONSTRAINT fk_layers_revision FOREIGN KEY (revision_id)
        REFERENCES revisions (id) ON DELETE CASCADE,
    CONSTRAINT fk_layers_paint FOREIGN KEY (paint_id)
        REFERENCES paints (id)
);

CREATE INDEX idx_layers_project ON layers (project_id);
CREATE INDEX idx_layers_revision ON layers (revision_id);
