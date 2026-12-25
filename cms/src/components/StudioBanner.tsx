'use client'
import React from 'react'

export const StudioBanner: React.FC = () => (
  <div
    style={{
      border: '1px solid #181544',
      borderRadius: 10,
      padding: '16px 20px',
      marginBottom: 20,
      background: 'linear-gradient(135deg, #181544 0%, #262262 100%)',
      color: '#ffffff',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 12,
    }}
  >
    <div>
      <div style={{ fontWeight: 700, fontSize: 16 }}>All-in-One Plain-Text Draft Studio</div>
      <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4 }}>
        Paste raw text → AWS Bedrock Humaniser + SEO / AEO / GEO + Vercel YAKE &amp; VADER → Save to CMS Draft in 1 click.
      </div>
    </div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <a
        href="/studio"
        style={{
          padding: '10px 16px',
          borderRadius: 8,
          background: '#ffffff',
          color: '#181544',
          fontWeight: 700,
          fontSize: 13,
          textDecoration: 'none',
        }}
      >
        Open Draft Studio (/studio) →
      </a>
      <a
        href="/admin/collections/articles/create"
        style={{
          padding: '10px 14px',
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.4)',
          color: '#ffffff',
          fontWeight: 600,
          fontSize: 13,
          textDecoration: 'none',
        }}
      >
        + New Blank Article
      </a>
    </div>
  </div>
)
