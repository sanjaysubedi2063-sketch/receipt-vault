import { ImageResponse } from 'next/og'

export const runtime = 'edge'

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          padding: '80px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            backgroundColor: '#ffffff',
            borderRadius: '48px',
            padding: '72px 56px',
            border: '2px solid #e2e8f0',
            width: '100%',
          }}
        >
          <div
            style={{
              width: '140px',
              height: '140px',
              borderRadius: '36px',
              backgroundColor: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '72px',
              fontWeight: 700,
              marginBottom: '36px',
            }}
          >
            ✓
          </div>
          <div
            style={{
              fontSize: '54px',
              fontWeight: 800,
              color: '#0f172a',
              textAlign: 'center',
              marginBottom: '20px',
            }}
          >
            Receipt & Warranty Vault
          </div>
          <div
            style={{
              fontSize: '32px',
              color: '#475569',
              textAlign: 'center',
              lineHeight: 1.4,
            }}
          >
            AI Receipt Scanner • Automatic Warranty Alerts • Tax-Ready Exports
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920 }
  )
}
