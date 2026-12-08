import type { NextConfig } from 'next'

const apkHeaders = [
  {
    key: 'Content-Type',
    value: 'application/vnd.android.package-archive',
  },
  {
    key: 'Content-Disposition',
    value: 'attachment; filename="ReceiptVault.apk"',
  },
  {
    key: 'Cache-Control',
    value: 'public, max-age=0, must-revalidate',
  },
]

const nextConfig: NextConfig = {
  cacheComponents: false,
  async headers() {
    return [
      {
        source: '/ReceiptVault.apk',
        headers: apkHeaders,
      },
      {
        source: '/downloads/:path*.apk',
        headers: apkHeaders,
      },
    ]
  },
}

export default nextConfig