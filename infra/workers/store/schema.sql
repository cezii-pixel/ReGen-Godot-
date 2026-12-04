-- ReGen Store additive package-file storage.
-- D1-backed immutable release packages. This path does not require R2 activation.
CREATE TABLE IF NOT EXISTS store_package_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  content TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(release_id,file_path)
);
CREATE INDEX IF NOT EXISTS idx_store_package_files_release
  ON store_package_files(release_id,file_path);
