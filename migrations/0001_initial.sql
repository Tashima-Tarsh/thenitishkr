-- THENITISHKR Advanced AI Newsroom CMS
-- Migration 0001: Initial SQLite / Cloudflare D1 compatible schema
-- All timestamps are stored in UTC ISO-8601 format.

CREATE TABLE IF NOT EXISTS _migrations (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'editor',
  auth_provider TEXT NOT NULL DEFAULT 'clerk',
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('en-IN', 'hi-IN')),
  type TEXT NOT NULL CHECK (type IN ('NewsArticle', 'AnalysisNewsArticle', 'OpinionNewsArticle', 'Article')),
  section TEXT NOT NULL DEFAULT 'Investigation',
  title TEXT NOT NULL,
  seo_title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  schema_version INTEGER NOT NULL DEFAULT 2,
  current_version_id TEXT,
  published_at TEXT,
  modified_at TEXT,
  github_sha TEXT,
  canonical_url TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_articles_slug ON articles(slug);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status);
CREATE INDEX IF NOT EXISTS idx_articles_lang ON articles(lang);

CREATE TABLE IF NOT EXISTS article_versions (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL,
  content_markdown TEXT NOT NULL DEFAULT '',
  content_html TEXT NOT NULL DEFAULT '',
  revision_hash TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_article_versions_article ON article_versions(article_id, version_number DESC);

CREATE TABLE IF NOT EXISTS article_translations (
  id TEXT PRIMARY KEY,
  source_article_id TEXT NOT NULL,
  target_article_id TEXT,
  source_slug TEXT NOT NULL,
  target_slug TEXT NOT NULL,
  source_lang TEXT NOT NULL,
  target_lang TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  source_revision_hash TEXT NOT NULL DEFAULT '',
  translated_from_hash TEXT NOT NULL DEFAULT '',
  is_outdated INTEGER NOT NULL DEFAULT 0,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_translations_slugs ON article_translations(source_slug, target_slug);

CREATE TABLE IF NOT EXISTS article_drafts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en-IN',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  schema_version INTEGER NOT NULL DEFAULT 2,
  payload_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  is_trashed INTEGER NOT NULL DEFAULT 0,
  trashed_at TEXT,
  owner_email TEXT NOT NULL DEFAULT '',
  last_autosaved_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drafts_slug ON article_drafts(slug);
CREATE INDEX IF NOT EXISTS idx_drafts_status ON article_drafts(status, is_trashed);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  storage_key TEXT UNIQUE NOT NULL,
  public_url TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'general',
  tags_json TEXT NOT NULL DEFAULT '[]',
  photographer TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  copyright_info TEXT NOT NULL DEFAULT '',
  licence TEXT NOT NULL DEFAULT '',
  alt_en TEXT NOT NULL DEFAULT '',
  alt_hi TEXT NOT NULL DEFAULT '',
  caption_en TEXT NOT NULL DEFAULT '',
  caption_hi TEXT NOT NULL DEFAULT '',
  provenance TEXT NOT NULL DEFAULT 'original',
  is_ai_generated INTEGER NOT NULL DEFAULT 0,
  exif_stripped INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_sha256 ON media_assets(sha256);
CREATE INDEX IF NOT EXISTS idx_media_folder ON media_assets(folder);

CREATE TABLE IF NOT EXISTS media_variants (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL,
  preset TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  public_url TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (media_id) REFERENCES media_assets(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_media_variants_media ON media_variants(media_id);

CREATE TABLE IF NOT EXISTS research_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  storage_key TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  source_category TEXT NOT NULL DEFAULT 'official_record',
  collection_name TEXT NOT NULL DEFAULT 'General',
  tags_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'publishable', 'redacted')),
  credibility_rating TEXT NOT NULL DEFAULT 'unverified',
  credibility_notes TEXT NOT NULL DEFAULT '',
  extraction_method TEXT NOT NULL DEFAULT 'none',
  verification_status TEXT NOT NULL DEFAULT 'pending',
  ai_authorized INTEGER NOT NULL DEFAULT 0,
  document_date TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_visibility ON research_documents(visibility);
CREATE INDEX IF NOT EXISTS idx_research_sha256 ON research_documents(sha256);

CREATE TABLE IF NOT EXISTS research_pages (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  extracted_text TEXT NOT NULL DEFAULT '',
  ocr_language TEXT NOT NULL DEFAULT 'eng',
  ocr_confidence REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (document_id) REFERENCES research_documents(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_research_pages_doc ON research_pages(document_id, page_number);

CREATE TABLE IF NOT EXISTS evidence_references (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  document_id TEXT NOT NULL,
  page_number INTEGER NOT NULL DEFAULT 1,
  excerpt TEXT NOT NULL,
  claim_text TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  extraction_method TEXT NOT NULL DEFAULT 'manual',
  verification_status TEXT NOT NULL DEFAULT 'verified',
  created_at TEXT NOT NULL,
  FOREIGN KEY (document_id) REFERENCES research_documents(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_evidence_article ON evidence_references(article_slug);

CREATE TABLE IF NOT EXISTS article_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'public_record',
  url TEXT NOT NULL DEFAULT '',
  credibility TEXT NOT NULL DEFAULT 'primary',
  notes TEXT NOT NULL DEFAULT '',
  contact_redacted INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS editorial_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  style_characteristics_json TEXT NOT NULL,
  sample_slugs_json TEXT NOT NULL DEFAULT '[]',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_jobs (
  id TEXT PRIMARY KEY,
  task_type TEXT NOT NULL,
  model TEXT NOT NULL,
  provider_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_created ON ai_jobs(created_at DESC);

CREATE TABLE IF NOT EXISTS seo_audits (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en-IN',
  seo_score INTEGER NOT NULL DEFAULT 0,
  aeo_score INTEGER NOT NULL DEFAULT 0,
  geo_score INTEGER NOT NULL DEFAULT 0,
  discover_score INTEGER NOT NULL DEFAULT 0,
  issues_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_seo_audits_slug ON seo_audits(article_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS publication_jobs (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  status TEXT NOT NULL,
  commit_sha TEXT NOT NULL DEFAULT '',
  pr_number INTEGER,
  pr_url TEXT NOT NULL DEFAULT '',
  ci_run_id TEXT NOT NULL DEFAULT '',
  ci_status TEXT NOT NULL DEFAULT '',
  deploy_url TEXT NOT NULL DEFAULT '',
  live_verified_at TEXT,
  error_message TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pub_jobs_slug ON publication_jobs(article_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS indexing_events (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  url TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  http_status INTEGER,
  response_json TEXT NOT NULL DEFAULT '{}',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_indexing_slug ON indexing_events(article_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  metrics_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS distribution_jobs (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  channel TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  scheduled_at_utc TEXT,
  published_at_utc TEXT,
  external_post_id TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dist_slug ON distribution_jobs(article_slug);

CREATE TABLE IF NOT EXISTS scheduled_publications (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  draft_id TEXT NOT NULL,
  scheduled_at_utc TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status TEXT NOT NULL DEFAULT 'SCHEDULED',
  last_error TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sched_status ON scheduled_publications(status, scheduled_at_utc);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
