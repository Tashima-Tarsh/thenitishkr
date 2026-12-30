# Website-first deployment and verification

Cloudflare Pages deploys the static HTML built from reviewed Git main. Production uses the existing Cloudflare token, account ID and Pages project settings in GitHub Actions. Site administration, CMS session credentials, AI write APIs and databases are not required. The repository change does not delete previously stored private data or revoke external account credentials; review unused credentials separately.

## Build and verify

```sh
npm run release
npm run test:seo
npm run audit
npm run audit:content
npm run validate:sitemap
npm run crawl:seo
```

Publication, author, citation, media and canonical references are retained. Public release validation checks historical 301/410 dispositions and the retired editorial routes. To roll back, revert the Git merge and redeploy.

## Search Console (read-only, independent of deploy)

Use an account with read access to the exact Search Console property. Run `npm run verify:search` from the repository with either a fresh `GSC_ACCESS_TOKEN` or a valid `GOOGLE_SERVICE_ACCOUNT_JSON` for a service account granted property access; `GSC_SITE_URL` defaults to `sc-domain:thenitishkr.in`. The inspector checks canonical sitemap URLs and recent query/page data, writes a private local report under `.build/`, and does not claim an index result when authentication or an API response fails. Credentials must never be committed or rendered into website files. A manually dispatched GitHub Actions report is optional and requires configured secrets. GA4, Bing, and AI referrals must be checked independently from their authenticated dashboards; do not infer traffic from crawlability.
