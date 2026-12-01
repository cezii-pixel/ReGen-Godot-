-- ReGen Community D1 schema
-- Database: regen-store
-- Apply to an empty database in this order. Existing data is preserved by CREATE IF NOT EXISTS.
-- Existing pre-social installs may need the two commented ALTER statements below.

CREATE TABLE IF NOT EXISTS community_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar_key TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','moderator','admin')),
  is_verified INTEGER NOT NULL DEFAULT 0 CHECK(is_verified IN (0,1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_sessions_user ON community_sessions(user_id,expires_at);

CREATE TABLE IF NOT EXISTS community_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES community_topics(id),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT 'Community member',
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_hash TEXT NOT NULL DEFAULT '',
  user_id TEXT REFERENCES community_users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_community_posts_latest ON community_posts(status,created_at DESC);

CREATE TABLE IF NOT EXISTS community_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Community member',
  body TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_id TEXT REFERENCES community_users(id) ON DELETE SET NULL,
  parent_id INTEGER REFERENCES community_comments(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id,status,created_at);

-- Legacy IP likes remain for compatibility with old posts.
CREATE TABLE IF NOT EXISTS community_likes (
  post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(post_id,ip_hash)
);

CREATE TABLE IF NOT EXISTS community_post_likes (
  post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(post_id,user_id)
);

CREATE TABLE IF NOT EXISTS community_comment_reactions (
  comment_id INTEGER NOT NULL REFERENCES community_comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(comment_id,user_id,emoji)
);

CREATE TABLE IF NOT EXISTS community_follows (
  follower_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(follower_id,following_id),
  CHECK(follower_id<>following_id)
);
CREATE INDEX IF NOT EXISTS idx_community_follows_following ON community_follows(following_id,created_at);

CREATE TABLE IF NOT EXISTS community_user_blocks (
  blocker_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(blocker_id,blocked_id),
  CHECK(blocker_id<>blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_community_user_blocks_blocked ON community_user_blocks(blocked_id,created_at);

CREATE TABLE IF NOT EXISTS community_room_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  media_id INTEGER,
  parent_id INTEGER REFERENCES community_room_messages(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_room_messages_latest ON community_room_messages(status,created_at DESC);

CREATE TABLE IF NOT EXISTS community_room_reactions (
  message_id INTEGER NOT NULL REFERENCES community_room_messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(message_id,user_id,emoji)
);

CREATE TABLE IF NOT EXISTS community_dm_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  user_b TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_a,user_b),
  CHECK(user_a<>user_b)
);

CREATE TABLE IF NOT EXISTS community_dm_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL REFERENCES community_dm_threads(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  media_id INTEGER,
  reply_to INTEGER REFERENCES community_dm_messages(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  edited_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_community_dm_messages ON community_dm_messages(thread_id,created_at);

CREATE TABLE IF NOT EXISTS community_dm_reactions (
  message_id INTEGER NOT NULL REFERENCES community_dm_messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(message_id,user_id,emoji)
);

CREATE TABLE IF NOT EXISTS community_moderation_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','room_message','dm_message','user')),
  target_id TEXT NOT NULL,
  reporter_id TEXT REFERENCES community_users(id) ON DELETE SET NULL,
  reporter_ip_hash TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','dismissed')),
  moderator_id TEXT REFERENCES community_users(id),
  moderator_reply TEXT NOT NULL DEFAULT '',
  resolution TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_moderation_queue ON community_moderation_reports(status,created_at DESC);

CREATE TABLE IF NOT EXISTS community_moderation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL REFERENCES community_users(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES community_users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_notifications_user ON community_notifications(user_id,read_at,created_at DESC);

CREATE TABLE IF NOT EXISTS community_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL REFERENCES community_users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  status TEXT NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','removed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_post_media (
  post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  media_id INTEGER NOT NULL REFERENCES community_media(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(post_id,media_id)
);

CREATE TABLE IF NOT EXISTS community_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  ip_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(post_id,ip_hash)
);

CREATE TABLE IF NOT EXISTS community_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS community_auth_attempts (
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_community_auth_attempts_ip ON community_auth_attempts(ip_hash,created_at);

-- For an older pre-social database only, run each missing column migration once:
-- ALTER TABLE community_posts ADD COLUMN user_id TEXT REFERENCES community_users(id) ON DELETE SET NULL;
-- ALTER TABLE community_comments ADD COLUMN user_id TEXT REFERENCES community_users(id) ON DELETE SET NULL;
-- ALTER TABLE community_comments ADD COLUMN parent_id INTEGER REFERENCES community_comments(id) ON DELETE CASCADE;
