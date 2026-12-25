export type AwsCredentials = {
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
}

let cachedImds: { creds: AwsCredentials; expiresAt: number } | null = null

export async function getAwsCredentials(): Promise<AwsCredentials | null> {
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    return {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      sessionToken: process.env.AWS_SESSION_TOKEN,
    }
  }

  if (cachedImds && cachedImds.expiresAt > Date.now() + 60_000) {
    return cachedImds.creds
  }

  try {
    const tokenRes = await fetch('http://169.254.169.254/latest/api/token', {
      method: 'PUT',
      headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '21600' },
      signal: AbortSignal.timeout(1500),
    })
    const imdsHeaders: Record<string, string> = tokenRes.ok
      ? { 'X-aws-ec2-metadata-token': await tokenRes.text() }
      : {}

    const roleRes = await fetch('http://169.254.169.254/latest/meta-data/iam/security-credentials/', {
      headers: imdsHeaders,
      signal: AbortSignal.timeout(1500),
    })
    if (!roleRes.ok) return null
    const roleName = (await roleRes.text()).trim().split('\n')[0]?.trim()
    if (!roleName) return null

    const credRes = await fetch(
      `http://169.254.169.254/latest/meta-data/iam/security-credentials/${encodeURIComponent(roleName)}`,
      { headers: imdsHeaders, signal: AbortSignal.timeout(1500) },
    )
    if (!credRes.ok) return null
    const data = (await credRes.json()) as {
      AccessKeyId?: string
      SecretAccessKey?: string
      Token?: string
      Expiration?: string
    }
    if (!data.AccessKeyId || !data.SecretAccessKey) return null

    const creds: AwsCredentials = {
      accessKeyId: data.AccessKeyId,
      secretAccessKey: data.SecretAccessKey,
      sessionToken: data.Token,
    }
    cachedImds = {
      creds,
      expiresAt: data.Expiration ? Date.parse(data.Expiration) : Date.now() + 300_000,
    }
    return creds
  } catch {
    return null
  }
}
