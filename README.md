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

### Substack publishing

Substack is the source of public article content only. Scheduled production runs
check the official RSS feed, validate incoming XML, and commit changed records
under `scripts/substack-archive/` before deploying. Releases render the existing
durable cache, archived items, and reviewed editorial records into native
`/news/<slug>/` pages, without contacting Substack during a build.
A 403, malformed feed, missing date or incomplete article fails the refresh;
the last deployed website and Git history remain available. A manual production
run can retry the feed or deploy verified archive content without it.

Previously reviewed editorial snapshots and curated native pages are not
overwritten automatically. The public feed may omit paid content, embedded
media, or old posts/revisions; the importer does not scrape around access
controls. Revision timestamps for changed records describe observed changes,
not an unverified upstream edit time. The Actions run records ingestion and
release results; the public repository means Actions logs are not private.
