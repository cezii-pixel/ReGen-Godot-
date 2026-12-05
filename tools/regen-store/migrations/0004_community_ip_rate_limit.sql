ALTER TABLE community_posts ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_community_posts_ip_created ON community_posts(ip_hash, created_at);
