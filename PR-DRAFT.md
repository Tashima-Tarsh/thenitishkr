# Public Feedback System

This PR adds a public issue-reporting form and Cloudflare Pages Function endpoint for `thenitishkr.in`.

## Changes Included

- **Serverless API (`functions/api/feedback.js`):**
  - Implements a Cloudflare Pages Function (`onRequest`) at `/api/feedback` supporting `POST` and `OPTIONS`.
  - Validates same-origin/production CORS, `application/json`, body size (16 KB max), page URL, allowed issue types, message length (10–5000 characters), and optional email address.
  - Hashes `CF-Connecting-IP` using the Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`).
  - Stores submissions in `env.FEEDBACK_KV` when bound (`201 Created`); otherwise logs non-PII metadata and returns `202 Accepted`.
- **Client handler (`site/assets/js/feedback.js`):**
  - Submits reports via `fetch('/api/feedback', { method: 'POST' })`.
  - Renders status messages safely with `textContent` (no `innerHTML`), disables the submit button during requests, and preserves the current page URL across form resets.
- **Homepage integration (`site/index.html`, `site/styles/home.css`):**
  - Adds an accessible `#public-feedback` section inside `<main>` with labeled form controls, `<h2>` heading hierarchy, and an `aria-live="polite"` status region.
- **Reusable fragment (`docs/editorial/feedback-template.html`):**
  - Keeps the HTML snippet outside `site/` so it is not published or audited as a standalone page.
- **Preserves `site/_redirects`:**
  - Keeps all existing canonical and legacy 301 redirect rules intact (Cloudflare Pages routes `/api/feedback` automatically to `functions/api/feedback.js`).

## Follow-up Work (Not Included in This PR)

The following items from the earlier draft are not yet implemented in this branch:

- `evidence-verification.mjs` / `authorized-sources.json`
- `blockchain-audit.mjs`
- `expand-api.mjs` / `comprehensive.json`
- `optimized-seo.mjs`
- `advanced-indexnow.mjs`
