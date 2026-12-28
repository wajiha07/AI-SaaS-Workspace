import type { Metadata } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { QueryProvider } from '@/components/providers/query-provider';
import '@ai-workspace/ui/globals.css';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: 'AI Workspace Pro',
    template: '%s · AI Workspace Pro',
  },
  description:
    'Collaborative AI-powered productivity platform for teams — chat, documents, projects, and automation.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3002'),
  openGraph: {
    type: 'website',
    siteName: 'AI Workspace Pro',
    title: 'AI Workspace Pro',
    description: 'Enterprise AI workspace for teams.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AI Workspace Pro',
    description: 'Enterprise AI workspace for teams.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen font-sans">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="awp-theme">
          <QueryProvider>{children}</QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
