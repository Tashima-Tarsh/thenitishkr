# Private growth intelligence (Cloudflare + GitHub only)

## Boundaries
- Public articles in `site/`, source locks, URLs, visible copy/layout, publication dates and all existing editorial safeguards are unchanged.
- The ordinary static release enriches only existing first-party article JSON-LD `mentions` with verified public body/headline entities. It adds no visible elements, hidden text, hashtag lists, trend lists, new public endpoints or invented associations. Existing metadata is preserved; no publication-date refresh.
- No growth database, query history, reports or rankings are copied to `dist/`, committed to the public repository or uploaded as Actions artifacts. The scheduled-only Worker has no routes or preview URL and its fetch handler responds 404. The D1 database is accessed via Cloudflare account controls only.
- Source vocabulary and TF-IDF are evidence based; scores are heuristic opportunities, not Google ranking scores or predictions. A new topic or substantive article revision remains an editorial decision. Private trend data does not directly cause Google to rank a page. Do not add unrelated trending terms to HTML or keyword meta tags.
- No AWS, paid keyword vendor, automated SERP scraping, proxy/CAPTCHA evasion, automatic social posting or automatic Google Indexing API submission. Existing IndexNow submits only genuine changed URLs after production checks.

## Schedule and sources

| Job | Interval | Data |
| --- | --- | --- |
| Cloudflare scheduled Worker | 15 min | Google Trends India RSS and Google News India RSS, capped |
| GitHub Actions | Six hours | Refresh RSS, regional/political/accountability news searches; rotate the complete public topic catalog through Google, Bing and DuckDuckGo autocomplete; Mastodon public global trending hashtags |
| GitHub Search Console (read-only OAuth or WIF) | Daily if enabled/verified | Read-only canonical indexing and 28-day finalized query/page metrics snapshots |
| Existing production release | On approved main change | Source-grounded entity JSON-LD, unchanged canonical publication pipeline, existing sitemap/IndexNow |
| Existing live site monitor | Daily | Canonicals, external-source rechecks, historical dispositions, archived media |

Google News headlines are only topic signals, not verified original reporting. Autocomplete is a suggestion, not search volume. The Google Trends RSS approximate-traffic field is optional and remains null when unavailable; percent change only where two comparable observed values exist. Mastodon public tags are global observations, never Google search demand or India-specific impressions. City/political monitoring queries are editorial seeds, not assertions of city-level trending status. X-specific trends require an authorized X data API; no paid X API call is attempted. Competitor content gaps are public news/topic gaps, not proprietary rival search rankings or backlink estimates.

The full private inventory includes noindex/retired pages for status review; only canonical sitemap HTML is eligible for opportunities. Article/keyword matching requires public visible evidence; no artificial associations. Per-page vocabulary includes heading/title, literal entities and source-weighted phrases. Opportunities store primary page, overlapping matches, exact evidence type, score, reason, relevant hashtag, source and observed metric. Unmatched core topics are editorial review gaps, not automatically published pages. Source health logs distinguish ok/partial/empty/blocked, and a run with no live data fails rather than falsely reporting success.

## Deployment and secrets

Existing Cloudflare Pages deployment stays in `.github/workflows/production.yml`. The independent `Private growth intelligence` workflow triggers automatically on main changes and on a 6-hour schedule; it has a credential-free PR test job.

Use the existing `CLOUDFLARE_ACCOUNT_ID` Actions variable and a dedicated `SEO_CLOUDFLARE_API_TOKEN` secret (D1 Write and Workers Scripts Edit, limited to this account). The deployment falls back to the existing authorized `CLOUDFLARE_API_TOKEN` if it already has those scopes. Do not broaden a token or upgrade a plan automatically. If the token lacks D1/Workers access, the deployment fails clearly; create a scoped token separately. The existing production environment may supply its secret. For the existing Search Console workflow without a production environment, supply the dedicated repository secret or another already-authorized repo token, without changing the WIF principal/permissions. Never expose secrets in logs, files, workflows or source.

On approved main push or workflow dispatch the job looks up an exact database name, `thenitishkr-growth-private`, creates it only if absent, applies idempotent schema statements and deploys a private scheduled-only Worker of the same name. A scheduled run never creates a new database. The workflow runs the first collection and writes aggregate counts only. No public route or Workers.dev URL. No plan upgrade or external paid APIs.

Search Console retains the exact read-only scope and `GSC_MONITOR_ENABLED` daily gate: configure read-only access and verify once before enabling. `GSC_AUTH_MODE=oauth` is the explicit fallback when the service account cannot be granted Search Console property access. Use a dedicated Google OAuth client with the verified owner's consent for only `https://www.googleapis.com/auth/webmasters.readonly`. Store the OAuth client ID, client secret and refresh token only in encrypted repository secrets `GSC_OAUTH_CLIENT_ID`, `GSC_OAUTH_CLIENT_SECRET` and `GSC_OAUTH_REFRESH_TOKEN`. OAuth consent can read the owner's verified Search Console properties; the code only accesses the exact thenitishkr.in property, never enumerates other properties, and filters noncanonical origins in private D1 ingestion. The workflow refreshes the short-lived token, checks property access before URL inspection, and fails closed on missing credentials or denied access. OAuth credentials must be revoked/rotated if compromised. No token, raw Google response or raw query rows are logged or published. To return to WIF, change the mode only after confirming property access and remove the OAuth credentials when no longer needed. Authentication or inspection errors remain errors. Raw GSC query/page rows are capped and stored privately; email-like strings, long number sequences and noncanonical origins are excluded.

## Operational verification

- GitHub Actions: verify successful `Private growth intelligence` deploy and collection; inspect the first aggregate live-source receipt, never infer from code alone.
- Cloudflare Workers & Pages: `thenitishkr-growth-private` Cron Triggers, workers.dev and preview URLs disabled, no routes. Check last Cron outcome.
- Cloudflare D1 account dashboard: open `thenitishkr-growth-private` and use private console queries, e.g.:
  ```sql
  SELECT * FROM growth_runs ORDER BY started_at DESC LIMIT 7;
  SELECT source,state,items,checked_at FROM source_runs ORDER BY checked_at DESC LIMIT 30;
  SELECT count(*) AS pages FROM page_inventory WHERE indexable=1;
  SELECT url,count(*) AS terms FROM page_keywords GROUP BY url ORDER BY terms DESC;
  SELECT keyword,url,score,evidence,source FROM opportunities
  WHERE primary_page=1 ORDER BY score DESC LIMIT 30;
  SELECT keyword,source,delta_percent,state FROM trend_velocity
  WHERE state='RISING' ORDER BY delta_percent DESC LIMIT 30;
  SELECT state,count(*) FROM indexing_status GROUP BY state;
  ```
- Do not make the D1 database available on the public website. Its private console is the dashboard.
- Retention is 35 days for public trend/source observations, 120 days for aggregate runs and GSC feedback, and three days for stale opportunities/content gaps; generated page inventories expire after seven days. Bounded requests, capped rows and batches under 100 SQL parameters are designed for the free tier; review current account usage and source terms. Do not increase quotas automatically.
- Rollback: disable the independent schedule/Worker Cron (do not delete the database); revert the code merge if necessary, retaining the existing site publishing pipeline.

## Local validation

```sh
npm run release
npm run growth:test
npm run growth:plan
npm run test:seo
```

Offline planning tests do not claim live trends, index status or rankings. Unit tests cover source-proven entity matching, noindex rules, source status, deduplication, measured vs unmeasured demand, prepared SQL limits, credential-free offline plan, 404 Worker, non-visible JSON-LD, no public backend output and authenticated GSC ingestion.
