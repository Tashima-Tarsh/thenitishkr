# Static article publishing

No CMS or web administration surface is deployed. Prepare a new `site/news/<slug>/index.html` using a reviewed existing article as a template. Set the canonical, unique title, meta description, one H1, genuine publication and modification dates, author, language and NewsArticle structured data. Only publish claims supported by the cited record; identify opinion and allegations. Store lawfully reusable image assets in the repository. Do not change canonical URLs to improve keywords.

A Git PR runs structural and FAQ visible-content parity checks. Content quality report findings are advisory when the format is an opinion, brief or record. Do not add fake citations, padding, fabricated FAQ schema, or AI-generated claims to raise a score. Edit existing articles in place through Git; preserve original content and revision history. The build produces news listing, feeds, sitemap, publication API, related links and IndexNow plan. No Substack fetch or CMS credentials are involved.

After production verification, copy the canonical link or an excerpt to external services manually if desired.


## Protected article source policy

Existing reporting, dossiers, research and statements are locked as exact source bytes
in `scripts/article-integrity.json`. Do not rewrite protected pages, alter the
fingerprints, or remove existing entries to accommodate technical changes. Apply
metadata and layout updates in the release pipeline, without changing original body
text. The build fails if any protected file is changed, renamed, removed, or unlisted;
PR previews and production also compare the lock against the prior Git baseline.
The whole source HTML is protected, not merely a stored metadata fingerprint.

For a new article, add its new source file and run `npm run register:article`. This
command only appends new paths; it refuses existing changes. Commit the new file and
updated manifest together. An intentional revision of a locked article requires a
separate explicit author-approved policy change; ordinary automation must not bypass
the baseline gate. GitHub repository settings should require passing checks and
disallow force pushes to main; this is an administrator setting, not enforced by code.
