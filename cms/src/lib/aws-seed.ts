import { getPayload } from 'payload'
import config from '../payload.config'

const S3_BASE = `https://${process.env.S3_BUCKET || 'thenitishkr-cms-media-051372063641'}.s3.${process.env.S3_REGION || 'ap-south-1'}.amazonaws.com`

const p = (text: string) => ({
  type: 'paragraph',
  version: 1,
  direction: 'ltr',
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
  children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }],
})

const h2 = (text: string) => ({
  type: 'heading',
  version: 1,
  tag: 'h2',
  direction: 'ltr',
  format: '',
  indent: 0,
  children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }],
})

const lex = (...nodes: any[]) => ({
  root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, children: nodes },
})

async function run() {
  const payload = await getPayload({ config })

  // 1. Seed Category
  const existingCats = await payload.find({ collection: 'categories', limit: 1 })
  let catId = existingCats.docs[0]?.id
  if (!catId) {
    const cat = await payload.create({
      collection: 'categories',
      data: { name: 'Investigation', slug: 'investigation', description: 'Primary-source public-interest investigations' },
    })
    catId = cat.id
  }

  // 2. Seed Media from S3 (using direct SQL/payload if not present)
  const existingMedia = await payload.find({ collection: 'media', limit: 10 })
  let avatarId = existingMedia.docs.find((m: any) => m.filename === 'nitish-kumar-avatar.jpg')?.id
  let coverId = existingMedia.docs.find((m: any) => m.filename === 'indias-hidden-puppet-cover.jpg')?.id

  if (existingMedia.totalDocs === 0 && (payload.db as any)?.pool) {
    const pool = (payload.db as any).pool
    const now = new Date().toISOString()
    const rows = [
      ['Nitish Kumar — Cybersecurity & AI Researcher', `${S3_BASE}/nitish-kumar-avatar.jpg`, 'nitish-kumar-avatar.jpg', 'image/jpeg', 199673],
      ['Nitish Kumar Monogram Logo', `${S3_BASE}/nitish-kumar-monogram.jpg`, 'nitish-kumar-monogram.jpg', 'image/jpeg', 35947],
      ["India's Hidden Puppet: Is the Prime Minister Lying to You?", `${S3_BASE}/indias-hidden-puppet-cover.jpg`, 'indias-hidden-puppet-cover.jpg', 'image/jpeg', 1082458],
    ]
    for (const r of rows) {
      await pool.query(
        'INSERT INTO media (alt, url, filename, mime_type, filesize, updated_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING',
        [...r, now, now],
      )
    }
    const mRes = await pool.query('SELECT id, filename FROM media')
    avatarId = mRes.rows.find((x: any) => x.filename === 'nitish-kumar-avatar.jpg')?.id
    coverId = mRes.rows.find((x: any) => x.filename === 'indias-hidden-puppet-cover.jpg')?.id
  }

  // 3. Seed Author
  const existingAuthors = await payload.find({ collection: 'authors', limit: 1 })
  let authorId = existingAuthors.docs[0]?.id
  if (!authorId) {
    const au = await payload.create({
      collection: 'authors',
      data: {
        name: 'Nitish Kumar',
        slug: 'nitish-kumar',
        role: 'Cybersecurity & AI Researcher | Digital Governance Auditor',
        orcid: 'https://orcid.org/0009-0004-6840-4463',
        wikidataUrl: 'https://www.wikidata.org/wiki/Q140001166',
        avatar: avatarId || undefined,
        bio: 'Nitish Kumar | Cybersecurity & AI Researcher | Digital Governance Auditor — Independent public-interest researcher, National Cyber Security Scholar, and inventor of DISHA Intelligence 6.6.',
      } as any,
    })
    authorId = au.id
  }

  // 4. Seed 9 published articles + 1 draft if empty
  const existingArts = await payload.find({ collection: 'articles', limit: 1, draft: true })
  if (existingArts.totalDocs === 0) {
    const seedArticles = [
      {
        title: "India Found the Taxpayer, Lost the Citizen: DISHA 6.6 Exposes Money Misuse and Adtech Surveillance",
        slug: 'disha-6-6-taxpayer-money-misuse-adtech-sdk-loan-app-surveillance',
        excerpt: 'DISHA 6.6 links taxpayer-money misuse with citizen surveillance through adtech SDKs, loan-app networks, NBFC/KYC layers and data trails.',
        publishedAt: '2026-06-30T07:50:00+05:30',
        body: [p("DISHA 6.6 says India's twin crisis is taxpayer-money misuse and citizen-data surveillance, linking The Empty Vault money trail with Follow the Data's adtech, SDK, NBFC/KYC and Chinese loan-app network evidence."), h2('What DISHA 6.6 Says'), p('DISHA 6.6 is an evidence-first public intelligence architecture turning signal into evidence and accountability.')],
      },
      {
        title: 'DISHA Version 6.6 Announced as an Evidence-First Public Intelligence Architecture',
        slug: 'disha-version-6-6-public-intelligence-architecture-announcement',
        excerpt: 'DISHA Version 6.6 announced by Nitish Kumar as an evidence-first public intelligence architecture for source records and defensive review.',
        publishedAt: '2026-06-29T09:00:00+05:30',
        body: [p('Nitish Kumar has announced DISHA Version 6.6, an evidence-first public intelligence architecture connecting signals, source records, public accountability, and cyber defence.')],
      },
      {
        title: 'Governance Monitor',
        slug: 'governance-monitor',
        excerpt: 'Live governance monitor: thenitishkr intelligence archive, Supreme Court updates, and national reporting.',
        publishedAt: '2026-06-07T00:00:00.000Z',
        body: [h2('Index and feed monitor'), p('Live governance monitor tracking the thenitishkr intelligence archive, Supreme Court updates, and national reporting.')],
      },
      {
        title: "India's Regulator Slept. Your Data Was Sold.",
        slug: 'india-data-breach-surveillance-pipeline-cert-in',
        excerpt: 'An investigation brief on reported Aadhaar, CoWIN and ICMR data exposures, bank records and CERT-In correspondence.',
        publishedAt: '2026-07-10T00:00:00+05:30',
        body: [p('Over 14 years, surveillance SDKs, identity databases, health records, and scam networks exposed ordinary citizens while public notices stayed missing.')],
      },
      {
        title: 'MeitY Has 30 Days on Stolen Citizen Data — The Clock Has Run',
        slug: 'meity-response-stolen-data-june-2026',
        excerpt: 'SC directed MeitY on 19 May 2026 to examine W.P.(Crl.) 163/2026 on stolen citizen data. Thirty days elapsed.',
        publishedAt: '2026-06-07T00:00:00.000Z',
        body: [p('W.P.(Crl.) No. 163/2026 was filed before the Supreme Court of India regarding stolen personal data of Indian citizens held on foreign servers.')],
      },
      {
        title: 'PM Modi Pitched "All-Inclusive AI" at VivaTech. His PMO Has 27 Days to Answer.',
        slug: 'modi-vivatech-disha-6-6',
        excerpt: 'PM Modi promoted inclusive AI at VivaTech 2026 while PMOPG/E/2026/0086335, tied to DISHA 6.6, remains pending.',
        publishedAt: '2026-06-07T00:00:00.000Z',
        body: [p('Prime Minister Narendra Modi promoted inclusive AI at VivaTech 2026 while PMOPG/E/2026/0086335 remains pending before the Government of India.')],
      },
      {
        title: 'The GHOST India Could Not Find: Inside the 15-Year National Security Disclosure',
        slug: 'national-security-disclosure-disha-6-6-ghost',
        excerpt: 'July 2026 disclosure on DISHA 6.6, PMO ref PMOPG/E/2026/0086335, W.P.(Crl.) 163/2026 and linked evidence records.',
        publishedAt: '2026-07-03T00:00:00+05:30',
        body: [p('On July 3, 2026, Nitish Kumar placed the unanswered GHOST disclosure on the public record, linking DISHA 6.6 to PMOPG/E/2026/0086335 and W.P.(Crl.) 163/2026.')],
      },
      {
        title: '12 Years of the NDA: Governance, Data and Accountability',
        slug: 'nda-12-years',
        excerpt: 'Analysis of NDA governance, public finance, disaster management, Digital India, Article 12 accountability and citizen remedy.',
        publishedAt: '2026-06-07T00:00:00.000Z',
        body: [p('Twelve years of disaster codes, financial rules, digital identity, and population-scale databases raise the Article 12 accountability question.')],
      },
      {
        title: 'The Real NEET Exam Leak Investigation Has Not Yet Begun',
        slug: 'telegram-ban-neet-2026-real-data-leak-investigation',
        excerpt: 'India restricted Telegram before NEET 2026, but has the State traced the source—from devices and SDKs to stolen data?',
        publishedAt: '2026-06-07T00:00:00.000Z',
        body: [p('India restricted Telegram before the NEET UG 2026 re-examination, but the public still has not seen the source investigation backwards from Telegram to devices and SDKs.')],
      },
    ]

    for (const a of seedArticles) {
      await payload.create({
        collection: 'articles',
        data: {
          title: a.title,
          slug: a.slug,
          excerpt: a.excerpt,
          articleType: 'NewsArticle',
          language: 'en-IN',
          category: catId,
          author: authorId,
          publishedAt: a.publishedAt,
          content: lex(...a.body) as any,
          _status: 'published',
        } as any,
      })
    }

    await payload.create({
      collection: 'articles',
      draft: true,
      data: {
        title: "India's Hidden Puppet: Is the Prime Minister Lying to You?",
        slug: 'indias-hidden-puppet-is-the-prime-minister-lying-to-you',
        excerpt: 'Draft investigation ready for review and publishing.',
        articleType: 'NewsArticle',
        language: 'en-IN',
        category: catId,
        author: authorId,
        coverImage: coverId || undefined,
        content: lex(p('Draft created from your previous session — edit or expand in /studio or here, preview, then publish.')) as any,
        _status: 'draft',
      } as any,
    })
  }

  console.log('AWS Postgres schema & seed complete.')
  process.exit(0)
}

run().catch((err) => {
  console.error('aws-seed error:', err)
  process.exit(0)
})
