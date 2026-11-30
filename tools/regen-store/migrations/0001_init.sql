PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS publishers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  publisher_id INTEGER NOT NULL REFERENCES publishers(id),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  thumbnail TEXT NOT NULL DEFAULT '',
  license_type TEXT NOT NULL,
  license_url TEXT NOT NULL,
  reviews_score INTEGER NOT NULL DEFAULT 0,
  source_url TEXT NOT NULL DEFAULT '',
  asset_type TEXT NOT NULL DEFAULT 'asset' CHECK (asset_type IN ('asset', 'template')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  changes TEXT NOT NULL DEFAULT '',
  compat_min TEXT NOT NULL DEFAULT '4.3',
  compat_max TEXT NOT NULL DEFAULT '5.0',
  download_key TEXT NOT NULL UNIQUE,
  sha256 TEXT NOT NULL,
  stable INTEGER NOT NULL DEFAULT 1 CHECK (stable IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_tags (
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (asset_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_assets_status_updated ON assets(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_assets_publisher ON assets(publisher_id);
CREATE INDEX IF NOT EXISTS idx_releases_asset ON releases(asset_id, created_at DESC);

INSERT OR IGNORE INTO publishers (slug, name, verified) VALUES ('reg en-team', 'ReGen Team', 1);
INSERT OR IGNORE INTO tags (slug, display_name) VALUES
  ('3d', '3D'),
  ('2d', '2D'),
  ('animation', 'Animation'),
  ('tools', 'Tools'),
  ('shaders', 'Shaders'),
  ('templates', 'Templates'),
  ('mobile', 'Mobile');
