import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'Receipt & Warranty Vault',
    short_name: 'ReceiptVault',
    description:
      'AI-powered receipt scanner, warranty tracker, and tax-deductible expense vault.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    background_color: '#f8fafc',
    theme_color: '#059669',
    orientation: 'portrait',
    lang: 'en',
    dir: 'ltr',
    categories: ['finance', 'productivity', 'utilities'],
    prefer_related_applications: false,
    launch_handler: {
      client_mode: 'focus-existing',
    },
    icons: [
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    screenshots: [
      {
        src: '/pwa-screenshot',
        sizes: '1080x1920',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Receipt & Warranty Vault Mobile Dashboard',
      },
    ],
    shortcuts: [
      {
        name: 'Open Vault Dashboard',
        short_name: 'Dashboard',
        description: 'View saved receipts and active warranties',
        url: '/dashboard',
        icons: [{ src: '/icon', sizes: '512x512', type: 'image/png' }],
      },
      {
        name: 'Scan or Add Receipt',
        short_name: 'Add Receipt',
        description: 'Upload or manually log a new receipt',
        url: '/dashboard?action=add',
        icons: [{ src: '/icon', sizes: '512x512', type: 'image/png' }],
      },
    ],
    share_target: {
      action: '/share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
        files: [
          {
            name: 'receipt',
            accept: ['image/*', 'application/pdf', '.jpg', '.jpeg', '.png', '.webp', '.pdf'],
          },
        ],
      },
    },
  } as MetadataRoute.Manifest
}
