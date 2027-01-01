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

Use an account with read access to the exact Search Console property. Run `npm run verify:search` from the repository with either a fresh `GSC_ACCESS_TOKEN` or a valid `GOOGLE_SERVICE_ACCOUNT_JSON` for a service account granted property access; `GSC_SITE_URL` defaults to `sc-domain:thenitishkr.in`. The inspector checks canonical sitemap URLs and recent query/page data, writes a private local report under `.build/`, and does not claim an index result when authentication or an API response fails. Credentials must never be committed or rendered into website files. A manually dispatched GitHub Actions report uses short-lived keyless credentials as configured below. GA4, Bing, and AI referrals must be checked independently from their authenticated dashboards; do not infer traffic from crawlability.


### Search Console and feedback configuration

The read-only Search Console workflow runs only on main. Use a dedicated Google
service account granted restricted access to the verified HTTPS URL-prefix property.
Enable the Search Console API, IAM Service Account Credentials API, and Security
Token Service API in the Google project. Configure a GitHub OIDC provider restricted
to this repository's numeric ID, main ref, and this exact workflow. Grant only
Workload Identity User on the dedicated service account to that repository principal.
Set the repository Actions variables:

- `GSC_SITE_URL`: `https://thenitishkr.in/`.
- `GSC_WIF_PROVIDER`: full provider resource name.
- `GSC_SERVICE_ACCOUNT`: dedicated service account email.

The workflow obtains a short-lived token scoped to `webmasters.readonly`. It does
not create a service-account key, save authentication files, submit indexing
requests, or publish raw analytics. Run it manually first; set
`GSC_MONITOR_ENABLED=true` only after successful authenticated verification.
A failed authentication or inspection remains a failed check; even a verified
read-only report does not imply every page is indexed.

Feedback needs the production `FEEDBACK_KV` binding to persist reports.
Configure the optional `FEEDBACK_RATE_LIMITER` binding for platform rate limits.
Without storage the API returns a retryable failure, never false success.
Use a private `PRIVATE_CONTACT_DENYLIST` secret if maintaining a release denylist;
do not commit personal data for testing.


## Private growth intelligence

See [Private growth backend](GROWTH-INTELLIGENCE.md). The daily Search Console schedule uses the same WIF security gate; only authenticated reports are written to the dedicated D1 database. Supply a scoped `SEO_CLOUDFLARE_API_TOKEN` repository secret with D1 Write, or an existing authorized token with those permissions. Never upload raw reports or expose their contents in `dist/`.
