CREATE TABLE IF NOT EXISTS revision_surface_colors
(
    id          INT AUTO_INCREMENT PRIMARY KEY,
    revision_id INT NOT NULL,
    surface_key VARCHAR(60) NOT NULL,
    paint_id    INT NOT NULL,

    CONSTRAINT fk_rsc_revision FOREIGN KEY (revision_id)
        REFERENCES revisions (id) ON DELETE CASCADE,
    CONSTRAINT fk_rsc_paint FOREIGN KEY (paint_id)
        REFERENCES paints (id),
    CONSTRAINT uq_revision_surface UNIQUE (revision_id, surface_key)
);

CREATE INDEX idx_rsc_paint ON revision_surface_colors (paint_id);
