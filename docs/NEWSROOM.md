# THENITISHKR Newsroom

A lean Git-backed CMS for the existing Cloudflare Pages project. No separate CMS server, paid Workers upgrade, D1 or R2 binding is required. The public archive and Substack feed remain intact. Every new article is a static HTML file under `site/news/<slug>/index.html`; the existing `npm run release` generates the news homepage listing, canonical sitemap, news/image sitemaps, RSS, publications JSON and IndexNow payload. Existing `/news/.../` articles are never overwritten unless explicitly created by this CMS, and updates use the current GitHub blob revision.

## One-time setup (administrator)

In the existing Cloudflare Pages project's **Settings → Variables and Secrets**, set encrypted **production-only** secret bindings:

- `NEWSROOM_ADMIN_TOKEN`: the private sign-in password (Login ID: `thenitishkr`), at least 12 characters; choose a random password or long unique passphrase from a password manager. Keep it private and do not commit it. (Optional if Clerk sign-in is configured.)
- `NEWSROOM_SESSION_SECRET`: separate random 32-byte cookie-signing key (`openssl rand -hex 32`). Never share it or use it as the login password. Rotating it signs everyone out.
- `CLERK_PUBLISHABLE_KEY` *(optional Clerk sign-in)*: the publishable key (`pk_live_...` for production) from the Clerk **THENITISHKR Newsroom** application.
- `NEWSROOM_ALLOWED_EMAIL` *(required with Clerk)*: exact verified email address allowed to sign in to `/newsroom-admin/` (comma-separated for multiple authorized editors).
- `CLERK_SECRET_KEY` *(optional fallback with Clerk)*: only needed if Clerk session tokens do not include `email` and `email_verified` claims.
- `NEWSROOM_GITHUB_TOKEN`: an expiring, fine-grained GitHub personal access token restricted to `Tashima-Tarsh/thenitishkr`, with repository Contents read/write permission only. It must be allowed to create normal commits on the production branch. Do not disable branch protection; if the policy requires a PR, use the existing GitHub PR workflow instead.

The Pages Functions API rejects any request from a noncanonical origin (including preview deployments), checks a signed, eight-hour, Secure/HttpOnly/SameSite=Strict session cookie server-side, refuses stale revisions, and requires explicit review confirmation. Credentials never enter article HTML, browser storage or the Git repository. The password and separate session-signing key are both required; rotating either invalidates existing sessions. The editor is protected by server-side sign-in, noindex, not cached and intentionally has no analytics. When the administrator secret is missing, access fails closed. Use a strong random token and rotate credentials periodically. The public article files and source references are intentionally public, including Git history. Do not publish non-public personal or sensitive data; use Download draft for a local unpublished copy.

Optional: configure `NEWSROOM_AI_URL` as the complete HTTPS OpenAI-compatible chat-completions endpoint, `NEWSROOM_AI_MODEL`, and encrypted `NEWSROOM_AI_KEY` if required. The AI button asks for affirmative review before transmitting the draft to that provider; usage charges and quotas are provider-specific. Without this, Copy AI editorial brief works without a paid service. AI output is advisory only and never directly updates articles or publishes. No unverified fact, link, quote, topic authority score or ranking probability is generated as a fact.

## Use

1. Visit `https://thenitishkr.in/newsroom-admin/` after the PR is merged and production deploy succeeds.
2. Sign in with Login ID `thenitishkr` and the configured private administrator password. Write the headline, SEO title, summary, language and article. Use `##` / `###` headings and add public source labels with URLs. Optionally include a public cover image with its actual pixel dimensions and descriptive alt text.
3. Use Preview full article to render the complete valid draft privately, with the site styling and without analytics, public structured data or a write to GitHub. Run editorial checks, review evidence, and confirm the release. Public news cards show only published articles with their cover (if supplied), headline and summary. To edit an existing CMS article, enter its exact slug and load its revision first. A slug already used by a manually maintained article is rejected.
4. A successful release returns a GitHub commit, **not a guaranteed live or indexed page**. Existing GitHub Actions run the site tests, deploy Cloudflare Pages, verify live canonical URLs, and submit changed URLs to IndexNow. Check the production workflow success before sharing links.
5. For translations, publish each language separately with the other article's slug. The build adds reciprocal hreflang tags and a language link only when both published articles refer to each other. News sitemap language is derived from HTML.
6. Copy Substack newsletter excerpt and paste into the saved Substack template. Check the site article is live, then publish the newsletter in Substack's UI. The excerpt links readers to the original full article. RSS import does not constitute a supported automatic per-post publishing API.

## Editorial integration and third-party software

The free implementation uses the native Git-backed newsroom exclusively; it does not host the full BlogPilot studio or a second CMS database. It incorporates selected editorial checks and an AI brief informed by the following projects, without installing their entire stacks or promising rankings:

- [BlogPilot AI (MIT)](https://github.com/IamRamgarhia/BlogPilot-Open-Source-AI-SEO-Content-Studio): metadata guidance, section structure, evidence, search intent, optional AI review. Its full app has a separate database and local-trust authentication model. If used on a trusted local machine, run it separately and import reviewed text through the editor.
- [Publishing Skills (MIT-0)](https://github.com/AutomateLab-tech/publishing-skills): topic research, drafting and editorial workflow. Its static adapter produces files but is not automatically authorized to commit to main. Agent instructions: prepare a draft; never fabricate citations, dates, allegations or translations; require human review before public release.
- [AI-SEO MCP (MIT)](https://github.com/AutomateLab-tech/ai-seo-mcp): optional pinned audit of public pages, in a separate manual GitHub workflow (`Newsroom AI-SEO audit`). It does not receive production secrets, execute in the request path, or block deployment solely on an uncalibrated score.

Google does not use `llms.txt` for Search ranking; no special schema ensures AI citation. Preserve correct article metadata, crawlable HTML, original journalism, evidence, actual publication/update times and natural links. Measure real impressions, clicks and indexed URLs in Google Search Console and Bing Webmaster Tools. AI audit scores are heuristics, not observed search engine probabilities.

## Verification

Run `npm run release && npm run audit && npm run test:seo && npm run validate:sitemap && npm run crawl:seo` in a complete repository checkout. The new tests use temporary data and mocked GitHub requests; they will not publish a test article. Never test the production API with fictional reporting.
