# Full-Site UI & Frontend Audit — thenitishkr.in (83 Pages)

**Audited:** 2026-12-24
**Scope:** All 83 HTML pages and 18 CSS files in `site/` (plus `npm run audit` verification)
**Screenshots:** Not captured (no dev server running on localhost:3000, 5173, 8080, or 8788 — static code & CSS audit)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Zero generic `Submit`/`Click Here`/`No data` labels; minor gaps on error pages (`404.html`, `410.html`). |
| 2. Visuals | 2/4 | Accessibility basics pass (`0` missing `alt`, `0` unlabeled icon buttons), but **18 different CSS combinations**, **52 inline `<style>` blocks**, and **19 pages with inline `style=""`** fragment the UI. |
| 3. Color | 1/4 | `tokens.css` (`--tnk-*`) is dead code (`0` stylesheets consume it); `chrome.css` uses a conflicting palette; **407 unique hardcoded hex colors** across 18 CSS files. |
| 4. Typography | 1/4 | **269 unique `font-size` declarations** and **50 `font-weight` declarations**; inconsistent `fonts.googleapis.com` vs local `Inter` loading. |
| 5. Spacing | 1/4 | **36 different `@media` breakpoints** (`426px` through `1024px`) and overlapping 60KB+ stylesheets (`site.css` + `editorial.css` + `framework.css` + `chrome.css`). |
| 6. Experience Design | 2/4 | `404.html` and `410.html` drop `<header>` and `<footer>`; no shared motion/interaction system; `newsroom-admin` is visually disconnected (`104.6 KB` separate CSS). |

**Overall: 10/24**

---

## Top Priority Fixes

1. **Activate `site/styles/tokens.css` and eliminate the 407 hardcoded hex colors** — `chrome.css` imports `tokens.css` but overrides it with `--chrome-indigo: #181544` / `--chrome-magenta: #ce1c59`, while `home.css` and the other 16 CSS files ignore `--tnk-*` completely. Map all 18 stylesheets to one `--tnk-*` token layer with unified dark-navy/cyan/crimson gradients.
2. **Consolidate the 18 CSS template combinations + 52 inline `<style>` blocks into 1 shared design system** — Standardize on `tokens.css` + `chrome.css` + clean page-type variants, standardize `@media` breakpoints to 3–4 canonical widths (`640px`, `768px`, `1024px`, `1280px`), and remove inline `style=""` overrides (e.g., `/about/` has 31, `/intelligence/documents/disha-whitepaper/` has 11).
3. **Restore `<header>` and `<footer>` on `/404.html` and `/410.html`, and unify typography scale** — Collapse 269 `font-size` values into a strict 8-step type scale and add a lightweight shared Motion JS + Blender 3D visual layer on flagship pages.

---

## Complete URL & Template Inventory (All 83 Pages)

### Group 1 — Core & News/Intelligence Editorial (`32 pages`)
Stylesheets: `/styles/site.css` + `/styles/editorial.css` + `/styles/chrome.css`
- `/about/` *(31 inline `style=""` attrs, 1 inline `<style>`)*
- `/authors/nitish-kumar/` *(1 inline `<style>`)*
- `/bibliography/` *(1 inline `<style>`, 1 inline `style=""`)*
- `/books/` *(2 inline `style=""`)*
- `/contact/` *(1 inline `<style>`)*
- `/corrections-policy/` *(1 inline `<style>`)*
- `/digital-arrest-data-harm/` *(6 inline `style=""`)*
- `/digital-constitutional-personhood/definition/` *(1 inline `<style>`)*
- `/editorial-policy/` *(1 inline `<style>`)*
- `/editorial-standards/` *(1 inline `<style>`)*
- `/fact-check/` *(1 inline `<style>`)*
- `/intelligence/bihar-minister-constitutional-question/` *(1 inline `<style>`)*
- `/intelligence/citizen-not-found/` *(1 inline `<style>`)*
- `/intelligence/cpgrams-closure-without-relief/` *(1 inline `<style>`)*
- `/intelligence/district-jamui-bihar/` *(1 inline `<style>`)*
- `/intelligence/himachal-pradesh-scam/` *(1 inline `<style>`)*
- `/intelligence/letters-emails/` *(1 inline `<style>`)*
- `/intelligence/national-audit-financial-investigation/` *(1 inline `<style>`)*
- `/intelligence/pmo-grievance/` *(1 inline `<style>`)*
- `/intelligence/rti-missing-answers/` *(1 inline `<style>`)*
- `/news/disha-6-6-taxpayer-money-misuse-adtech-sdk-loan-app-surveillance/` *(1 inline `<style>`, 4 inline `style=""`)*
- `/news/disha-version-6-6-public-intelligence-architecture-announcement/` *(1 inline `<style>`, 4 inline `style=""`)*
- `/news/governance-monitor/` *(1 inline `<style>`, 5 inline `style=""`)*
- `/news/india-data-breach-surveillance-pipeline-cert-in/` *(1 inline `<style>`, 4 inline `style=""`)*
- `/news/meity-response-stolen-data-june-2026/` *(1 inline `<style>`)*
- `/news/modi-vivatech-disha-6-6/` *(1 inline `<style>`)*
- `/news/national-security-disclosure-disha-6-6-ghost/` *(1 inline `<style>`, 4 inline `style=""`)*
- `/news/nda-12-years/` *(1 inline `<style>`)*
- `/news/telegram-ban-neet-2026-real-data-leak-investigation/` *(1 inline `<style>`)*
- `/ownership-and-funding/` *(1 inline `<style>`)*
- `/sitemap/` *(1 inline `<style>`)*
- `/statement/` *(1 inline `<style>`, 2 inline `style=""`)*

### Group 2 — DISHA Section (`11 pages`)
Stylesheets: `/styles/site.css` + `/styles/editorial.css` + `/disha/disha-section.css` + `/styles/chrome.css`
- `/disha/` *(2 inline `style=""`)*
- `/disha/claim-to-source-system/`
- `/disha/cognitive-engine/`
- `/disha/methodology/`
- `/disha/no-first-use-policy/`
- `/disha/nyaya/`
- `/disha/origin/`
- `/disha/research-lineage/`
- `/disha/setu-varuna/`
- `/disha/validation/`
- `/disha/vyuha-defense-engine/`
*(Plus `/disha/glossary/` which also loads Google Fonts + 1 inline `<style>` + 5 inline `style=""`)*

### Group 3 — Intelligence Documents (`11 pages` — missing `editorial.css`)
Stylesheets: `fonts.googleapis.com/css2` + `/styles/site.css` + `/styles/chrome.css`
- `/intelligence/documents/` *(1 inline `<style>`)*
- `/intelligence/documents/adtech-surveillance-evidence/` *(1 inline `<style>`)*
- `/intelligence/documents/apus-android-apk-analysis/` *(1 inline `<style>`)*
- `/intelligence/documents/digital-arrest-root-cause/` *(1 inline `<style>`)*
- `/intelligence/documents/digital-dacoit-evidence/` *(1 inline `<style>`)*
- `/intelligence/documents/digital-dacoity-national-importance/` *(1 inline `<style>`)*
- `/intelligence/documents/disha-whitepaper/` *(1 inline `<style>`, 11 inline `style=""`)*
- `/intelligence/documents/forensic-intelligence-report/` *(1 inline `<style>`)*
- `/intelligence/documents/intelligence-report-visual/` *(1 inline `<style>`)*
- `/intelligence/documents/wp-crl-163-2026/` *(1 inline `<style>`)*
- `/intelligence/documents/wp-crl-394-2025/` *(1 inline `<style>`)*

### Group 4 — Sub-Pages Missing `editorial.css` (`10 pages`)
Stylesheets: `/styles/site.css` + `/styles/chrome.css`
- `/article-12/ai-systems/`
- `/article-12/automated-decisions/`
- `/article-12/public-authority-responsibility/`
- `/digital-arrest-data-harm/data-recovery/`
- `/digital-arrest-data-harm/evidence-checklist/`
- `/digital-arrest-data-harm/stolen-kyc-data/`
- `/digital-arrest-data-harm/victim-record-preservation/`
- `/digital-constitutional-personhood/biometric-failure/`
- `/digital-constitutional-personhood/data-sovereignty/`
- `/digital-constitutional-personhood/human-review-remedy/`

### Group 5 — Legal & Model Bill (`3 pages`)
Stylesheets: `fonts.googleapis.com/css2` + `/styles/site.css` + `/styles/editorial.css` + `/styles/chrome.css`
- `/digital-constitutional-personhood/model-bill-2026/` *(1 inline `<style>`)*
- `/privacy-policy/`
- `/terms/`

### Group 6 — Case Premium (`3 pages`)
Stylesheets: `/styles/site.css` + `/styles/editorial.css` + `/styles/case.css` + `/styles/meity-premium.css` + `/styles/chrome.css`
- `/intelligence/niti-aayog-certification-funds/` *(1 inline `<style>`)*
- `/intelligence/odf-false-justification/` *(1 inline `<style>`)*
- `/intelligence/sir-constitutional-scam/` *(1 inline `<style>`, 2 inline `style=""`)*

### Group 7 — Error Pages (`2 pages` — missing `<header>`, `<footer>`, and `chrome.css`)
Stylesheets: `/styles/site.css` + `/styles/editorial.css`
- `/404.html`
- `/410.html`

### Group 8 — Single-Off Custom Pages (`10 pages`)
- `/` -> `/styles/home.css` (isolated from `chrome.css` and `tokens.css`)
- `/article-12/` -> `site.css` + `editorial.css` + `framework.css` + `chrome.css`
- `/digital-constitutional-personhood/` -> Google Fonts + `site.css` + `editorial.css` + `framework.css` + `dcp-editorial.css` + `chrome.css`
- `/intelligence/` -> `site.css` + `editorial.css` + `intelligence-archival.css` + `chrome.css`
- `/intelligence/meity-digital-governance/` -> `site.css` + `editorial.css` + `meity-premium.css` + `chrome.css`
- `/intelligence/ndma-disaster-governance/` -> `site.css` + `editorial.css` + `case-premium-shared.css` + `chrome.css`
- `/news/` -> `site.css` + `editorial.css` + `news-room.css` + `chrome.css`
- `/research-datasets/` -> Google Fonts + `site.css` + `editorial.css` + `research-register.css` + `chrome.css`
- `/start-here/` -> `site.css` + `editorial.css` + `start-premium.css` + `chrome.css`
- `/newsroom-admin/` -> `studio.bundle.css` + `admin.css` (no `<footer>`)

---

## CSS File Inventory (18 Files)

| File | Size | Hardcoded Hexes | `font-size` Rules | Uses `--tnk-*` |
|------|------|-----------------|-------------------|----------------|
| `site/styles/site.css` | 60.7 KB | 131 | 130 | No |
| `site/newsroom-admin/studio.bundle.css` | 69.7 KB | 356 | 65 | No |
| `site/newsroom-admin/admin.css` | 34.9 KB | 141 | 73 | No |
| `site/styles/home.css` | 29.4 KB | 79 | 59 | No |
| `site/styles/framework.css` | 28.1 KB | 103 | 38 | No |
| `site/styles/chrome.css` | 28.0 KB | 130 | 14 | No |
| `site/styles/meity-premium.css` | 23.9 KB | 54 | 45 | No |
| `site/styles/editorial.css` | 21.4 KB | 119 | 32 | No |
| `site/disha/disha-section.css` | 20.0 KB | 34 | 44 | No |
| `site/styles/case-premium-shared.css` | 16.4 KB | 50 | 43 | No |
| `site/styles/intelligence-archival.css` | 15.0 KB | 15 | 28 | No |
| `site/news/news-room.css` | 13.4 KB | 73 | 26 | No |
| `site/styles/intelligence-premium.css` | 10.9 KB | 38 | 20 | No |
| `site/digital-constitutional-personhood/dcp-editorial.css` | 9.2 KB | 8 | 9 | No |
| `site/research-datasets/research-register.css` | 7.9 KB | 26 | 16 | No |
| `site/styles/case.css` | 7.0 KB | 16 | 4 | No |
| `site/start-here/start-premium.css` | 5.9 KB | 35 | 16 | No |
| `site/styles/tokens.css` | 0.9 KB | 15 | 0 | (Defines `--tnk-*`) |
