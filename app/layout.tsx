import type { Metadata, Viewport } from 'next';
import '@fontsource/patrick-hand/400.css';
import './globals.css';
import { AppProvider } from '@/components/AppProvider';
import { AppShell } from '@/components/AppShell';
import { SignedOutScreen } from '@/components/SignedOutScreen';
import { getCurrentUser, signInKind } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'to-do. — a quiet place for your day',
    template: '%s · to-do.',
  },
  description: 'A minimalist to-do list with a calendar, categories, priorities and gentle reminders.',
  applicationName: 'to-do.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'to-do.',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b0b0c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const kind = signInKind();
  const signInEnabled = kind !== 'local';

  return (
    <html lang="en">
      <body>
        {user ? (
          <AppProvider authEnabled={signInEnabled} signInKind={kind}>
            <AppShell
              account={
                signInEnabled
                  ? {
                      name: user.name ?? null,
                      email: user.email ?? null,
                      signOut: kind === 'github' ? 'github' : 'freebuff',
                    }
                  : null
              }
            >
              {children}
            </AppShell>
          </AppProvider>
        ) : (
          <SignedOutScreen kind={kind} />
        )}
      </body>
    </html>
  );
}
