export const SANDGLASS_SCHEMA_V1 = [
  `CREATE TABLE IF NOT EXISTS sandglass_kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
] as const;
