import type { Metadata } from 'next';
import { Inter, Cormorant_Garamond } from 'next/font/google';
import './globals.css';
import { site } from '@/config/site';
import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';
import { BackendProvider } from '@/components/ui/Backend';
import { backendReady } from '@/lib/server';

export const dynamic = 'force-dynamic';
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const display = Cormorant_Garamond({ subsets: ['latin'], weight: ['500', '600'], style: ['normal', 'italic'], variable: '--font-display-face' });

export const metadata: Metadata = {
  title: { default: site.brand, template: `%s · ${site.brand}` },
  description: 'Explore verified properties in interactive 3D and manage sandbox investment records.',
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const ready = await backendReady();
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`} data-scroll-behavior="smooth">
      <body className="font-sans antialiased">
        <BackendProvider ready={ready}>
          <Nav />
          <main>{children}</main>
          <Footer />
        </BackendProvider>
      </body>
    </html>
  );
}
