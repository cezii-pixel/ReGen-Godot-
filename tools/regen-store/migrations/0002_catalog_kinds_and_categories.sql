ALTER TABLE assets
  ADD COLUMN item_kind TEXT NOT NULL DEFAULT 'asset'
  CHECK (item_kind IN ('asset', 'plugin'));

ALTER TABLE assets
  ADD COLUMN category TEXT NOT NULL DEFAULT 'General';

CREATE INDEX IF NOT EXISTS idx_assets_catalog_kind_category
  ON assets(status, item_kind, category, updated_at DESC);
