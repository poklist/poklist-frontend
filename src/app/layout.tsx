import ConditionalLayout from '@/components/ConditionalLayout';
import '@/index.css';
import {
  createBaseMetadata,
  createOpenGraphMetadata,
  createTwitterMetadata,
} from '@/lib/metadata';
import { AppProviders } from '@/providers';
import '@radix-ui/themes/styles.css';
import type { Metadata } from 'next';
import { Inter, Noto_Sans, Noto_Sans_TC } from 'next/font/google';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const noto_sans = Noto_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-noto-sans',
});

const noto_sans_tc = Noto_Sans_TC({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-noto-sans-tc',
});

const SITE_NAME = 'Relist';
const SITE_DESCRIPTION = 'Your lists say more than posts ever could. ';
const DEFAULT_IMAGES = ['/images/og/relist-default.jpg'];

export const metadata: Metadata = {
  ...createBaseMetadata(),
  title: {
    template: `%s | ${SITE_NAME}`,
    default: SITE_NAME,
  },
  description: SITE_DESCRIPTION,
  openGraph: createOpenGraphMetadata(
    SITE_NAME,
    SITE_DESCRIPTION,
    DEFAULT_IMAGES,
    '/'
  ),
  twitter: createTwitterMetadata(SITE_NAME, SITE_DESCRIPTION, DEFAULT_IMAGES),
  icons: {
    icon: [
      { url: '/favicon/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      // Android/Chrome Icons
      {
        url: '/favicon/favicon-192x192.png',
        type: 'image/png',
        sizes: '192x192',
      },
      {
        url: '/favicon/favicon-512x512.png',
        type: 'image/png',
        sizes: '512x512',
      },
    ],
    apple: [{ url: '/favicon/apple-touch-icon.png', sizes: '180x180' }],
  },
  manifest: '/site.webmanifest',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${noto_sans.variable} ${noto_sans_tc.variable} antialiased`}
      >
        <AppProviders>
          <div id="root">
            <ConditionalLayout>{children}</ConditionalLayout>
          </div>
        </AppProviders>
      </body>
    </html>
  );
}
