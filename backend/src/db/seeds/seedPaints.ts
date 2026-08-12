import { loadEnv } from "../../config/env.js";
import { createPool } from "../pool.js";

/**
 * Representative catalog seed for local development and demos.
 * Production catalogs are loaded from the dealer's real paints table -
 * this seed exists only so the app is usable out of the box.
 */
const SEED_PAINTS: Array<{
  color_code: string;
  color_name: string;
  r: number;
  g: number;
  b: number;
  lines: Partial<
    Record<
      | "tenprotect"
      | "brightshine"
      | "colorfuleco"
      | "jotashield"
      | "majestic"
      | "sevenprotect"
      | "surprised",
      boolean
    >
  >;
}> = [
  { color_code: "AD-101", color_name: "Adagio", r: 0xef, g: 0xe4, b: 0xcd, lines: { jotashield: true, majestic: true } },
  { color_code: "AB-245", color_name: "Abyss", r: 0x68, g: 0x6e, b: 0x6d, lines: { jotashield: true } },
  { color_code: "AN-392", color_name: "African Night", r: 0x31, g: 0x42, b: 0x57, lines: { majestic: true } },
  { color_code: "IV-010", color_name: "Soft Ivory", r: 0xf5, g: 0xf0, b: 0xe1, lines: { brightshine: true, colorfuleco: true } },
  { color_code: "CG-330", color_name: "Charcoal Grey", r: 0x3a, g: 0x3a, b: 0x3c, lines: { tenprotect: true } },
  { color_code: "TC-118", color_name: "Terracotta Clay", r: 0xb5, g: 0x65, b: 0x1b, lines: { jotashield: true } },
  { color_code: "SB-205", color_name: "Sky Blue Wash", r: 0xa9, g: 0xc6, b: 0xd9, lines: { colorfuleco: true } },
  { color_code: "OW-001", color_name: "Ocean White", r: 0xf7, g: 0xf7, b: 0xf2, lines: { brightshine: true } },
  { color_code: "FG-410", color_name: "Forest Green", r: 0x2d, g: 0x4a, b: 0x2f, lines: { sevenprotect: true } },
  { color_code: "MR-512", color_name: "Muted Rust", r: 0x8b, g: 0x4a, b: 0x38, lines: { majestic: true } },
  { color_code: "SG-077", color_name: "Slate Grey", r: 0x59, g: 0x63, b: 0x66, lines: { jotashield: true, tenprotect: true } },
  { color_code: "WC-900", color_name: "Warm Cream", r: 0xf0, g: 0xe2, b: 0xc0, lines: { colorfuleco: true, brightshine: true } },
  { color_code: "DB-620", color_name: "Deep Blue", r: 0x1c, g: 0x2b, b: 0x4a, lines: { majestic: true } },
  { color_code: "PW-003", color_name: "Pure White", r: 0xff, g: 0xff, b: 0xfa, lines: { brightshine: true, colorfuleco: true, jotashield: true } },
  { color_code: "ES-215", color_name: "Espresso Brown", r: 0x3e, g: 0x2b, b: 0x23, lines: { sevenprotect: true } },
];

async function main() {
  const env = loadEnv();
  const pool = createPool(env);

  for (const paint of SEED_PAINTS) {
    const flags = paint.lines;
    await pool.query(
      `INSERT INTO paints
        (color_code, color_name, r_value, g_value, b_value,
         tenprotect, brightshine, colorfuleco, jotashield, majestic, sevenprotect, surprised)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         color_name = VALUES(color_name),
         r_value = VALUES(r_value),
         g_value = VALUES(g_value),
         b_value = VALUES(b_value)`,
      [
        paint.color_code,
        paint.color_name,
        paint.r,
        paint.g,
        paint.b,
        flags.tenprotect ? 1 : 0,
        flags.brightshine ? 1 : 0,
        flags.colorfuleco ? 1 : 0,
        flags.jotashield ? 1 : 0,
        flags.majestic ? 1 : 0,
        flags.sevenprotect ? 1 : 0,
        flags.surprised ? 1 : 0,
      ]
    );
  }

  console.log(`[seed] upserted ${SEED_PAINTS.length} paints.`);
  await pool.end();
}

main().catch((err) => {
  console.error("[seed] failed:", err);
  process.exit(1);
});
