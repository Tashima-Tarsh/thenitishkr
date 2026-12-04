# Contributing

Contributions must preserve legal precision, source citation and privacy.

## Pull requests

Do not push content changes directly to `main`. Create a branch and open a pull request. The pull request must pass the site quality gate and should be reviewed through its isolated Cloudflare preview before merge.

Run these checks locally:

```bash
npm run release
npm run audit
npm run test:seo
npm run validate:sitemap
npm run crawl:seo
```

Website sources live in `site/`. Discovery files are generated in `dist/` during the release and the IndexNow payload is kept in `.build/`; neither directory is committed. The quality gate uploads the release artifact for review.

## Source citation

Consequential factual statements should identify the issuing authority, document title, reference number, date, relevant page or paragraph, and direct source link where available.

## Evidence status

Separate official records, corroborated records, documented allegations, DISHA assessments, unresolved questions, judicial findings and commentary.

## Privacy

Do not publish passwords, private identifiers, unredacted signatures, protected addresses, biometric identifiers, bank details or third-party personal records unless clearly public and necessary. Prefer redacted copies with redaction notes.

## Legal precision

Do not describe a procedural court order as final adjudication unless the order expressly says so. Do not invent dates, amounts, holdings, reference numbers or source URLs.
