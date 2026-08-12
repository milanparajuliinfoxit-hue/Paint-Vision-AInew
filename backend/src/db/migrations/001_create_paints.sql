-- Authoritative paint catalog. This table's shape is fixed by business requirements;
-- do not add AI-related columns here. `paints.id` is the only valid identity for a color.
CREATE TABLE IF NOT EXISTS paints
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

    hex_value    VARCHAR(7)
        AS (
            CONCAT(
                '#',
                LPAD(HEX(r_value), 2, '0'),
                LPAD(HEX(g_value), 2, '0'),
                LPAD(HEX(b_value), 2, '0')
            )
        ) STORED,

    is_deleted   TINYINT(1) DEFAULT 0 NOT NULL,

    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,
    updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_color_code UNIQUE (color_code)
);

CREATE INDEX idx_color_name
ON paints (color_name);
