# thenitishkr.in

The independent research and public record of Nitish Kumar, covering DISHA, cybersecurity, digital governance and constitutional accountability.

[Visit the website](https://thenitishkr.in/)

## Explore the archive

- [DISHA Intelligence](https://thenitishkr.in/disha/) — research, origins, architecture and methodology.
- [Intelligence Archive](https://thenitishkr.in/intelligence/) — investigations, official correspondence and documentary records.
- [Article 12](https://thenitishkr.in/article-12/) — constitutional accountability in digital governance.
- [Digital Constitutional Personhood](https://thenitishkr.in/digital-constitutional-personhood/) — research on individual rights in digital systems.
- [News and analysis](https://thenitishkr.in/news/) — public-interest reporting and commentary.
- [Books](https://thenitishkr.in/books/) — published works.

## Editorial principles

The archive distinguishes official records, documented allegations, research findings, unresolved questions and judicial decisions. It provides source references where available and does not treat procedural court directions as final judicial findings.

Corrections and clarifications are welcome. Personal information and sensitive records must be handled responsibly.

[Editorial standards](https://thenitishkr.in/editorial-standards/) · [Corrections policy](https://thenitishkr.in/corrections-policy/) · [Contact](https://thenitishkr.in/contact/)

## About this repository

This repository maintains the website and its published material. Technical and contribution guidance is available in [the project documentation](docs/) and [contribution guidance](.github/CONTRIBUTING.md).

### Website-first publishing (Git only)

The canonical source is the static article under `site/news/<slug>/index.html`. Edit existing HTML directly through a Git branch and reviewed pull request; no CMS, admin UI, publishing API, Payload, or Substack feed ingestion is required. New eligible NewsArticle pages are discovered through their canonical metadata during the build. Copy the published canonical article link to Substack manually when desired.

Run `npm run release`, `npm run test:seo`, `npm run audit`, `npm run audit:content`, `npm run validate:sitemap` and `npm run crawl:seo` before publishing. Production deployment verifies current and historical URLs before submitting changed eligible URLs to IndexNow. Google indexing is an independent outcome; see the read-only verification instructions in [deployment guidance](docs/DEPLOYMENT-AND-ENV.md).

The retired `/newsroom-admin` and `/api/newsroom` routes return 410. Existing public articles, author records, dates, references and historical URL dispositions are preserved. Existing private drafts/media in external storage are not deleted by this repository change.
