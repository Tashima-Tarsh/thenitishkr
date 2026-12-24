import { getPayload } from 'payload'
import config from '@payload-config'

export async function GET() {
  try {
    const payload = await getPayload({ config })
    const { docs } = await payload.find({
      collection: 'articles',
      where: { _status: { equals: 'published' } },
      limit: 100,
      sort: '-publishedAt',
      depth: 1,
    })

    const lines: string[] = [
      '# THENITISHKR',
      '',
      '> Independent public-interest journalism, primary-source investigations, and constitutional accountability reporting from India.',
      '',
      '## Published Articles',
      '',
    ]

    for (const doc of docs as Array<Record<string, any>>) {
      const url = `https://thenitishkr.in/news/${doc.slug}/`
      const desc = (doc.quickAnswer || doc.excerpt || '').replace(/\s+/g, ' ').trim()
      lines.push(`- [${doc.title}](${url})${desc ? `: ${desc}` : ''}`)
    }

    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch {
    return new Response('# THENITISHKR\n\n> Independent public-interest journalism.\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}
