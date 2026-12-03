# Discovery integrity refactor

Scope: preserve article bodies, canonical URLs, intentional noindex directives and hosting. No production deployment from this draft.

- Use the original publication date, not a modification date, for news XML; reject future and stale entries. An empty news sitemap is valid. The Pages handler expires entries between builds.
- Consolidate discovery scripts without adding dependencies; regenerate RSS, image XML and the news API from the existing published inventory. Exclude reserved placeholder pages and undated entries from the feed.
- Add date regression tests, final sitemap validation in CI, and news routes to Lighthouse. Draft previews do not deploy.
- Existing research publication API remains curated. Confirm intended indexing of reserved document pages and the explicitly noindexed news page with the editor before changing their robots policies.
- Still requires current Search Console exports, backlink data, field Core Web Vitals, a full independent crawl, and human schema/editorial review. No traffic or ranking guarantees. CI status must be checked against the actual PR head.
