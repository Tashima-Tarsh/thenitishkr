# THENITISHKR Advanced AI Newsroom CMS — Deployment, Environment & Rollback

## 1. Environment Variables & Cloudflare Bindings

### Required for Authentication & Publishing
- `NEWSROOM_SESSION_SECRET`: 32+ character HMAC signing secret for `__Host-newsroom` cookies.
- `CLERK_PUBLISHABLE_KEY` + `NEWSROOM_ALLOWED_EMAIL` (and optional `CLERK_SECRET_KEY`): Clerk RS256 editorial sign-in.
- `NEWSROOM_ADMIN_TOKEN`: Optional password login fallback when Clerk is not configured.
- `NEWSROOM_GITHUB_TOKEN`: Fine-grained GitHub token with `contents:write` on `Tashima-Tarsh/thenitishkr`.

### Optional Storage Bindings (Recommended for Full Persistence)
- `NEWSROOM_DB`: Cloudflare D1 SQLite database binding.
- `NEWSROOM_MEDIA_BUCKET`: Cloudflare R2 bucket binding for public editorial media.
- `NEWSROOM_EVIDENCE_BUCKET`: Cloudflare R2 bucket binding for private research documents (isolated from public routes).
- `NEWSROOM_MEDIA_PUBLIC_URL`: Optional custom domain for public R2 media.
- S3-Compatible Fallback (if not using R2): `NEWSROOM_S3_ENDPOINT`, `NEWSROOM_S3_BUCKET`, `NEWSROOM_S3_ACCESS_KEY_ID`, `NEWSROOM_S3_SECRET_ACCESS_KEY`, `NEWSROOM_S3_REGION`.

### Optional External AI API (AWS Bedrock or OpenAI-Compatible)
**Option A: AWS Bedrock Converse API (Recommended for Claude, Llama, Nova, Mistral, etc.)**
- `NEWSROOM_AI_PROVIDER`: `bedrock`
- `AWS_REGION`: e.g. `ap-south-1` or `us-east-1`
- `NEWSROOM_AI_MODEL`: Default Bedrock model ID (e.g. `anthropic.claude-3-5-sonnet-20241022-v2:0` or `amazon.nova-pro-v1:0`)
- Authentication (choose one):
  - **Bedrock API Key**: `NEWSROOM_AI_KEY`
  - **IAM Credentials (SigV4)**: `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`
- Per-task model overrides & in-UI model override supported.

**Option B: OpenAI-Compatible Endpoint (OpenAI, Groq, OpenRouter, Gemini)**
- `NEWSROOM_AI_URL`: HTTPS chat completions endpoint.
- `NEWSROOM_AI_MODEL`: Default model ID.
- `NEWSROOM_AI_KEY`: Bearer API key (never exposed to browser).
- Per-task model overrides: `NEWSROOM_AI_MODEL_GENERATE`, `NEWSROOM_AI_MODEL_TRANSLATE`, `NEWSROOM_AI_MODEL_HUMANISE`, `NEWSROOM_AI_MODEL_SUMMARISE`, `NEWSROOM_AI_MODEL_EVIDENCE`, `NEWSROOM_AI_MODEL_IMAGE_DESC`.

### Optional Analytics & Search Console
- `GSC_ACCESS_TOKEN`, `GSC_SITE_URL`: Google Search Console URL Inspection API.
- `GA4_PROPERTY_ID`, `GA4_ACCESS_TOKEN`: Google Analytics Data API.

## 2. Database Migration (Cloudflare D1)
```bash
npx wrangler d1 execute thenitishkr-newsroom --remote --file=migrations/0001_initial.sql
```

## 3. Build & Verification
```bash
npm ci
npm run build:admin
npm run release
npm run test:seo
npm run test:advanced
npm run validate:sitemap
npm run audit
npm run crawl:seo
npm run test:e2e
```

## 4. Rollback Procedure
1. **Cloudflare Pages**: Roll back to the previous deployment in Cloudflare Pages Dashboard -> Deployments -> Rollback.
2. **GitHub**: Revert the merge commit on `main` (`git revert -m 1 <merge_sha>`) and let `.github/workflows/production.yml` redeploy.
3. **Database**: D1 tables are additive (`CREATE TABLE IF NOT EXISTS`). Existing static HTML articles in `site/news/` remain 100% compatible.
