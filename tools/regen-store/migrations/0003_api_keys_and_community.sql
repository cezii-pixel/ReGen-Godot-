-- Public ReGen API keys and Community discussion data.
CREATE TABLE IF NOT EXISTS api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Developer key',
  issuer_hash TEXT NOT NULL,
  daily_limit INTEGER NOT NULL DEFAULT 30,
  daily_used INTEGER NOT NULL DEFAULT 0,
  usage_day TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_api_keys_issuer_created ON api_keys(issuer_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON api_keys(key_prefix);

CREATE TABLE IF NOT EXISTS community_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS community_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES community_topics(id),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'Community member',
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_posts_topic_created ON community_posts(topic_id, status, created_at DESC);

INSERT OR IGNORE INTO community_topics (slug,name,description,sort_order) VALUES
('announcements','Announcements','Official ReGen news, releases and maintenance notes.',1),
('showcase','Game Showcase','Share playable builds, screenshots and development progress.',2),
('help','Help & Support','Ask questions and get help from other creators.',3),
('tutorials','Tutorials','Guides, workflows, scripts and learning resources.',4),
('assets-plugins','Assets & Plugins','Discuss plugins, models, materials, audio and tools.',5),
('feedback','Ideas & Feedback','Suggest improvements for ReGen Engine and its ecosystem.',6);
