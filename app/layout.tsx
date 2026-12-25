import type { Metadata, Viewport } from 'next'
import './globals.css'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import BottomNav from '@/components/BottomNav'
import PwaRegister from '@/components/PwaRegister'

export const metadata: Metadata = {
  title: {
    default: 'WardHub — Report waste issues in Ward 41, V.V. Puram',
    template: '%s · WardHub',
  },
  description:
    'Snap a geotagged photo of garbage in Ward 41, V.V. Puram (Bengaluru) and send it straight to the BBMP/BSWML WhatsApp chatbot. Track complaints, monitor bins and learn to sort waste.',
  applicationName: 'WardHub',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'WardHub' },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f7f2' },
    { media: '(prefers-color-scheme: dark)', color: '#08120d' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

const themeBoot = `(function(){try{var t=localStorage.getItem('wh-theme');if(!t)t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t)}catch(e){}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body className="antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
        >
          Skip to content
        </a>
        <Header />
        <main id="main" className="min-h-[70dvh] pb-24 md:pb-10">
          {children}
        </main>
        <Footer />
        <BottomNav />
        <PwaRegister />
      </body>
    </html>
  )
}
