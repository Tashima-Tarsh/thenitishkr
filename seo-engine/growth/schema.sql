CREATE TABLE IF NOT EXISTS trend_samples (
 source TEXT NOT NULL, kind TEXT NOT NULL, market TEXT NOT NULL, normalized TEXT NOT NULL,
 keyword TEXT NOT NULL, bucket TEXT NOT NULL, observed_at TEXT NOT NULL, metric INTEGER,
 source_url TEXT, event_at TEXT,
 PRIMARY KEY (source,market,normalized,bucket)
);
CREATE INDEX IF NOT EXISTS idx_trend_observed ON trend_samples(observed_at);
CREATE TABLE IF NOT EXISTS source_runs (
 source TEXT NOT NULL, bucket TEXT NOT NULL, state TEXT NOT NULL, items INTEGER NOT NULL,
 checked_at TEXT NOT NULL, error TEXT, PRIMARY KEY(source,bucket)
);
CREATE INDEX IF NOT EXISTS idx_source_checked ON source_runs(checked_at);
CREATE TABLE IF NOT EXISTS page_inventory (
 url TEXT PRIMARY KEY, title TEXT NOT NULL, indexable INTEGER NOT NULL, is_article INTEGER NOT NULL,
 entities TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS opportunities (
 normalized TEXT NOT NULL, url TEXT NOT NULL, keyword TEXT NOT NULL, score INTEGER NOT NULL,
 source TEXT NOT NULL, kind TEXT NOT NULL, evidence TEXT NOT NULL, entities TEXT NOT NULL,
 hashtag TEXT NOT NULL, primary_page INTEGER NOT NULL, overlap_count INTEGER NOT NULL,
 observed_metric INTEGER, updated_at TEXT NOT NULL, state TEXT NOT NULL,
 PRIMARY KEY(normalized,url)
);
CREATE INDEX IF NOT EXISTS idx_opportunity_updated ON opportunities(updated_at);
CREATE TABLE IF NOT EXISTS content_gaps (
 normalized TEXT PRIMARY KEY, keyword TEXT NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
 state TEXT NOT NULL, reason TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS search_metrics (
 window_end TEXT NOT NULL, window_start TEXT NOT NULL, query TEXT NOT NULL, page TEXT NOT NULL,
 clicks INTEGER NOT NULL, impressions INTEGER NOT NULL, ctr REAL NOT NULL, position REAL NOT NULL,
 checked_at TEXT NOT NULL, PRIMARY KEY(window_end,query,page)
);
CREATE INDEX IF NOT EXISTS idx_search_window ON search_metrics(window_end);
CREATE TABLE IF NOT EXISTS indexing_status (
 url TEXT PRIMARY KEY, state TEXT NOT NULL, coverage TEXT, google_canonical TEXT, last_crawl TEXT, checked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS growth_runs (
 run_id TEXT PRIMARY KEY, started_at TEXT NOT NULL, checked_pages INTEGER NOT NULL, indexable INTEGER NOT NULL,
 articles INTEGER NOT NULL, candidates INTEGER NOT NULL, mapped INTEGER NOT NULL, gaps INTEGER NOT NULL,
 successful_sources INTEGER NOT NULL, failed_sources INTEGER NOT NULL, state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_growth_started ON growth_runs(started_at);
CREATE TABLE IF NOT EXISTS trend_velocity (
 normalized TEXT NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL, keyword TEXT NOT NULL,
 recent_metric INTEGER, previous_metric INTEGER, delta_percent REAL,
 recent_observations INTEGER NOT NULL, previous_observations INTEGER NOT NULL,
 state TEXT NOT NULL, checked_at TEXT NOT NULL, PRIMARY KEY(normalized,source)
);
CREATE TABLE IF NOT EXISTS page_keywords (
 url TEXT NOT NULL, normalized TEXT NOT NULL, keyword TEXT NOT NULL, method TEXT NOT NULL,
 score REAL NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(url,normalized)
);
CREATE INDEX IF NOT EXISTS idx_page_keywords_updated ON page_keywords(updated_at);
